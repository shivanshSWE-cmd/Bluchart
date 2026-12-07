import { useCallback, useEffect } from 'react';
import * as Haptics from 'expo-haptics';
import { DualRadioRouter } from '@/services/bluetooth/DualRadioRouter';
import { useChatStore } from '@/stores/useChatStore';
import { useMeshStore } from '@/stores/useMeshStore';
import { usePeerStore } from '@/stores/usePeerStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { checkRadioPermissions } from '@/utils/permissionsHelper';

export const useSonarScanner = () => {
  const isScanning = usePeerStore((s) => s.isScanning);
  const setScanning = usePeerStore((s) => s.setScanning);
  const upsertPeer = usePeerStore((s) => s.upsertPeer);
  const addMessage = useChatStore((s) => s.addMessage);
  const updateMessageStatus = useChatStore((s) => s.updateMessageStatus);
  const setTransferProgress = useChatStore((s) => s.setTransferProgress);
  const incrementPacketsRelayed = useMeshStore((s) => s.incrementPacketsRelayed);
  const addSosAlert = useMeshStore((s) => s.addSosAlert);
  const addSecurityEvent = useMeshStore((s) => s.addSecurityEvent);
  const isSosBroadcastActive = useMeshStore((s) => s.isSosBroadcastActive);
  const setPermissionsGranted = useSettingsStore((s) => s.setPermissionsGranted);

  useEffect(() => {
    DualRadioRouter.configureSink({
      onPeerUpdated: (peer) => {
        upsertPeer(peer);
        void Haptics.selectionAsync().catch(() => undefined);
      },
      onMessageReceived: (msg, extra) => {
        addMessage(msg, extra);
      },
      onMessageStatusChanged: (messageId, status) => {
        updateMessageStatus(messageId, status);
        if (status === 'Verified') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => undefined
          );
        }
      },
      onSosAlertReceived: (sos, hopCount) => {
        addSosAlert({ sos, hopCount, receivedAt: Date.now() });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
          () => undefined
        );
      },
      onTransferProgress: (transferId, percent, speedKbps) => {
        setTransferProgress({
          transferId,
          fileName: transferId.slice(0, 8),
          percent,
          speedKbps,
        });
      },
      onRelayStatsIncrement: () => {
        incrementPacketsRelayed();
      },
      onSecurityAlert: (reason, packetId) => {
        addSecurityEvent(reason, packetId);
      },
    });
  }, [
    upsertPeer,
    addMessage,
    updateMessageStatus,
    addSosAlert,
    setTransferProgress,
    incrementPacketsRelayed,
    addSecurityEvent,
  ]);

  const startSonar = useCallback(async () => {
    const perms = await checkRadioPermissions();
    setPermissionsGranted(perms.granted);
    await DualRadioRouter.startRadioStack(isSosBroadcastActive);
    setScanning(true);
  }, [isSosBroadcastActive, setPermissionsGranted, setScanning]);

  const stopSonar = useCallback(async () => {
    await DualRadioRouter.stopRadioStack();
    setScanning(false);
  }, [setScanning]);

  return {
    isScanning,
    startSonar,
    stopSonar,
  };
};
