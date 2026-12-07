import { PermissionsAndroid, Platform, type Permission } from 'react-native';
import { Logger } from '@/utils/logger';

export interface RadioPermissionStatus {
  granted: boolean;
  bluetoothGranted: boolean;
  deniedPermissions: string[];
}

const getAndroidSdkVersion = (): number => {
  if (Platform.OS !== 'android') {
    return 0;
  }
  return typeof Platform.Version === 'number'
    ? Platform.Version
    : parseInt(String(Platform.Version), 10) || 0;
};

/**
 * Returns core Bluetooth permissions required for BLE/RFCOMM scanning & connection:
 * - Android 12–17 (API 31+): BLUETOOTH_SCAN (neverForLocation), BLUETOOTH_CONNECT, BLUETOOTH_ADVERTISE
 * - Android 8.0–11 (API 26–30): ACCESS_FINE_LOCATION
 */
export const getRequiredBluetoothPermissions = (): Permission[] => {
  if (Platform.OS !== 'android') {
    return [];
  }

  const sdkInt = getAndroidSdkVersion();
  const candidates: Array<Permission | undefined> = [];

  if (sdkInt >= 31) {
    candidates.push(
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE
    );
  } else {
    candidates.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  }

  return candidates.filter((perm): perm is Permission => Boolean(perm));
};

/**
 * Computes all Android radio permissions including optional GNSS location, notifications, and PTT audio.
 */
export const getRequiredAndroidRadioPermissions = (): Permission[] => {
  if (Platform.OS !== 'android') {
    return [];
  }

  const sdkInt = getAndroidSdkVersion();
  const list: Array<Permission | undefined> = [
    ...getRequiredBluetoothPermissions(),
    sdkInt >= 31 ? PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION : undefined,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ];

  if (sdkInt >= 33) {
    list.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }

  return list.filter((perm): perm is Permission => Boolean(perm));
};

/**
 * Checks whether required Bluetooth permissions are already granted.
 */
export const checkBluetoothPermissions = async (): Promise<boolean> => {
  if (Platform.OS !== 'android') {
    return true;
  }
  try {
    const required = getRequiredBluetoothPermissions();
    if (required.length === 0) {
      return true;
    }
    const checks = await Promise.all(
      required.map((perm) => PermissionsAndroid.check(perm))
    );
    return checks.every(Boolean);
  } catch (error) {
    Logger.warn('permissionsHelper', 'checkBluetoothPermissions failed', error);
    return false;
  }
};

/**
 * Explicitly requests core Bluetooth permissions via PermissionsAndroid.requestMultiple().
 */
export const requestBluetoothPermissions = async (): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, bluetoothGranted: true, deniedPermissions: [] };
  }

  try {
    const required = getRequiredBluetoothPermissions();
    const results = await PermissionsAndroid.requestMultiple(required);
    const deniedPermissions = required.filter(
      (perm) => results[perm] !== PermissionsAndroid.RESULTS.GRANTED
    );
    const bluetoothGranted = deniedPermissions.length === 0;
    return {
      granted: bluetoothGranted,
      bluetoothGranted,
      deniedPermissions,
    };
  } catch (error) {
    Logger.warn('permissionsHelper', 'requestBluetoothPermissions failed', error);
    return {
      granted: false,
      bluetoothGranted: false,
      deniedPermissions: getRequiredBluetoothPermissions(),
    };
  }
};

/**
 * Requests all required Android Bluetooth, Location, Notification, and Audio permissions safely.
 */
export const requestAllRadioPermissions = async (): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, bluetoothGranted: true, deniedPermissions: [] };
  }

  try {
    const btRequired = getRequiredBluetoothPermissions();
    const required = getRequiredAndroidRadioPermissions();
    const results = await PermissionsAndroid.requestMultiple(required);
    const deniedPermissions = required.filter(
      (perm) => results[perm] !== PermissionsAndroid.RESULTS.GRANTED
    );
    const bluetoothGranted = btRequired.every(
      (perm) => results[perm] === PermissionsAndroid.RESULTS.GRANTED
    );

    return {
      granted: deniedPermissions.length === 0,
      bluetoothGranted,
      deniedPermissions,
    };
  } catch (error) {
    Logger.warn('permissionsHelper', 'requestAllRadioPermissions failed', error);
    return {
      granted: false,
      bluetoothGranted: false,
      deniedPermissions: getRequiredAndroidRadioPermissions(),
    };
  }
};

/**
 * Checks whether all radio permissions are currently granted.
 */
export const checkRadioPermissions = async (): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, bluetoothGranted: true, deniedPermissions: [] };
  }

  try {
    const btRequired = getRequiredBluetoothPermissions();
    const required = getRequiredAndroidRadioPermissions();
    const entries = await Promise.all(
      required.map(async (perm) => ({
        perm,
        ok: await PermissionsAndroid.check(perm),
      }))
    );

    const deniedPermissions = entries.filter((c) => !c.ok).map((c) => c.perm);
    const bluetoothGranted = btRequired.every((p) => !deniedPermissions.includes(p));

    return {
      granted: deniedPermissions.length === 0,
      bluetoothGranted,
      deniedPermissions,
    };
  } catch (error) {
    Logger.warn('permissionsHelper', 'checkRadioPermissions failed', error);
    return {
      granted: false,
      bluetoothGranted: false,
      deniedPermissions: getRequiredAndroidRadioPermissions(),
    };
  }
};
