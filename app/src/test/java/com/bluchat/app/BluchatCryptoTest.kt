package com.bluchat.app

import com.bluchat.app.crypto.BluchatCrypto
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import javax.crypto.AEADBadTagException

class BluchatCryptoTest {

    @Test
    fun `ed25519 signing verifies valid payload and rejects tampered bytes`() {
        val id = BluchatCrypto.generateIdentityKeys()
        val msg = "offline-ble-mesh-test".toByteArray()
        val sig = BluchatCrypto.signEd25519(id.ed25519Private, msg)

        assertTrue(BluchatCrypto.verifyEd25519(id.ed25519Public, msg, sig))

        val tampered = msg.copyOf().apply { this[0] = (this[0].toInt() xor 0xFF).toByte() }
        assertFalse(BluchatCrypto.verifyEd25519(id.ed25519Public, tampered, sig))
    }

    @Test
    fun `x25519 ecdh and hkdf derive identical session key on both peers`() {
        val alice = BluchatCrypto.generateIdentityKeys()
        val bob = BluchatCrypto.generateIdentityKeys()

        val aliceSession = BluchatCrypto.deriveSessionKey(
            localX25519Private = alice.x25519Private,
            peerX25519Public = bob.x25519Public,
            localEd25519Public = alice.ed25519Public,
            peerEd25519Public = bob.ed25519Public,
        )
        val bobSession = BluchatCrypto.deriveSessionKey(
            localX25519Private = bob.x25519Private,
            peerX25519Public = alice.x25519Public,
            localEd25519Public = bob.ed25519Public,
            peerEd25519Public = alice.ed25519Public,
        )

        assertEquals(32, aliceSession.size)
        assertArrayEquals(aliceSession, bobSession)
    }

    @Test(expected = AEADBadTagException::class)
    fun `aes gcm decrypts valid ciphertext and throws on modified aad`() {
        val key = BluchatCrypto.generateRandomBytes(32)
        val plaintext = "Secret 30h ephemeral message".toByteArray()
        val aad = "packet-header-aad".toByteArray()

        val sealed = BluchatCrypto.encryptAesGcm(key, plaintext, aad)
        val decrypted = BluchatCrypto.decryptAesGcm(key, sealed.iv, sealed.ciphertext, sealed.authTag, aad)
        assertArrayEquals(plaintext, decrypted)

        // Modified AAD must fail authentication tag check
        BluchatCrypto.decryptAesGcm(key, sealed.iv, sealed.ciphertext, sealed.authTag, "wrong-aad".toByteArray())
    }

    @Test
    fun `scrub zeroes all bytes in sensitive buffers`() {
        val secret = byteArrayOf(1, 2, 3, 4, 5, 6, 7, 8)
        BluchatCrypto.scrub(secret)
        assertArrayEquals(ByteArray(8), secret)
    }
}
