import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { SosPayload } from '@/types/packet.types';

export interface ReceivedSosAlert {
  sos: SosPayload;
  hopCount: number;
  receivedAt: number;
}

export interface SecurityEvent {
  id: string;
  reason: string;
  packetId: string;
  timestamp: number;
}

interface MeshState {
  packetsRelayedToday: number;
  queuedRelayCount: number;
  isSosBroadcastActive: boolean;
  lastBroadcastSos: SosPayload | null;
  sosAlerts: ReceivedSosAlert[];
  securityEvents: SecurityEvent[];

  incrementPacketsRelayed: () => void;
  setQueuedRelayCount: (count: number) => void;
  setSosBroadcastActive: (active: boolean, payload?: SosPayload | null) => void;
  addSosAlert: (alert: ReceivedSosAlert) => void;
  addSecurityEvent: (reason: string, packetId: string) => void;
}

export const useMeshStore = create<MeshState>()(
  immer((set) => ({
    packetsRelayedToday: 0,
    queuedRelayCount: 0,
    isSosBroadcastActive: false,
    lastBroadcastSos: null,
    sosAlerts: [],
    securityEvents: [],

    incrementPacketsRelayed: () =>
      set((state) => {
        state.packetsRelayedToday += 1;
      }),

    setQueuedRelayCount: (count) =>
      set((state) => {
        state.queuedRelayCount = count;
      }),

    setSosBroadcastActive: (active, payload = null) =>
      set((state) => {
        state.isSosBroadcastActive = active;
        if (payload !== undefined) {
          state.lastBroadcastSos = payload;
        }
      }),

    addSosAlert: (alert) =>
      set((state) => {
        const exists = state.sosAlerts.some((a) => a.sos.sosId === alert.sos.sosId);
        if (!exists) {
          state.sosAlerts.unshift(alert);
        }
      }),

    addSecurityEvent: (reason, packetId) =>
      set((state) => {
        state.securityEvents.unshift({
          id: `${packetId}-${Date.now()}`,
          reason,
          packetId,
          timestamp: Date.now(),
        });
      }),
  }))
);
