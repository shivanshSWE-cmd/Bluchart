package com.bluchat.app.protocol

import com.bluchat.app.crypto.BluchatCrypto
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID

enum class PacketType(val code: Byte) {
    CHAT(0x01),
    GROUP_CHAT(0x02),
    KEY_HANDSHAKE(0x03),
    ACK(0x04),
    CHUNK_DATA(0x05),
    CHUNK_NACK(0x06);

    companion object {
        fun fromCode(code: Byte): PacketType? = entries.firstOrNull { it.code == code }
    }
}

/**
 * Top-level authenticated & encrypted BLE mesh packet.
 * Header (50 bytes):
 *   Magic(2B) | Version(1B) | Type(1B) | TTL(1B) | HopCount(1B) | PacketID(16B) |
 *   SenderID(8B) | RecipientID(8B) | CreatedAt(8B) | CipherLen(4B)
 * Trailer:
 *   Ciphertext(N) | IV(12B) | AuthTag(16B) | Ed25519Signature(64B)
 */
data class MeshEnvelope(
    val version: Byte,
    val type: PacketType,
    val ttl: Int,
    val hopCount: Int,
    val packetId: ByteArray,
    val senderId: ByteArray,
    val recipientId: ByteArray,
    val createdAt: Long,
    val ciphertext: ByteArray,
    val iv: ByteArray,
    val authTag: ByteArray,
    val signature: ByteArray,
) {
    fun packetIdHex(): String = packetId.joinToString("") { "%02X".format(it) }
    fun senderIdHex(): String = senderId.joinToString("") { "%02X".format(it) }
    fun recipientIdHex(): String = recipientId.joinToString("") { "%02X".format(it) }
    fun isBroadcast(): Boolean = recipientId.contentEquals(PacketCodec.BROADCAST_RECIPIENT_ID)

    /**
     * Produces a relayed copy preserving the immutable signed core fields (`createdAt`,
     * `packetId`, `ciphertext`, `iv`, `authTag`, `signature`) while decrementing TTL
     * and incrementing hopCount on the forwarding hop.
     */
    fun withRelayedHop(): MeshEnvelope {
        require(ttl > 1) { "Cannot relay envelope with TTL <= 1" }
        return copy(ttl = ttl - 1, hopCount = hopCount + 1)
    }
}

/**
 * Inner decrypted payload format for messages, group room keys, and ACKs.
 */
data class InnerMessagePayload(
    val contentType: String,   // TEXT | IMAGE_WEBP | VOICE_AAC | GROUP_KEY | ACK_MSG
    val messageId: String,
    val roomId: String,
    val senderAlias: String,
    val bodyText: String,
    val mediaBytes: ByteArray,
    val mediaDurationMs: Int,
)

object PacketCodec {
    private const val MAGIC_0: Byte = 0xBC.toByte()
    private const val MAGIC_1: Byte = 0x7A.toByte()
    private const val HEADER_SIZE = 50
    private const val TRAILER_FIXED = 12 + 16 + 64 // 92 bytes

    val BROADCAST_RECIPIENT_ID: ByteArray = ByteArray(8) { 0xFF.toByte() }
    const val DEFAULT_TTL = 4

    fun randomPacketId16(): ByteArray {
        val uuid = UUID.randomUUID()
        return ByteBuffer.allocate(16).order(ByteOrder.BIG_ENDIAN)
            .putLong(uuid.mostSignificantBits)
            .putLong(uuid.leastSignificantBits)
            .array()
    }

    fun hexToBytes8(hex: String): ByteArray {
        val clean = hex.trim().padStart(16, '0').take(16)
        return ByteArray(8) { i ->
            clean.substring(i * 2, i * 2 + 2).toInt(16).toByte()
        }
    }

    /**
     * Signs the immutable envelope core:
     * [Magic(2)|Version(1)|Type(1)|PacketID(16)|SenderID(8)|RecipientID(8)|CreatedAt(8)|CipherLen(4)|Ciphertext|IV(12)|AuthTag(16)]
     * Note: TTL and HopCount are intentionally excluded from the origin signature so intermediate
     * mesh relays can decrement TTL and increment HopCount without invalidating end-to-end authenticity.
     */
    private fun buildSignableBytes(
        version: Byte,
        type: PacketType,
        packetId: ByteArray,
        senderId: ByteArray,
        recipientId: ByteArray,
        createdAt: Long,
        ciphertext: ByteArray,
        iv: ByteArray,
        authTag: ByteArray,
    ): ByteArray {
        val size = 2 + 1 + 1 + 16 + 8 + 8 + 8 + 4 + ciphertext.size + 12 + 16
        return ByteBuffer.allocate(size).order(ByteOrder.BIG_ENDIAN)
            .put(MAGIC_0)
            .put(MAGIC_1)
            .put(version)
            .put(type.code)
            .put(packetId)
            .put(senderId)
            .put(recipientId)
            .putLong(createdAt)
            .putInt(ciphertext.size)
            .put(ciphertext)
            .put(iv)
            .put(authTag)
            .array()
    }

    /**
     * Builds AES-256-GCM AAD matching the immutable packet metadata.
     */
    fun buildAad(
        type: PacketType,
        packetId: ByteArray,
        senderId: ByteArray,
        recipientId: ByteArray,
        createdAt: Long,
    ): ByteArray = ByteBuffer.allocate(1 + 16 + 8 + 8 + 8).order(ByteOrder.BIG_ENDIAN)
        .put(type.code)
        .put(packetId)
        .put(senderId)
        .put(recipientId)
        .putLong(createdAt)
        .array()

    fun createSignedEnvelope(
        type: PacketType,
        ttl: Int,
        senderId8: ByteArray,
        recipientId8: ByteArray,
        senderEd25519Private: ByteArray,
        sessionOrGroupKey32: ByteArray,
        plaintextPayload: ByteArray,
        packetId16: ByteArray = randomPacketId16(),
        createdAt: Long = System.currentTimeMillis(),
    ): MeshEnvelope {
        require(packetId16.size == 16 && senderId8.size == 8 && recipientId8.size == 8)
        val aad = buildAad(type, packetId16, senderId8, recipientId8, createdAt)
        val sealed = BluchatCrypto.encryptAesGcm(sessionOrGroupKey32, plaintextPayload, aad)
        val signable = buildSignableBytes(
            version = GattSchema.PROTOCOL_VERSION,
            type = type,
            packetId = packetId16,
            senderId = senderId8,
            recipientId = recipientId8,
            createdAt = createdAt,
            ciphertext = sealed.ciphertext,
            iv = sealed.iv,
            authTag = sealed.authTag,
        )
        val sig = BluchatCrypto.signEd25519(senderEd25519Private, signable)
        return MeshEnvelope(
            version = GattSchema.PROTOCOL_VERSION,
            type = type,
            ttl = ttl.coerceIn(1, 15),
            hopCount = 0,
            packetId = packetId16,
            senderId = senderId8,
            recipientId = recipientId8,
            createdAt = createdAt,
            ciphertext = sealed.ciphertext,
            iv = sealed.iv,
            authTag = sealed.authTag,
            signature = sig,
        )
    }

    fun verifyEnvelopeSignature(envelope: MeshEnvelope, senderEd25519Public: ByteArray): Boolean {
        val signable = buildSignableBytes(
            version = envelope.version,
            type = envelope.type,
            packetId = envelope.packetId,
            senderId = envelope.senderId,
            recipientId = envelope.recipientId,
            createdAt = envelope.createdAt,
            ciphertext = envelope.ciphertext,
            iv = envelope.iv,
            authTag = envelope.authTag,
        )
        return BluchatCrypto.verifyEd25519(senderEd25519Public, signable, envelope.signature)
    }

    fun decryptEnvelopePayload(envelope: MeshEnvelope, key32: ByteArray): ByteArray {
        val aad = buildAad(
            type = envelope.type,
            packetId = envelope.packetId,
            senderId = envelope.senderId,
            recipientId = envelope.recipientId,
            createdAt = envelope.createdAt,
        )
        return BluchatCrypto.decryptAesGcm(
            key32 = key32,
            iv12 = envelope.iv,
            ciphertext = envelope.ciphertext,
            authTag16 = envelope.authTag,
            aad = aad,
        )
    }

    fun encodeEnvelope(env: MeshEnvelope): ByteArray {
        val total = HEADER_SIZE + env.ciphertext.size + TRAILER_FIXED
        return ByteBuffer.allocate(total).order(ByteOrder.BIG_ENDIAN)
            .put(MAGIC_0)
            .put(MAGIC_1)
            .put(env.version)
            .put(env.type.code)
            .put((env.ttl and 0xFF).toByte())
            .put((env.hopCount and 0xFF).toByte())
            .put(env.packetId)
            .put(env.senderId)
            .put(env.recipientId)
            .putLong(env.createdAt)
            .putInt(env.ciphertext.size)
            .put(env.ciphertext)
            .put(env.iv)
            .put(env.authTag)
            .put(env.signature)
            .array()
    }

    fun decodeEnvelope(raw: ByteArray?): MeshEnvelope? {
        if (raw == null || raw.size < HEADER_SIZE + TRAILER_FIXED) return null
        val buf = ByteBuffer.wrap(raw).order(ByteOrder.BIG_ENDIAN)
        if (buf.get() != MAGIC_0 || buf.get() != MAGIC_1) return null
        val version = buf.get()
        val type = PacketType.fromCode(buf.get()) ?: return null
        val ttl = buf.get().toInt() and 0xFF
        val hopCount = buf.get().toInt() and 0xFF
        val packetId = ByteArray(16).also { buf.get(it) }
        val senderId = ByteArray(8).also { buf.get(it) }
        val recipientId = ByteArray(8).also { buf.get(it) }
        val createdAt = buf.long
        val cipherLen = buf.int
        if (cipherLen < 0 || raw.size != HEADER_SIZE + cipherLen + TRAILER_FIXED) return null
        val ciphertext = ByteArray(cipherLen).also { buf.get(it) }
        val iv = ByteArray(12).also { buf.get(it) }
        val authTag = ByteArray(16).also { buf.get(it) }
        val signature = ByteArray(64).also { buf.get(it) }
        return MeshEnvelope(
            version = version,
            type = type,
            ttl = ttl,
            hopCount = hopCount,
            packetId = packetId,
            senderId = senderId,
            recipientId = recipientId,
            createdAt = createdAt,
            ciphertext = ciphertext,
            iv = iv,
            authTag = authTag,
            signature = signature,
        )
    }

    fun encodeInnerPayload(p: InnerMessagePayload): ByteArray {
        val typeB = p.contentType.toByteArray(Charsets.UTF_8)
        val msgIdB = p.messageId.toByteArray(Charsets.UTF_8)
        val roomB = p.roomId.toByteArray(Charsets.UTF_8)
        val aliasB = p.senderAlias.toByteArray(Charsets.UTF_8)
        val bodyB = p.bodyText.toByteArray(Charsets.UTF_8)
        val total = 2 + typeB.size + 2 + msgIdB.size + 2 + roomB.size + 2 + aliasB.size + 4 + bodyB.size + 4 + p.mediaBytes.size + 4
        return ByteBuffer.allocate(total).order(ByteOrder.BIG_ENDIAN)
            .putShort(typeB.size.toShort()).put(typeB)
            .putShort(msgIdB.size.toShort()).put(msgIdB)
            .putShort(roomB.size.toShort()).put(roomB)
            .putShort(aliasB.size.toShort()).put(aliasB)
            .putInt(bodyB.size).put(bodyB)
            .putInt(p.mediaBytes.size).put(p.mediaBytes)
            .putInt(p.mediaDurationMs)
            .array()
    }

    fun decodeInnerPayload(raw: ByteArray): InnerMessagePayload? {
        return try {
            val buf = ByteBuffer.wrap(raw).order(ByteOrder.BIG_ENDIAN)
            fun readStr16(): String {
                val len = buf.short.toInt() and 0xFFFF
                val b = ByteArray(len)
                buf.get(b)
                return String(b, Charsets.UTF_8)
            }
            val type = readStr16()
            val msgId = readStr16()
            val roomId = readStr16()
            val alias = readStr16()
            val bodyLen = buf.int
            val bodyB = ByteArray(bodyLen).also { buf.get(it) }
            val mediaLen = buf.int
            val mediaB = ByteArray(mediaLen).also { buf.get(it) }
            val durationMs = buf.int
            InnerMessagePayload(
                contentType = type,
                messageId = msgId,
                roomId = roomId,
                senderAlias = alias,
                bodyText = String(bodyB, Charsets.UTF_8),
                mediaBytes = mediaB,
                mediaDurationMs = durationMs,
            )
        } catch (_: Throwable) {
            null
        }
    }
}
