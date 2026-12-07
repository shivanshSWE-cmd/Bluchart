import { DatabaseService } from '@/services/storage/DatabaseService';
import type { MeshPacket } from '@/types/packet.types';
import { Logger } from '@/utils/logger';
import { BROADCAST_ALL } from '@/utils/packetCodec';
import { PacketDeduplicator } from './PacketDeduplicator';

export type LocalPacketHandler = (packet: MeshPacket) => Promise<void>;
export type RelayForwardHandler = (
  relayedPacket: MeshPacket,
  excludeSenderId: string
) => Promise<number>;

export interface RelayProcessResult {
  action: 'DROPPED_DUPLICATE' | 'DELIVERED_LOCAL' | 'RELAYED' | 'DELIVERED_AND_RELAYED' | 'DROPPED_TTL_EXPIRED';
  relayedPacket?: MeshPacket;
  forwardedToCount: number;
}

export class StoreAndForwardEngine {
  private localNodeId: string;
  private onLocalDeliver: LocalPacketHandler;
  private onForward: RelayForwardHandler;

  constructor(
    localNodeId: string,
    onLocalDeliver: LocalPacketHandler,
    onForward: RelayForwardHandler
  ) {
    this.localNodeId = localNodeId;
    this.onLocalDeliver = onLocalDeliver;
    this.onForward = onForward;
  }

  setLocalNodeId(nodeId: string): void {
    this.localNodeId = nodeId;
  }

  /**
   * Processes an inbound MeshPacket according to Store-and-Forward deduplication and TTL rules.
   */
  async handleIncomingPacket(
    packet: MeshPacket,
    now = Date.now()
  ): Promise<RelayProcessResult> {
    const alreadySeen = await PacketDeduplicator.isDuplicate(packet.packetId);
    if (alreadySeen) {
      return { action: 'DROPPED_DUPLICATE', forwardedToCount: 0 };
    }

    await PacketDeduplicator.recordSeen(packet.packetId, packet.type, now);

    const isForLocal = packet.recipientId === this.localNodeId;
    const isBroadcast = packet.recipientId === BROADCAST_ALL;

    if (isForLocal) {
      await this.onLocalDeliver(packet);
      return { action: 'DELIVERED_LOCAL', forwardedToCount: 0 };
    }

    if (isBroadcast) {
      await this.onLocalDeliver(packet);
    }

    if (packet.ttl <= 0) {
      return {
        action: isBroadcast ? 'DELIVERED_LOCAL' : 'DROPPED_TTL_EXPIRED',
        forwardedToCount: 0,
      };
    }

    const relayedPacket: MeshPacket = {
      ...packet,
      ttl: packet.ttl - 1,
      hopCount: packet.hopCount + 1,
    };

    const expiresAt = PacketDeduplicator.getDefaultExpiryTimestamp(now);
    await DatabaseService.enqueueRelayPacket({
      packet_id: relayedPacket.packetId,
      raw_packet: JSON.stringify(relayedPacket),
      ttl: relayedPacket.ttl,
      expires_at: expiresAt,
    });

    const forwardedToCount = await this.onForward(relayedPacket, packet.senderId);
    Logger.debug(
      'StoreAndForwardEngine',
      `Relayed ${relayedPacket.packetId} ttl=${relayedPacket.ttl} hop=${relayedPacket.hopCount} peers=${forwardedToCount}`
    );

    return {
      action: isBroadcast ? 'DELIVERED_AND_RELAYED' : 'RELAYED',
      relayedPacket,
      forwardedToCount,
    };
  }

  /**
   * Re-forwards non-expired mesh packets when new neighbors enter Bluetooth range.
   */
  async flushRelayQueueToNewPeers(now = Date.now()): Promise<number> {
    await PacketDeduplicator.purgeExpired(now);
    const active = await DatabaseService.getActiveRelayPackets(now);
    let totalForwarded = 0;

    for (const row of active) {
      try {
        const packet = JSON.parse(row.raw_packet) as MeshPacket;
        const count = await this.onForward(packet, packet.senderId);
        totalForwarded += count;
      } catch (error) {
        Logger.warn('StoreAndForwardEngine', `Corrupt relay row ${row.packet_id}`, error);
        await DatabaseService.removeRelayPacket(row.packet_id);
      }
    }

    return totalForwarded;
  }

  async purgeExpiredPackets(now = Date.now()): Promise<number> {
    return PacketDeduplicator.purgeExpired(now);
  }
}
