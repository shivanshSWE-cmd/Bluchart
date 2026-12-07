import { Buffer } from 'buffer';
import type { LocalIdentity } from '@/types/peer.types';
import { Logger } from '@/utils/logger';
import {
  generateX25519Keypair,
  hkdfSha256,
  sha256Hex,
} from './cryptoPrimitives';

const PRIVATE_KEY_STORE_KEY = 'bluchart_x25519_private_hex_v1';
const IDENTITY_META_STORE_KEY = 'bluchart_identity_meta_v1';

interface SecureStoreApi {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY?: number;
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string, opts?: Record<string, unknown>) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

const getSecureStore = (): SecureStoreApi | null => {
  if (typeof process !== 'undefined' && process.env?.JEST_WORKER_ID) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as SecureStoreApi;
  } catch {
    return null;
  }
};

interface StoredKeyRecord {
  privateKeyHex: string;
  publicKeyHex: string;
  nodeId: string;
  createdAt: number;
}

const memoryFallbackStore = new Map<string, string>();

const secureGet = async (key: string): Promise<string | null> => {
  try {
    const ss = getSecureStore();
    if (!ss) return memoryFallbackStore.get(key) ?? null;
    return await ss.getItemAsync(key);
  } catch {
    return memoryFallbackStore.get(key) ?? null;
  }
};

const secureSet = async (key: string, value: string): Promise<void> => {
  memoryFallbackStore.set(key, value);
  try {
    const ss = getSecureStore();
    if (!ss) return;
    await ss.setItemAsync(key, value, {
      keychainAccessible: ss.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } catch (err) {
    Logger.warn('KeychainIdentityService', 'SecureStore unavailable, persisted in memory fallback', err);
  }
};

const secureDelete = async (key: string): Promise<void> => {
  memoryFallbackStore.delete(key);
  try {
    const ss = getSecureStore();
    if (!ss) return;
    await ss.deleteItemAsync(key);
  } catch {
    // Ignore on non-native environments
  }
};

/**
 * Derives the canonical 16-character uppercase hex nodeId from an X25519 public key.
 */
export const deriveNodeIdFromPublicKey = (publicKey: Uint8Array): string => {
  return sha256Hex(publicKey).slice(0, 16);
};

export const KeychainIdentityService = {
  /**
   * Loads existing X25519 identity from Android Keystore / SecureStore or generates a new one.
   */
  async getOrCreateKeypair(): Promise<StoredKeyRecord> {
    const existingRaw = await secureGet(PRIVATE_KEY_STORE_KEY);
    if (existingRaw) {
      const parsed = JSON.parse(existingRaw) as StoredKeyRecord;
      if (parsed.privateKeyHex && parsed.publicKeyHex && parsed.nodeId) {
        return parsed;
      }
    }

    const { privateKey, publicKey } = generateX25519Keypair();
    const record: StoredKeyRecord = {
      privateKeyHex: Buffer.from(privateKey).toString('hex').toUpperCase(),
      publicKeyHex: Buffer.from(publicKey).toString('hex').toUpperCase(),
      nodeId: deriveNodeIdFromPublicKey(publicKey),
      createdAt: Date.now(),
    };

    await secureSet(PRIVATE_KEY_STORE_KEY, JSON.stringify(record));
    Logger.info('KeychainIdentityService', `Generated X25519 identity nodeId=${record.nodeId}`);
    return record;
  },

  async getPrivateKeyBytes(): Promise<Uint8Array> {
    const record = await this.getOrCreateKeypair();
    return Uint8Array.from(Buffer.from(record.privateKeyHex, 'hex'));
  },

  async getPublicKeyBytes(): Promise<Uint8Array> {
    const record = await this.getOrCreateKeypair();
    return Uint8Array.from(Buffer.from(record.publicKeyHex, 'hex'));
  },

  async getIdentityProfile(): Promise<LocalIdentity | null> {
    const metaRaw = await secureGet(IDENTITY_META_STORE_KEY);
    if (!metaRaw) {
      return null;
    }
    return JSON.parse(metaRaw) as LocalIdentity;
  },

  async saveIdentityProfile(params: {
    displayName: string;
    avatarId: string;
    statusText: string;
  }): Promise<LocalIdentity> {
    const keys = await this.getOrCreateKeypair();
    const profile: LocalIdentity = {
      nodeId: keys.nodeId,
      publicKeyHex: keys.publicKeyHex,
      displayName: params.displayName.trim(),
      avatarId: params.avatarId,
      statusText: params.statusText.trim() || 'Online via Bluetooth Mesh',
      createdAt: keys.createdAt,
    };
    await secureSet(IDENTITY_META_STORE_KEY, JSON.stringify(profile));
    return profile;
  },

  /**
   * Derives a 32-byte symmetric AES-256-GCM group key from a proximity room name & optional passphrase.
   */
  deriveGroupRoomKey(roomName: string, passphrase = ''): Uint8Array {
    const ikm = Uint8Array.from(Buffer.from(`${roomName.toLowerCase()}::${passphrase}`, 'utf8'));
    const salt = Uint8Array.from(Buffer.from('BLUCHART_GROUP_ROOM_V1', 'utf8'));
    const info = Uint8Array.from(Buffer.from('bluchart-group-aes256gcm', 'utf8'));
    return hkdfSha256(ikm, salt, info, 32);
  },

  async resetIdentity(): Promise<void> {
    await secureDelete(PRIVATE_KEY_STORE_KEY);
    await secureDelete(IDENTITY_META_STORE_KEY);
  },
};
