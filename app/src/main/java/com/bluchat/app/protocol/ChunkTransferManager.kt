package com.bluchat.app.protocol

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.BitSet
import java.util.concurrent.ConcurrentHashMap
import java.util.zip.CRC32

/**
 * MTU-aware fragmentation and CRC32-verified reassembly engine for BLE GATT writes & notifications.
 *
 * Frame layout (24-byte header + chunk bytes):
 *   TransferID (8B) | SeqIndex (2B) | TotalCnt (2B) | Flags (1B) | Reserved (5B) | CRC32 (4B) | DataLen (2B) | ChunkBytes
 */
class ChunkTransferManager {

    companion object {
        const val CHUNK_HEADER_SIZE = 24
        const val ATT_HEADER_OVERHEAD = 3
        const val MIN_SLICE_BYTES = 20

        const val FLAG_FIRST: Int = 0x01
        const val FLAG_LAST: Int = 0x02
        const val FLAG_COMPRESSED_WEBP: Int = 0x04
        const val FLAG_VOICE_AAC: Int = 0x08

        fun maxSliceForMtu(negotiatedMtu: Int): Int =
            maxOf(MIN_SLICE_BYTES, negotiatedMtu - ATT_HEADER_OVERHEAD - CHUNK_HEADER_SIZE)

        fun computeCrc32(bytes: ByteArray): Int {
            val crc = CRC32()
            crc.update(bytes)
            return crc.value.toInt()
        }
    }

    data class OutboundChunk(
        val transferIdHex: String,
        val seqIndex: Int,
        val totalCount: Int,
        val frameBytes: ByteArray,
    )

    sealed class ReceiveResult {
        data class Complete(val transferIdHex: String, val payload: ByteArray, val flags: Int) : ReceiveResult()
        data class InProgress(val transferIdHex: String, val receivedCount: Int, val totalCount: Int) : ReceiveResult()
        data class MissingSlices(val transferIdHex: String, val missingIndices: List<Int>) : ReceiveResult()
        data class InvalidFrame(val reason: String) : ReceiveResult()
    }

    private class ReassemblyBuffer(
        val transferId: ByteArray,
        val totalCount: Int,
        var flags: Int,
        val createdAtMs: Long = System.currentTimeMillis(),
    ) {
        val slices: Array<ByteArray?> = arrayOfNulls(totalCount)
        val receivedMask = BitSet(totalCount)

        @Synchronized
        fun putSlice(seq: Int, slice: ByteArray, frameFlags: Int): Boolean {
            if (seq !in 0 until totalCount) return false
            if (!receivedMask.get(seq)) {
                slices[seq] = slice
                receivedMask.set(seq)
            }
            flags = flags or frameFlags
            return receivedMask.cardinality() == totalCount
        }

        @Synchronized
        fun assemble(): ByteArray {
            val totalLen = slices.sumOf { it?.size ?: 0 }
            val out = ByteArray(totalLen)
            var offset = 0
            for (slice in slices) {
                val part = slice ?: continue
                System.arraycopy(part, 0, out, offset, part.size)
                offset += part.size
            }
            return out
        }

        @Synchronized
        fun missingIndices(): List<Int> {
            val missing = ArrayList<Int>()
            for (i in 0 until totalCount) {
                if (!receivedMask.get(i)) missing.add(i)
            }
            return missing
        }
    }

    private val incomingBuffers = ConcurrentHashMap<String, ReassemblyBuffer>()

    fun needsChunking(payloadSize: Int, negotiatedMtu: Int): Boolean {
        val singleAttPayload = maxOf(MIN_SLICE_BYTES, negotiatedMtu - ATT_HEADER_OVERHEAD)
        return payloadSize > singleAttPayload
    }

    /**
     * Splits [payload] into MTU-safe [OutboundChunk] frames with CRC32 checksums.
     */
    fun splitIntoChunks(
        transferId8B: ByteArray,
        payload: ByteArray,
        negotiatedMtu: Int,
        extraFlags: Int = 0,
    ): List<OutboundChunk> {
        require(transferId8B.size == 8) { "transferId must be 8 bytes" }
        val maxSlice = maxSliceForMtu(negotiatedMtu)
        val totalCount = maxOf(1, (payload.size + maxSlice - 1) / maxSlice)
        require(totalCount <= 0xFFFF) { "Payload exceeds maximum chunk count" }
        val transferHex = transferId8B.joinToString("") { "%02X".format(it) }

        val chunks = ArrayList<OutboundChunk>(totalCount)
        for (seq in 0 until totalCount) {
            val start = seq * maxSlice
            val end = minOf(payload.size, start + maxSlice)
            val slice = payload.copyOfRange(start, end)
            val crc32 = computeCrc32(slice)
            var flags = extraFlags
            if (seq == 0) flags = flags or FLAG_FIRST
            if (seq == totalCount - 1) flags = flags or FLAG_LAST

            val frame = ByteBuffer.allocate(CHUNK_HEADER_SIZE + slice.size).order(ByteOrder.BIG_ENDIAN)
                .put(transferId8B)
                .putShort(seq.toShort())
                .putShort(totalCount.toShort())
                .put((flags and 0xFF).toByte())
                .put(ByteArray(5)) // reserved 5 bytes -> exact 24B header
                .putInt(crc32)
                .putShort(slice.size.toShort())
                .put(slice)
                .array()

            chunks.add(
                OutboundChunk(
                    transferIdHex = transferHex,
                    seqIndex = seq,
                    totalCount = totalCount,
                    frameBytes = frame,
                ),
            )
        }
        return chunks
    }

    fun onChunkReceived(rawFrame: ByteArray): ReceiveResult {
        if (rawFrame.size < CHUNK_HEADER_SIZE) {
            return ReceiveResult.InvalidFrame("Chunk smaller than 24-byte header")
        }
        val buf = ByteBuffer.wrap(rawFrame).order(ByteOrder.BIG_ENDIAN)
        val transferId = ByteArray(8).also { buf.get(it) }
        val seq = buf.short.toInt() and 0xFFFF
        val totalCount = buf.short.toInt() and 0xFFFF
        val flags = buf.get().toInt() and 0xFF
        buf.position(buf.position() + 5) // skip 5 reserved bytes
        val expectedCrc = buf.int
        val dataLen = buf.short.toInt() and 0xFFFF

        if (totalCount == 0 || seq >= totalCount) {
            return ReceiveResult.InvalidFrame("Invalid sequence $seq / $totalCount")
        }
        if (rawFrame.size != CHUNK_HEADER_SIZE + dataLen) {
            return ReceiveResult.InvalidFrame("Declared dataLen=$dataLen mismatches frame=${rawFrame.size}")
        }
        val slice = ByteArray(dataLen).also { buf.get(it) }
        val actualCrc = computeCrc32(slice)
        if (actualCrc != expectedCrc) {
            return ReceiveResult.InvalidFrame("CRC32 mismatch at seq=$seq")
        }

        val transferHex = transferId.joinToString("") { "%02X".format(it) }
        val assembly = incomingBuffers.computeIfAbsent(transferHex) {
            ReassemblyBuffer(transferId, totalCount, flags)
        }
        if (assembly.totalCount != totalCount) {
            return ReceiveResult.InvalidFrame("Total count mismatch for transfer $transferHex")
        }

        val complete = assembly.putSlice(seq, slice, flags)
        if (complete) {
            incomingBuffers.remove(transferHex)
            return ReceiveResult.Complete(
                transferIdHex = transferHex,
                payload = assembly.assemble(),
                flags = assembly.flags,
            )
        }

        // If the peer sent LAST chunk while earlier chunks are still missing, trigger selective NACK
        if ((flags and FLAG_LAST) != 0) {
            val missing = assembly.missingIndices()
            if (missing.isNotEmpty()) {
                return ReceiveResult.MissingSlices(transferHex, missing)
            }
        }
        return ReceiveResult.InProgress(transferHex, assembly.receivedMask.cardinality(), totalCount)
    }

    fun buildNackPayload(transferId8B: ByteArray, missingIndices: List<Int>): ByteArray {
        require(transferId8B.size == 8)
        val count = minOf(missingIndices.size, 128)
        val buf = ByteBuffer.allocate(8 + 2 + count * 2).order(ByteOrder.BIG_ENDIAN)
            .put(transferId8B)
            .putShort(count.toShort())
        for (i in 0 until count) {
            buf.putShort(missingIndices[i].toShort())
        }
        return buf.array()
    }

    fun parseNackPayload(raw: ByteArray): Pair<String, List<Int>>? {
        if (raw.size < 10) return null
        val buf = ByteBuffer.wrap(raw).order(ByteOrder.BIG_ENDIAN)
        val id = ByteArray(8).also { buf.get(it) }
        val count = buf.short.toInt() and 0xFFFF
        if (raw.size < 10 + count * 2) return null
        val list = ArrayList<Int>(count)
        repeat(count) { list.add(buf.short.toInt() and 0xFFFF) }
        return id.joinToString("") { "%02X".format(it) } to list
    }

    fun purgeStaleTransfers(maxAgeMs: Long = 10 * 60 * 1000L) {
        val cutoff = System.currentTimeMillis() - maxAgeMs
        incomingBuffers.entries.removeIf { it.value.createdAtMs < cutoff }
    }
}
