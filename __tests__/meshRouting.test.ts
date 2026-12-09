import { StoreAndForwardEngine } from '@/services/mesh/StoreAndForwardEngine';
import { DatabaseService } from '@/services/storage/DatabaseService';
import type { MeshPacket } from '@/types/packet.types';
import { BROADCAST_ALL } from '@/utils/packetCodec';

const buildPacket = (overrides: Partial<MeshPacket> = {}): MeshPacket => ({
  packetId: 'pkt-uuid-1',
  type: 'CHAT',
  senderId: 'ALICE00000000001',
  recipientId: 'CHARLIE000000003',
  ttl: 3,
  hopCount: 0,
  timestamp: 1000,
  iv: 'AAAAAAAAAAAAAAAA',
  ciphertext: 'dGVzdA==',
  authTag: 'BBBBBBBBBBBBBBBBBBBBBB==',
  ...overrides,
});

describe('StoreAndForwardEngine Multi-Hop Mesh Routing', () => {
  beforeEach(async () => {
    await DatabaseService.wipeDatabase();
  });

  test('decrements TTL, increments hopCount, deduplicates repeats, and relays to neighbors', async () => {
    const delivered: MeshPacket[] = [];
    const forwarded: MeshPacket[] = [];

    const engine = new StoreAndForwardEngine(
      'BOB0000000000002',
      async (pkt) => {
        delivered.push(pkt);
      },
      async (pkt) => {
        forwarded.push(pkt);
        return 2;
      }
    );

    const incoming = buildPacket({ packetId: 'pkt-relay-1', ttl: 3, hopCount: 0 });
    const res1 = await engine.handleIncomingPacket(incoming, 10_000);

    expect(res1.action).toBe('RELAYED');
    expect(res1.forwardedToCount).toBe(2);
    expect(res1.relayedPacket?.ttl).toBe(2);
    expect(res1.relayedPacket?.hopCount).toBe(1);
    expect(delivered).toHaveLength(0);
    expect(forwarded).toHaveLength(1);

    // Duplicate packet must be dropped silently
    const resDup = await engine.handleIncomingPacket(incoming, 10_500);
    expect(resDup.action).toBe('DROPPED_DUPLICATE');
    expect(forwarded).toHaveLength(1);
  });

  test('delivers packets addressed to local node without forwarding', async () => {
    const delivered: MeshPacket[] = [];
    const forwarded: MeshPacket[] = [];

    const engine = new StoreAndForwardEngine(
      'BOB0000000000002',
      async (pkt) => {
        delivered.push(pkt);
      },
      async (pkt) => {
        forwarded.push(pkt);
        return 1;
      }
    );

    const incoming = buildPacket({
      packetId: 'pkt-local-1',
      recipientId: 'BOB0000000000002',
      ttl: 3,
    });
    const res = await engine.handleIncomingPacket(incoming, 20_000);

    expect(res.action).toBe('DELIVERED_LOCAL');
    expect(delivered).toHaveLength(1);
    expect(forwarded).toHaveLength(0);
  });

  test('delivers and relays BROADCAST_ALL packets and drops TTL=0 non-local packets', async () => {
    const delivered: MeshPacket[] = [];
    const forwarded: MeshPacket[] = [];

    const engine = new StoreAndForwardEngine(
      'BOB0000000000002',
      async (pkt) => {
        delivered.push(pkt);
      },
      async (pkt) => {
        forwarded.push(pkt);
        return 1;
      }
    );

    const sos = buildPacket({
      packetId: 'pkt-sos-1',
      type: 'SOS',
      recipientId: BROADCAST_ALL,
      ttl: 2,
      hopCount: 0,
    });
    const sosRes = await engine.handleIncomingPacket(sos, 30_000);
    expect(sosRes.action).toBe('DELIVERED_AND_RELAYED');
    expect(delivered).toHaveLength(1);
    expect(forwarded).toHaveLength(1);
    expect(forwarded[0].ttl).toBe(1);

    const expired = buildPacket({
      packetId: 'pkt-expired-1',
      recipientId: 'CHARLIE000000003',
      ttl: 0,
      hopCount: 3,
    });
    const expRes = await engine.handleIncomingPacket(expired, 31_000);
    expect(expRes.action).toBe('DROPPED_TTL_EXPIRED');
    expect(forwarded).toHaveLength(1);
  });

  test('purges relayed packets older than 24 hours', async () => {
    const engine = new StoreAndForwardEngine(
      'BOB0000000000002',
      async () => undefined,
      async () => 1
    );

    const t0 = 1_000_000;
    await engine.handleIncomingPacket(buildPacket({ packetId: 'pkt-old-1', ttl: 2 }), t0);

    const beforeExpiry = await DatabaseService.getActiveRelayPackets(t0 + 1000);
    expect(beforeExpiry).toHaveLength(1);

    const after24h = t0 + 24 * 60 * 60 * 1000 + 1;
    const purgedCount = await engine.purgeExpiredPackets(after24h);
    expect(purgedCount).toBe(1);

    const remaining = await DatabaseService.getActiveRelayPackets(after24h);
    expect(remaining).toHaveLength(0);
  });
});
