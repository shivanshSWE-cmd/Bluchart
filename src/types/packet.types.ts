export type PacketType =
  | 'CHAT'
  | 'KEY_EXCHANGE'
  | 'ACK'
  | 'SOS'
  | 'FILE_META'
  | 'FILE_CHUNK';

export interface MeshPacket {
  packetId: string; // UUIDv4
  type: PacketType;
  senderId: string; // 16-char hex public key fingerprint
  recipientId: string; // Target fingerprint or 'BROADCAST_ALL'
  ttl: number; // Default: 3, decremented on every hop
  hopCount: number; // Incremented on every hop
  timestamp: number; // Unix epoch ms
  iv: string; // 12-byte base64 nonce
  ciphertext: string; // AES-256-GCM encrypted payload (base64)
  authTag: string; // 16-byte GCM tag (base64)
}

export interface BleBeaconFlags {
  online: boolean;
  sos: boolean;
  meshEnabled: boolean;
}

export interface BleManufacturerBeacon {
  protocolVersion: number; // 1 byte
  nodeIdHash: string; // 6 bytes -> 12 uppercase hex chars
  flags: BleBeaconFlags; // 1 byte bitmask
  displayNamePrefix: string; // 8 bytes UTF-8
}

export interface ChatPayload {
  messageId: string;
  chatId: string;
  contentType: 'TEXT' | 'VOICE' | 'IMAGE' | 'FILE' | 'GROUP_TEXT';
  text?: string;
  groupRoom?: string;
  voiceDurationMs?: number;
  voiceCodec?: 'AAC' | 'OPUS';
  voiceWaveform?: number[];
  compressedAudioBase64?: string;
  sentAt: number;
}

export interface KeyExchangePayload {
  nodeId: string;
  publicKeyHex: string;
  displayName: string;
  avatarId: string;
  statusText: string;
}

export interface AckPayload {
  targetPacketId: string;
  messageId: string;
  stage: 'DELIVERED' | 'VERIFIED';
  receivedAt: number;
}

export interface SosPayload {
  sosId: string;
  senderId: string;
  senderName: string;
  message: string;
  batteryPercent: number;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  timestamp: number;
}

export interface FileMetaPayload {
  transferId: string;
  messageId: string;
  chatId: string;
  fileName: string;
  mimeType: string;
  totalSize: number;
  compressedSize: number;
  chunkSize: number;
  totalChunks: number;
  crc32: string;
}

export interface FileChunkPayload {
  transferId: string;
  chunkIndex: number;
  totalChunks: number;
  crc32: string;
  dataBase64: string;
}
