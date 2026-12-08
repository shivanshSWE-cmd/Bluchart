package com.bluchat.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.bluchat.app.ui.BluchatTheme
import com.bluchat.app.ui.ChatScreen
import com.bluchat.app.ui.GroupQrScreen
import com.bluchat.app.ui.OnboardingScreen
import com.bluchat.app.ui.RadarChatsScreen
import com.bluchat.app.viewmodel.BluchatViewModel

private enum class BluchatRoute { ONBOARDING, RADAR, CHAT, GROUP_QR }

class MainActivity : ComponentActivity() {

    private val viewModel: BluchatViewModel by viewModels()

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { results ->
        if (results.values.all { it }) {
            viewModel.startMeshService()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            BluchatTheme {
                val displayName by viewModel.displayName.collectAsState()
                val localNodeId by viewModel.localNodeId.collectAsState()
                val banner by viewModel.statusBanner.collectAsState()
                val snackbarHostState = remember { SnackbarHostState() }

                var route by remember(displayName) {
                    mutableStateOf(
                        if (displayName.isNullOrBlank()) BluchatRoute.ONBOARDING else BluchatRoute.RADAR,
                    )
                }

                LaunchedEffect(banner) {
                    val msg = banner
                    if (!msg.isNullOrBlank()) {
                        snackbarHostState.showSnackbar(msg)
                        viewModel.clearBanner()
                    }
                }

                Scaffold(
                    snackbarHost = { SnackbarHost(snackbarHostState) },
                ) { innerPadding ->
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding),
                    ) {
                        when (route) {
                            BluchatRoute.ONBOARDING -> OnboardingScreen(
                                localNodeId = localNodeId,
                                onContinue = { alias ->
                                    viewModel.setAlias(alias)
                                    requestRuntimePermissions()
                                    route = BluchatRoute.RADAR
                                },
                            )
                            BluchatRoute.RADAR -> RadarChatsScreen(
                                viewModel = viewModel,
                                onOpenChat = { route = BluchatRoute.CHAT },
                                onOpenGroupQr = { route = BluchatRoute.GROUP_QR },
                            )
                            BluchatRoute.CHAT -> ChatScreen(
                                viewModel = viewModel,
                                onBack = { route = BluchatRoute.RADAR },
                            )
                            BluchatRoute.GROUP_QR -> GroupQrScreen(
                                viewModel = viewModel,
                                onBack = { route = BluchatRoute.RADAR },
                            )
                        }
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        if (!viewModel.displayName.value.isNullOrBlank()) {
            requestRuntimePermissions()
        }
    }

    private fun requestRuntimePermissions() {
        val needed = buildList {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(Manifest.permission.BLUETOOTH_SCAN)
                add(Manifest.permission.BLUETOOTH_CONNECT)
                add(Manifest.permission.BLUETOOTH_ADVERTISE)
            } else {
                add(Manifest.permission.ACCESS_FINE_LOCATION)
                add(Manifest.permission.ACCESS_COARSE_LOCATION)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
            add(Manifest.permission.RECORD_AUDIO)
        }
        permissionLauncher.launch(needed.toTypedArray())
    }
}
