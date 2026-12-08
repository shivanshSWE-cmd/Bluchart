package com.bluchat.app.storage

object DatabaseSchema {
    const val DB_NAME = "bluchat_encrypted.db"
    const val DB_VERSION = 1

    /** Strict 30-hour ephemeral lifecycle in milliseconds (30 * 60 * 60 * 1000). */
    const val EPHEMERAL_TTL_MS = 30L * 60L * 60L * 1000L

    val CREATE_STATEMENTS = listOf(
        """
        CREATE TABLE IF NOT EXISTS peers (
            node_id TEXT PRIMARY KEY,
            ed25519_pub BLOB NOT NULL,
            x25519_pub BLOB NOT NULL,
            display_name TEXT NOT NULL,
            last_rssi INTEGER NOT NULL,
            last_seen INTEGER NOT NULL
        );
        """.trimIndent(),
        """
        CREATE TABLE IF NOT EXISTS chats (
            chat_id TEXT PRIMARY KEY,
            peer_node_id TEXT,
            is_group INTEGER NOT NULL DEFAULT 0,
            title TEXT NOT NULL,
            unread_count INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
        );
        """.trimIndent(),
        """
        CREATE TABLE IF NOT EXISTS group_keys (
            room_id TEXT PRIMARY KEY,
            room_name TEXT NOT NULL,
            key_bytes BLOB NOT NULL,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
        );
        """.trimIndent(),
        """
        CREATE TABLE IF NOT EXISTS messages (
            message_id TEXT PRIMARY KEY,
            chat_id TEXT NOT NULL,
            sender_id TEXT NOT NULL,
            content_type TEXT NOT NULL,
            body TEXT,
            media_path TEXT,
            media_duration_ms INTEGER NOT NULL DEFAULT 0,
            ack_state TEXT NOT NULL,
            hop_count INTEGER NOT NULL DEFAULT 1,
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
        );
        """.trimIndent(),
        """
        CREATE TABLE IF NOT EXISTS seen_packets (
            packet_id TEXT PRIMARY KEY,
            expires_at INTEGER NOT NULL
        );
        """.trimIndent(),
        """
        CREATE TABLE IF NOT EXISTS mesh_relay_queue (
            packet_id TEXT PRIMARY KEY,
            raw_frame BLOB NOT NULL,
            ttl INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
        );
        """.trimIndent(),
        "CREATE INDEX IF NOT EXISTS idx_messages_chat_exp ON messages (chat_id, created_at ASC);",
        "CREATE INDEX IF NOT EXISTS idx_messages_expires ON messages (expires_at);",
        "CREATE INDEX IF NOT EXISTS idx_chats_expires ON chats (expires_at);",
        "CREATE INDEX IF NOT EXISTS idx_seen_expires ON seen_packets (expires_at);",
        "CREATE INDEX IF NOT EXISTS idx_relay_expires ON mesh_relay_queue (expires_at);",
    )
}
