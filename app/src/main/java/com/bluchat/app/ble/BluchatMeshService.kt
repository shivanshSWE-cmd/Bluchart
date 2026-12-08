package com.bluchat.app.ble

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.bluchat.app.BluchatApplication

/**
 * Foreground Service keeping BLE Central + Peripheral GATT Mesh alive reliably across Android 8–17.
 */
class BluchatMeshService : Service() {

    companion object {
        const val CHANNEL_ID = "bluchat_ble_mesh"
        const val NOTIFICATION_ID = 7070
        const val ACTION_START = "com.bluchat.app.action.START_MESH"
        const val ACTION_STOP = "com.bluchat.app.action.STOP_MESH"

        fun start(context: Context) {
            val intent = Intent(context, BluchatMeshService::class.java).apply {
                action = ACTION_START
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (_: Throwable) {
                // Gracefully degrade if OS restricts background FGS start until UI resumes
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, BluchatMeshService::class.java).apply {
                action = ACTION_STOP
            }
            try {
                context.stopService(intent)
            } catch (_: Throwable) {
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val app = applicationContext as? BluchatApplication
        if (intent?.action == ACTION_STOP) {
            app?.bleMeshEngine?.stop()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        val notification = buildNotification()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceCompat.startForeground(
                    this,
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE,
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (_: Throwable) {
            stopSelf()
            return START_NOT_STICKY
        }

        app?.bleMeshEngine?.start()
        return START_STICKY
    }

    override fun onDestroy() {
        (applicationContext as? BluchatApplication)?.bleMeshEngine?.stop()
        super.onDestroy()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Bluchat BLE Mesh",
                    NotificationManager.IMPORTANCE_LOW,
                ).apply {
                    description = "Keeps offline Bluetooth mesh discovery and relaying active"
                }
                nm.createNotificationChannel(channel)
            }
        }
    }

    private fun buildNotification(): Notification =
        NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
            .setContentTitle("Bluchat Offline Mesh Active")
            .setContentText("BLE Central + Peripheral • 30h Ephemeral Encryption")
            .setOngoing(true)
            .setSilent(true)
            .build()
}
