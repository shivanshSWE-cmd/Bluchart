package com.bluchat.app

import com.bluchat.app.crypto.BluchatCrypto
import com.bluchat.app.mesh.BloomFilter
import com.bluchat.app.protocol.ChunkTransferManager
import com.bluchat.app.protocol.GattSchema
import com.bluchat.app.protocol.InnerMessagePayload
import com.bluchat.app.protocol.PacketCodec
import com.bluchat.app.protocol.PacketType
import com.bluchat.app.storage.DatabaseSchema
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProtocolAndChunkTest {

    @Test
    fun `beacon encode and decode preserves nodeIdPrefix and alias`() {
        val id = BluchatCrypto.generateIdentityKeys()
        val nodeBytes = BluchatCrypto.deriveNodeIdBytes(id.ed25519Public)
        val payload = GattSchema.encodeBeaconPayload(nodeBytes, "Alice")

        assertEquals(16, payload.size)
        val decoded = GattSchema.decodeBeaconPayload(payload)
        assertNotNull(decoded)
        assertEquals(id.nodeId, decoded!!.nodeIdHex)
        assertEquals("Alice", decoded.alias)
    }

    @Test
    fun `envelope signing survives ttl relay decrement and decrypts cleanly`() {
        val alice = BluchatCrypto.generateIdentityKeys()
        val bob = BluchatCrypto.generateIdentityKeys()
        val sessionKey = BluchatCrypto.deriveSessionKey(
            alice.x25519Private,
            bob.x25519Public,
            alice.ed25519Public,
            bob.ed25519Public,
        )

        val inner = InnerMessagePayload(
            contentType = "TEXT",
            messageId = "msg-1",
            roomId = "",
            senderAlias = "Alice",
            bodyText = "Mesh hello over 2 hops",
            mediaBytes = ByteArray(0),
            mediaDurationMs = 0,
        )

        val envelope = PacketCodec.createSignedEnvelope(
            type = PacketType.CHAT,
            ttl = 4,
            senderId8 = BluchatCrypto.deriveNodeIdBytes(alice.ed25519Public),
            recipientId8 = BluchatCrypto.deriveNodeIdBytes(bob.ed25519Public),
            senderEd25519Private = alice.ed25519Private,
            sessionOrGroupKey32 = sessionKey,
            plaintextPayload = PacketCodec.encodeInnerPayload(inner),
        )

        val relayed = envelope.withRelayedHop()
        assertEquals(3, relayed.ttl)
        assertEquals(1, relayed.hopCount)

        val wireBytes = PacketCodec.encodeEnvelope(relayed)
        val decoded = PacketCodec.decodeEnvelope(wireBytes)
        assertNotNull(decoded)
        assertTrue(PacketCodec.verifyEnvelopeSignature(decoded!!, alice.ed25519Public))

        val plainBytes = PacketCodec.decryptEnvelopePayload(decoded, sessionKey)
        val unpacked = PacketCodec.decodeInnerPayload(plainBytes)
        assertEquals("Mesh hello over 2 hops", unpacked?.bodyText)
    }

    @Test
    fun `chunk transfer splits by mtu handles out of order and detects crc tampering`() {
        val manager = ChunkTransferManager()
        val transferId = BluchatCrypto.generateRandomBytes(8)
        val original = ByteArray(1500) { (it * 7 and 0xFF).toByte() }
        val mtu = 185

        val chunks = manager.splitIntoChunks(transferId, original, mtu)
        assertTrue(chunks.size > 1)
        assertTrue(chunks.all { it.frameBytes.size <= mtu - 3 })

        // Tamper first slice byte -> CRC failure
        val corrupted = chunks[0].frameBytes.copyOf()
        corrupted[corrupted.size - 1] = (corrupted[corrupted.size - 1].toInt() xor 0x55).toByte()
        assertTrue(manager.onChunkReceived(corrupted) is ChunkTransferManager.ReceiveResult.InvalidFrame)

        // Feed slices in reverse order (last slice first -> triggers MissingSlices NACK)
        val lastResult = manager.onChunkReceived(chunks.last().frameBytes)
        assertTrue(lastResult is ChunkTransferManager.ReceiveResult.MissingSlices)

        var completed: ChunkTransferManager.ReceiveResult.Complete? = null
        for (i in 0 until chunks.size - 1) {
            val res = manager.onChunkReceived(chunks[i].frameBytes)
            if (res is ChunkTransferManager.ReceiveResult.Complete) {
                completed = res
            }
        }
        assertNotNull(completed)
        assertArrayEquals(original, completed!!.payload)
    }

    @Test
    fun `bloom filter tracks seen packets and ephemeral ttl equals exactly 30 hours`() {
        assertEquals(30L * 60L * 60L * 1000L, DatabaseSchema.EPHEMERAL_TTL_MS)
        assertEquals(108_000_000L, DatabaseSchema.EPHEMERAL_TTL_MS)

        val bloom = BloomFilter()
        assertFalse(bloom.mightContain("PKT-001"))
        bloom.add("PKT-001")
        assertTrue(bloom.mightContain("PKT-001"))
    }
}
