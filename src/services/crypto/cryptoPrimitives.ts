import { Buffer } from 'buffer';
import { x25519 } from '@noble/curves/ed25519.js';
import { gcm } from '@noble/ciphers/aes.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hkdf } from '@noble/hashes/hkdf.js';

if (typeof (globalThis as { Buffer?: typeof Buffer }).Buffer === 'undefined') {
  (globalThis as { Buffer?: typeof Buffer }).Buffer = Buffer;
}

/**
 * Generates cryptographically secure random bytes via react-native-get-random-values / WebCrypto CSPRNG.
 */
export const getRandomBytes = (length: number): Uint8Array => {
  const buf = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  throw new Error('Secure CSPRNG unavailable: react-native-get-random-values must be initialized');
};

/**
 * Generates an X25519 keypair (32-byte private key, 32-byte public key).
 */
export const generateX25519Keypair = (): { privateKey: Uint8Array; publicKey: Uint8Array } => {
  const privateKey = getRandomBytes(32);
  const publicKey = x25519.getPublicKey(privateKey);
  return {
    privateKey: Uint8Array.from(privateKey),
    publicKey: Uint8Array.from(publicKey),
  };
};

/**
 * Computes X25519 ECDH shared secret and rejects low-order peer keys.
 */
export const deriveX25519SharedSecret = (
  localPrivateKey: Uint8Array,
  peerPublicKey: Uint8Array
): Uint8Array => {
  const shared = x25519.getSharedSecret(localPrivateKey, peerPublicKey);
  const allZero = shared.every((b) => b === 0);
  if (allZero) {
    throw new Error('ECDH failed: rejected all-zero shared secret');
  }
  return Uint8Array.from(shared);
};

/**
 * Computes SHA-256 digest bytes.
 */
export const sha256Bytes = (data: Uint8Array): Uint8Array => {
  return Uint8Array.from(sha256(data));
};

/**
 * Computes uppercase hex SHA-256 digest.
 */
export const sha256Hex = (data: Uint8Array): string => {
  return Buffer.from(sha256Bytes(data)).toString('hex').toUpperCase();
};

/**
 * Derives key material using HKDF-SHA256.
 */
export const hkdfSha256 = (
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number
): Uint8Array => {
  return Uint8Array.from(hkdf(sha256, ikm, salt, info, length));
};

export interface AesGcmResult {
  iv: Uint8Array; // 12 bytes
  ciphertext: Uint8Array;
  authTag: Uint8Array; // 16 bytes
}

/**
 * Encrypts plaintext using AES-256-GCM with a unique 96-bit IV.
 */
export const aes256GcmEncrypt = (
  key: Uint8Array,
  plaintext: Uint8Array,
  aad?: Uint8Array,
  explicitIv?: Uint8Array
): AesGcmResult => {
  if (key.length !== 32) {
    throw new Error(`AES-256-GCM requires a 32-byte key, got ${key.length}`);
  }
  const iv = explicitIv ?? getRandomBytes(12);
  if (iv.length !== 12) {
    throw new Error(`AES-256-GCM requires a 12-byte IV, got ${iv.length}`);
  }

  const sealed = gcm(key, iv, aad).encrypt(plaintext);
  const tagOffset = sealed.length - 16;
  return {
    iv,
    ciphertext: Uint8Array.from(sealed.subarray(0, tagOffset)),
    authTag: Uint8Array.from(sealed.subarray(tagOffset)),
  };
};

/**
 * Decrypts and authenticates ciphertext with AES-256-GCM. Throws on tag mismatch.
 */
export const aes256GcmDecrypt = (
  key: Uint8Array,
  iv: Uint8Array,
  ciphertext: Uint8Array,
  authTag: Uint8Array,
  aad?: Uint8Array
): Uint8Array => {
  if (key.length !== 32) {
    throw new Error(`AES-256-GCM requires a 32-byte key, got ${key.length}`);
  }
  if (iv.length !== 12) {
    throw new Error(`AES-256-GCM requires a 12-byte IV, got ${iv.length}`);
  }
  if (authTag.length !== 16) {
    throw new Error(`AES-256-GCM requires a 16-byte authTag, got ${authTag.length}`);
  }

  const combined = new Uint8Array(ciphertext.length + authTag.length);
  combined.set(ciphertext, 0);
  combined.set(authTag, ciphertext.length);
  return Uint8Array.from(gcm(key, iv, aad).decrypt(combined));
};
