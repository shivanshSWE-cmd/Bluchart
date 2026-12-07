import { Buffer } from 'buffer';
import { Platform } from 'react-native';
import type { BleManager, Device, Subscription } from 'react-native-ble-plx';
import type { BleManufacturerBeacon, MeshPacket } from '@/types/packet.types';
import { Logger } from '@/utils/logger';
import {
  BLUCHART_ACK_CHAR_UUID,
  BLUCHART_PROTOCOL_VERSION,
  BLUCHART_RX_CHAR_UUID,
  BLUCHART_SERVICE_UUID,
  BLUCHART_TX_CHAR_UUID,
  decodeBleBeaconPayload,
  decodeMeshPacket,
  encodeBleBeaconPayload,
  encodeMeshPacket,
} from '@/utils/packetCodec';

export const TARGET_BLE_MTU = 512;

export interface DiscoveredBlePeer {
  bleDeviceId: string;
  nodeId: string;
  rssi: number;
  beacon: BleManufacturerBeacon;
  discoveredAt: number;
}

export interface BleServiceCallbacks {
  onPeerDiscovered?: (peer: DiscoveredBlePeer) => void;
  onPacketReceived?: (packet: MeshPacket, rssi: number) => void;
  onRadioStateChanged?: (poweredOn: boolean) => void;
}

class BleManagerServiceImpl {
  private manager: BleManager | null = null;
  private stateSub: Subscription | null = null;
  private connectedDevices = new Map<string, Device>();
  private nodeToBleId = new Map<string, string>();
  private activeScan = false;
  private callbacks: BleServiceCallbacks = {};
  private localBeaconPayloadBase64 = '';

  configureCallbacks(callbacks: BleServiceCallbacks): void {
    this.callbacks = callbacks;
  }

  private ensureManager(): BleManager | null {
    if (this.manager) {
      return this.manager;
    }
    if (Platform.OS === 'web') {
      return null;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const blePlx = require('react-native-ble-plx') as { BleManager: new () => BleManager };
      this.manager = new blePlx.BleManager();
      this.stateSub = this.manager.onStateChange((state) => {
        const poweredOn = state === 'PoweredOn';
        this.callbacks.onRadioStateChanged?.(poweredOn);
        if (poweredOn && this.activeScan) {
          this.beginNativeScan(this.manager!);
        }
      }, true);
      return this.manager;
    } catch (error) {
      Logger.warn('BleManagerService', 'Native BLE Plx manager unavailable in current runtime', error);
      return null;
    }
  }

  updateLocalBeacon(params: {
    nodeId: string;
    displayName: string;
    sos: boolean;
    meshEnabled: boolean;
  }): string {
    const bytes = encodeBleBeaconPayload({
      protocolVersion: BLUCHART_PROTOCOL_VERSION,
      nodeIdHash: params.nodeId.slice(0, 12),
      flags: {
        online: true,
        sos: params.sos,
        meshEnabled: params.meshEnabled,
      },
      displayNamePrefix: params.displayName.slice(0, 8),
    });
    this.localBeaconPayloadBase64 = Buffer.from(bytes).toString('base64');
    return this.localBeaconPayloadBase64;
  }

  getLocalBeaconBase64(): string {
    return this.localBeaconPayloadBase64;
  }

  async startScanning(): Promise<void> {
    const mgr = this.ensureManager();
    this.activeScan = true;
    if (!mgr) {
      return;
    }
    try {
      const state = await mgr.state();
      if (state === 'PoweredOn') {
        this.beginNativeScan(mgr);
      } else {
        Logger.info('BleManagerService', `BLE radio state is ${state}; scan armed for PoweredOn`);
      }
    } catch (err) {
      Logger.warn('BleManagerService', 'Unable to query BLE state for scanning', err);
    }
  }

  private beginNativeScan(mgr: BleManager): void {
    try {
      mgr.stopDeviceScan();
    } catch {
      // Ignore if not currently scanning
    }
    try {
      mgr.startDeviceScan(
      [BLUCHART_SERVICE_UUID],
      { allowDuplicates: true },
      (error, device) => {
        if (error) {
          Logger.warn('BleManagerService', 'BLE scan error', error);
          return;
        }
        if (!device) {
          return;
        }
        const rssi = typeof device.rssi === 'number' ? device.rssi : -85;
        let beacon: BleManufacturerBeacon;

        if (device.manufacturerData) {
          try {
            const raw = Uint8Array.from(Buffer.from(device.manufacturerData, 'base64'));
            // Android includes 2-byte company ID prefix in manufacturerData when broadcast externally
            const payload = raw.length >= 18 ? raw.subarray(2, 18) : raw.subarray(0, 16);
            beacon = decodeBleBeaconPayload(payload);
          } catch {
            beacon = {
              protocolVersion: BLUCHART_PROTOCOL_VERSION,
              nodeIdHash: device.id.replace(/[^a-fA-F0-9]/g, '').padEnd(12, '0').slice(0, 12).toUpperCase(),
              flags: { online: true, sos: false, meshEnabled: true },
              displayNamePrefix: (device.name ?? 'Bluchart').slice(0, 8),
            };
          }
        } else {
          beacon = {
            protocolVersion: BLUCHART_PROTOCOL_VERSION,
            nodeIdHash: device.id.replace(/[^a-fA-F0-9]/g, '').padEnd(12, '0').slice(0, 12).toUpperCase(),
            flags: { online: true, sos: false, meshEnabled: true },
            displayNamePrefix: (device.name ?? 'Bluchart').slice(0, 8),
          };
        }

        const nodeId = beacon.nodeIdHash.padEnd(16, '0').slice(0, 16);
        this.nodeToBleId.set(nodeId, device.id);

          this.callbacks.onPeerDiscovered?.({
            bleDeviceId: device.id,
            nodeId,
            rssi,
            beacon,
            discoveredAt: Date.now(),
          });
        }
      );
    } catch (scanErr) {
      Logger.warn('BleManagerService', 'startDeviceScan failed', scanErr);
    }
  }

  stopScanning(): void {
    this.activeScan = false;
    if (this.manager) {
      try {
        this.manager.stopDeviceScan();
      } catch (err) {
        Logger.debug('BleManagerService', 'stopDeviceScan error', err);
      }
    }
  }

  async connectAndNegotiateMtu(nodeId: string, bleDeviceId: string): Promise<Device | null> {
    const mgr = this.ensureManager();
    if (!mgr) {
      return null;
    }

    const existing = this.connectedDevices.get(nodeId);
    if (existing) {
      const isConn = await existing.isConnected();
      if (isConn) {
        return existing;
      }
    }

    const connected = await mgr.connectToDevice(bleDeviceId, { autoConnect: false });
    const mtuDevice = await connected.requestMTU(TARGET_BLE_MTU);
    await mtuDevice.discoverAllServicesAndCharacteristics();

    this.connectedDevices.set(nodeId, mtuDevice);
    this.nodeToBleId.set(nodeId, bleDeviceId);

    mtuDevice.monitorCharacteristicForService(
      BLUCHART_SERVICE_UUID,
      BLUCHART_RX_CHAR_UUID,
      (error, char) => {
        if (error || !char?.value) {
          return;
        }
        try {
          const decodedBytes = Uint8Array.from(Buffer.from(char.value, 'base64'));
          const packet = decodeMeshPacket(decodedBytes);
          this.callbacks.onPacketReceived?.(packet, -62);
        } catch (parseErr) {
          Logger.warn('BleManagerService', 'Failed decoding RX_CHAR packet', parseErr);
        }
      }
    );

    mtuDevice.monitorCharacteristicForService(
      BLUCHART_SERVICE_UUID,
      BLUCHART_ACK_CHAR_UUID,
      (error, char) => {
        if (error || !char?.value) {
          return;
        }
        try {
          const decodedBytes = Uint8Array.from(Buffer.from(char.value, 'base64'));
          const packet = decodeMeshPacket(decodedBytes);
          this.callbacks.onPacketReceived?.(packet, -62);
        } catch (parseErr) {
          Logger.warn('BleManagerService', 'Failed decoding ACK_CHAR packet', parseErr);
        }
      }
    );

    return mtuDevice;
  }

  async sendPacketOverGatt(targetNodeId: string, packet: MeshPacket): Promise<boolean> {
    const device = this.connectedDevices.get(targetNodeId);
    if (!device) {
      const bleId = this.nodeToBleId.get(targetNodeId);
      if (!bleId) {
        return false;
      }
      const connected = await this.connectAndNegotiateMtu(targetNodeId, bleId);
      if (!connected) {
        return false;
      }
    }

    const activeDevice = this.connectedDevices.get(targetNodeId);
    if (!activeDevice) {
      return false;
    }

    const wireBytes = encodeMeshPacket(packet);
    if (wireBytes.length > TARGET_BLE_MTU) {
      Logger.warn(
        'BleManagerService',
        `Packet ${packet.packetId} (${wireBytes.length}B) exceeds BLE MTU ${TARGET_BLE_MTU}B; chunk/RFCOMM recommended`
      );
    }

    const charUuid = packet.type === 'ACK' ? BLUCHART_ACK_CHAR_UUID : BLUCHART_TX_CHAR_UUID;
    const base64Payload = Buffer.from(wireBytes).toString('base64');
    await activeDevice.writeCharacteristicWithResponseForService(
      BLUCHART_SERVICE_UUID,
      charUuid,
      base64Payload
    );
    return true;
  }

  getConnectedNodeIds(): string[] {
    return Array.from(this.connectedDevices.keys());
  }

  isScanning(): boolean {
    return this.activeScan;
  }

  async destroy(): Promise<void> {
    this.stopScanning();
    for (const device of this.connectedDevices.values()) {
      try {
        await device.cancelConnection();
      } catch {
        // Ignore teardown error
      }
    }
    this.connectedDevices.clear();
    this.stateSub?.remove();
    this.stateSub = null;
    if (this.manager) {
      await this.manager.destroy();
      this.manager = null;
    }
  }
}

export const BleManagerService = new BleManagerServiceImpl();
