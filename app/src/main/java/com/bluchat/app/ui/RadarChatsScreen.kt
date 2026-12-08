package com.bluchat.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bluetooth
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bluchat.app.ble.LivePeerState
import com.bluchat.app.storage.ChatRecord
import com.bluchat.app.viewmodel.BluchatViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RadarChatsScreen(
    viewModel: BluchatViewModel,
    onOpenChat: (chatId: String) -> Unit,
    onOpenGroupQr: () -> Unit,
) {
    val isMeshRunning by viewModel.isMeshRunning.collectAsState()
    val statusText by viewModel.meshStatusText.collectAsState()
    val livePeers by viewModel.livePeers.collectAsState()
    val activeChats by viewModel.activeChats.collectAsState()
    val nowMs by viewModel.nowMs.collectAsState()
    val localNodeId by viewModel.localNodeId.collectAsState()
    val alias by viewModel.displayName.collectAsState()

    Scaffold(
        containerColor = BluchatBg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = BluchatSurface),
                title = {
                    Column {
                        Text("BLUCHAT", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text(
                            "${alias ?: "Node"} • ${localNodeId.take(8)}",
                            color = BluchatTextMuted,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { viewModel.runManualPurge() }) {
                        Icon(Icons.Default.DeleteSweep, contentDescription = "Purge Expired", tint = BluchatAmber)
                    }
                    Switch(
                        checked = isMeshRunning,
                        onCheckedChange = { enabled ->
                            if (enabled) viewModel.startMeshService() else viewModel.stopMeshService()
                        },
                        modifier = Modifier.padding(end = 12.dp),
                    )
                },
            )
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = onOpenGroupQr,
                containerColor = BluchatCyan,
                contentColor = BluchatBg,
            ) {
                Icon(Icons.Default.QrCode2, contentDescription = "Group QR Channels")
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Spacer(Modifier.height(6.dp))
                MeshStatusCard(isMeshRunning = isMeshRunning, statusText = statusText, peerCount = livePeers.size)
            }

            item {
                Text(
                    "NEARBY BLE NODES (${livePeers.size})",
                    color = BluchatCyan,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 1.sp,
                )
            }

            if (livePeers.isEmpty()) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = BluchatSurface),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "Advertising & scanning for nearby Bluchat BLE nodes...",
                            color = BluchatTextMuted,
                            fontSize = 13.sp,
                            modifier = Modifier.padding(16.dp),
                        )
                    }
                }
            } else {
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(livePeers, key = { it.nodeId }) { peer ->
                            PeerRadarCard(peer = peer) {
                                val chatId = viewModel.openDirectChat(peer)
                                onOpenChat(chatId)
                            }
                        }
                    }
                }
            }

            item {
                Spacer(Modifier.height(4.dp))
                Text(
                    "EPHEMERAL CHATS (30H AUTO-WIPE)",
                    color = BluchatAmber,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 1.sp,
                )
            }

            if (activeChats.isEmpty()) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = BluchatSurface),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            "Tap a nearby peer or create an encrypted Group Room via the QR button.",
                            color = BluchatTextMuted,
                            fontSize = 13.sp,
                            modifier = Modifier.padding(16.dp),
                        )
                    }
                }
            } else {
                items(activeChats, key = { it.chatId }) { chat ->
                    ChatListRow(
                        chat = chat,
                        countdown = viewModel.formatRemainingCountdown(chat.expiresAt, nowMs),
                        onClick = {
                            viewModel.selectChat(chat.chatId)
                            onOpenChat(chat.chatId)
                        },
                    )
                }
            }

            item { Spacer(Modifier.height(80.dp)) }
        }
    }
}

@Composable
private fun MeshStatusCard(isMeshRunning: Boolean, statusText: String, peerCount: Int) {
    Card(
        colors = CardDefaults.cardColors(containerColor = BluchatSurface),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(12.dp)
                    .clip(CircleShape)
                    .background(if (isMeshRunning) BluchatGreen else BluchatDanger),
            )
            Spacer(Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(statusText, color = BluchatTextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Text(
                    "Zero internet • Store-and-forward TTL relay • $peerCount node(s) tracked",
                    color = BluchatTextMuted,
                    fontSize = 11.sp,
                )
            }
            Icon(Icons.Default.Bluetooth, contentDescription = null, tint = BluchatCyan)
        }
    }
}

@Composable
private fun PeerRadarCard(peer: LivePeerState, onClick: () -> Unit) {
    val proximity = when {
        peer.rssi >= -60 -> "Immediate (<2m)"
        peer.rssi >= -78 -> "Near (2–8m)"
        else -> "Far (>8m)"
    }
    val signalColor = when {
        peer.rssi >= -60 -> BluchatGreen
        peer.rssi >= -78 -> BluchatCyan
        else -> BluchatAmber
    }

    Card(
        colors = CardDefaults.cardColors(containerColor = BluchatSurfaceAlt),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .width(172.dp)
            .clickable(onClick = onClick),
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    peer.alias,
                    color = BluchatTextPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    modifier = Modifier.weight(1f),
                )
                if (peer.sessionEstablished) {
                    Icon(Icons.Default.Lock, contentDescription = "E2EE Ready", tint = BluchatGreen, modifier = Modifier.size(15.dp))
                }
            }
            Spacer(Modifier.height(4.dp))
            Text(
                peer.nodeId.take(8),
                color = BluchatTextMuted,
                fontFamily = FontFamily.Monospace,
                fontSize = 11.sp,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                "$proximity • ${peer.rssi} dBm",
                color = signalColor,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun ChatListRow(chat: ChatRecord, countdown: String, onClick: () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = BluchatSurface),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                imageVector = if (chat.isGroup) Icons.Default.Group else Icons.Default.Lock,
                contentDescription = null,
                tint = if (chat.isGroup) BluchatAmber else BluchatCyan,
            )
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(chat.title, color = BluchatTextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                Text(
                    if (chat.isGroup) "Encrypted BLE Mesh Group" else "1:1 X25519 Encrypted Session",
                    color = BluchatTextMuted,
                    fontSize = 11.sp,
                )
            }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(BluchatSurfaceAlt)
                    .padding(horizontal = 8.dp, vertical = 4.dp),
            ) {
                Icon(Icons.Default.Timer, contentDescription = null, tint = BluchatAmber, modifier = Modifier.size(13.dp))
                Spacer(Modifier.width(4.dp))
                Text(
                    countdown,
                    color = BluchatAmber,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                )
            }
        }
    }
}
