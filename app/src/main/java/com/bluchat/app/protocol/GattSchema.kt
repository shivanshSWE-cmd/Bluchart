package com.bluchat.app.protocol

import com.bluchat.app.crypto.BluchatCrypto
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID

/**
 * BLE GATT service, characteristic UUIDs, advertising beacon layout, and handshake frame codec.
 */
object GattSchema {
    val BLUCHAT_MESH_SERVICE: UUID = UUID.fromString("0000BC70-0000-1000-8000-00805F9B34FB")
    val CHAR_RX_WRITE: UUID = UUID.fromString("0000BC71-0000-1000-8000-00805F9B34FB")
    val CHAR_TX_NOTIFY: UUID = UUID.fromString("0000BC72-0000-1000-8000-00805F9B34FB")
    val CHAR_HANDSHAKE: UUID = UUID.fromString("0000BC73-0000-1000-8000-00805F9B34FB")
    val CHAR_ACK_NOTIFY: UUID = UUID.fromString("0000BC74-0000-1000-8000-00805F9B34FB")
    val CCCD_UUID: UUID = UUID.fromString("00002902-0000-1000-8000-00805F9B34FB")

    const val MANUFACTURER_ID = 0xBC70
    const val PROTOCOL_VERSION: Byte = 0x01

    const val FLAG_ONLINE: Int = 0x01
    const val FLAG_RELAY_ENABLED: Int = 0x02
    const val FLAG_EPHEMERAL_30H: Int = 0x04

    const val HANDSHAKE_FRAME_SIZE = 32 + 32 + 8 + 64 // 136 bytes
    const val PREFERRED_MTU = 512

    data class BeaconInfo(
        val protocolVersion: Int,
        val nodeIdHex: String,
        val flags: Int,
        val alias: String,
    )

    data class HandshakeFrame(
        val ed25519Public: ByteArray,
        val x25519Public: ByteArray,
        val timestampMs: Long,
        val signature: ByteArray,
    ) {
        val nodeIdHex: String get() = BluchatCrypto.deriveNodeIdHex(ed25519Public)
    }

    /**
     * Encodes the 16-byte manufacturer payload advertised in BLE beacons.
     * Layout: [version(1B) | nodeIdBytes(8B) | flags(1B) | aliasBytes(6B)]
     */
    fun encodeBeaconPayload(
        nodeIdBytes8: ByteArray,
        alias: String,
        flags: Int = FLAG_ONLINE or FLAG_RELAY_ENABLED or FLAG_EPHEMERAL_30H,
    ): ByteArray {
        require(nodeIdBytes8.size == 8) { "nodeIdBytes must be 8 bytes" }
        val aliasRaw = alias.trim().toByteArray(Charsets.UTF_8)
        val out = ByteArray(16)
        out[0] = PROTOCOL_VERSION
        System.arraycopy(nodeIdBytes8, 0, out, 1, 8)
        out[9] = (flags and 0xFF).toByte()
        val copyLen = minOf(6, aliasRaw.size)
        System.arraycopy(aliasRaw, 0, out, 10, copyLen)
        return out
    }

    fun decodeBeaconPayload(bytes: ByteArray?): BeaconInfo? {
        if (bytes == null || bytes.size < 16) return null
        val version = bytes[0].toInt() and 0xFF
        val nodeBytes = bytes.copyOfRange(1, 9)
        val nodeIdHex = nodeBytes.joinToString("") { "%02X".format(it) }
        val flags = bytes[9].toInt() and 0xFF
        val aliasBytes = bytes.copyOfRange(10, 16)
        val trimmedLen = aliasBytes.indexOf(0.toByte()).let { if (it < 0) 6 else it }
        val alias = String(aliasBytes, 0, trimmedLen, Charsets.UTF_8).ifBlank { "Node-${nodeIdHex.take(4)}" }
        return BeaconInfo(
            protocolVersion = version,
            nodeIdHex = nodeIdHex,
            flags = flags,
            alias = alias,
        )
    }

    fun buildSignedHandshake(
        ed25519Public: ByteArray,
        x25519Public: ByteArray,
        ed25519Private: ByteArray,
        timestampMs: Long = System.currentTimeMillis(),
    ): ByteArray {
        require(ed25519Public.size == 32 && x25519Public.size == 32)
        val body = ByteBuffer.allocate(72).order(ByteOrder.BIG_ENDIAN)
            .put(ed25519Public)
            .put(x25519Public)
            .putLong(timestampMs)
            .array()
        val sig = BluchatCrypto.signEd25519(ed25519Private, body)
        return ByteBuffer.allocate(HANDSHAKE_FRAME_SIZE)
            .put(body)
            .put(sig)
            .array()
    }

    fun parseAndVerifyHandshake(raw: ByteArray?): HandshakeFrame? {
        if (raw == null || raw.size != HANDSHAKE_FRAME_SIZE) return null
        val buf = ByteBuffer.wrap(raw).order(ByteOrder.BIG_ENDIAN)
        val edPub = ByteArray(32).also { buf.get(it) }
        val xPub = ByteArray(32).also { buf.get(it) }
        val ts = buf.long
        val sig = ByteArray(64).also { buf.get(it) }

        val signedBody = raw.copyOfRange(0, 72)
        if (!BluchatCrypto.verifyEd25519(edPub, signedBody, sig)) {
            return null
        }
        return HandshakeFrame(
            ed25519Public = edPub,
            x25519Public = xPub,
            timestampMs = ts,
            signature = sig,
        )
    }
}
