package com.bluchat.app.viewmodel

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.bluchat.app.BluchatApplication
import com.bluchat.app.ble.BluchatMeshService
import com.bluchat.app.ble.LivePeerState
import com.bluchat.app.crypto.BluchatCrypto
import com.bluchat.app.media.ImageCompressor
import com.bluchat.app.media.VoiceRecorderPlayer
import com.bluchat.app.storage.ChatRecord
import com.bluchat.app.storage.DatabaseSchema
import com.bluchat.app.storage.GroupKeyRecord
import com.bluchat.app.storage.MessageRecord
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class BluchatViewModel(application: Application) : AndroidViewModel(application) {

    private val app = application as BluchatApplication
    private val voicePlayer = VoiceRecorderPlayer(application)

    val isMeshRunning: StateFlow<Boolean> = app.bleMeshEngine.isRunning
    val meshStatusText: StateFlow<String> = app.bleMeshEngine.statusText
    val livePeers: StateFlow<List<LivePeerState>> = app.bleMeshEngine.livePeers

    private val _nowMs = MutableStateFlow(System.currentTimeMillis())
    val nowMs: StateFlow<Long> = _nowMs.asStateFlow()

    private val _displayName = MutableStateFlow(app.vault.getDisplayName())
    val displayName: StateFlow<String?> = _displayName.asStateFlow()

    private val _localNodeId = MutableStateFlow("")
    val localNodeId: StateFlow<String> = _localNodeId.asStateFlow()

    private val _activeChats = MutableStateFlow<List<ChatRecord>>(emptyList())
    val activeChats: StateFlow<List<ChatRecord>> = _activeChats.asStateFlow()

    private val _selectedChatId = MutableStateFlow<String?>(null)
    val selectedChatId: StateFlow<String?> = _selectedChatId.asStateFlow()

    private val _messages = MutableStateFlow<List<MessageRecord>>(emptyList())
    val messages: StateFlow<List<MessageRecord>> = _messages.asStateFlow()

    private val _isRecordingVoice = MutableStateFlow(false)
    val isRecordingVoice: StateFlow<Boolean> = _isRecordingVoice.asStateFlow()

    private val _playingMessageId = MutableStateFlow<String?>(null)
    val playingMessageId: StateFlow<String?> = _playingMessageId.asStateFlow()

    private val _latestGroupInviteUri = MutableStateFlow<String?>(null)
    val latestGroupInviteUri: StateFlow<String?> = _latestGroupInviteUri.asStateFlow()

    private val _statusBanner = MutableStateFlow<String?>(null)
    val statusBanner: StateFlow<String?> = _statusBanner.asStateFlow()

    init {
        val identity = app.vault.getOrCreateIdentity()
        _localNodeId.value = identity.nodeId
        BluchatCrypto.scrub(identity.ed25519Private)
        BluchatCrypto.scrub(identity.x25519Private)

        refreshChatsAndMessages()

        // Real-time 1-second countdown ticker + periodic UI expiration sweep
        viewModelScope.launch {
            var tickCount = 0
            while (isActive) {
                delay(1_000L)
                val now = System.currentTimeMillis()
                _nowMs.value = now
                tickCount++
                if (tickCount % 30 == 0) {
                    val purged = app.database.purgeExpiredRecords(now)
                    if (purged > 0) refreshChatsAndMessages()
                }
            }
        }

        // React to incoming BLE mesh events immediately
        viewModelScope.launch {
            app.meshRouter.events.collect {
                refreshChatsAndMessages()
            }
        }
    }

    fun setAlias(alias: String) {
        val trimmed = alias.trim().ifBlank { "Ghost" }
        app.vault.setDisplayName(trimmed)
        _displayName.value = trimmed
    }

    fun startMeshService() {
        BluchatMeshService.start(app)
        app.bleMeshEngine.start()
    }

    fun stopMeshService() {
        BluchatMeshService.stop(app)
        app.bleMeshEngine.stop()
    }

    fun openDirectChat(peer: LivePeerState): String {
        val now = System.currentTimeMillis()
        val chatId = "dm:${peer.nodeId}"
        val existing = app.database.getActiveChats(now).firstOrNull { it.chatId == chatId }
        if (existing == null) {
            app.database.upsertChat(
                ChatRecord(
                    chatId = chatId,
                    peerNodeId = peer.nodeId,
                    isGroup = false,
                    title = peer.alias,
                    unreadCount = 0,
                    createdAt = now,
                    expiresAt = now + DatabaseSchema.EPHEMERAL_TTL_MS,
                ),
            )
        }
        selectChat(chatId)
        return chatId
    }

    fun selectChat(chatId: String) {
        _selectedChatId.value = chatId
        refreshChatsAndMessages()
    }

    fun refreshChatsAndMessages() {
        viewModelScope.launch(Dispatchers.IO) {
            val now = System.currentTimeMillis()
            _activeChats.value = app.database.getActiveChats(now)
            val current = _selectedChatId.value
            _messages.value = if (current != null) {
                app.database.getActiveMessages(current, now)
            } else {
                emptyList()
            }
        }
    }

    fun sendText(text: String) {
        val trimmed = text.trim()
        val chatId = _selectedChatId.value ?: return
        if (trimmed.isEmpty()) return

        viewModelScope.launch(Dispatchers.IO) {
            if (chatId.startsWith("dm:")) {
                val peerId = chatId.removePrefix("dm:")
                val sent = app.meshRouter.sendDirectMessage(peerId, "TEXT", trimmed)
                if (sent == null) {
                    _statusBanner.value = "Waiting for X25519 BLE handshake with peer..."
                }
            } else if (chatId.startsWith("grp:")) {
                val roomId = chatId.removePrefix("grp:")
                app.meshRouter.sendGroupMessage(roomId, "TEXT", trimmed)
            }
            refreshChatsAndMessages()
        }
    }

    fun sendImageFromUri(uri: Uri) {
        val chatId = _selectedChatId.value ?: return
        viewModelScope.launch(Dispatchers.IO) {
            val webpBytes = ImageCompressor.compressUriForBle(app, uri) ?: run {
                _statusBanner.value = "Unable to decode selected image"
                return@launch
            }
            if (chatId.startsWith("dm:")) {
                app.meshRouter.sendDirectMessage(
                    peerNodeIdHex = chatId.removePrefix("dm:"),
                    contentType = "IMAGE_WEBP",
                    bodyText = "Image (${webpBytes.size / 1024} KB)",
                    mediaBytes = webpBytes,
                )
            } else if (chatId.startsWith("grp:")) {
                app.meshRouter.sendGroupMessage(
                    roomId = chatId.removePrefix("grp:"),
                    contentType = "IMAGE_WEBP",
                    bodyText = "Image (${webpBytes.size / 1024} KB)",
                    mediaBytes = webpBytes,
                )
            }
            BluchatCrypto.scrub(webpBytes)
            refreshChatsAndMessages()
        }
    }

    fun toggleVoiceRecording() {
        if (_isRecordingVoice.value) {
            val clip = voicePlayer.stopRecordingAndRead()
            _isRecordingVoice.value = false
            val chatId = _selectedChatId.value
            if (clip != null && chatId != null) {
                viewModelScope.launch(Dispatchers.IO) {
                    if (chatId.startsWith("dm:")) {
                        app.meshRouter.sendDirectMessage(
                            peerNodeIdHex = chatId.removePrefix("dm:"),
                            contentType = "VOICE_AAC",
                            bodyText = "Voice note",
                            mediaBytes = clip.bytes,
                            mediaDurationMs = clip.durationMs,
                        )
                    } else if (chatId.startsWith("grp:")) {
                        app.meshRouter.sendGroupMessage(
                            roomId = chatId.removePrefix("grp:"),
                            contentType = "VOICE_AAC",
                            bodyText = "Voice note",
                            mediaBytes = clip.bytes,
                            mediaDurationMs = clip.durationMs,
                        )
                    }
                    BluchatCrypto.scrub(clip.bytes)
                    refreshChatsAndMessages()
                }
            }
        } else {
            val started = voicePlayer.startRecording()
            _isRecordingVoice.value = started
            if (!started) {
                _statusBanner.value = "Microphone permission required for voice notes"
            }
        }
    }

    fun toggleVoicePlayback(msg: MessageRecord) {
        if (_playingMessageId.value == msg.messageId) {
            voicePlayer.stopPlayback()
            _playingMessageId.value = null
            return
        }
        val path = msg.mediaPath ?: return
        viewModelScope.launch(Dispatchers.IO) {
            val decrypted = app.mediaStore.loadDecryptedMedia(msg.messageId, path) ?: return@launch
            _playingMessageId.value = msg.messageId
            voicePlayer.playBytes(decrypted) {
                _playingMessageId.value = null
                BluchatCrypto.scrub(decrypted)
            }
        }
    }

    fun loadDecryptedMediaBytes(msg: MessageRecord): ByteArray? {
        val path = msg.mediaPath ?: return null
        return app.mediaStore.loadDecryptedMedia(msg.messageId, path)
    }

    fun createGroupRoom(roomName: String): String {
        val cleanName = roomName.trim().ifBlank { "Mesh Room" }
        val invite = app.vault.createGroupInvite(cleanName, DatabaseSchema.EPHEMERAL_TTL_MS)
        val now = System.currentTimeMillis()
        app.database.upsertGroupKey(
            GroupKeyRecord(
                roomId = invite.roomId,
                roomName = invite.roomName,
                keyBytes = invite.symmetricKey,
                createdAt = now,
                expiresAt = invite.expiresAt,
            ),
        )
        app.database.upsertChat(
            ChatRecord(
                chatId = "grp:${invite.roomId}",
                peerNodeId = null,
                isGroup = true,
                title = invite.roomName,
                unreadCount = 0,
                createdAt = now,
                expiresAt = invite.expiresAt,
            ),
        )
        val uri = app.vault.encodeGroupInviteUri(invite)
        BluchatCrypto.scrub(invite.symmetricKey)
        _latestGroupInviteUri.value = uri
        refreshChatsAndMessages()
        return uri
    }

    fun shareCurrentGroupWithPeer(roomId: String, peerNodeId: String) {
        viewModelScope.launch(Dispatchers.IO) {
            val group = app.database.getGroupKey(roomId) ?: return@launch
            val ok = app.meshRouter.shareGroupKeyWithPeer(peerNodeId, group.roomId, group.roomName, group.keyBytes)
            BluchatCrypto.scrub(group.keyBytes)
            _statusBanner.value = if (ok) {
                "Shared room key via E2EE BLE with ${peerNodeId.take(6)}"
            } else {
                "Connect to peer first to establish X25519 session"
            }
        }
    }

    fun joinGroupByUri(rawUri: String): Boolean {
        val parsed = app.vault.parseGroupInviteUri(rawUri.trim()) ?: run {
            _statusBanner.value = "Invalid or expired Bluchat group invite"
            return false
        }
        val now = System.currentTimeMillis()
        if (parsed.expiresAt <= now) {
            _statusBanner.value = "Group invite has already expired (>30h)"
            return false
        }
        app.database.upsertGroupKey(
            GroupKeyRecord(
                roomId = parsed.roomId,
                roomName = parsed.roomName,
                keyBytes = parsed.symmetricKey,
                createdAt = now,
                expiresAt = parsed.expiresAt,
            ),
        )
        app.database.upsertChat(
            ChatRecord(
                chatId = "grp:${parsed.roomId}",
                peerNodeId = null,
                isGroup = true,
                title = parsed.roomName,
                unreadCount = 0,
                createdAt = now,
                expiresAt = parsed.expiresAt,
            ),
        )
        BluchatCrypto.scrub(parsed.symmetricKey)
        refreshChatsAndMessages()
        return true
    }

    fun runManualPurge() {
        viewModelScope.launch(Dispatchers.IO) {
            val deleted = app.database.purgeExpiredRecords(System.currentTimeMillis())
            _statusBanner.value = "Purged & zero-overwrote $deleted expired record(s)"
            refreshChatsAndMessages()
        }
    }

    fun clearBanner() {
        _statusBanner.value = null
    }

    fun formatRemainingCountdown(expiresAt: Long, currentMs: Long): String {
        val remainingMs = maxOf(0L, expiresAt - currentMs)
        val totalSec = remainingMs / 1000L
        val hours = totalSec / 3600L
        val mins = (totalSec % 3600L) / 60L
        val secs = totalSec % 60L
        return "%02d:%02d:%02d".format(hours, mins, secs)
    }

    override fun onCleared() {
        voicePlayer.stopRecordingDiscard()
        voicePlayer.stopPlayback()
        super.onCleared()
    }
}
