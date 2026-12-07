import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { DualRadioRouter } from '@/services/bluetooth/DualRadioRouter';
import { DatabaseService } from '@/services/storage/DatabaseService';
import { useMeshStore } from '@/stores/useMeshStore';
import { usePeerStore } from '@/stores/usePeerStore';

/**
 * Monitors foreground/background transitions and periodically purges expired 24h relay packets
 * while flushing queued SQLite messages whenever peers are active.
 */
export const useAutoReconnect = (): void => {
  const peers = usePeerStore((s) => s.peers);
  const setQueuedRelayCount = useMeshStore((s) => s.setQueuedRelayCount);

  useEffect(() => {
    const interval = setInterval(async () => {
      await DatabaseService.purgeExpiredPackets();
      const activeRelays = await DatabaseService.getActiveRelayPackets();
      setQueuedRelayCount(activeRelays.length);
      for (const peer of Object.values(peers)) {
        if (peer.isDirect && peer.publicKey) {
          await DualRadioRouter.flushQueuedMessagesForPeer(peer.nodeId);
        }
      }
    }, 12000);

    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void DatabaseService.purgeExpiredPackets();
      }
    };

    const sub = AppState.addEventListener('change', handleAppState);
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [peers, setQueuedRelayCount]);
};
