import { Buffer } from 'buffer';
import { x25519 } from '@noble/curves/ed25519.js';
import { gcm } from '@noble/ciphers/aes.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { hkdf } from '@noble/hashes/hkdf.js';

// Ensure Buffer is globally available for any native crypto polyfill bindings
if (typeof (globalThis as { Buffer?: typeof Buffer }).Buffer === 'undefined') {
  (globalThis as { Buffer?: typeof Buffer }).Buffer = Buffer;
}

export interface QuickCryptoBinding {
  randomBytes?: (size: number) => Uint8Array;
  createHash?: (alg: string) => {
    update: (data: Uint8Array) => { digest: () => Uint8Array };
  };
  createCipheriv?: (
    alg: string,
    key: Uint8Array,
    iv: Uint8Array
  ) => {
    setAAD?: (aad: Uint8Array) => void;
    update: (data: Uint8Array) => Uint8Array;
    final: () => Uint8Array;
    getAuthTag: () => Uint8Array;
  };
  createDecipheriv?: (
    alg: string,
    key: Uint8Array,
    iv: Uint8Array
  ) => {
    setAAD?: (aad: Uint8Array) => void;
    setAuthTag: (tag: Uint8Array) => void;
    update: (data: Uint8Array) => Uint8Array;
    final: () => Uint8Array;
  };
}

let cachedQuickCrypto: QuickCryptoBinding | null | undefined;

const getQuickCrypto = (): QuickCryptoBinding | null => {
  if (cachedQuickCrypto !== undefined) {
    return cachedQuickCrypto;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.product === 'ReactNative') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('react-native-quick-crypto') as {
        default?: QuickCryptoBinding;
        install?: () => void;
      } & QuickCryptoBinding;
      const binding = mod.default ?? mod;
      if (binding && typeof binding.createCipheriv === 'function') {
        cachedQuickCrypto = binding;
        return cachedQuickCrypto;
      }
    }
  } catch {
    // Fall back cleanly to @noble audited cryptographic implementations
  }
  cachedQuickCrypto = null;
  return null;
};

/**
 * Generates cryptographically secure random bytes.
 */
export const getRandomBytes = (length: number): Uint8Array => {
  const qc = getQuickCrypto();
  if (qc?.randomBytes) {
    try {
      return Uint8Array.from(qc.randomBytes(length));
    } catch {
      // Fall back to WebCrypto / react-native-get-random-values
    }
  }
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
  const qc = getQuickCrypto();
  if (qc?.createHash) {
    try {
      return Uint8Array.from(qc.createHash('sha256').update(data).digest());
    } catch {
      // Fall back to @noble/hashes
    }
  }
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

  const qc = getQuickCrypto();
  if (qc?.createCipheriv) {
    try {
      const cipher = qc.createCipheriv('aes-256-gcm', key, iv);
      if (aad && cipher.setAAD) {
        cipher.setAAD(aad);
      }
      const c1 = cipher.update(plaintext);
      const c2 = cipher.final();
      const ciphertext = Uint8Array.from(Buffer.concat([Buffer.from(c1), Buffer.from(c2)]));
      const authTag = Uint8Array.from(cipher.getAuthTag());
      return { iv, ciphertext, authTag };
    } catch {
      // Fall back cleanly to @noble/ciphers
    }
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

  const qc = getQuickCrypto();
  if (qc?.createDecipheriv) {
    try {
      const decipher = qc.createDecipheriv('aes-256-gcm', key, iv);
      if (aad && decipher.setAAD) {
        decipher.setAAD(aad);
      }
      decipher.setAuthTag(authTag);
      const p1 = decipher.update(ciphertext);
      const p2 = decipher.final();
      return Uint8Array.from(Buffer.concat([Buffer.from(p1), Buffer.from(p2)]));
    } catch {
      // Re-verify using @noble/ciphers so authentic failures still throw
    }
  }

  const combined = new Uint8Array(ciphertext.length + authTag.length);
  combined.set(ciphertext, 0);
  combined.set(authTag, ciphertext.length);
  return Uint8Array.from(gcm(key, iv, aad).decrypt(combined));
};
