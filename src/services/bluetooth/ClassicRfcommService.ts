import { Platform } from 'react-native';
import type { MeshPacket } from '@/types/packet.types';
import { Logger } from '@/utils/logger';
import { decodeMeshPacket, encodeMeshPacket } from '@/utils/packetCodec';
import { confirmBluetoothPermissions } from '@/utils/permissionsHelper';
import { Buffer } from 'buffer';

interface ClassicDeviceHandle {
  address: string;
  name?: string;
  isConnected(): Promise<boolean>;
  write(data: string): Promise<boolean>;
  disconnect(): Promise<boolean>;
  onDataReceived(cb: (event: { data: string }) => void): { remove: () => void };
}

interface ClassicModuleApi {
  isBluetoothEnabled(): Promise<boolean>;
  getBondedDevices(): Promise<ClassicDeviceHandle[]>;
  connectToDevice(address: string, options?: Record<string, unknown>): Promise<ClassicDeviceHandle>;
  accept?(options?: Record<string, unknown>): Promise<ClassicDeviceHandle>;
  cancelAccept?(): Promise<void>;
}

export interface RfcommTransferStats {
  bytesTransferred: number;
  durationMs: number;
  throughputKbps: number;
  socketClosed: boolean;
}

class ClassicRfcommServiceImpl {
  private classicApi: ClassicModuleApi | null = null;
  private activeSockets = new Map<string, ClassicDeviceHandle>();
  private listenerSubs = new Map<string, { remove: () => void }>();

  /**
   * Explicitly initializes the Bluetooth Classic native module strictly after
   * PermissionsAndroid.requestMultiple() confirmation on Android.
   */
  async initialize(promptForPermissions = true): Promise<boolean> {
    const api = await this.ensureClassicApi(promptForPermissions);
    return api !== null;
  }

  private async ensureClassicApi(promptForPermissions = true): Promise<ClassicModuleApi | null> {
    if (Platform.OS !== 'android') {
      return null;
    }
    const permStatus = await confirmBluetoothPermissions(promptForPermissions);
    if (!permStatus.bluetoothGranted) {
      Logger.warn('ClassicRfcommService', 'Skipped Bluetooth Classic init: permissions not granted');
      return null;
    }
    if (this.classicApi) {
      return this.classicApi;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('react-native-bluetooth-classic') as {
        default?: ClassicModuleApi;
      } & ClassicModuleApi;
      this.classicApi = mod.default ?? mod;
      return this.classicApi;
    } catch (error) {
      Logger.warn('ClassicRfcommService', 'Bluetooth Classic native module unavailable', error);
      return null;
    }
  }

  /**
   * Spins up an RFCOMM socket on demand, executes high-throughput packet transmission,
   * and immediately tears down the socket after completion to conserve battery.
   */
  async transmitPacketsAndTeardown(
    btAddress: string,
    packets: MeshPacket[],
    onProgress?: (sentCount: number, totalCount: number) => void
  ): Promise<RfcommTransferStats> {
    const startMs = Date.now();
    let bytesTransferred = 0;
    const permStatus = await confirmBluetoothPermissions(false);
    if (!permStatus.bluetoothGranted) {
      throw new Error('Bluetooth & Location permissions required for RFCOMM file transfer');
    }
    const api = await this.ensureClassicApi(false);

    if (!api) {
      throw new Error('Bluetooth Classic RFCOMM radio unavailable on current runtime');
    }

    let device: ClassicDeviceHandle | null = null;
    try {
      device = await api.connectToDevice(btAddress, {
        CONNECTOR_TYPE: 'rfcomm',
        DELIMITER: '\n',
        CHARSET: 'utf-8',
      });
      this.activeSockets.set(btAddress, device);

      for (let i = 0; i < packets.length; i += 1) {
        const encoded = encodeMeshPacket(packets[i]);
        const line = `${Buffer.from(encoded).toString('base64')}\n`;
        const ok = await device.write(line);
        if (!ok) {
          throw new Error(`RFCOMM write failed at packet ${i + 1}/${packets.length}`);
        }
        bytesTransferred += encoded.length;
        onProgress?.(i + 1, packets.length);
      }

      const durationMs = Math.max(1, Date.now() - startMs);
      const throughputKbps = Number(((bytesTransferred / 1024) / (durationMs / 1000)).toFixed(1));
      return {
        bytesTransferred,
        durationMs,
        throughputKbps,
        socketClosed: true,
      };
    } finally {
      await this.teardownSocket(btAddress, device);
    }
  }

  /**
   * Accepts an incoming RFCOMM stream for files/voice notes and routes framed packets to handler.
   */
  async startAcceptLoop(onPacket: (packet: MeshPacket) => Promise<void>): Promise<void> {
    const api = await this.ensureClassicApi(false);
    if (!api || typeof api.accept !== 'function') {
      return;
    }

    try {
      const device = await api.accept({
        CONNECTOR_TYPE: 'rfcomm',
        DELIMITER: '\n',
        CHARSET: 'utf-8',
      });
      this.activeSockets.set(device.address, device);
      const sub = device.onDataReceived(async (event) => {
        try {
          const raw = Uint8Array.from(Buffer.from(event.data.trim(), 'base64'));
          const packet = decodeMeshPacket(raw);
          await onPacket(packet);
        } catch (err) {
          Logger.warn('ClassicRfcommService', 'Failed parsing inbound RFCOMM packet', err);
        }
      });
      this.listenerSubs.set(device.address, sub);
    } catch (error) {
      Logger.debug('ClassicRfcommService', 'RFCOMM accept loop stopped/unavailable', error);
    }
  }

  async teardownSocket(btAddress: string, explicitDevice?: ClassicDeviceHandle | null): Promise<void> {
    const sub = this.listenerSubs.get(btAddress);
    if (sub) {
      sub.remove();
      this.listenerSubs.delete(btAddress);
    }

    const handle = explicitDevice ?? this.activeSockets.get(btAddress);
    this.activeSockets.delete(btAddress);
    if (handle) {
      try {
        const connected = await handle.isConnected();
        if (connected) {
          await handle.disconnect();
        }
      } catch (err) {
        Logger.debug('ClassicRfcommService', `Socket teardown error for ${btAddress}`, err);
      }
    }
  }

  async teardownAll(): Promise<void> {
    for (const addr of Array.from(this.activeSockets.keys())) {
      await this.teardownSocket(addr);
    }
  }
}

export const ClassicRfcommService = new ClassicRfcommServiceImpl();
