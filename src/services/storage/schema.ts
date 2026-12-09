export const BLUCHART_DB_NAME = 'bluchart.db';

export const SQLITE_WAL_PRAGMA = 'PRAGMA journal_mode = WAL;';

export const SCHEMA_STATEMENTS: readonly string[] = [
  SQLITE_WAL_PRAGMA,
  `CREATE TABLE IF NOT EXISTS peers (
    node_id TEXT PRIMARY KEY,
    public_key TEXT NOT NULL,
    display_name TEXT NOT NULL,
    avatar_id TEXT,
    status_text TEXT,
    last_rssi INTEGER,
    hop_count INTEGER DEFAULT 1,
    is_verified INTEGER DEFAULT 0,
    last_seen INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS chats (
    chat_id TEXT PRIMARY KEY,
    peer_node_id TEXT,
    is_group INTEGER DEFAULT 0,
    title TEXT,
    unread_count INTEGER DEFAULT 0,
    updated_at INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS messages (
    message_id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    content_type TEXT NOT NULL,
    body TEXT,
    media_uri TEXT,
    media_size INTEGER,
    hop_count INTEGER DEFAULT 1,
    status TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS file_transfers (
    transfer_id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    total_size INTEGER NOT NULL,
    chunk_size INTEGER NOT NULL,
    total_chunks INTEGER NOT NULL,
    received_mask TEXT NOT NULL,
    crc32 TEXT NOT NULL,
    state TEXT NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS seen_packets (
    packet_id TEXT PRIMARY KEY,
    packet_type TEXT NOT NULL,
    received_at INTEGER NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS mesh_relay_queue (
    packet_id TEXT PRIMARY KEY,
    raw_packet TEXT NOT NULL,
    ttl INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS idx_messages_chat_ts ON messages (chat_id, timestamp DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_messages_status ON messages (status);`,
  `CREATE INDEX IF NOT EXISTS idx_chats_updated ON chats (updated_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_seen_packets_received ON seen_packets (received_at);`,
  `CREATE INDEX IF NOT EXISTS idx_relay_queue_expires ON mesh_relay_queue (expires_at);`,
  `CREATE INDEX IF NOT EXISTS idx_transfers_message ON file_transfers (message_id);`,
];
