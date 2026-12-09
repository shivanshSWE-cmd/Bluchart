jest.mock('react-native', () => {
  const mockPermissions = {
    BLUETOOTH_SCAN: 'android.permission.BLUETOOTH_SCAN',
    BLUETOOTH_CONNECT: 'android.permission.BLUETOOTH_CONNECT',
    BLUETOOTH_ADVERTISE: 'android.permission.BLUETOOTH_ADVERTISE',
    ACCESS_FINE_LOCATION: 'android.permission.ACCESS_FINE_LOCATION',
    RECORD_AUDIO: 'android.permission.RECORD_AUDIO',
    POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS',
  };
  return {
    Platform: { OS: 'android', Version: 36 },
    PermissionsAndroid: {
      PERMISSIONS: mockPermissions,
      RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
      check: jest.fn(),
      requestMultiple: jest.fn(),
    },
  };
});

const bleConstructorSpy = jest.fn();
jest.mock('react-native-ble-plx', () => ({
  BleManager: jest.fn().mockImplementation(() => {
    bleConstructorSpy();
    return {
      onStateChange: jest.fn(() => ({ remove: jest.fn() })),
      state: jest.fn().mockResolvedValue('PoweredOn'),
      startDeviceScan: jest.fn(),
      stopDeviceScan: jest.fn(),
      destroy: jest.fn(),
    };
  }),
}));

const classicRequireSpy = jest.fn();
jest.mock('react-native-bluetooth-classic', () => {
  classicRequireSpy();
  return {
    default: {
      isBluetoothEnabled: jest.fn().mockResolvedValue(true),
      getBondedDevices: jest.fn().mockResolvedValue([]),
      connectToDevice: jest.fn(),
    },
  };
});

import { PermissionsAndroid } from 'react-native';
import { BleManagerService } from '@/services/bluetooth/BleManagerService';
import { ClassicRfcommService } from '@/services/bluetooth/ClassicRfcommService';

describe('Android BLE & Bluetooth Classic PermissionsAndroid.requestMultiple gating', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('does not instantiate BleManager or Classic at import time or when permissions are denied', async () => {
    expect(bleConstructorSpy).not.toHaveBeenCalled();
    expect(classicRequireSpy).not.toHaveBeenCalled();

    (PermissionsAndroid.check as jest.Mock).mockResolvedValue(false);
    (PermissionsAndroid.requestMultiple as jest.Mock).mockResolvedValue({
      'android.permission.BLUETOOTH_SCAN': 'denied',
      'android.permission.BLUETOOTH_CONNECT': 'granted',
      'android.permission.BLUETOOTH_ADVERTISE': 'granted',
      'android.permission.ACCESS_FINE_LOCATION': 'granted',
    });

    const bleOk = await BleManagerService.initialize(true);
    const classicOk = await ClassicRfcommService.initialize(true);

    expect(PermissionsAndroid.requestMultiple).toHaveBeenCalledWith([
      'android.permission.BLUETOOTH_SCAN',
      'android.permission.BLUETOOTH_CONNECT',
      'android.permission.BLUETOOTH_ADVERTISE',
      'android.permission.ACCESS_FINE_LOCATION',
    ]);
    expect(bleOk).toBe(false);
    expect(classicOk).toBe(false);
    expect(bleConstructorSpy).not.toHaveBeenCalled();
    expect(classicRequireSpy).not.toHaveBeenCalled();
  });

  test('instantiates BleManager and Classic strictly after PermissionsAndroid.requestMultiple grants all', async () => {
    (PermissionsAndroid.check as jest.Mock).mockResolvedValue(false);
    (PermissionsAndroid.requestMultiple as jest.Mock).mockResolvedValue({
      'android.permission.BLUETOOTH_SCAN': 'granted',
      'android.permission.BLUETOOTH_CONNECT': 'granted',
      'android.permission.BLUETOOTH_ADVERTISE': 'granted',
      'android.permission.ACCESS_FINE_LOCATION': 'granted',
    });

    const bleOk = await BleManagerService.initialize(true);
    const classicOk = await ClassicRfcommService.initialize(true);

    expect(bleOk).toBe(true);
    expect(classicOk).toBe(true);
    expect(bleConstructorSpy).toHaveBeenCalledTimes(1);
    expect(classicRequireSpy).toHaveBeenCalledTimes(1);
  });
});
