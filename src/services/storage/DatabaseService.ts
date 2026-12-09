import type {
  ChatRow,
  FileTransferRow,
  FileTransferState,
  MeshRelayQueueRow,
  MessageRow,
  MessageStatus,
  PeerRow,
  SeenPacketRow,
} from '@/types/db.types';
import { Logger } from '@/utils/logger';
import { BLUCHART_DB_NAME, SCHEMA_STATEMENTS } from './schema';

interface SqliteExecutor {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params?: (string | number | null)[]): Promise<void>;
  getFirstAsync<T>(source: string, params?: (string | number | null)[]): Promise<T | null>;
  getAllAsync<T>(source: string, params?: (string | number | null)[]): Promise<T[]>;
}

/**
 * In-memory relational store mirror used when native SQLite isn't mounted (e.g., Jest unit tests or fallback).
 */
export class InMemoryStorageAdapter {
  peers = new Map<string, PeerRow>();
  chats = new Map<string, ChatRow>();
  messages = new Map<string, MessageRow>();
  fileTransfers = new Map<string, FileTransferRow>();
  seenPackets = new Map<string, SeenPacketRow>();
  meshRelayQueue = new Map<string, MeshRelayQueueRow>();

  clear(): void {
    this.peers.clear();
    this.chats.clear();
    this.messages.clear();
    this.fileTransfers.clear();
    this.seenPackets.clear();
    this.meshRelayQueue.clear();
  }
}

class DatabaseServiceImpl {
  private db: SqliteExecutor | null = null;
  private memory = new InMemoryStorageAdapter();
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      if (typeof process !== 'undefined' && process.env?.JEST_WORKER_ID) {
        this.db = null;
        this.initialized = true;
        return;
      }
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const sqlite = require('expo-sqlite') as {
          openDatabaseAsync?: (name: string) => Promise<SqliteExecutor>;
        };
        if (typeof sqlite.openDatabaseAsync === 'function') {
          const nativeDb = await sqlite.openDatabaseAsync(BLUCHART_DB_NAME);
          for (const stmt of SCHEMA_STATEMENTS) {
            await nativeDb.execAsync(stmt);
          }
          this.db = nativeDb;
          Logger.info('DatabaseService', 'Initialized expo-sqlite with WAL journal mode');
        }
      } catch (err) {
        Logger.warn('DatabaseService', 'Using in-memory SQLite mirror adapter', err);
        this.db = null;
      } finally {
        this.initialized = true;
      }
    })();

    return this.initPromise;
  }

  private async ensureInit(): Promise<void> {
    if (!this.initialized) {
      await this.initialize();
    }
  }

  private async safeRun(sql: string, params: (string | number | null)[] = []): Promise<void> {
    if (!this.db) return;
    try {
      await this.db.runAsync(sql, params);
    } catch (err) {
      Logger.warn('DatabaseService', 'SQLite runAsync failed; keeping in-memory state', err);
    }
  }

  private async safeGetAll<T>(
    sql: string,
    params: (string | number | null)[],
    fallback: () => T[]
  ): Promise<T[]> {
    if (!this.db) return fallback();
    try {
      return await this.db.getAllAsync<T>(sql, params);
    } catch (err) {
      Logger.warn('DatabaseService', 'SQLite getAllAsync failed; using in-memory fallback', err);
      return fallback();
    }
  }

  private async safeGetFirst<T>(
    sql: string,
    params: (string | number | null)[],
    fallback: () => T | null
  ): Promise<T | null> {
    if (!this.db) return fallback();
    try {
      return await this.db.getFirstAsync<T>(sql, params);
    } catch (err) {
      Logger.warn('DatabaseService', 'SQLite getFirstAsync failed; using in-memory fallback', err);
      return fallback();
    }
  }

  async upsertPeer(peer: PeerRow): Promise<void> {
    await this.ensureInit();
    this.memory.peers.set(peer.node_id, { ...peer });
    await this.safeRun(
      `INSERT INTO peers (node_id, public_key, display_name, avatar_id, status_text, last_rssi, hop_count, is_verified, last_seen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(node_id) DO UPDATE SET
         public_key = excluded.public_key,
         display_name = excluded.display_name,
         avatar_id = COALESCE(excluded.avatar_id, peers.avatar_id),
         status_text = COALESCE(excluded.status_text, peers.status_text),
         last_rssi = excluded.last_rssi,
         hop_count = excluded.hop_count,
         is_verified = MAX(peers.is_verified, excluded.is_verified),
         last_seen = excluded.last_seen;`,
      [
        peer.node_id,
        peer.public_key,
        peer.display_name,
        peer.avatar_id,
        peer.status_text,
        peer.last_rssi,
        peer.hop_count,
        peer.is_verified,
        peer.last_seen,
      ]
    );
  }

  async setPeerVerified(nodeId: string, verified: boolean): Promise<void> {
    await this.ensureInit();
    const existing = this.memory.peers.get(nodeId);
    if (existing) {
      existing.is_verified = verified ? 1 : 0;
    }
    await this.safeRun(`UPDATE peers SET is_verified = ? WHERE node_id = ?;`, [
      verified ? 1 : 0,
      nodeId,
    ]);
  }

  async getAllPeers(): Promise<PeerRow[]> {
    await this.ensureInit();
    return this.safeGetAll<PeerRow>(`SELECT * FROM peers ORDER BY last_seen DESC;`, [], () =>
      Array.from(this.memory.peers.values()).sort((a, b) => b.last_seen - a.last_seen)
    );
  }

  async upsertChat(chat: ChatRow): Promise<void> {
    await this.ensureInit();
    this.memory.chats.set(chat.chat_id, { ...chat });
    await this.safeRun(
      `INSERT INTO chats (chat_id, peer_node_id, is_group, title, unread_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(chat_id) DO UPDATE SET
         peer_node_id = COALESCE(excluded.peer_node_id, chats.peer_node_id),
         title = COALESCE(excluded.title, chats.title),
         unread_count = excluded.unread_count,
         updated_at = excluded.updated_at;`,
      [
        chat.chat_id,
        chat.peer_node_id,
        chat.is_group,
        chat.title,
        chat.unread_count,
        chat.updated_at,
      ]
    );
  }

  async getAllChats(): Promise<ChatRow[]> {
    await this.ensureInit();
    return this.safeGetAll<ChatRow>(`SELECT * FROM chats ORDER BY updated_at DESC;`, [], () =>
      Array.from(this.memory.chats.values()).sort((a, b) => b.updated_at - a.updated_at)
    );
  }

  async resetUnreadCount(chatId: string): Promise<void> {
    await this.ensureInit();
    const c = this.memory.chats.get(chatId);
    if (c) c.unread_count = 0;
    await this.safeRun(`UPDATE chats SET unread_count = 0 WHERE chat_id = ?;`, [chatId]);
  }

  async insertMessage(msg: MessageRow): Promise<void> {
    await this.ensureInit();
    this.memory.messages.set(msg.message_id, { ...msg });
    await this.safeRun(
      `INSERT OR REPLACE INTO messages (message_id, chat_id, sender_id, content_type, body, media_uri, media_size, hop_count, status, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        msg.message_id,
        msg.chat_id,
        msg.sender_id,
        msg.content_type,
        msg.body,
        msg.media_uri,
        msg.media_size,
        msg.hop_count,
        msg.status,
        msg.timestamp,
      ]
    );
  }

  async updateMessageStatus(messageId: string, status: MessageStatus): Promise<void> {
    await this.ensureInit();
    const existing = this.memory.messages.get(messageId);
    if (existing) {
      existing.status = status;
    }
    await this.safeRun(`UPDATE messages SET status = ? WHERE message_id = ?;`, [
      status,
      messageId,
    ]);
  }

  async getMessagesForChat(chatId: string): Promise<MessageRow[]> {
    await this.ensureInit();
    return this.safeGetAll<MessageRow>(
      `SELECT * FROM messages WHERE chat_id = ? ORDER BY timestamp ASC;`,
      [chatId],
      () =>
        Array.from(this.memory.messages.values())
          .filter((m) => m.chat_id === chatId)
          .sort((a, b) => a.timestamp - b.timestamp)
    );
  }

  async getQueuedMessages(): Promise<MessageRow[]> {
    await this.ensureInit();
    return this.safeGetAll<MessageRow>(
      `SELECT * FROM messages WHERE status = 'Queued' ORDER BY timestamp ASC;`,
      [],
      () =>
        Array.from(this.memory.messages.values())
          .filter((m) => m.status === 'Queued')
          .sort((a, b) => a.timestamp - b.timestamp)
    );
  }

  async upsertFileTransfer(row: FileTransferRow): Promise<void> {
    await this.ensureInit();
    this.memory.fileTransfers.set(row.transfer_id, { ...row });
    await this.safeRun(
      `INSERT INTO file_transfers (transfer_id, message_id, file_name, mime_type, total_size, chunk_size, total_chunks, received_mask, crc32, state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(transfer_id) DO UPDATE SET
         received_mask = excluded.received_mask,
         state = excluded.state;`,
      [
        row.transfer_id,
        row.message_id,
        row.file_name,
        row.mime_type,
        row.total_size,
        row.chunk_size,
        row.total_chunks,
        row.received_mask,
        row.crc32,
        row.state,
      ]
    );
  }

  async getFileTransfer(transferId: string): Promise<FileTransferRow | null> {
    await this.ensureInit();
    return this.safeGetFirst<FileTransferRow>(
      `SELECT * FROM file_transfers WHERE transfer_id = ?;`,
      [transferId],
      () => this.memory.fileTransfers.get(transferId) ?? null
    );
  }

  async updateFileTransferProgress(
    transferId: string,
    receivedMask: string,
    state: FileTransferState
  ): Promise<void> {
    await this.ensureInit();
    const existing = this.memory.fileTransfers.get(transferId);
    if (existing) {
      existing.received_mask = receivedMask;
      existing.state = state;
    }
    await this.safeRun(
      `UPDATE file_transfers SET received_mask = ?, state = ? WHERE transfer_id = ?;`,
      [receivedMask, state, transferId]
    );
  }

  async hasSeenPacket(packetId: string): Promise<boolean> {
    await this.ensureInit();
    const row = await this.safeGetFirst<{ packet_id: string }>(
      `SELECT packet_id FROM seen_packets WHERE packet_id = ? LIMIT 1;`,
      [packetId],
      () => (this.memory.seenPackets.has(packetId) ? { packet_id: packetId } : null)
    );
    return row !== null;
  }

  async markPacketSeen(row: SeenPacketRow): Promise<void> {
    await this.ensureInit();
    this.memory.seenPackets.set(row.packet_id, { ...row });
    await this.safeRun(
      `INSERT OR IGNORE INTO seen_packets (packet_id, packet_type, received_at) VALUES (?, ?, ?);`,
      [row.packet_id, row.packet_type, row.received_at]
    );
  }

  async enqueueRelayPacket(row: MeshRelayQueueRow): Promise<void> {
    await this.ensureInit();
    this.memory.meshRelayQueue.set(row.packet_id, { ...row });
    await this.safeRun(
      `INSERT OR REPLACE INTO mesh_relay_queue (packet_id, raw_packet, ttl, expires_at) VALUES (?, ?, ?, ?);`,
      [row.packet_id, row.raw_packet, row.ttl, row.expires_at]
    );
  }

  async getActiveRelayPackets(now = Date.now()): Promise<MeshRelayQueueRow[]> {
    await this.ensureInit();
    return this.safeGetAll<MeshRelayQueueRow>(
      `SELECT * FROM mesh_relay_queue WHERE expires_at > ? ORDER BY expires_at ASC;`,
      [now],
      () => Array.from(this.memory.meshRelayQueue.values()).filter((p) => p.expires_at > now)
    );
  }

  async removeRelayPacket(packetId: string): Promise<void> {
    await this.ensureInit();
    this.memory.meshRelayQueue.delete(packetId);
    await this.safeRun(`DELETE FROM mesh_relay_queue WHERE packet_id = ?;`, [packetId]);
  }

  async purgeExpiredPackets(now = Date.now()): Promise<number> {
    await this.ensureInit();
    let purged = 0;
    for (const [id, row] of this.memory.meshRelayQueue.entries()) {
      if (row.expires_at <= now) {
        this.memory.meshRelayQueue.delete(id);
        purged += 1;
      }
    }
    const cutoff = now - 24 * 60 * 60 * 1000;
    for (const [id, row] of this.memory.seenPackets.entries()) {
      if (row.received_at <= cutoff) {
        this.memory.seenPackets.delete(id);
      }
    }
    await this.safeRun(`DELETE FROM mesh_relay_queue WHERE expires_at <= ?;`, [now]);
    await this.safeRun(`DELETE FROM seen_packets WHERE received_at <= ?;`, [cutoff]);
    return purged;
  }

  async wipeDatabase(): Promise<void> {
    await this.ensureInit();
    this.memory.clear();
    if (!this.db) return;
    try {
      await this.db.execAsync(`
        DELETE FROM peers;
        DELETE FROM chats;
        DELETE FROM messages;
        DELETE FROM file_transfers;
        DELETE FROM seen_packets;
        DELETE FROM mesh_relay_queue;
      `);
    } catch (err) {
      Logger.warn('DatabaseService', 'SQLite wipeDatabase failed', err);
    }
  }
}

export const DatabaseService = new DatabaseServiceImpl();
