package com.bluchat.app.mesh

import com.bluchat.app.crypto.BluchatCrypto
import com.bluchat.app.crypto.KeystoreVault
import com.bluchat.app.protocol.InnerMessagePayload
import com.bluchat.app.protocol.MeshEnvelope
import com.bluchat.app.protocol.PacketCodec
import com.bluchat.app.protocol.PacketType
import com.bluchat.app.storage.BluchatDatabase
import com.bluchat.app.storage.ChatRecord
import com.bluchat.app.storage.DatabaseSchema
import com.bluchat.app.storage.EncryptedMediaStore
import com.bluchat.app.storage.GroupKeyRecord
import com.bluchat.app.storage.MessageRecord
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

sealed class MeshEvent {
    data class MessageReceived(val chatId: String, val messageId: String) : MeshEvent()
    data class AckUpdated(val messageId: String, val state: String) : MeshEvent()
    data class GroupJoined(val roomId: String, val roomName: String) : MeshEvent()
    data class RelayPacketQueued(val packetIdHex: String, val ttl: Int) : MeshEvent()
}

/**
 * Multi-hop store-and-forward mesh router with Bloom-filter + SQLCipher deduplication,
 * 30-hour expiration enforcement, and end-to-end cryptographic verification.
 */
class MeshRouter(
    private val vault: KeystoreVault,
    private val database: BluchatDatabase,
    private val mediaStore: EncryptedMediaStore,
) {
    private val bloomFilter = BloomFilter()
    private val peerSessionKeys = ConcurrentHashMap<String, ByteArray>()
    private val _events = MutableSharedFlow<MeshEvent>(extraBufferCapacity = 64)
    val events: SharedFlow<MeshEvent> = _events.asSharedFlow()

    var transportSendRaw: ((recipientNodeIdHex: String?, rawEnvelope: ByteArray, excludeSourceKey: String?) -> Unit)? = null

    fun registerSessionKey(peerNodeIdHex: String, sessionKey32: ByteArray) {
        val copy = sessionKey32.copyOf()
        peerSessionKeys.put(peerNodeIdHex.uppercase(), copy)?.let { BluchatCrypto.scrub(it) }
    }

    fun hasSessionKey(peerNodeIdHex: String): Boolean =
        peerSessionKeys.containsKey(peerNodeIdHex.uppercase())

    fun clearSessionKeys() {
        peerSessionKeys.values.forEach { BluchatCrypto.scrub(it) }
        peerSessionKeys.clear()
    }

    fun groupRecipientId8(roomId: String): ByteArray {
        val hash = BluchatCrypto.sha256(roomId.toByteArray(Charsets.UTF_8))
        return hash.copyOfRange(0, 8)
    }

    /**
     * Encrypts, signs, persists locally, and transmits a 1:1 direct message or media item.
     */
    fun sendDirectMessage(
        peerNodeIdHex: String,
        contentType: String,
        bodyText: String,
        mediaBytes: ByteArray = ByteArray(0),
        mediaDurationMs: Int = 0,
    ): String? {
        val normalizedPeer = peerNodeIdHex.uppercase()
        val sessionKey = peerSessionKeys[normalizedPeer] ?: return null
        val identity = vault.getOrCreateIdentity()
        val localAlias = vault.getDisplayName() ?: "Node-${identity.nodeId.take(4)}"
        val now = System.currentTimeMillis()
        val expiresAt = now + DatabaseSchema.EPHEMERAL_TTL_MS
        val msgId = UUID.randomUUID().toString()
        val chatId = "dm:$normalizedPeer"

        val peerRecord = database.getPeer(normalizedPeer)
        database.upsertChat(
            ChatRecord(
                chatId = chatId,
                peerNodeId = normalizedPeer,
                isGroup = false,
                title = peerRecord?.displayName ?: "Peer-${normalizedPeer.take(4)}",
                unreadCount = 0,
                createdAt = now,
                expiresAt = expiresAt,
            ),
        )

        var storedMediaPath: String? = null
        if (mediaBytes.isNotEmpty()) {
            storedMediaPath = mediaStore.saveEncryptedMedia(msgId, mediaBytes)
        }

        database.insertMessage(
            MessageRecord(
                messageId = msgId,
                chatId = chatId,
                senderId = identity.nodeId,
                contentType = contentType,
                body = bodyText.ifBlank { null },
                mediaPath = storedMediaPath,
                mediaDurationMs = mediaDurationMs,
                ackState = "SENT",
                hopCount = 0,
                createdAt = now,
                expiresAt = expiresAt,
            ),
        )

        val inner = InnerMessagePayload(
            contentType = contentType,
            messageId = msgId,
            roomId = "",
            senderAlias = localAlias,
            bodyText = bodyText,
            mediaBytes = mediaBytes,
            mediaDurationMs = mediaDurationMs,
        )
        val innerBytes = PacketCodec.encodeInnerPayload(inner)
        val senderId8 = BluchatCrypto.deriveNodeIdBytes(identity.ed25519Public)
        val recipientId8 = PacketCodec.hexToBytes8(normalizedPeer)
        val envelope = PacketCodec.createSignedEnvelope(
            type = PacketType.CHAT,
            ttl = PacketCodec.DEFAULT_TTL,
            senderId8 = senderId8,
            recipientId8 = recipientId8,
            senderEd25519Private = identity.ed25519Private,
            sessionOrGroupKey32 = sessionKey,
            plaintextPayload = innerBytes,
            createdAt = now,
        )
        BluchatCrypto.scrub(innerBytes)

        val packetHex = envelope.packetIdHex()
        bloomFilter.add(packetHex)
        database.markPacketSeen(packetHex, expiresAt)

        val raw = PacketCodec.encodeEnvelope(envelope)
        database.enqueueRelayPacket(packetHex, raw, envelope.ttl, expiresAt)
        transportSendRaw?.invoke(normalizedPeer, raw, null)

        BluchatCrypto.scrub(identity.ed25519Private)
        BluchatCrypto.scrub(identity.x25519Private)
        return msgId
    }

    /**
     * Distributes a symmetric 32-byte group key over an already-established 1:1 E2EE session.
     */
    fun shareGroupKeyWithPeer(peerNodeIdHex: String, roomId: String, roomName: String, groupKey32: ByteArray): Boolean {
        val normalizedPeer = peerNodeIdHex.uppercase()
        val sessionKey = peerSessionKeys[normalizedPeer] ?: return false
        val identity = vault.getOrCreateIdentity()
        val localAlias = vault.getDisplayName() ?: "Node-${identity.nodeId.take(4)}"
        val now = System.currentTimeMillis()
        val expiresAt = now + DatabaseSchema.EPHEMERAL_TTL_MS

        val inner = InnerMessagePayload(
            contentType = "GROUP_KEY",
            messageId = UUID.randomUUID().toString(),
            roomId = roomId,
            senderAlias = localAlias,
            bodyText = roomName,
            mediaBytes = groupKey32,
            mediaDurationMs = 0,
        )
        val innerBytes = PacketCodec.encodeInnerPayload(inner)
        val envelope = PacketCodec.createSignedEnvelope(
            type = PacketType.CHAT,
            ttl = 2,
            senderId8 = BluchatCrypto.deriveNodeIdBytes(identity.ed25519Public),
            recipientId8 = PacketCodec.hexToBytes8(normalizedPeer),
            senderEd25519Private = identity.ed25519Private,
            sessionOrGroupKey32 = sessionKey,
            plaintextPayload = innerBytes,
            createdAt = now,
        )
        BluchatCrypto.scrub(innerBytes)

        val packetHex = envelope.packetIdHex()
        bloomFilter.add(packetHex)
        database.markPacketSeen(packetHex, expiresAt)
        transportSendRaw?.invoke(normalizedPeer, PacketCodec.encodeEnvelope(envelope), null)

        BluchatCrypto.scrub(identity.ed25519Private)
        BluchatCrypto.scrub(identity.x25519Private)
        return true
    }

    /**
     * Encrypts and broadcasts a group chat message (with TTL relay) using the shared room symmetric key.
     */
    fun sendGroupMessage(
        roomId: String,
        contentType: String,
        bodyText: String,
        mediaBytes: ByteArray = ByteArray(0),
        mediaDurationMs: Int = 0,
    ): String? {
        val now = System.currentTimeMillis()
        val group = database.getGroupKey(roomId, now) ?: return null
        val identity = vault.getOrCreateIdentity()
        val localAlias = vault.getDisplayName() ?: "Node-${identity.nodeId.take(4)}"
        val expiresAt = minOf(group.expiresAt, now + DatabaseSchema.EPHEMERAL_TTL_MS)
        val msgId = UUID.randomUUID().toString()
        val chatId = "grp:$roomId"

        var storedMediaPath: String? = null
        if (mediaBytes.isNotEmpty()) {
            storedMediaPath = mediaStore.saveEncryptedMedia(msgId, mediaBytes)
        }

        database.insertMessage(
            MessageRecord(
                messageId = msgId,
                chatId = chatId,
                senderId = identity.nodeId,
                contentType = contentType,
                body = bodyText.ifBlank { null },
                mediaPath = storedMediaPath,
                mediaDurationMs = mediaDurationMs,
                ackState = "SENT",
                hopCount = 0,
                createdAt = now,
                expiresAt = expiresAt,
            ),
        )

        val inner = InnerMessagePayload(
            contentType = contentType,
            messageId = msgId,
            roomId = roomId,
            senderAlias = localAlias,
            bodyText = bodyText,
            mediaBytes = mediaBytes,
            mediaDurationMs = mediaDurationMs,
        )
        val innerBytes = PacketCodec.encodeInnerPayload(inner)
        val envelope = PacketCodec.createSignedEnvelope(
            type = PacketType.GROUP_CHAT,
            ttl = PacketCodec.DEFAULT_TTL,
            senderId8 = BluchatCrypto.deriveNodeIdBytes(identity.ed25519Public),
            recipientId8 = groupRecipientId8(roomId),
            senderEd25519Private = identity.ed25519Private,
            sessionOrGroupKey32 = group.keyBytes,
            plaintextPayload = innerBytes,
            createdAt = now,
        )
        BluchatCrypto.scrub(innerBytes)
        BluchatCrypto.scrub(group.keyBytes)

        val packetHex = envelope.packetIdHex()
        bloomFilter.add(packetHex)
        database.markPacketSeen(packetHex, expiresAt)

        val raw = PacketCodec.encodeEnvelope(envelope)
        database.enqueueRelayPacket(packetHex, raw, envelope.ttl, expiresAt)
        transportSendRaw?.invoke(null, raw, null)

        BluchatCrypto.scrub(identity.ed25519Private)
        BluchatCrypto.scrub(identity.x25519Private)
        return msgId
    }

    /**
     * Processes an inbound [MeshEnvelope], enforcing:
     * 1) Strict 30-hour expiration
     * 2) Bloom filter + SQLCipher deduplication
     * 3) End-to-end decryption & signature verification when destined for this node/group
     * 4) Store-and-forward relaying with TTL decrement when TTL > 1
     */
    fun onIncomingEnvelope(rawBytes: ByteArray, sourceTransportKey: String? = null) {
        val env = PacketCodec.decodeEnvelope(rawBytes) ?: return
        val now = System.currentTimeMillis()
        val expiresAt = env.createdAt + DatabaseSchema.EPHEMERAL_TTL_MS
        if (expiresAt <= now) return // Drop already-expired packets immediately

        val packetHex = env.packetIdHex()
        if (bloomFilter.mightContain(packetHex) && database.hasSeenPacket(packetHex, now)) {
            return // Duplicate loop prevented
        }
        bloomFilter.add(packetHex)
        database.markPacketSeen(packetHex, expiresAt)

        val identity = vault.getOrCreateIdentity()
        val localNodeId8 = BluchatCrypto.deriveNodeIdBytes(identity.ed25519Public)
        BluchatCrypto.scrub(identity.ed25519Private)
        BluchatCrypto.scrub(identity.x25519Private)

        val isDirectlyAddressed = env.recipientId.contentEquals(localNodeId8)
        val senderHex = env.senderIdHex()
        if (senderHex == identity.nodeId) return // Never process our own reflected packets

        var consumedLocally = false
        when (env.type) {
            PacketType.CHAT, PacketType.ACK -> {
                if (isDirectlyAddressed) {
                    consumedLocally = handleDirectOrAck(env, senderHex, expiresAt, now)
                }
            }
            PacketType.GROUP_CHAT -> {
                consumedLocally = handleGroupPacket(env, senderHex, expiresAt, now)
            }
            else -> Unit
        }

        // Store-and-forward relay if not solely consumed here (or group/broadcast) and TTL allows
        val shouldRelay = (!isDirectlyAddressed || env.type == PacketType.GROUP_CHAT) && env.ttl > 1
        if (shouldRelay) {
            val forwarded = env.withRelayedHop()
            val forwardRaw = PacketCodec.encodeEnvelope(forwarded)
            database.enqueueRelayPacket(packetHex, forwardRaw, forwarded.ttl, expiresAt)
            _events.tryEmit(MeshEvent.RelayPacketQueued(packetHex, forwarded.ttl))
            transportSendRaw?.invoke(null, forwardRaw, sourceTransportKey)
        } else if (!consumedLocally && !isDirectlyAddressed && env.ttl > 1) {
            val forwarded = env.withRelayedHop()
            val forwardRaw = PacketCodec.encodeEnvelope(forwarded)
            database.enqueueRelayPacket(packetHex, forwardRaw, forwarded.ttl, expiresAt)
            transportSendRaw?.invoke(null, forwardRaw, sourceTransportKey)
        }
    }

    private fun handleDirectOrAck(
        env: MeshEnvelope,
        senderHex: String,
        expiresAt: Long,
        now: Long,
    ): Boolean {
        val sessionKey = peerSessionKeys[senderHex] ?: return false
        val peer = database.getPeer(senderHex) ?: return false
        if (!PacketCodec.verifyEnvelopeSignature(env, peer.ed25519Pub)) return false

        val plainBytes = try {
            PacketCodec.decryptEnvelopePayload(env, sessionKey)
        } catch (_: Throwable) {
            return false
        }
        val payload = PacketCodec.decodeInnerPayload(plainBytes)
        BluchatCrypto.scrub(plainBytes)
        if (payload == null) return false

        if (env.type == PacketType.ACK || payload.contentType == "ACK_MSG") {
            database.updateMessageAck(payload.messageId, "DELIVERED")
            _events.tryEmit(MeshEvent.AckUpdated(payload.messageId, "DELIVERED"))
            return true
        }

        if (payload.contentType == "GROUP_KEY") {
            val roomId = payload.roomId
            val roomName = payload.bodyText.ifBlank { "Room-${roomId.take(4)}" }
            database.upsertGroupKey(
                GroupKeyRecord(
                    roomId = roomId,
                    roomName = roomName,
                    keyBytes = payload.mediaBytes,
                    createdAt = env.createdAt,
                    expiresAt = expiresAt,
                ),
            )
            database.upsertChat(
                ChatRecord(
                    chatId = "grp:$roomId",
                    peerNodeId = null,
                    isGroup = true,
                    title = roomName,
                    unreadCount = 1,
                    createdAt = env.createdAt,
                    expiresAt = expiresAt,
                ),
            )
            BluchatCrypto.scrub(payload.mediaBytes)
            _events.tryEmit(MeshEvent.GroupJoined(roomId, roomName))
            sendAck(senderHex, payload.messageId)
            return true
        }

        val chatId = "dm:$senderHex"
        database.upsertChat(
            ChatRecord(
                chatId = chatId,
                peerNodeId = senderHex,
                isGroup = false,
                title = payload.senderAlias.ifBlank { peer.displayName },
                unreadCount = 1,
                createdAt = minOf(now, env.createdAt),
                expiresAt = expiresAt,
            ),
        )
        val savedPath = if (payload.mediaBytes.isNotEmpty()) {
            mediaStore.saveEncryptedMedia(payload.messageId, payload.mediaBytes).also {
                BluchatCrypto.scrub(payload.mediaBytes)
            }
        } else {
            null
        }
        database.insertMessage(
            MessageRecord(
                messageId = payload.messageId,
                chatId = chatId,
                senderId = senderHex,
                contentType = payload.contentType,
                body = payload.bodyText.ifBlank { null },
                mediaPath = savedPath,
                mediaDurationMs = payload.mediaDurationMs,
                ackState = "DELIVERED",
                hopCount = env.hopCount,
                createdAt = env.createdAt,
                expiresAt = expiresAt,
            ),
        )
        _events.tryEmit(MeshEvent.MessageReceived(chatId, payload.messageId))
        sendAck(senderHex, payload.messageId)
        return true
    }

    private fun handleGroupPacket(
        env: MeshEnvelope,
        senderHex: String,
        expiresAt: Long,
        now: Long,
    ): Boolean {
        val activeChats = database.getActiveChats(now).filter { it.isGroup }
        for (chat in activeChats) {
            val roomId = chat.chatId.removePrefix("grp:")
            val expectedRecipient = groupRecipientId8(roomId)
            if (!env.recipientId.contentEquals(expectedRecipient) && !env.isBroadcast()) continue

            val groupKey = database.getGroupKey(roomId, now) ?: continue
            val decrypted = try {
                PacketCodec.decryptEnvelopePayload(env, groupKey.keyBytes)
            } catch (_: Throwable) {
                BluchatCrypto.scrub(groupKey.keyBytes)
                continue
            }
            BluchatCrypto.scrub(groupKey.keyBytes)

            // If we know the sender's Ed25519 key, enforce sender signature verification as well
            database.getPeer(senderHex)?.let { knownPeer ->
                if (!PacketCodec.verifyEnvelopeSignature(env, knownPeer.ed25519Pub)) {
                    BluchatCrypto.scrub(decrypted)
                    return false
                }
            }

            val payload = PacketCodec.decodeInnerPayload(decrypted)
            BluchatCrypto.scrub(decrypted)
            if (payload == null) return false

            val savedPath = if (payload.mediaBytes.isNotEmpty()) {
                mediaStore.saveEncryptedMedia(payload.messageId, payload.mediaBytes).also {
                    BluchatCrypto.scrub(payload.mediaBytes)
                }
            } else {
                null
            }
            database.insertMessage(
                MessageRecord(
                    messageId = payload.messageId,
                    chatId = chat.chatId,
                    senderId = senderHex,
                    contentType = payload.contentType,
                    body = payload.bodyText.ifBlank { null },
                    mediaPath = savedPath,
                    mediaDurationMs = payload.mediaDurationMs,
                    ackState = "DELIVERED",
                    hopCount = env.hopCount,
                    createdAt = env.createdAt,
                    expiresAt = minOf(groupKey.expiresAt, expiresAt),
                ),
            )
            _events.tryEmit(MeshEvent.MessageReceived(chat.chatId, payload.messageId))
            return true
        }
        return false
    }

    private fun sendAck(peerNodeIdHex: String, targetMessageId: String) {
        val sessionKey = peerSessionKeys[peerNodeIdHex] ?: return
        val identity = vault.getOrCreateIdentity()
        val now = System.currentTimeMillis()
        val inner = InnerMessagePayload(
            contentType = "ACK_MSG",
            messageId = targetMessageId,
            roomId = "",
            senderAlias = "",
            bodyText = "",
            mediaBytes = ByteArray(0),
            mediaDurationMs = 0,
        )
        val innerBytes = PacketCodec.encodeInnerPayload(inner)
        val ackEnv = PacketCodec.createSignedEnvelope(
            type = PacketType.ACK,
            ttl = PacketCodec.DEFAULT_TTL,
            senderId8 = BluchatCrypto.deriveNodeIdBytes(identity.ed25519Public),
            recipientId8 = PacketCodec.hexToBytes8(peerNodeIdHex),
            senderEd25519Private = identity.ed25519Private,
            sessionOrGroupKey32 = sessionKey,
            plaintextPayload = innerBytes,
            createdAt = now,
        )
        BluchatCrypto.scrub(innerBytes)
        BluchatCrypto.scrub(identity.ed25519Private)
        BluchatCrypto.scrub(identity.x25519Private)

        val ackHex = ackEnv.packetIdHex()
        bloomFilter.add(ackHex)
        database.markPacketSeen(ackHex, now + DatabaseSchema.EPHEMERAL_TTL_MS)
        transportSendRaw?.invoke(peerNodeIdHex, PacketCodec.encodeEnvelope(ackEnv), null)
    }

    fun flushRelayQueueForPeer(peerNodeIdHex: String?, transportKey: String?) {
        val now = System.currentTimeMillis()
        val active = database.getActiveRelayPackets(now)
        for (pkt in active) {
            transportSendRaw?.invoke(peerNodeIdHex, pkt.rawFrame, null)
        }
    }
}
