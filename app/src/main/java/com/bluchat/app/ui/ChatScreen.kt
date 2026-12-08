package com.bluchat.app.ui

import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bluchat.app.storage.MessageRecord
import com.bluchat.app.viewmodel.BluchatViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(
    viewModel: BluchatViewModel,
    onBack: () -> Unit,
) {
    val chatId by viewModel.selectedChatId.collectAsState()
    val chats by viewModel.activeChats.collectAsState()
    val messages by viewModel.messages.collectAsState()
    val peers by viewModel.livePeers.collectAsState()
    val nowMs by viewModel.nowMs.collectAsState()
    val localNodeId by viewModel.localNodeId.collectAsState()
    val isRecording by viewModel.isRecordingVoice.collectAsState()
    val playingId by viewModel.playingMessageId.collectAsState()

    val currentChat = chats.firstOrNull { it.chatId == chatId }
    var draft by remember { mutableStateOf("") }
    var showShareKeyMenu by remember { mutableStateOf(false) }

    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) viewModel.sendImageFromUri(uri)
    }

    Scaffold(
        containerColor = BluchatBg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = BluchatSurface),
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Column {
                        Text(currentChat?.title ?: "Chat", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        val chatCountdown = currentChat?.let {
                            viewModel.formatRemainingCountdown(it.expiresAt, nowMs)
                        } ?: "30:00:00"
                        Text(
                            "Self-destructs in $chatCountdown",
                            color = BluchatAmber,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                        )
                    }
                },
                actions = {
                    if (currentChat?.isGroup == true) {
                        Box {
                            IconButton(onClick = { showShareKeyMenu = true }) {
                                Icon(Icons.Default.Key, contentDescription = "Share Group Key over BLE", tint = BluchatCyan)
                            }
                            DropdownMenu(
                                expanded = showShareKeyMenu,
                                onDismissRequest = { showShareKeyMenu = false },
                            ) {
                                val readyPeers = peers.filter { it.sessionEstablished }
                                if (readyPeers.isEmpty()) {
                                    DropdownMenuItem(
                                        text = { Text("No E2EE BLE peer connected") },
                                        onClick = { showShareKeyMenu = false },
                                    )
                                } else {
                                    readyPeers.forEach { p ->
                                        DropdownMenuItem(
                                            text = { Text("Send Room Key -> ${p.alias}") },
                                            onClick = {
                                                showShareKeyMenu = false
                                                viewModel.shareCurrentGroupWithPeer(
                                                    roomId = currentChat.chatId.removePrefix("grp:"),
                                                    peerNodeId = p.nodeId,
                                                )
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }
                },
            )
        },
        bottomBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(BluchatSurface)
                    .padding(horizontal = 8.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = { imagePicker.launch("image/*") }) {
                    Icon(Icons.Default.Image, contentDescription = "Attach Image", tint = BluchatCyan)
                }
                IconButton(onClick = { viewModel.toggleVoiceRecording() }) {
                    Icon(
                        imageVector = if (isRecording) Icons.Default.Stop else Icons.Default.Mic,
                        contentDescription = "Voice Note",
                        tint = if (isRecording) BluchatDanger else BluchatAmber,
                    )
                }
                OutlinedTextField(
                    value = draft,
                    onValueChange = { draft = it },
                    placeholder = { Text(if (isRecording) "Recording 16kbps AAC..." else "Encrypted BLE message") },
                    modifier = Modifier.weight(1f),
                    maxLines = 3,
                )
                Spacer(Modifier.width(6.dp))
                IconButton(
                    onClick = {
                        viewModel.sendText(draft)
                        draft = ""
                    },
                ) {
                    Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = BluchatCyan)
                }
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item { Spacer(Modifier.height(4.dp)) }
            items(messages, key = { it.messageId }) { msg ->
                MessageBubble(
                    msg = msg,
                    isMine = msg.senderId == localNodeId,
                    countdown = viewModel.formatRemainingCountdown(msg.expiresAt, nowMs),
                    isPlaying = playingId == msg.messageId,
                    decodeMedia = { viewModel.loadDecryptedMediaBytes(msg) },
                    onTogglePlay = { viewModel.toggleVoicePlayback(msg) },
                )
            }
            item { Spacer(Modifier.height(8.dp)) }
        }
    }
}

@Composable
private fun MessageBubble(
    msg: MessageRecord,
    isMine: Boolean,
    countdown: String,
    isPlaying: Boolean,
    decodeMedia: () -> ByteArray?,
    onTogglePlay: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start,
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 290.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(if (isMine) BluchatSurfaceAlt else BluchatSurface)
                .padding(10.dp),
        ) {
            if (!isMine) {
                Text(
                    "Node ${msg.senderId.take(6)} • ${msg.hopCount} hop(s)",
                    color = BluchatCyan,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 10.sp,
                )
                Spacer(Modifier.height(4.dp))
            }

            if (msg.contentType == "IMAGE_WEBP") {
                val bitmap = remember(msg.messageId) {
                    decodeMedia()?.let { bytes ->
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
                    }
                }
                if (bitmap != null) {
                    Image(
                        bitmap = bitmap,
                        contentDescription = "Encrypted Image",
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(180.dp)
                            .clip(RoundedCornerShape(10.dp)),
                        contentScale = ContentScale.Crop,
                    )
                    Spacer(Modifier.height(4.dp))
                }
            }

            if (msg.contentType == "VOICE_AAC") {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(BluchatBg.copy(alpha = 0.45f))
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                ) {
                    IconButton(onClick = onTogglePlay, modifier = Modifier.size(32.dp)) {
                        Icon(
                            imageVector = if (isPlaying) Icons.Default.Stop else Icons.Default.PlayArrow,
                            contentDescription = "Play Voice",
                            tint = BluchatAmber,
                        )
                    }
                    Text(
                        "AAC Voice • ${maxOf(1, msg.mediaDurationMs / 1000)}s",
                        color = BluchatTextPrimary,
                        fontSize = 13.sp,
                    )
                }
            } else if (!msg.body.isNullOrBlank()) {
                Text(msg.body, color = BluchatTextPrimary, fontSize = 14.sp)
            }

            Spacer(Modifier.height(6.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(Icons.Default.Timer, contentDescription = null, tint = BluchatAmber, modifier = Modifier.size(11.dp))
                Text(
                    countdown,
                    color = BluchatAmber,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 10.sp,
                )
                if (isMine) {
                    val ackMark = if (msg.ackState == "DELIVERED") "✓✓" else "✓"
                    Text(
                        ackMark,
                        color = if (msg.ackState == "DELIVERED") BluchatGreen else BluchatTextMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }
    }
}
