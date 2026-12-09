import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { DatabaseService } from '@/services/storage/DatabaseService';
import type { Peer } from '@/types/peer.types';
import { rssiToDistance, rssiToProximityRing } from '@/utils/rssiToDistance';

interface PeerState {
  peers: Record<string, Peer>;
  isScanning: boolean;
  radioPoweredOn: boolean;
  selectedPeerId: string | null;

  upsertPeer: (peer: Peer) => void;
  setScanning: (scanning: boolean) => void;
  setRadioPoweredOn: (on: boolean) => void;
  setSelectedPeerId: (nodeId: string | null) => void;
  markPeerVerified: (nodeId: string, verified: boolean) => Promise<void>;
  hydratePeersFromDb: () => Promise<void>;
  clearPeers: () => void;
}

export const usePeerStore = create<PeerState>()(
  immer((set) => ({
    peers: {},
    isScanning: false,
    radioPoweredOn: true,
    selectedPeerId: null,

    upsertPeer: (peer) =>
      set((state) => {
        state.peers[peer.nodeId] = peer;
      }),

    setScanning: (scanning) =>
      set((state) => {
        state.isScanning = scanning;
      }),

    setRadioPoweredOn: (on) =>
      set((state) => {
        state.radioPoweredOn = on;
      }),

    setSelectedPeerId: (nodeId) =>
      set((state) => {
        state.selectedPeerId = nodeId;
      }),

    markPeerVerified: async (nodeId, verified) => {
      await DatabaseService.setPeerVerified(nodeId, verified);
      set((state) => {
        if (state.peers[nodeId]) {
          state.peers[nodeId].isVerified = verified;
        }
      });
    },

    hydratePeersFromDb: async () => {
      const rows = await DatabaseService.getAllPeers();
      set((state) => {
        for (const r of rows) {
          const rssi = r.last_rssi ?? -76;
          state.peers[r.node_id] = {
            nodeId: r.node_id,
            publicKey: r.public_key,
            displayName: r.display_name,
            avatarId: r.avatar_id ?? 'hexagon',
            statusText: r.status_text ?? 'Bluetooth Peer',
            lastRssi: rssi,
            estimatedMeters: rssiToDistance(rssi),
            proximityRing: rssiToProximityRing(rssi),
            hopCount: r.hop_count,
            isDirect: r.hop_count <= 1,
            isConnected: false,
            isVerified: r.is_verified === 1,
            isSosActive: false,
            meshEnabled: true,
            lastSeen: r.last_seen,
          };
        }
      });
    },

    clearPeers: () =>
      set((state) => {
        state.peers = {};
      }),
  }))
);
