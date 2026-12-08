package com.bluchat.app

import android.app.Application
import com.bluchat.app.ble.BleMeshEngine
import com.bluchat.app.crypto.KeystoreVault
import com.bluchat.app.mesh.MeshRouter
import com.bluchat.app.storage.BluchatDatabase
import com.bluchat.app.storage.EncryptedMediaStore
import com.bluchat.app.storage.EphemeralPurgeWorker

class BluchatApplication : Application() {

    lateinit var vault: KeystoreVault
        private set
    lateinit var mediaStore: EncryptedMediaStore
        private set
    lateinit var database: BluchatDatabase
        private set
    lateinit var meshRouter: MeshRouter
        private set
    lateinit var bleMeshEngine: BleMeshEngine
        private set

    override fun onCreate() {
        super.onCreate()
        vault = KeystoreVault(this)
        val mediaKey = vault.getOrCreateMediaMasterKey()
        mediaStore = EncryptedMediaStore(this, mediaKey)
        database = BluchatDatabase(this, vault, mediaStore)

        // On-launch ephemeral purge verification (> 30 hours deleted & zero-overwritten)
        database.purgeExpiredRecords(System.currentTimeMillis())
        EphemeralPurgeWorker.schedule(this)

        meshRouter = MeshRouter(vault, database, mediaStore)
        bleMeshEngine = BleMeshEngine(this, vault, database, meshRouter)
    }
}
