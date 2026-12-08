package com.bluchat.app.ble

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.ParcelUuid
import androidx.core.content.ContextCompat
import com.bluchat.app.crypto.BluchatCrypto
import com.bluchat.app.crypto.KeystoreVault
import com.bluchat.app.mesh.MeshRouter
import com.bluchat.app.protocol.ChunkTransferManager
import com.bluchat.app.protocol.GattSchema
import com.bluchat.app.storage.BluchatDatabase
import com.bluchat.app.storage.PeerRecord
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue

data class LivePeerState(
    val nodeId: String,
    val alias: String,
    val rssi: Int,
    val isConnected: Boolean,
    val sessionEstablished: Boolean,
    val lastSeenMs: Long,
    val address: String? = null,
)

/**
 * Simultaneous BLE Central (Scanner + GATT Client) and Peripheral (Advertiser + GATT Server) engine.
 * Operates exclusively over BLE without internet, Wi-Fi, or cellular APIs.
 */
@SuppressLint("MissingPermission")
class BleMeshEngine(
    private val context: Context,
    private val vault: KeystoreVault,
    private val database: BluchatDatabase,
    private val meshRouter: MeshRouter,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val chunkManager = ChunkTransferManager()

    private val bluetoothManager: BluetoothManager? =
        context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    private val bluetoothAdapter: BluetoothAdapter? get() = bluetoothManager?.adapter

    private var gattServer: BluetoothGattServer? = null
    private var advertiser: BluetoothLeAdvertiser? = null
    private var scanner: BluetoothLeScanner? = null
    private var rssiPollJob: Job? = null

    private val clientGatts = ConcurrentHashMap<String, BluetoothGatt>() // deviceAddress -> BluetoothGatt
    private val gattWriteQueues = ConcurrentHashMap<String, ConcurrentLinkedQueue<() -> Unit>>()
    private val gattWriteInFlight = ConcurrentHashMap<String, Boolean>()
    private val negotiatedMtus = ConcurrentHashMap<String, Int>()
    private val addressToNodeId = ConcurrentHashMap<String, String>()
    private val nodeIdToAddress = ConcurrentHashMap<String, String>()
    private val serverSubscribedDevices = ConcurrentHashMap<String, BluetoothDevice>()

    private val _isRunning = MutableStateFlow(false)
    val isRunning: StateFlow<Boolean> = _isRunning.asStateFlow()

    private val _statusText = MutableStateFlow("BLE Mesh Idle")
    val statusText: StateFlow<String> = _statusText.asStateFlow()

    private val _livePeers = MutableStateFlow<List<LivePeerState>>(emptyList())
    val livePeers: StateFlow<List<LivePeerState>> = _livePeers.asStateFlow()

    init {
        meshRouter.transportSendRaw = { recipientNodeIdHex, rawEnvelope, excludeSourceAddress ->
            scope.launch {
                dispatchEnvelope(recipientNodeIdHex, rawEnvelope, excludeSourceAddress)
            }
        }
    }

    fun hasRequiredPermissions(): Boolean {
        val perms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            listOf(
                Manifest.permission.BLUETOOTH_SCAN,
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_ADVERTISE,
            )
        } else {
            listOf(Manifest.permission.ACCESS_FINE_LOCATION)
        }
        return perms.all {
            ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
        }
    }

    @Synchronized
    fun start() {
        if (_isRunning.value) return
        val adapter = bluetoothAdapter
        if (adapter == null || !adapter.isEnabled) {
            _statusText.value = "Bluetooth adapter disabled"
            return
        }
        if (!hasRequiredPermissions()) {
            _statusText.value = "Bluetooth runtime permissions required"
            return
        }

        try {
            startGattServer()
            startAdvertising(adapter)
            startScanning(adapter)
            startRssiPollLoop()
            _isRunning.value = true
            _statusText.value = "BLE Mesh Active (Central + Peripheral)"
            refreshLivePeers()
        } catch (se: SecurityException) {
            _statusText.value = "Permission error: ${se.localizedMessage}"
            stop()
        } catch (t: Throwable) {
            _statusText.value = "BLE start failed: ${t.localizedMessage}"
            stop()
        }
    }

    @Synchronized
    fun stop() {
        _isRunning.value = false
        rssiPollJob?.cancel()
        rssiPollJob = null

        try {
            scanner?.stopScan(scanCallback)
        } catch (_: Throwable) {
        }
        try {
            advertiser?.stopAdvertising(advertiseCallback)
        } catch (_: Throwable) {
        }
        clientGatts.values.forEach { gatt ->
            try {
                gatt.disconnect()
                gatt.close()
            } catch (_: Throwable) {
            }
        }
        clientGatts.clear()
        gattWriteQueues.clear()
        gattWriteInFlight.clear()
        serverSubscribedDevices.clear()
        try {
            gattServer?.close()
        } catch (_: Throwable) {
        }
        gattServer = null
        _statusText.value = "BLE Mesh Stopped"
        refreshLivePeers()
    }

    private fun startGattServer() {
        val mgr = bluetoothManager ?: return
        val server = mgr.openGattServer(context, gattServerCallback) ?: return
        val service = BluetoothGattService(
            GattSchema.BLUCHAT_MESH_SERVICE,
            BluetoothGattService.SERVICE_TYPE_PRIMARY,
        )

        val rxWrite = BluetoothGattCharacteristic(
            GattSchema.CHAR_RX_WRITE,
            BluetoothGattCharacteristic.PROPERTY_WRITE or BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE,
            BluetoothGattCharacteristic.PERMISSION_WRITE,
        )
        val txNotify = BluetoothGattCharacteristic(
            GattSchema.CHAR_TX_NOTIFY,
            BluetoothGattCharacteristic.PROPERTY_READ or BluetoothGattCharacteristic.PROPERTY_NOTIFY,
            BluetoothGattCharacteristic.PERMISSION_READ,
        ).apply { addDescriptor(createCccdDescriptor()) }

        val handshake = BluetoothGattCharacteristic(
            GattSchema.CHAR_HANDSHAKE,
            BluetoothGattCharacteristic.PROPERTY_READ or
                BluetoothGattCharacteristic.PROPERTY_WRITE or
                BluetoothGattCharacteristic.PROPERTY_NOTIFY,
            BluetoothGattCharacteristic.PERMISSION_READ or BluetoothGattCharacteristic.PERMISSION_WRITE,
        ).apply { addDescriptor(createCccdDescriptor()) }

        val ackNotify = BluetoothGattCharacteristic(
            GattSchema.CHAR_ACK_NOTIFY,
            BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE or BluetoothGattCharacteristic.PROPERTY_NOTIFY,
            BluetoothGattCharacteristic.PERMISSION_READ or BluetoothGattCharacteristic.PERMISSION_WRITE,
        ).apply { addDescriptor(createCccdDescriptor()) }

        service.addCharacteristic(rxWrite)
        service.addCharacteristic(txNotify)
        service.addCharacteristic(handshake)
        service.addCharacteristic(ackNotify)
        server.addService(service)
        gattServer = server
    }

    private fun createCccdDescriptor(): BluetoothGattDescriptor =
        BluetoothGattDescriptor(
            GattSchema.CCCD_UUID,
            BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE,
        )

    private fun startAdvertising(adapter: BluetoothAdapter) {
        val adv = adapter.bluetoothLeAdvertiser ?: return
        advertiser = adv
        val identity = vault.getOrCreateIdentity()
        val alias = vault.getDisplayName() ?: "Node"
        val beaconBytes = GattSchema.encodeBeaconPayload(
            nodeIdBytes8 = BluchatCrypto.deriveNodeIdBytes(identity.ed25519Public),
            alias = alias,
        )
        BluchatCrypto.scrub(identity.ed25519Private)
        BluchatCrypto.scrub(identity.x25519Private)

        val settings = AdvertiseSettings.Builder()
            .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_POWER)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
            .setConnectable(true)
            .setTimeout(0)
            .build()

        // Split UUID and 16B manufacturer payload across AdvData + ScanResponse to respect 31B legacy PDU cap.
        val advData = AdvertiseData.Builder()
            .setIncludeDeviceName(false)
            .addServiceUuid(ParcelUuid(GattSchema.BLUCHAT_MESH_SERVICE))
            .build()

        val scanResponse = AdvertiseData.Builder()
            .setIncludeDeviceName(false)
            .addManufacturerData(GattSchema.MANUFACTURER_ID, beaconBytes)
            .build()

        adv.startAdvertising(settings, advData, scanResponse, advertiseCallback)
    }

    private fun startScanning(adapter: BluetoothAdapter) {
        val bleScanner = adapter.bluetoothLeScanner ?: return
        scanner = bleScanner
        val filter = ScanFilter.Builder()
            .setServiceUuid(ParcelUuid(GattSchema.BLUCHAT_MESH_SERVICE))
            .build()
        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_BALANCED)
            .build()
        bleScanner.startScan(listOf(filter), settings, scanCallback)
    }

    private fun startRssiPollLoop() {
        rssiPollJob?.cancel()
        rssiPollJob = scope.launch {
            while (isActive) {
                delay(4_000L)
                chunkManager.purgeStaleTransfers()
                clientGatts.values.forEach { gatt ->
                    try {
                        gatt.readRemoteRssi()
                    } catch (_: Throwable) {
                    }
                }
                refreshLivePeers()
            }
        }
    }

    private val advertiseCallback = object : AdvertiseCallback() {
        override fun onStartFailure(errorCode: Int) {
            _statusText.value = "BLE Advertise error: $errorCode"
        }
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val device = result.device ?: return
            val mfg = result.scanRecord?.getManufacturerSpecificData(GattSchema.MANUFACTURER_ID)
            val beacon = GattSchema.decodeBeaconPayload(mfg) ?: return
            val identity = vault.getOrCreateIdentity()
            val localId = identity.nodeId
            BluchatCrypto.scrub(identity.ed25519Private)
            BluchatCrypto.scrub(identity.x25519Private)
            if (beacon.nodeIdHex == localId) return

            val address = device.address
            addressToNodeId[address] = beacon.nodeIdHex
            nodeIdToAddress[beacon.nodeIdHex] = address

            val existing = database.getPeer(beacon.nodeIdHex)
            database.upsertPeer(
                PeerRecord(
                    nodeId = beacon.nodeIdHex,
                    ed25519Pub = existing?.ed25519Pub ?: ByteArray(0),
                    x25519Pub = existing?.x25519Pub ?: ByteArray(0),
                    displayName = beacon.alias,
                    lastRssi = result.rssi,
                    lastSeen = System.currentTimeMillis(),
                ),
            )
            refreshLivePeers()

            if (!clientGatts.containsKey(address)) {
                connectClient(device)
            }
        }
    }

    private fun connectClient(device: BluetoothDevice) {
        val address = device.address
        val gatt = device.connectGatt(context, false, clientGattCallback, BluetoothDevice.TRANSPORT_LE)
        if (gatt != null) {
            clientGatts[address] = gatt
            negotiatedMtus[address] = 23
        }
    }

    private val clientGattCallback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
            val address = gatt.device.address
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                gatt.requestMtu(GattSchema.PREFERRED_MTU)
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                clientGatts.remove(address)
                gattWriteQueues.remove(address)
                gattWriteInFlight.remove(address)
                try {
                    gatt.close()
                } catch (_: Throwable) {
                }
            }
            refreshLivePeers()
        }

        override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) {
            val address = gatt.device.address
            if (status == BluetoothGatt.GATT_SUCCESS) {
                negotiatedMtus[address] = mtu
            }
            gatt.discoverServices()
        }

        override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
            if (status != BluetoothGatt.GATT_SUCCESS) return
            val service = gatt.getService(GattSchema.BLUCHAT_MESH_SERVICE) ?: return
            val address = gatt.device.address

            listOf(
                GattSchema.CHAR_HANDSHAKE,
                GattSchema.CHAR_TX_NOTIFY,
                GattSchema.CHAR_ACK_NOTIFY,
            ).forEach { charUuid ->
                val ch = service.getCharacteristic(charUuid) ?: return@forEach
                enqueueGattOp(address) {
                    gatt.setCharacteristicNotification(ch, true)
                    val cccd = ch.getDescriptor(GattSchema.CCCD_UUID)
                    if (cccd != null) {
                        writeDescriptorCompat(gatt, cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
                    } else {
                        completeGattOp(address)
                    }
                }
            }

            // Initiate signed Ed25519 + X25519 handshake
            val hsChar = service.getCharacteristic(GattSchema.CHAR_HANDSHAKE)
            if (hsChar != null) {
                val frame = buildLocalHandshakeFrame()
                enqueueGattOp(address) {
                    writeCharacteristicCompat(
                        gatt,
                        hsChar,
                        frame,
                        BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT,
                    )
                }
            }
        }

        override fun onDescriptorWrite(gatt: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            completeGattOp(gatt.device.address)
        }

        override fun onCharacteristicWrite(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            completeGattOp(gatt.device.address)
        }

        @Deprecated("Deprecated in API 33")
        override fun onCharacteristicChanged(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION")
            handleClientNotification(gatt.device.address, characteristic.uuid, characteristic.value ?: return)
        }

        override fun onCharacteristicChanged(
            gatt: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            value: ByteArray,
        ) {
            handleClientNotification(gatt.device.address, characteristic.uuid, value)
        }

        override fun onReadRemoteRssi(gatt: BluetoothGatt, rssi: Int, status: Int) {
            if (status != BluetoothGatt.GATT_SUCCESS) return
            val nodeId = addressToNodeId[gatt.device.address] ?: return
            val existing = database.getPeer(nodeId) ?: return
            database.upsertPeer(existing.copy(lastRssi = rssi, lastSeen = System.currentTimeMillis()))
            refreshLivePeers()
        }
    }

    private val gattServerCallback = object : BluetoothGattServerCallback() {
        override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                serverSubscribedDevices.remove(device.address)
            }
            refreshLivePeers()
        }

        override fun onMtuChanged(device: BluetoothDevice, mtu: Int) {
            negotiatedMtus[device.address] = mtu
        }

        override fun onDescriptorWriteRequest(
            device: BluetoothDevice,
            requestId: Int,
            descriptor: BluetoothGattDescriptor,
            preparedWrite: Boolean,
            responseNeeded: Boolean,
            offset: Int,
            value: ByteArray,
        ) {
            if (descriptor.uuid == GattSchema.CCCD_UUID) {
                serverSubscribedDevices[device.address] = device
            }
            if (responseNeeded) {
                gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
            }
        }

        override fun onCharacteristicWriteRequest(
            device: BluetoothDevice,
            requestId: Int,
            characteristic: BluetoothGattCharacteristic,
            preparedWrite: Boolean,
            responseNeeded: Boolean,
            offset: Int,
            value: ByteArray,
        ) {
            if (responseNeeded) {
                gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
            }
            when (characteristic.uuid) {
                GattSchema.CHAR_HANDSHAKE -> {
                    val peerNodeId = processHandshakeBytes(device.address, value)
                    if (peerNodeId != null) {
                        serverSubscribedDevices[device.address] = device
                        val hsChar = gattServer?.getService(GattSchema.BLUCHAT_MESH_SERVICE)
                            ?.getCharacteristic(GattSchema.CHAR_HANDSHAKE)
                        if (hsChar != null) {
                            notifyDeviceCompat(device, hsChar, buildLocalHandshakeFrame())
                        }
                        scope.launch {
                            meshRouter.flushRelayQueueForPeer(peerNodeId, device.address)
                        }
                    }
                }
                GattSchema.CHAR_RX_WRITE, GattSchema.CHAR_ACK_NOTIFY -> {
                    processIncomingChunkFrame(device.address, value)
                }
            }
        }
    }

    private fun handleClientNotification(address: String, charUuid: java.util.UUID, value: ByteArray) {
        when (charUuid) {
            GattSchema.CHAR_HANDSHAKE -> {
                val peerNodeId = processHandshakeBytes(address, value)
                if (peerNodeId != null) {
                    scope.launch {
                        meshRouter.flushRelayQueueForPeer(peerNodeId, address)
                    }
                }
            }
            GattSchema.CHAR_TX_NOTIFY, GattSchema.CHAR_ACK_NOTIFY -> {
                processIncomingChunkFrame(address, value)
            }
        }
    }

    private fun buildLocalHandshakeFrame(): ByteArray {
        val id = vault.getOrCreateIdentity()
        val frame = GattSchema.buildSignedHandshake(
            ed25519Public = id.ed25519Public,
            x25519Public = id.x25519Public,
            ed25519Private = id.ed25519Private,
        )
        BluchatCrypto.scrub(id.ed25519Private)
        BluchatCrypto.scrub(id.x25519Private)
        return frame
    }

    private fun processHandshakeBytes(address: String, raw: ByteArray): String? {
        val frame = GattSchema.parseAndVerifyHandshake(raw) ?: return null
        val peerNodeId = frame.nodeIdHex
        val local = vault.getOrCreateIdentity()
        if (peerNodeId == local.nodeId) {
            BluchatCrypto.scrub(local.ed25519Private)
            BluchatCrypto.scrub(local.x25519Private)
            return null
        }

        val sessionKey = BluchatCrypto.deriveSessionKey(
            localX25519Private = local.x25519Private,
            peerX25519Public = frame.x25519Public,
            localEd25519Public = local.ed25519Public,
            peerEd25519Public = frame.ed25519Public,
        )
        BluchatCrypto.scrub(local.ed25519Private)
        BluchatCrypto.scrub(local.x25519Private)

        meshRouter.registerSessionKey(peerNodeId, sessionKey)
        BluchatCrypto.scrub(sessionKey)

        addressToNodeId[address] = peerNodeId
        nodeIdToAddress[peerNodeId] = address

        val existing = database.getPeer(peerNodeId)
        database.upsertPeer(
            PeerRecord(
                nodeId = peerNodeId,
                ed25519Pub = frame.ed25519Public,
                x25519Pub = frame.x25519Public,
                displayName = existing?.displayName ?: "Peer-${peerNodeId.take(4)}",
                lastRssi = existing?.lastRssi ?: -65,
                lastSeen = System.currentTimeMillis(),
            ),
        )
        refreshLivePeers()
        return peerNodeId
    }

    private fun processIncomingChunkFrame(sourceAddress: String, rawChunk: ByteArray) {
        when (val result = chunkManager.onChunkReceived(rawChunk)) {
            is ChunkTransferManager.ReceiveResult.Complete -> {
                scope.launch {
                    meshRouter.onIncomingEnvelope(result.payload, sourceAddress)
                }
            }
            is ChunkTransferManager.ReceiveResult.MissingSlices -> {
                // Can log or request selective retransmit on CHAR_ACK_NOTIFY in extended flow
            }
            else -> Unit
        }
    }

    private fun dispatchEnvelope(
        recipientNodeIdHex: String?,
        rawEnvelope: ByteArray,
        excludeSourceAddress: String?,
    ) {
        val transferId = BluchatCrypto.generateRandomBytes(8)
        if (recipientNodeIdHex != null) {
            val targetAddress = nodeIdToAddress[recipientNodeIdHex.uppercase()]
            if (targetAddress != null) {
                sendChunksToAddress(targetAddress, transferId, rawEnvelope)
                return
            }
        }
        // Broadcast/relay across all connected BLE links except the hop we received it from
        val targets = (clientGatts.keys + serverSubscribedDevices.keys).toSet()
        for (addr in targets) {
            if (addr == excludeSourceAddress) continue
            sendChunksToAddress(addr, transferId, rawEnvelope)
        }
    }

    private fun sendChunksToAddress(address: String, transferId8B: ByteArray, rawEnvelope: ByteArray) {
        val mtu = negotiatedMtus[address] ?: 23
        val chunks = chunkManager.splitIntoChunks(transferId8B, rawEnvelope, mtu)

        val gatt = clientGatts[address]
        if (gatt != null) {
            val rxChar = gatt.getService(GattSchema.BLUCHAT_MESH_SERVICE)
                ?.getCharacteristic(GattSchema.CHAR_RX_WRITE) ?: return
            chunks.forEach { chunk ->
                enqueueGattOp(address) {
                    writeCharacteristicCompat(
                        gatt,
                        rxChar,
                        chunk.frameBytes,
                        BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT,
                    )
                }
            }
            return
        }

        val serverDevice = serverSubscribedDevices[address] ?: return
        val txChar = gattServer?.getService(GattSchema.BLUCHAT_MESH_SERVICE)
            ?.getCharacteristic(GattSchema.CHAR_TX_NOTIFY) ?: return
        chunks.forEach { chunk ->
            notifyDeviceCompat(serverDevice, txChar, chunk.frameBytes)
        }
    }

    private fun enqueueGattOp(address: String, op: () -> Unit) {
        val queue = gattWriteQueues.computeIfAbsent(address) { ConcurrentLinkedQueue() }
        queue.add(op)
        drainGattQueue(address)
    }

    private fun completeGattOp(address: String) {
        gattWriteInFlight[address] = false
        drainGattQueue(address)
    }

    @Synchronized
    private fun drainGattQueue(address: String) {
        if (gattWriteInFlight[address] == true) return
        val next = gattWriteQueues[address]?.poll() ?: return
        gattWriteInFlight[address] = true
        try {
            next()
        } catch (_: Throwable) {
            gattWriteInFlight[address] = false
        }
    }

    private fun writeCharacteristicCompat(
        gatt: BluetoothGatt,
        characteristic: BluetoothGattCharacteristic,
        value: ByteArray,
        writeType: Int,
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            gatt.writeCharacteristic(characteristic, value, writeType)
        } else {
            @Suppress("DEPRECATION")
            characteristic.value = value
            @Suppress("DEPRECATION")
            characteristic.writeType = writeType
            @Suppress("DEPRECATION")
            gatt.writeCharacteristic(characteristic)
        }
    }

    private fun writeDescriptorCompat(
        gatt: BluetoothGatt,
        descriptor: BluetoothGattDescriptor,
        value: ByteArray,
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            gatt.writeDescriptor(descriptor, value)
        } else {
            @Suppress("DEPRECATION")
            descriptor.value = value
            @Suppress("DEPRECATION")
            gatt.writeDescriptor(descriptor)
        }
    }

    private fun notifyDeviceCompat(
        device: BluetoothDevice,
        characteristic: BluetoothGattCharacteristic,
        value: ByteArray,
    ) {
        val server = gattServer ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            server.notifyCharacteristicChanged(device, characteristic, false, value)
        } else {
            @Suppress("DEPRECATION")
            characteristic.value = value
            @Suppress("DEPRECATION")
            server.notifyCharacteristicChanged(device, characteristic, false)
        }
    }

    fun refreshLivePeers() {
        val peers = database.getAllPeers().map { p ->
            val addr = nodeIdToAddress[p.nodeId]
            val connected = addr != null && (clientGatts.containsKey(addr) || serverSubscribedDevices.containsKey(addr))
            LivePeerState(
                nodeId = p.nodeId,
                alias = p.displayName,
                rssi = p.lastRssi,
                isConnected = connected,
                sessionEstablished = meshRouter.hasSessionKey(p.nodeId),
                lastSeenMs = p.lastSeen,
                address = addr,
            )
        }
        _livePeers.value = peers
    }
}
