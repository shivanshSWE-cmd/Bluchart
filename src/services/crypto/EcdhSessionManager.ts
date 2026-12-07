import { Buffer } from 'buffer';
import type { SafetyVerification } from '@/types/peer.types';
import {
  deriveX25519SharedSecret,
  hkdfSha256,
  sha256Bytes,
  sha256Hex,
} from './cryptoPrimitives';
import { KeychainIdentityService } from './KeychainIdentityService';

const HKDF_SALT = Uint8Array.from(Buffer.from('BLUCHART_V1_SALT', 'utf8'));
const HKDF_INFO = Uint8Array.from(Buffer.from('bluchart-e2ee-session', 'utf8'));

const SAFETY_EMOJIS = [
  '🛡️', '📡', '🔋', '🧭', '⚡', '🛰️', '🔐', '🌊',
  '🔥', '❄️', '⛰️', '🌲', '🦊', '🦉', '🐺', '🦅',
  '⚓', '🚀', '💎', '🔑', '🧩', '🎯', '🔔', '🔦',
  '🛸', '⚙️', '🧬', '🔭', '🏔️', '🌌', '🌈', '☀️',
] as const;

const sessionKeyCache = new Map<string, Uint8Array>();

export const EcdhSessionManager = {
  /**
   * Derives a 32-byte AES-256-GCM session key from local private key and peer X25519 public key via HKDF-SHA256.
   */
  deriveSessionKeyFromKeys(
    localPrivateKey: Uint8Array,
    peerPublicKey: Uint8Array
  ): Uint8Array {
    const sharedSecret = deriveX25519SharedSecret(localPrivateKey, peerPublicKey);
    return hkdfSha256(sharedSecret, HKDF_SALT, HKDF_INFO, 32);
  },

  /**
   * Retrieves or derives and caches the 32-byte symmetric session key for a peer node.
   */
  async getSessionKey(peerNodeId: string, peerPublicKeyHex: string): Promise<Uint8Array> {
    const cacheKey = `${peerNodeId}:${peerPublicKeyHex.toUpperCase()}`;
    const cached = sessionKeyCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const localPrivateKey = await KeychainIdentityService.getPrivateKeyBytes();
    const peerPublicKey = Uint8Array.from(Buffer.from(peerPublicKeyHex, 'hex'));
    const derived = this.deriveSessionKeyFromKeys(localPrivateKey, peerPublicKey);
    sessionKeyCache.set(cacheKey, derived);
    return derived;
  },

  /**
   * Computes deterministic 6-digit numeric Safety Code + 4-emoji fingerprint from SHA-256(sort([localPubKey, peerPubKey])).
   */
  computeSafetyVerification(
    localPublicKeyHex: string,
    peerPublicKeyHex: string
  ): SafetyVerification {
    const sorted = [localPublicKeyHex.toUpperCase(), peerPublicKeyHex.toUpperCase()].sort();
    const material = Uint8Array.from(Buffer.from(sorted.join(':'), 'utf8'));
    const digest = sha256Bytes(material);
    const fingerprintHex = sha256Hex(material);

    // 32-bit big-endian integer mapped to 6 digits (000000 - 999999)
    const numericRaw =
      ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
    const numericCode = String(numericRaw % 1000000).padStart(6, '0');

    const emojis: [string, string, string, string] = [
      SAFETY_EMOJIS[digest[4] % SAFETY_EMOJIS.length],
      SAFETY_EMOJIS[digest[5] % SAFETY_EMOJIS.length],
      SAFETY_EMOJIS[digest[6] % SAFETY_EMOJIS.length],
      SAFETY_EMOJIS[digest[7] % SAFETY_EMOJIS.length],
    ];

    return {
      numericCode,
      emojis,
      fingerprintHex: fingerprintHex.slice(0, 24),
    };
  },

  clearCache(): void {
    sessionKeyCache.clear();
  },
};
