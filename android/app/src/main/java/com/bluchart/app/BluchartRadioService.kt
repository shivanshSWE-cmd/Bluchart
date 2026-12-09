package com.bluchart.app

import android.Manifest
import android.app.ForegroundServiceStartNotAllowedException
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

class BluchartRadioService : Service() {

    companion object {
        const val CHANNEL_ID = "bluchart_radio_channel"
        const val NOTIFICATION_ID = 4107
        const val ACTION_START = "com.bluchart.app.ACTION_START_RADIO"
        const val ACTION_UPDATE_PEERS = "com.bluchart.app.ACTION_UPDATE_PEERS"
        const val ACTION_STOP = "com.bluchart.app.ACTION_STOP_RADIO"
        const val EXTRA_PEER_COUNT = "peerCount"
        const val EXTRA_SOS_ACTIVE = "sosActive"
    }

    private var wakeLock: PowerManager.WakeLock? = null
    private var peerCount: Int = 0
    private var sosActive: Boolean = false

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        try {
            val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = powerManager.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "Bluchart::RadioWakeLock"
            ).apply {
                setReferenceCounted(false)
                acquire(10 * 60 * 1000L)
            }
        } catch (_: Exception) {
            wakeLock = null
        }
    }

    private fun hasConnectedDevicePermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true
        }
        val btConnect = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.BLUETOOTH_CONNECT
        ) == PackageManager.PERMISSION_GRANTED
        val btScan = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.BLUETOOTH_SCAN
        ) == PackageManager.PERMISSION_GRANTED
        return btConnect && btScan
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                try {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                } catch (_: Exception) {
                }
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_UPDATE_PEERS -> {
                peerCount = intent.getIntExtra(EXTRA_PEER_COUNT, peerCount)
                sosActive = intent.getBooleanExtra(EXTRA_SOS_ACTIVE, sosActive)
                try {
                    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                    manager.notify(NOTIFICATION_ID, buildNotification())
                } catch (_: Exception) {
                    // POST_NOTIFICATIONS may be denied on Android 13-17
                }
            }
            else -> {
                if (!hasConnectedDevicePermission()) {
                    stopSelf()
                    return START_NOT_STICKY
                }

                peerCount = intent?.getIntExtra(EXTRA_PEER_COUNT, 0) ?: 0
                sosActive = intent?.getBooleanExtra(EXTRA_SOS_ACTIVE, false) ?: false
                val notification = buildNotification()
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        startForeground(
                            NOTIFICATION_ID,
                            notification,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
                        )
                    } else {
                        startForeground(NOTIFICATION_ID, notification)
                    }
                } catch (e: Exception) {
                    // Handles SecurityException & ForegroundServiceStartNotAllowedException on Android 12-17 / One UI 9.0
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && e is ForegroundServiceStartNotAllowedException) {
                        stopSelf()
                        return START_NOT_STICKY
                    }
                    stopSelf()
                    return START_NOT_STICKY
                }
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        wakeLock?.let {
            if (it.isHeld) {
                try {
                    it.release()
                } catch (_: Exception) {
                }
            }
        }
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Bluchart Bluetooth Mesh Radio",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps P2P BLE discovery and mesh relay active offline"
                setShowBadge(false)
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val peerLabel = if (peerCount == 1) "1 peer nearby" else "$peerCount peers nearby"
        val contentText = if (sosActive) {
            "SOS BEACON ACTIVE · $peerLabel"
        } else {
            "Bluchart Radio Active · $peerLabel"
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Bluchart Offline Mesh")
            .setContentText(contentText)
            .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(pendingIntent)
            .build()
    }
}
