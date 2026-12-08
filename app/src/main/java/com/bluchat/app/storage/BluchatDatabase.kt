package com.bluchat.app.storage

import android.content.ContentValues
import android.content.Context
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import com.bluchat.app.crypto.BluchatCrypto
import com.bluchat.app.crypto.KeystoreVault
import net.zetetic.database.sqlcipher.SupportOpenHelperFactory

data class PeerRecord(
    val nodeId: String,
    val ed25519Pub: ByteArray,
    val x25519Pub: ByteArray,
    val displayName: String,
    val lastRssi: Int,
    val lastSeen: Long,
)

data class ChatRecord(
    val chatId: String,
    val peerNodeId: String?,
    val isGroup: Boolean,
    val title: String,
    val unreadCount: Int,
    val createdAt: Long,
    val expiresAt: Long,
)

data class MessageRecord(
    val messageId: String,
    val chatId: String,
    val senderId: String,
    val contentType: String, // TEXT, IMAGE, VOICE
    val body: String?,
    val mediaPath: String?,
    val mediaDurationMs: Int,
    val ackState: String, // QUEUED, RELAYED, DELIVERED, VERIFIED
    val hopCount: Int,
    val createdAt: Long,
    val expiresAt: Long,
)

data class GroupKeyRecord(
    val roomId: String,
    val roomName: String,
    val keyBytes: ByteArray,
    val createdAt: Long,
    val expiresAt: Long,
)

data class RelayQueueRecord(
    val packetId: String,
    val rawFrame: ByteArray,
    val ttl: Int,
    val expiresAt: Long,
)

class BluchatDatabase(
    context: Context,
    vault: KeystoreVault,
    private val mediaStore: EncryptedMediaStore,
) {
    private val db: SupportSQLiteDatabase

    init {
        System.loadLibrary("sqlcipher")
        val passphrase = vault.getOrCreateDatabasePassphrase()
        try {
            val factory = SupportOpenHelperFactory(passphrase)
            val config = SupportSQLiteOpenHelper.Configuration.builder(context)
                .name(DatabaseSchema.DB_NAME)
                .callback(object : SupportSQLiteOpenHelper.Callback(DatabaseSchema.DB_VERSION) {
                    override fun onCreate(db: SupportSQLiteDatabase) {
                        DatabaseSchema.CREATE_STATEMENTS.forEach { db.execSQL(it) }
                    }

                    override fun onUpgrade(
                        db: SupportSQLiteDatabase,
                        oldVersion: Int,
                        newVersion: Int,
                    ) {
                        DatabaseSchema.CREATE_STATEMENTS.forEach { db.execSQL(it) }
                    }
                })
                .build()
            db = factory.create(config).writableDatabase
            db.enableWriteAheadLogging()
        } finally {
            BluchatCrypto.scrub(passphrase)
        }
    }

    @Synchronized
    fun upsertPeer(peer: PeerRecord) {
        val cv = ContentValues().apply {
            put("node_id", peer.nodeId)
            put("ed25519_pub", peer.ed25519Pub)
            put("x25519_pub", peer.x25519Pub)
            put("display_name", peer.displayName)
            put("last_rssi", peer.lastRssi)
            put("last_seen", peer.lastSeen)
        }
        db.insert("peers", android.database.sqlite.SQLiteDatabase.CONFLICT_REPLACE, cv)
    }

    @Synchronized
    fun getAllPeers(): List<PeerRecord> {
        val out = mutableListOf<PeerRecord>()
        db.query("SELECT node_id, ed25519_pub, x25519_pub, display_name, last_rssi, last_seen FROM peers ORDER BY last_seen DESC").use { c ->
            while (c.moveToNext()) {
                out.add(
                    PeerRecord(
                        nodeId = c.getString(0),
                        ed25519Pub = c.getBlob(1),
                        x25519Pub = c.getBlob(2),
                        displayName = c.getString(3),
                        lastRssi = c.getInt(4),
                        lastSeen = c.getLong(5),
                    )
                )
            }
        }
        return out
    }

    @Synchronized
    fun getPeer(nodeId: String): PeerRecord? {
        db.query(
            "SELECT node_id, ed25519_pub, x25519_pub, display_name, last_rssi, last_seen FROM peers WHERE node_id = ? LIMIT 1",
            arrayOf(nodeId),
        ).use { c ->
            if (!c.moveToFirst()) return null
            return PeerRecord(
                nodeId = c.getString(0),
                ed25519Pub = c.getBlob(1),
                x25519Pub = c.getBlob(2),
                displayName = c.getString(3),
                lastRssi = c.getInt(4),
                lastSeen = c.getLong(5),
            )
        }
    }

    @Synchronized
    fun upsertChat(chat: ChatRecord) {
        val cv = ContentValues().apply {
            put("chat_id", chat.chatId)
            put("peer_node_id", chat.peerNodeId)
            put("is_group", if (chat.isGroup) 1 else 0)
            put("title", chat.title)
            put("unread_count", chat.unreadCount)
            put("created_at", chat.createdAt)
            put("expires_at", chat.expiresAt)
        }
        db.insert("chats", android.database.sqlite.SQLiteDatabase.CONFLICT_REPLACE, cv)
    }

    @Synchronized
    fun getActiveChats(now: Long = System.currentTimeMillis()): List<ChatRecord> {
        val out = mutableListOf<ChatRecord>()
        db.query(
            "SELECT chat_id, peer_node_id, is_group, title, unread_count, created_at, expires_at FROM chats WHERE expires_at > ? ORDER BY created_at DESC",
            arrayOf(now.toString()),
        ).use { c ->
            while (c.moveToNext()) {
                out.add(
                    ChatRecord(
                        chatId = c.getString(0),
                        peerNodeId = c.getString(1),
                        isGroup = c.getInt(2) == 1,
                        title = c.getString(3),
                        unreadCount = c.getInt(4),
                        createdAt = c.getLong(5),
                        expiresAt = c.getLong(6),
                    )
                )
            }
        }
        return out
    }

    @Synchronized
    fun insertMessage(msg: MessageRecord) {
        val cv = ContentValues().apply {
            put("message_id", msg.messageId)
            put("chat_id", msg.chatId)
            put("sender_id", msg.senderId)
            put("content_type", msg.contentType)
            put("body", msg.body)
            put("media_path", msg.mediaPath)
            put("media_duration_ms", msg.mediaDurationMs)
            put("ack_state", msg.ackState)
            put("hop_count", msg.hopCount)
            put("created_at", msg.createdAt)
            put("expires_at", msg.expiresAt)
        }
        db.insert("messages", android.database.sqlite.SQLiteDatabase.CONFLICT_REPLACE, cv)
    }

    @Synchronized
    fun updateMessageAck(messageId: String, ackState: String) {
        val cv = ContentValues().apply { put("ack_state", ackState) }
        db.update("messages", android.database.sqlite.SQLiteDatabase.CONFLICT_ABORT, cv, "message_id = ?", arrayOf(messageId))
    }

    @Synchronized
    fun getActiveMessages(chatId: String, now: Long = System.currentTimeMillis()): List<MessageRecord> {
        val out = mutableListOf<MessageRecord>()
        db.query(
            "SELECT message_id, chat_id, sender_id, content_type, body, media_path, media_duration_ms, ack_state, hop_count, created_at, expires_at FROM messages WHERE chat_id = ? AND expires_at > ? ORDER BY created_at ASC",
            arrayOf(chatId, now.toString()),
        ).use { c ->
            while (c.moveToNext()) {
                out.add(
                    MessageRecord(
                        messageId = c.getString(0),
                        chatId = c.getString(1),
                        senderId = c.getString(2),
                        contentType = c.getString(3),
                        body = c.getString(4),
                        mediaPath = c.getString(5),
                        mediaDurationMs = c.getInt(6),
                        ackState = c.getString(7),
                        hopCount = c.getInt(8),
                        createdAt = c.getLong(9),
                        expiresAt = c.getLong(10),
                    )
                )
            }
        }
        return out
    }

    @Synchronized
    fun upsertGroupKey(group: GroupKeyRecord) {
        val cv = ContentValues().apply {
            put("room_id", group.roomId)
            put("room_name", group.roomName)
            put("key_bytes", group.keyBytes)
            put("created_at", group.createdAt)
            put("expires_at", group.expiresAt)
        }
        db.insert("group_keys", android.database.sqlite.SQLiteDatabase.CONFLICT_REPLACE, cv)
    }

    @Synchronized
    fun getGroupKey(roomId: String, now: Long = System.currentTimeMillis()): GroupKeyRecord? {
        db.query(
            "SELECT room_id, room_name, key_bytes, created_at, expires_at FROM group_keys WHERE room_id = ? AND expires_at > ? LIMIT 1",
            arrayOf(roomId, now.toString()),
        ).use { c ->
            if (!c.moveToFirst()) return null
            return GroupKeyRecord(c.getString(0), c.getString(1), c.getBlob(2), c.getLong(3), c.getLong(4))
        }
    }

    @Synchronized
    fun hasSeenPacket(packetId: String, now: Long = System.currentTimeMillis()): Boolean {
        db.query(
            "SELECT packet_id FROM seen_packets WHERE packet_id = ? AND expires_at > ? LIMIT 1",
            arrayOf(packetId, now.toString()),
        ).use { c -> return c.moveToFirst() }
    }

    @Synchronized
    fun markPacketSeen(packetId: String, expiresAt: Long) {
        val cv = ContentValues().apply {
            put("packet_id", packetId)
            put("expires_at", expiresAt)
        }
        db.insert("seen_packets", android.database.sqlite.SQLiteDatabase.CONFLICT_IGNORE, cv)
    }

    @Synchronized
    fun enqueueRelayPacket(packetId: String, rawFrame: ByteArray, ttl: Int, expiresAt: Long) {
        val cv = ContentValues().apply {
            put("packet_id", packetId)
            put("raw_frame", rawFrame)
            put("ttl", ttl)
            put("expires_at", expiresAt)
        }
        db.insert("mesh_relay_queue", android.database.sqlite.SQLiteDatabase.CONFLICT_REPLACE, cv)
    }

    @Synchronized
    fun getActiveRelayPackets(now: Long = System.currentTimeMillis()): List<RelayQueueRecord> {
        val out = mutableListOf<RelayQueueRecord>()
        db.query(
            "SELECT packet_id, raw_frame, ttl, expires_at FROM mesh_relay_queue WHERE expires_at > ? AND ttl > 0",
            arrayOf(now.toString()),
        ).use { c ->
            while (c.moveToNext()) {
                out.add(RelayQueueRecord(c.getString(0), c.getBlob(1), c.getInt(2), c.getLong(3)))
            }
        }
        return out
    }

    /**
     * Enforces the strict 30-hour ephemeral lifecycle:
     * 1. Zero-overwrites and deletes expired encrypted media files from disk.
     * 2. Deletes expired messages, chats, group keys, seen packet IDs, and relay packets inside a transaction.
     */
    @Synchronized
    fun purgeExpiredRecords(now: Long = System.currentTimeMillis()): Int {
        val expiredPaths = mutableListOf<String>()
        db.query(
            "SELECT media_path FROM messages WHERE expires_at <= ? AND media_path IS NOT NULL",
            arrayOf(now.toString()),
        ).use { c ->
            while (c.moveToNext()) {
                c.getString(0)?.let { expiredPaths.add(it) }
            }
        }

        expiredPaths.forEach { mediaStore.secureDeleteFile(it) }

        var purgedRows = 0
        db.beginTransaction()
        try {
            val args = arrayOf(now.toString())
            purgedRows += db.delete("messages", "expires_at <= ?", args)
            purgedRows += db.delete("chats", "expires_at <= ?", args)
            purgedRows += db.delete("group_keys", "expires_at <= ?", args)
            purgedRows += db.delete("seen_packets", "expires_at <= ?", args)
            purgedRows += db.delete("mesh_relay_queue", "expires_at <= ?", args)
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return purgedRows
    }
}
