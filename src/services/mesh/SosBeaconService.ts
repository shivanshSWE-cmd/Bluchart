import type { SosPayload } from '@/types/packet.types';
import { Logger } from '@/utils/logger';
import { generateUuidV4 } from '@/utils/packetCodec';

export interface OfflineTelemetrySnapshot {
  batteryPercent: number;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
}

export const SosBeaconService = {
  /**
   * Reads battery % and last-known offline GNSS coordinates (no internet required).
   */
  async captureOfflineTelemetry(): Promise<OfflineTelemetrySnapshot> {
    let batteryPercent = 100;
    let latitude: number | null = null;
    let longitude: number | null = null;
    let accuracyMeters: number | null = null;

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const battery = require('expo-battery') as {
        getBatteryLevelAsync?: () => Promise<number>;
      };
      if (typeof battery.getBatteryLevelAsync === 'function') {
        const level = await battery.getBatteryLevelAsync();
        if (level >= 0) {
          batteryPercent = Math.round(level * 100);
        }
      }
    } catch (err) {
      Logger.debug('SosBeaconService', 'Battery module unavailable, defaulting to 100%', err);
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const location = require('expo-location') as {
        getForegroundPermissionsAsync?: () => Promise<{ granted: boolean }>;
        getLastKnownPositionAsync?: () => Promise<{
          coords: { latitude: number; longitude: number; accuracy: number | null };
        } | null>;
      };
      if (
        typeof location.getForegroundPermissionsAsync === 'function' &&
        typeof location.getLastKnownPositionAsync === 'function'
      ) {
        const perm = await location.getForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await location.getLastKnownPositionAsync();
          if (pos) {
            latitude = Number(pos.coords.latitude.toFixed(6));
            longitude = Number(pos.coords.longitude.toFixed(6));
            accuracyMeters = pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null;
          }
        }
      }
    } catch (err) {
      Logger.debug('SosBeaconService', 'Cached GNSS unavailable', err);
    }

    return { batteryPercent, latitude, longitude, accuracyMeters };
  },

  async buildSosPayload(params: {
    senderId: string;
    senderName: string;
    message: string;
  }): Promise<SosPayload> {
    const telemetry = await this.captureOfflineTelemetry();
    return {
      sosId: generateUuidV4(),
      senderId: params.senderId,
      senderName: params.senderName,
      message: params.message.trim() || 'EMERGENCY SOS — Requesting immediate nearby assistance',
      batteryPercent: telemetry.batteryPercent,
      latitude: telemetry.latitude,
      longitude: telemetry.longitude,
      accuracyMeters: telemetry.accuracyMeters,
      timestamp: Date.now(),
    };
  },
};
