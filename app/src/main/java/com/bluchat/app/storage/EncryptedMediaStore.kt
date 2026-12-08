package com.bluchat.app.storage

import android.content.Context
import com.bluchat.app.crypto.BluchatCrypto
import java.io.File
import java.io.RandomAccessFile

/**
 * Encrypts media payloads (compressed WebP/JPEG images and AAC/Opus voice clips) on disk using AES-256-GCM
 * and performs a zero-fill sector overwrite prior to deletion upon 30-hour expiration.
 */
class EncryptedMediaStore(
    context: Context,
    private val masterKey32: ByteArray,
) {
    private val mediaDir = File(context.filesDir, "ephemeral_media").apply {
        if (!exists()) mkdirs()
    }

    fun saveEncryptedMedia(mediaId: String, plainBytes: ByteArray): String {
        val sealed = BluchatCrypto.encryptAesGcm(
            key32 = masterKey32,
            plaintext = plainBytes,
            aad = mediaId.toByteArray(Charsets.UTF_8),
        )
        val outFile = File(mediaDir, "$mediaId.enc")
        outFile.outputStream().use { fos ->
            fos.write(sealed.iv)
            fos.write(sealed.ciphertext)
            fos.write(sealed.authTag)
            fos.fd.sync()
        }
        BluchatCrypto.scrub(sealed.ciphertext)
        return outFile.absolutePath
    }

    fun loadDecryptedMedia(mediaId: String, filePath: String): ByteArray? {
        val file = File(filePath)
        if (!file.exists()) return null
        val raw = file.readBytes()
        if (raw.size < 28) return null
        return try {
            val iv = raw.copyOfRange(0, 12)
            val tag = raw.copyOfRange(raw.size - 16, raw.size)
            val ct = raw.copyOfRange(12, raw.size - 16)
            BluchatCrypto.decryptAesGcm(
                key32 = masterKey32,
                iv12 = iv,
                ciphertext = ct,
                authTag16 = tag,
                aad = mediaId.toByteArray(Charsets.UTF_8),
            )
        } finally {
            BluchatCrypto.scrub(raw)
        }
    }

    fun secureDeleteFile(filePath: String?) {
        if (filePath.isNullOrBlank()) return
        val file = File(filePath)
        if (!file.exists()) return
        try {
            val len = file.length()
            if (len > 0) {
                RandomAccessFile(file, "rws").use { raf ->
                    val zeros = ByteArray(4096)
                    var remaining = len
                    while (remaining > 0) {
                        val toWrite = minOf(remaining, zeros.size.toLong()).toInt()
                        raf.write(zeros, 0, toWrite)
                        remaining -= toWrite
                    }
                    raf.fd.sync()
                }
            }
        } catch (_: Exception) {
            // Proceed to unlink even if overwrite fails
        } finally {
            file.delete()
        }
    }

    fun wipeAllMedia() {
        mediaDir.listFiles()?.forEach { secureDeleteFile(it.absolutePath) }
    }
}
