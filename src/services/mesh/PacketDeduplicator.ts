import { DatabaseService } from '@/services/storage/DatabaseService';
import type { PacketType } from '@/types/packet.types';

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export const PacketDeduplicator = {
  async isDuplicate(packetId: string): Promise<boolean> {
    return DatabaseService.hasSeenPacket(packetId);
  },

  async recordSeen(packetId: string, packetType: PacketType, receivedAt = Date.now()): Promise<void> {
    await DatabaseService.markPacketSeen({
      packet_id: packetId,
      packet_type: packetType,
      received_at: receivedAt,
    });
  },

  async purgeExpired(now = Date.now()): Promise<number> {
    return DatabaseService.purgeExpiredPackets(now);
  },

  getDefaultExpiryTimestamp(now = Date.now()): number {
    return now + TWENTY_FOUR_HOURS_MS;
  },
};
