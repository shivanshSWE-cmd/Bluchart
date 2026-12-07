import { PermissionsAndroid, Platform, type Permission } from 'react-native';

export interface RadioPermissionStatus {
  granted: boolean;
  deniedPermissions: string[];
}

/**
 * Computes required Android runtime permissions by API level (API 26-34+).
 */
export const getRequiredAndroidRadioPermissions = (): Permission[] => {
  if (Platform.OS !== 'android') {
    return [];
  }

  const sdkInt = typeof Platform.Version === 'number' ? Platform.Version : parseInt(String(Platform.Version), 10);
  const permissions: Permission[] = [
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  ];

  if (sdkInt >= 31) {
    permissions.push(
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE
    );
  }

  if (sdkInt >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
    permissions.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }

  return permissions;
};

/**
 * Requests all required Android Bluetooth, Location, Notification, and Audio permissions in one flow.
 */
export const requestAllRadioPermissions = async (): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, deniedPermissions: [] };
  }

  const required = getRequiredAndroidRadioPermissions();
  const results = await PermissionsAndroid.requestMultiple(required);
  const deniedPermissions = required.filter(
    (perm) => results[perm] !== PermissionsAndroid.RESULTS.GRANTED
  );

  return {
    granted: deniedPermissions.length === 0,
    deniedPermissions,
  };
};

/**
 * Checks whether all required Bluetooth & Location permissions are currently granted.
 */
export const checkRadioPermissions = async (): Promise<RadioPermissionStatus> => {
  if (Platform.OS !== 'android') {
    return { granted: true, deniedPermissions: [] };
  }

  const required = getRequiredAndroidRadioPermissions();
  const checks = await Promise.all(
    required.map(async (perm) => ({
      perm,
      ok: await PermissionsAndroid.check(perm),
    }))
  );

  const deniedPermissions = checks.filter((c) => !c.ok).map((c) => c.perm);
  return {
    granted: deniedPermissions.length === 0,
    deniedPermissions,
  };
};
