package com.bluchat.app.crypto

import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import android.util.Base64
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import java.util.UUID

data class SharedGroupInvite(
    val roomId: String,
    val roomName: String,
    val symmetricKey: ByteArray,
    val expiresAt: Long,
)

class KeystoreVault(context: Context) {
    private val prefs: SharedPreferences

    init {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()

        prefs = EncryptedSharedPreferences.create(
            context,
            "bluchat_secure_vault",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    fun getOrCreateDatabasePassphrase(): ByteArray {
        val existing = prefs.getString(KEY_DB_PASSPHRASE, null)
        if (existing != null) {
            return Base64.decode(existing, Base64.NO_WRAP)
        }
        val secret = BluchatCrypto.generateRandomBytes(32)
        prefs.edit().putString(KEY_DB_PASSPHRASE, Base64.encodeToString(secret, Base64.NO_WRAP)).apply()
        return secret
    }

    fun getOrCreateMediaMasterKey(): ByteArray {
        val existing = prefs.getString(KEY_MEDIA_MASTER, null)
        if (existing != null) {
            return Base64.decode(existing, Base64.NO_WRAP)
        }
        val secret = BluchatCrypto.generateRandomBytes(32)
        prefs.edit().putString(KEY_MEDIA_MASTER, Base64.encodeToString(secret, Base64.NO_WRAP)).apply()
        return secret
    }

    fun getOrCreateIdentity(): IdentityKeyBundle {
        val edPrivB64 = prefs.getString(KEY_ED_PRIV, null)
        val edPubB64 = prefs.getString(KEY_ED_PUB, null)
        val xPrivB64 = prefs.getString(KEY_X_PRIV, null)
        val xPubB64 = prefs.getString(KEY_X_PUB, null)

        if (edPrivB64 != null && edPubB64 != null && xPrivB64 != null && xPubB64 != null) {
            val edPub = Base64.decode(edPubB64, Base64.NO_WRAP)
            return IdentityKeyBundle(
                nodeId = BluchatCrypto.deriveNodeIdHex(edPub),
                ed25519Private = Base64.decode(edPrivB64, Base64.NO_WRAP),
                ed25519Public = edPub,
                x25519Private = Base64.decode(xPrivB64, Base64.NO_WRAP),
                x25519Public = Base64.decode(xPubB64, Base64.NO_WRAP),
            )
        }

        val bundle = BluchatCrypto.generateIdentityKeys()
        prefs.edit()
            .putString(KEY_ED_PRIV, Base64.encodeToString(bundle.ed25519Private, Base64.NO_WRAP))
            .putString(KEY_ED_PUB, Base64.encodeToString(bundle.ed25519Public, Base64.NO_WRAP))
            .putString(KEY_X_PRIV, Base64.encodeToString(bundle.x25519Private, Base64.NO_WRAP))
            .putString(KEY_X_PUB, Base64.encodeToString(bundle.x25519Public, Base64.NO_WRAP))
            .apply()
        return bundle
    }

    fun getDisplayName(): String? = prefs.getString(KEY_DISPLAY_NAME, null)

    fun setDisplayName(name: String) {
        prefs.edit().putString(KEY_DISPLAY_NAME, name.trim().take(24)).apply()
    }

    fun createGroupInvite(roomName: String, ttlMs: Long): SharedGroupInvite {
        val roomId = "grp_${UUID.randomUUID().toString().replace("-", "").take(12)}"
        val key = BluchatCrypto.generateRandomBytes(32)
        val expiresAt = System.currentTimeMillis() + ttlMs
        return SharedGroupInvite(
            roomId = roomId,
            roomName = roomName.trim(),
            symmetricKey = key,
            expiresAt = expiresAt,
        )
    }

    fun encodeGroupInviteUri(invite: SharedGroupInvite): String {
        val keyB64 = Base64.encodeToString(invite.symmetricKey, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        return Uri.Builder()
            .scheme("bluchat")
            .authority("group")
            .appendQueryParameter("id", invite.roomId)
            .appendQueryParameter("name", invite.roomName)
            .appendQueryParameter("key", keyB64)
            .appendQueryParameter("exp", invite.expiresAt.toString())
            .build()
            .toString()
    }

    fun parseGroupInviteUri(rawUri: String): SharedGroupInvite? {
        return try {
            val uri = Uri.parse(rawUri.trim())
            if (uri.scheme != "bluchat" || uri.host != "group") return null
            val roomId = uri.getQueryParameter("id") ?: return null
            val roomName = uri.getQueryParameter("name") ?: return null
            val keyB64 = uri.getQueryParameter("key") ?: return null
            val exp = uri.getQueryParameter("exp")?.toLongOrNull() ?: return null
            val keyBytes = Base64.decode(keyB64, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            if (keyBytes.size != 32 || exp <= System.currentTimeMillis()) return null
            SharedGroupInvite(roomId, roomName, keyBytes, exp)
        } catch (_: Exception) {
            null
        }
    }

    companion object {
        private const val KEY_DB_PASSPHRASE = "db_passphrase_v1"
        private const val KEY_MEDIA_MASTER = "media_master_v1"
        private const val KEY_ED_PRIV = "ed25519_priv_v1"
        private const val KEY_ED_PUB = "ed25519_pub_v1"
        private const val KEY_X_PRIV = "x25519_priv_v1"
        private const val KEY_X_PUB = "x25519_pub_v1"
        private const val KEY_DISPLAY_NAME = "display_name_v1"
    }
}
