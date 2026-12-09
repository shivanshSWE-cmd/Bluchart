import { Buffer } from 'buffer';
import { aes256GcmDecrypt, aes256GcmEncrypt } from './cryptoPrimitives';

export class GcmAuthenticationError extends Error {
  constructor(message = 'AES-256-GCM authentication tag verification failed') {
    super(message);
    this.name = 'GcmAuthenticationError';
  }
}

export interface EncryptedEnvelopeFields {
  iv: string; // base64 12-byte nonce
  ciphertext: string; // base64
  authTag: string; // base64 16-byte tag
}

export const AesGcmCipher = {
  /**
   * Encrypts arbitrary bytes using AES-256-GCM with a unique random 96-bit IV per packet.
   */
  encryptBytes(
    sessionKey: Uint8Array,
    plaintext: Uint8Array,
    aad?: string
  ): EncryptedEnvelopeFields {
    const aadBytes = aad ? Uint8Array.from(Buffer.from(aad, 'utf8')) : undefined;
    const { iv, ciphertext, authTag } = aes256GcmEncrypt(sessionKey, plaintext, aadBytes);
    return {
      iv: Buffer.from(iv).toString('base64'),
      ciphertext: Buffer.from(ciphertext).toString('base64'),
      authTag: Buffer.from(authTag).toString('base64'),
    };
  },

  /**
   * Encrypts a UTF-8 string or JSON-serializable payload with AES-256-GCM.
   */
  encryptText(sessionKey: Uint8Array, plaintextUtf8: string, aad?: string): EncryptedEnvelopeFields {
    const bytes = Uint8Array.from(Buffer.from(plaintextUtf8, 'utf8'));
    return this.encryptBytes(sessionKey, bytes, aad);
  },

  /**
   * Decrypts and verifies an AES-256-GCM envelope. Throws GcmAuthenticationError if tampered.
   */
  decryptBytes(
    sessionKey: Uint8Array,
    envelope: EncryptedEnvelopeFields,
    aad?: string
  ): Uint8Array {
    try {
      const iv = Uint8Array.from(Buffer.from(envelope.iv, 'base64'));
      const ciphertext = Uint8Array.from(Buffer.from(envelope.ciphertext, 'base64'));
      const authTag = Uint8Array.from(Buffer.from(envelope.authTag, 'base64'));
      const aadBytes = aad ? Uint8Array.from(Buffer.from(aad, 'utf8')) : undefined;
      return aes256GcmDecrypt(sessionKey, iv, ciphertext, authTag, aadBytes);
    } catch (error) {
      throw new GcmAuthenticationError(
        error instanceof Error ? error.message : 'AES-256-GCM verification failed'
      );
    }
  },

  /**
   * Decrypts and decodes UTF-8 plaintext after verifying the 16-byte GCM auth tag.
   */
  decryptText(
    sessionKey: Uint8Array,
    envelope: EncryptedEnvelopeFields,
    aad?: string
  ): string {
    const bytes = this.decryptBytes(sessionKey, envelope, aad);
    return Buffer.from(bytes).toString('utf8');
  },
};
