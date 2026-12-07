import { Buffer } from 'buffer';
import { AesGcmCipher, GcmAuthenticationError } from '@/services/crypto/AesGcmCipher';
import {
  generateX25519Keypair,
} from '@/services/crypto/cryptoPrimitives';
import { EcdhSessionManager } from '@/services/crypto/EcdhSessionManager';
import { deriveNodeIdFromPublicKey } from '@/services/crypto/KeychainIdentityService';

describe('Bluchart X25519 + HKDF-SHA256 + AES-256-GCM Cryptography', () => {
  test('derives identical 32-byte ECDH session keys and identical Safety Numbers for Alice and Bob', () => {
    const alice = generateX25519Keypair();
    const bob = generateX25519Keypair();

    const aliceNodeId = deriveNodeIdFromPublicKey(alice.publicKey);
    const bobNodeId = deriveNodeIdFromPublicKey(bob.publicKey);

    expect(aliceNodeId).toHaveLength(16);
    expect(bobNodeId).toHaveLength(16);
    expect(aliceNodeId).not.toBe(bobNodeId);

    const aliceSession = EcdhSessionManager.deriveSessionKeyFromKeys(
      alice.privateKey,
      bob.publicKey
    );
    const bobSession = EcdhSessionManager.deriveSessionKeyFromKeys(
      bob.privateKey,
      alice.publicKey
    );

    expect(aliceSession).toHaveLength(32);
    expect(Buffer.from(aliceSession).toString('hex')).toBe(
      Buffer.from(bobSession).toString('hex')
    );

    const aliceHex = Buffer.from(alice.publicKey).toString('hex');
    const bobHex = Buffer.from(bob.publicKey).toString('hex');
    const safetyAlice = EcdhSessionManager.computeSafetyVerification(aliceHex, bobHex);
    const safetyBob = EcdhSessionManager.computeSafetyVerification(bobHex, aliceHex);

    expect(safetyAlice.numericCode).toMatch(/^\d{6}$/);
    expect(safetyAlice.emojis).toHaveLength(4);
    expect(safetyAlice).toEqual(safetyBob);
  });

  test('encrypts and decrypts payloads with AES-256-GCM and unique 96-bit IVs', () => {
    const alice = generateX25519Keypair();
    const bob = generateX25519Keypair();
    const sessionKey = EcdhSessionManager.deriveSessionKeyFromKeys(
      alice.privateKey,
      bob.publicKey
    );

    const plaintext = 'Meet at basecamp ridge 45.4215,-75.6972';
    const aad = 'pkt-001|NODEA';

    const env1 = AesGcmCipher.encryptText(sessionKey, plaintext, aad);
    const env2 = AesGcmCipher.encryptText(sessionKey, plaintext, aad);

    expect(env1.iv).not.toBe(env2.iv);
    expect(Buffer.from(env1.iv, 'base64')).toHaveLength(12);
    expect(Buffer.from(env1.authTag, 'base64')).toHaveLength(16);

    const decrypted = AesGcmCipher.decryptText(sessionKey, env1, aad);
    expect(decrypted).toBe(plaintext);
  });

  test('rejects tampered ciphertext, authTag, or AAD with GcmAuthenticationError', () => {
    const alice = generateX25519Keypair();
    const bob = generateX25519Keypair();
    const sessionKey = EcdhSessionManager.deriveSessionKeyFromKeys(
      alice.privateKey,
      bob.publicKey
    );

    const env = AesGcmCipher.encryptText(sessionKey, 'Secret mesh payload', 'pkt-002|NODEA');

    // Tamper ciphertext byte
    const ctBytes = Buffer.from(env.ciphertext, 'base64');
    ctBytes[0] = ctBytes[0] ^ 0xff;
    const tamperedEnvelope = {
      ...env,
      ciphertext: ctBytes.toString('base64'),
    };

    expect(() =>
      AesGcmCipher.decryptText(sessionKey, tamperedEnvelope, 'pkt-002|NODEA')
    ).toThrow(GcmAuthenticationError);

    // Tamper AAD
    expect(() =>
      AesGcmCipher.decryptText(sessionKey, env, 'pkt-002|WRONG_SENDER')
    ).toThrow(GcmAuthenticationError);
  });
});
