package com.bluchat.app.storage

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.bluchat.app.BluchatApplication
import java.util.concurrent.TimeUnit

class EphemeralPurgeWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val app = applicationContext as? BluchatApplication ?: return Result.failure()
        app.database.purgeExpiredRecords(System.currentTimeMillis())
        return Result.success()
    }

    companion object {
        private const val WORK_NAME = "bluchat_30h_ephemeral_purge"

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<EphemeralPurgeWorker>(15, TimeUnit.MINUTES)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request,
            )
        }
    }
}
