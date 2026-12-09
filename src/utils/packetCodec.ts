import { Buffer } from 'buffer';
import type { BleManufacturerBeacon, MeshPacket, PacketType } from '@/types/packet.types';

export const BLUCHART_PROTOCOL_VERSION = 1;
export const BLUCHART_SERVICE_UUID = '0000BC01-0000-1000-8000-00805F9B34FB';
export const BLUCHART_RX_CHAR_UUID = '0000BC02-0000-1000-8000-00805F9B34FB';
export const BLUCHART_TX_CHAR_UUID = '0000BC03-0000-1000-8000-00805F9B34FB';
export const BLUCHART_ACK_CHAR_UUID = '0000BC04-0000-1000-8000-00805F9B34FB';
export const BLUCHART_RFCOMM_UUID = '00001101-0000-1000-8000-00805F9B34FB';
export const BROADCAST_ALL = 'BROADCAST_ALL';

const VALID_PACKET_TYPES: ReadonlySet<PacketType> = new Set([
  'CHAT',
  'KEY_EXCHANGE',
  'ACK',
  'SOS',
  'FILE_META',
  'FILE_CHUNK',
]);

/**
 * Generates an RFC 4122 UUIDv4 using WebCrypto/RN random values.
 */
export const generateUuidV4 = (): string => {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/**
 * Encodes the 16-byte compact BLE manufacturer payload:
 * protocolVersion (1B) | nodeIdHash (6B) | flags (1B) | displayNamePrefix (8B).
 */
export const encodeBleBeaconPayload = (beacon: BleManufacturerBeacon): Uint8Array => {
  const payload = new Uint8Array(16);
  payload[0] = beacon.protocolVersion & 0xff;

  const cleanHex = beacon.nodeIdHash.replace(/[^a-fA-F0-9]/g, '').padEnd(12, '0').slice(0, 12);
  const idBytes = Buffer.from(cleanHex, 'hex');
  payload.set(idBytes.subarray(0, 6), 1);

  let flagsByte = 0;
  if (beacon.flags.online) flagsByte |= 0x01;
  if (beacon.flags.sos) flagsByte |= 0x02;
  if (beacon.flags.meshEnabled) flagsByte |= 0x04;
  payload[7] = flagsByte;

  const nameBytes = Buffer.from(beacon.displayNamePrefix, 'utf8').subarray(0, 8);
  payload.set(nameBytes, 8);

  return payload;
};

/**
 * Decodes the 16-byte BLE manufacturer payload back into structured beacon metadata.
 */
export const decodeBleBeaconPayload = (bytes: Uint8Array): BleManufacturerBeacon => {
  if (bytes.length < 16) {
    throw new Error(`Invalid BLE beacon length: expected >= 16, received ${bytes.length}`);
  }

  const protocolVersion = bytes[0];
  const nodeIdHash = Buffer.from(bytes.subarray(1, 7)).toString('hex').toUpperCase();
  const flagsByte = bytes[7];
  const displayNamePrefix = Buffer.from(bytes.subarray(8, 16))
    .toString('utf8')
    .replace(/\0+$/g, '')
    .trim();

  return {
    protocolVersion,
    nodeIdHash,
    flags: {
      online: (flagsByte & 0x01) !== 0,
      sos: (flagsByte & 0x02) !== 0,
      meshEnabled: (flagsByte & 0x04) !== 0,
    },
    displayNamePrefix: displayNamePrefix || `Node-${nodeIdHash.slice(0, 4)}`,
  };
};

/**
 * Encodes a MeshPacket into a compact UTF-8 wire buffer suitable for BLE GATT / RFCOMM framing.
 */
export const encodeMeshPacket = (packet: MeshPacket): Uint8Array => {
  const compact = {
    id: packet.packetId,
    t: packet.type,
    s: packet.senderId,
    r: packet.recipientId,
    ttl: packet.ttl,
    h: packet.hopCount,
    ts: packet.timestamp,
    iv: packet.iv,
    ct: packet.ciphertext,
    tag: packet.authTag,
  };
  return Uint8Array.from(Buffer.from(JSON.stringify(compact), 'utf8'));
};

/**
 * Decodes and validates a wire buffer or JSON string into a strict MeshPacket.
 */
export const decodeMeshPacket = (raw: Uint8Array | string): MeshPacket => {
  const jsonText = typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8');
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;

  // Support both compact wire keys and canonical keys
  const packetId = (parsed.id ?? parsed.packetId) as string;
  const type = (parsed.t ?? parsed.type) as PacketType;
  const senderId = (parsed.s ?? parsed.senderId) as string;
  const recipientId = (parsed.r ?? parsed.recipientId) as string;
  const ttl = (parsed.ttl) as number;
  const hopCount = (parsed.h ?? parsed.hopCount) as number;
  const timestamp = (parsed.ts ?? parsed.timestamp) as number;
  const iv = (parsed.iv) as string;
  const ciphertext = (parsed.ct ?? parsed.ciphertext) as string;
  const authTag = (parsed.tag ?? parsed.authTag) as string;

  if (
    typeof packetId !== 'string' ||
    !VALID_PACKET_TYPES.has(type) ||
    typeof senderId !== 'string' ||
    typeof recipientId !== 'string' ||
    typeof ttl !== 'number' ||
    typeof hopCount !== 'number' ||
    typeof timestamp !== 'number' ||
    typeof iv !== 'string' ||
    typeof ciphertext !== 'string' ||
    typeof authTag !== 'string'
  ) {
    throw new Error('Malformed MeshPacket envelope');
  }

  return {
    packetId,
    type,
    senderId,
    recipientId,
    ttl,
    hopCount,
    timestamp,
    iv,
    ciphertext,
    authTag,
  };
};
