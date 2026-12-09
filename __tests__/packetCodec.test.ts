import type { MeshPacket } from '@/types/packet.types';
import {
  BLUCHART_PROTOCOL_VERSION,
  decodeBleBeaconPayload,
  decodeMeshPacket,
  encodeBleBeaconPayload,
  encodeMeshPacket,
} from '@/utils/packetCodec';
import {
  rssiToDistance,
  rssiToProximityRing,
  rssiToSignalBars,
} from '@/utils/rssiToDistance';

describe('Bluchart Packet Codec & RSSI Telemetry', () => {
  test('encodes and decodes 16-byte BLE manufacturer beacon payload', () => {
    const raw = encodeBleBeaconPayload({
      protocolVersion: BLUCHART_PROTOCOL_VERSION,
      nodeIdHash: 'A1B2C3D4E5F6',
      flags: { online: true, sos: true, meshEnabled: true },
      displayNamePrefix: 'Nomad-04',
    });

    expect(raw).toHaveLength(16);

    const decoded = decodeBleBeaconPayload(raw);
    expect(decoded.protocolVersion).toBe(1);
    expect(decoded.nodeIdHash).toBe('A1B2C3D4E5F6');
    expect(decoded.flags).toEqual({ online: true, sos: true, meshEnabled: true });
    expect(decoded.displayNamePrefix).toBe('Nomad-04');
  });

  test('round-trips MeshPacket wire encoding and rejects malformed envelopes', () => {
    const packet: MeshPacket = {
      packetId: '550e8400-e29b-41d4-a716-446655440000',
      type: 'CHAT',
      senderId: 'A1B2C3D4E5F60011',
      recipientId: '9988776655443322',
      ttl: 3,
      hopCount: 1,
      timestamp: 1765000000000,
      iv: 'AAAAAAAAAAAAAAAA',
      ciphertext: 'Y2lwaGVydGV4dA==',
      authTag: 'BBBBBBBBBBBBBBBBBBBBBB==',
    };

    const encoded = encodeMeshPacket(packet);
    const decoded = decodeMeshPacket(encoded);
    expect(decoded).toEqual(packet);

    expect(() => decodeMeshPacket('{"t":"INVALID_TYPE"}')).toThrow('Malformed MeshPacket envelope');
  });

  test('maps RSSI values accurately into Sonar rings, distances, and bars', () => {
    expect(rssiToProximityRing(-50)).toBe('immediate');
    expect(rssiToProximityRing(-68)).toBe('near');
    expect(rssiToProximityRing(-84)).toBe('edge');

    expect(rssiToSignalBars(-55)).toBe(4);
    expect(rssiToSignalBars(-65)).toBe(3);
    expect(rssiToSignalBars(-78)).toBe(2);
    expect(rssiToSignalBars(-90)).toBe(1);

    expect(rssiToDistance(-59)).toBeCloseTo(1.0, 1);
    expect(rssiToDistance(-83)).toBeGreaterThan(rssiToDistance(-59));
  });
});
