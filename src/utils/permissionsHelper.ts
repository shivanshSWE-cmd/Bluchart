import { PermissionsAndroid, Platform, type Permission } from 'react-native';
import { Logger } from '@/utils/logger';

export interface RadioPermissionStatus {
  granted: boolean;
  bluetoothGranted: boolean;
  deniedPermissions: string[];
}

const permConstant = (
  key: keyof typeof PermissionsAndroid.PERMISSIONS,
  fallback: string
): Permission => {
  return (PermissionsAndroid.PERMISSIONS?.[key] ?? fallback) as Permission;
};

let inFlightPermissionRequest: Promise<RadioPermissionStatus> | null = null;

const getAndroidSdkVersion = (): number => {
  if (Platform.OS !== 'android') {
    return 0;
  }
  return typeof Platform.Version === 'number'
    ? Platform.Version
    : parseInt(String(Platform.Version), 10) || 0;
};

/**
 * Returns core Bluetooth & Location permissions required before instantiating BLE / RFCOMM managers:
 * - Android 12–17 (API 31+): BLUETOOTH_SCAN, BLUETOOTH_CONNECT, BLUETOOTH_ADVERTISE, ACCESS_FINE_LOCATION
 * - Android 8.0–11 (API 26–30): ACCESS_FINE_LOCATION
 */
export const getRequiredBluetoothPermissions = (): Permission[] => {
  if (Platform.OS !== 'android') {
    return [];
  }

  const sdkInt = getAndroidSdkVersion();
  const fineLocation = permConstant('ACCESS_FINE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION');

  if (sdkInt >= 31) {
    return [
      permConstant('BLUETOOTH_SCAN', 'android.permission.BLUETOOTH_SCAN'),
      permConstant('BLUETOOTH_CONNECT', 'android.permission.BLUETOOTH_CONNECT'),
      permConstant('BLUETOOTH_ADVERTISE', 'android.permission.BLUETOOTH_ADVERTISE'),
      fineLocation,
    ];
  }

  return [fineLocation];
};

/**
 * Computes all Android radio permissions including notifications and PTT audio.
 */
export const getRequiredAndroidRadioPermissions = (): Permission[] => {
  if (Platform.OS !== 'android') {
    return [];
  }

  const sdkInt = getAndroidSdkVersion();
  const list: Permission[] = [
    ...getRequiredBluetoothPermissions(),
    permConstant('RECORD_AUDIO', 'android.permission.RECORD_AUDIO'),
  ];

  if (sdkInt >= 33) {
    list.push(permConstant('POST_NOTIFICATIONS', 'android.permission.POST_NOTIFICATIONS'));
  }

  return Array.from(new Set(list));
};

/**
 * Checks whether required Bluetooth + Location permissions are already granted without prompting.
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
 * Explicitly requests core Bluetooth & Location permissions via PermissionsAndroid.requestMultiple().
 * Deduplicates overlapping requests so Android 12-17 system dialogs never collide.
 */
export const requestBluetoothPermissions = async (): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, bluetoothGranted: true, deniedPermissions: [] };
  }
  if (inFlightPermissionRequest) {
    return inFlightPermissionRequest;
  }

  inFlightPermissionRequest = (async () => {
    try {
      const required = getRequiredBluetoothPermissions();
      const results = await PermissionsAndroid.requestMultiple(required);
      const grantedResult = PermissionsAndroid.RESULTS?.GRANTED ?? 'granted';
      const deniedPermissions = required.filter((perm) => results[perm] !== grantedResult);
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
    } finally {
      inFlightPermissionRequest = null;
    }
  })();

  return inFlightPermissionRequest;
};

/**
 * Strict permission gate used prior to lazy native BLE / Classic instantiation.
 * Verifies current OS grants and, when [promptIfMissing] is true, awaits PermissionsAndroid.requestMultiple().
 */
export const confirmBluetoothPermissions = async (
  promptIfMissing = true
): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, bluetoothGranted: true, deniedPermissions: [] };
  }

  const alreadyGranted = await checkBluetoothPermissions();
  if (alreadyGranted) {
    return { granted: true, bluetoothGranted: true, deniedPermissions: [] };
  }

  if (!promptIfMissing) {
    return {
      granted: false,
      bluetoothGranted: false,
      deniedPermissions: getRequiredBluetoothPermissions(),
    };
  }

  return requestBluetoothPermissions();
};

/**
 * Requests all required Android Bluetooth, Location, Notification, and Audio permissions safely.
 */
export const requestAllRadioPermissions = async (): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, bluetoothGranted: true, deniedPermissions: [] };
  }
  if (inFlightPermissionRequest) {
    return inFlightPermissionRequest;
  }

  inFlightPermissionRequest = (async () => {
    try {
      const btRequired = getRequiredBluetoothPermissions();
      const required = getRequiredAndroidRadioPermissions();
      const results = await PermissionsAndroid.requestMultiple(required);
      const grantedResult = PermissionsAndroid.RESULTS?.GRANTED ?? 'granted';
      const deniedPermissions = required.filter((perm) => results[perm] !== grantedResult);
      const bluetoothGranted = btRequired.every((perm) => results[perm] === grantedResult);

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
    } finally {
      inFlightPermissionRequest = null;
    }
  })();

  return inFlightPermissionRequest;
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
