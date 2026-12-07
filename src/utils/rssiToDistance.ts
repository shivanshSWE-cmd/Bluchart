import type { ProximityRing } from '@/types/peer.types';

const TX_POWER_DBM = -59;
const PATH_LOSS_EXPONENT = 2.4;

/**
 * Estimates physical distance in meters using the log-distance path loss model.
 */
export const rssiToDistance = (rssi: number): number => {
  if (rssi >= 0) {
    return 0.5;
  }
  const ratio = (TX_POWER_DBM - rssi) / (10 * PATH_LOSS_EXPONENT);
  const meters = Math.pow(10, ratio);
  return Math.max(0.5, Math.min(100, Number(meters.toFixed(1))));
};

/**
 * Maps BLE RSSI dBm into the three concentric Sonar Radar rings.
 */
export const rssiToProximityRing = (rssi: number): ProximityRing => {
  if (rssi > -60) {
    return 'immediate';
  }
  if (rssi >= -75) {
    return 'near';
  }
  return 'edge';
};

/**
 * Computes 1..4 signal bars from RSSI dBm.
 */
export const rssiToSignalBars = (rssi: number): 1 | 2 | 3 | 4 => {
  if (rssi >= -58) return 4;
  if (rssi >= -70) return 3;
  if (rssi >= -82) return 2;
  return 1;
};

/**
 * Computes a stable polar angle (radians) from a nodeId so peers remain spatially anchored on the radar.
 */
export const nodeIdToRadarAngle = (nodeId: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < nodeId.length; i += 1) {
    hash ^= nodeId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) / 0xffffffff;
  return normalized * Math.PI * 2;
};

/**
 * Maps RSSI into normalized radar radius [0.18 .. 0.92] matching the 3 concentric rings.
 */
export const rssiToRadarRadius = (rssi: number, isDirect: boolean): number => {
  if (!isDirect) {
    return 0.86;
  }
  const clamped = Math.max(-98, Math.min(-38, rssi));
  const normalized = (-38 - clamped) / 60;
  return 0.18 + normalized * 0.72;
};
