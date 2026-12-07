import React, { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BluchartLogo } from '@/components/BluchartLogo';
import { PeerSheet } from '@/components/PeerSheet';
import { SonarRadar } from '@/components/SonarRadar';
import { useAutoReconnect } from '@/hooks/useAutoReconnect';
import { useSonarScanner } from '@/hooks/useSonarScanner';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import { DualRadioRouter } from '@/services/bluetooth/DualRadioRouter';
import { useChatStore } from '@/stores/useChatStore';
import { usePeerStore } from '@/stores/usePeerStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { ChatRow } from '@/types/db.types';
import type { Peer } from '@/types/peer.types';

export const RadarHomeScreen: React.FC = () => {
  const { colors, typography } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const identity = useSettingsStore((s) => s.identity);
  const peersMap = usePeerStore((s) => s.peers);
  const chatsMap = useChatStore((s) => s.chats);
  const { isScanning, radioNotice, startSonar, stopSonar } = useSonarScanner();

  useAutoReconnect();

  useEffect(() => {
    void startSonar(false);
  }, [startSonar]);

  const peers = useMemo(
    () => Object.values(peersMap).sort((a, b) => b.lastRssi - a.lastRssi),
    [peersMap]
  );

  const chats = useMemo(
    () => Object.values(chatsMap).sort((a, b) => b.updated_at - a.updated_at),
    [chatsMap]
  );

  const handleOpenPeerChat = (peer: Peer) => {
    void DualRadioRouter.performKeyHandshake(peer.nodeId).catch(() => undefined);
    navigation.navigate('ChatRoom', {
      chatId: `dm:${peer.nodeId}`,
      peerNodeId: peer.nodeId,
      title: peer.displayName,
      isGroup: false,
    });
  };

  const handleOpenGroupChat = (chat: ChatRow) => {
    navigation.navigate('ChatRoom', {
      chatId: chat.chat_id,
      title: chat.title ?? '#general-nearby',
      isGroup: true,
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg.primary }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border.subtle }]}>
        <View style={styles.brandRow}>
          <BluchartLogo size={36} />
          <View>
            <Text style={[typography.h2, { color: colors.text.primary }]}>Bluchart</Text>
            <Text style={[typography.mono, { color: colors.text.secondary }]}>
              NODE #{identity?.nodeId.slice(0, 8) ?? 'INIT'} · BLE + RFCOMM
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => (isScanning ? void stopSonar() : void startSonar(true))}
          style={[
            styles.radioPill,
            {
              backgroundColor: colors.bg.elevated,
              borderColor: isScanning ? colors.accent.primary : colors.status.warning,
            },
          ]}
        >
          <View
            style={[
              styles.dot,
              {
                backgroundColor: isScanning ? colors.accent.primary : colors.status.warning,
              },
            ]}
          />
          <Text
            style={[
              typography.monoBold,
              { color: isScanning ? colors.accent.primary : colors.status.warning },
            ]}
          >
            {isScanning ? 'RADIO ON' : 'PAUSED'}
          </Text>
        </Pressable>
      </View>

      {/* Graceful Permission / Radio Notice Banner */}
      {radioNotice && (
        <Pressable
          onPress={() => void startSonar(true)}
          style={[
            styles.noticeBanner,
            { backgroundColor: colors.bg.elevated, borderColor: colors.status.warning },
          ]}
        >
          <Text style={[typography.caption, { color: colors.status.warning }]}>
            {radioNotice} Tap to enable.
          </Text>
        </Pressable>
      )}

      {/* Top 45%: Animated Concentric Sonar Radar */}
      <View style={styles.radarContainer}>
        <SonarRadar
          peers={peers}
          isScanning={isScanning}
          localNodeId={identity?.nodeId ?? '000000'}
          onSelectPeer={handleOpenPeerChat}
        />
      </View>

      {/* Bottom 55%: Peer List & Active Chats */}
      <View style={styles.sheetContainer}>
        <PeerSheet
          peers={peers}
          chats={chats}
          onOpenPeerChat={handleOpenPeerChat}
          onOpenGroupChat={handleOpenGroupChat}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  radioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  noticeBanner: {
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  radarContainer: {
    flex: 0.45,
    justifyContent: 'center',
  },
  sheetContainer: {
    flex: 0.55,
  },
});
