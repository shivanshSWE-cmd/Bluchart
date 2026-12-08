package com.bluchat.app.crypto

import org.bouncycastle.crypto.agreement.X25519Agreement
import org.bouncycastle.crypto.digests.SHA256Digest
import org.bouncycastle.crypto.generators.HKDFBytesGenerator
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.params.HKDFParameters
import org.bouncycastle.crypto.params.X25519PrivateKeyParameters
import org.bouncycastle.crypto.params.X25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Arrays
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

data class IdentityKeyBundle(
    val nodeId: String,
    val ed25519Private: ByteArray,
    val ed25519Public: ByteArray,
    val x25519Private: ByteArray,
    val x25519Public: ByteArray,
)

data class AesGcmSealed(
    val iv: ByteArray, // 12 bytes
    val ciphertext: ByteArray,
    val authTag: ByteArray, // 16 bytes
)

object BluchatCrypto {
    private val secureRandom = SecureRandom()
    private val HKDF_SALT = "BLUCHAT_BLE_MESH_V1".toByteArray(Charsets.UTF_8)

    fun generateRandomBytes(size: Int): ByteArray {
        val out = ByteArray(size)
        secureRandom.nextBytes(out)
        return out
    }

    fun generateIdentityKeys(): IdentityKeyBundle {
        val edPrivParams = Ed25519PrivateKeyParameters(secureRandom)
        val edPubParams = edPrivParams.generatePublicKey()
        val xPrivParams = X25519PrivateKeyParameters(secureRandom)
        val xPubParams = xPrivParams.generatePublicKey()

        val edPub = edPubParams.encoded
        return IdentityKeyBundle(
            nodeId = deriveNodeIdHex(edPub),
            ed25519Private = edPrivParams.encoded,
            ed25519Public = edPub,
            x25519Private = xPrivParams.encoded,
            x25519Public = xPubParams.encoded,
        )
    }

    fun deriveNodeIdHex(ed25519Public: ByteArray): String {
        val digest = sha256(ed25519Public)
        return digest.copyOfRange(0, 8).joinToString("") { "%02X".format(it) }
    }

    fun deriveNodeIdBytes(ed25519Public: ByteArray): ByteArray {
        return sha256(ed25519Public).copyOfRange(0, 8)
    }

    fun sha256(data: ByteArray): ByteArray {
        return MessageDigest.getInstance("SHA-256").digest(data)
    }

    fun signEd25519(privateKeyBytes: ByteArray, payload: ByteArray): ByteArray {
        val signer = Ed25519Signer()
        signer.init(true, Ed25519PrivateKeyParameters(privateKeyBytes, 0))
        signer.update(payload, 0, payload.size)
        return signer.generateSignature()
    }

    fun verifyEd25519(publicKeyBytes: ByteArray, payload: ByteArray, signature: ByteArray): Boolean {
        if (publicKeyBytes.size != 32 || signature.size != 64) return false
        return try {
            val verifier = Ed25519Signer()
            verifier.init(false, Ed25519PublicKeyParameters(publicKeyBytes, 0))
            verifier.update(payload, 0, payload.size)
            verifier.verifySignature(signature)
        } catch (_: Exception) {
            false
        }
    }

    fun deriveSessionKey(
        localX25519Private: ByteArray,
        peerX25519Public: ByteArray,
        localEd25519Public: ByteArray,
        peerEd25519Public: ByteArray,
    ): ByteArray {
        val agreement = X25519Agreement()
        agreement.init(X25519PrivateKeyParameters(localX25519Private, 0))
        val sharedSecret = ByteArray(agreement.agreementSize)
        try {
            agreement.calculateAgreement(X25519PublicKeyParameters(peerX25519Public, 0), sharedSecret, 0)
            check(sharedSecret.any { it.toInt() != 0 }) { "Rejected all-zero X25519 shared secret" }

            // Sort peer public keys lexicographically so both peers derive identical HKDF info
            val localHex = localEd25519Public.joinToString("") { "%02x".format(it) }
            val peerHex = peerEd25519Public.joinToString("") { "%02x".format(it) }
            val orderedInfo = listOf(localHex, peerHex).sorted().joinToString(":").toByteArray(Charsets.UTF_8)

            val hkdf = HKDFBytesGenerator(SHA256Digest())
            hkdf.init(HKDFParameters(sharedSecret, HKDF_SALT, orderedInfo))
            val sessionKey = ByteArray(32)
            hkdf.generateBytes(sessionKey, 0, 32)
            return sessionKey
        } finally {
            scrub(sharedSecret)
        }
    }

    fun encryptAesGcm(key32: ByteArray, plaintext: ByteArray, aad: ByteArray? = null): AesGcmSealed {
        require(key32.size == 32) { "AES-256-GCM requires a 32-byte key" }
        val iv = generateRandomBytes(12)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key32, "AES"), GCMParameterSpec(128, iv))
        if (aad != null) {
            cipher.updateAAD(aad)
        }
        val combined = cipher.doFinal(plaintext)
        val ctLen = combined.size - 16
        return AesGcmSealed(
            iv = iv,
            ciphertext = combined.copyOfRange(0, ctLen),
            authTag = combined.copyOfRange(ctLen, combined.size),
        )
    }

    fun decryptAesGcm(
        key32: ByteArray,
        iv12: ByteArray,
        ciphertext: ByteArray,
        authTag16: ByteArray,
        aad: ByteArray? = null,
    ): ByteArray {
        require(key32.size == 32 && iv12.size == 12 && authTag16.size == 16)
        val combined = ByteArray(ciphertext.size + 16)
        System.arraycopy(ciphertext, 0, combined, 0, ciphertext.size)
        System.arraycopy(authTag16, 0, combined, ciphertext.size, 16)

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(key32, "AES"), GCMParameterSpec(128, iv12))
        if (aad != null) {
            cipher.updateAAD(aad)
        }
        return try {
            cipher.doFinal(combined)
        } finally {
            scrub(combined)
        }
    }

    fun scrub(buffer: ByteArray?) {
        if (buffer != null) {
            Arrays.fill(buffer, 0.toByte())
        }
    }
}
