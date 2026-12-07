import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { ChatRow } from '@/types/db.types';
import type { Peer } from '@/types/peer.types';
import { rssiToSignalBars } from '@/utils/rssiToDistance';

interface PeerSheetProps {
  peers: Peer[];
  chats: ChatRow[];
  onOpenPeerChat: (peer: Peer) => void;
  onOpenGroupChat: (chat: ChatRow) => void;
}

const SignalBars: React.FC<{ rssi: number }> = ({ rssi }) => {
  const { colors } = useTheme();
  const bars = rssiToSignalBars(rssi);
  const activeColor = rssi < -80 ? colors.status.warning : colors.accent.primary;

  return (
    <View style={styles.barsRow}>
      {[1, 2, 3, 4].map((level) => (
        <View
          key={level}
          style={[
            styles.bar,
            {
              height: 4 + level * 3,
              backgroundColor: level <= bars ? activeColor : colors.border.subtle,
            },
          ]}
        />
      ))}
    </View>
  );
};

export const PeerSheet: React.FC<PeerSheetProps> = ({
  peers,
  chats,
  onOpenPeerChat,
  onOpenGroupChat,
}) => {
  const { colors, typography, radii } = useTheme();
  const groupChats = chats.filter((c) => c.is_group === 1);

  const getUnreadForPeer = (nodeId: string): number => {
    const found = chats.find((c) => c.peer_node_id === nodeId);
    return found?.unread_count ?? 0;
  };

  return (
    <View
      style={[
        styles.sheet,
        {
          backgroundColor: colors.bg.elevated,
          borderColor: colors.border.subtle,
          borderTopLeftRadius: radii.card,
          borderTopRightRadius: radii.card,
        },
      ]}
    >
      <View style={styles.handleRow}>
        <View style={[styles.handleBar, { backgroundColor: colors.border.subtle }]} />
      </View>

      <View style={styles.headerRow}>
        <Text style={[typography.title, { color: colors.text.primary }]}>
          Nearby Nodes &amp; Channels
        </Text>
        <Text style={[typography.monoBold, { color: colors.accent.primary }]}>
          {peers.length} ACTIVE
        </Text>
      </View>

      <FlatList
        data={peers}
        keyExtractor={(item) => item.nodeId}
        ListHeaderComponent={
          <View style={styles.groupSection}>
            {groupChats.map((group) => (
              <Pressable
                key={group.chat_id}
                onPress={() => onOpenGroupChat(group)}
                style={[
                  styles.peerCard,
                  {
                    backgroundColor: colors.bg.surface,
                    borderColor: colors.border.subtle,
                    borderRadius: radii.card,
                  },
                ]}
              >
                <View
                  style={[
                    styles.avatarBox,
                    { backgroundColor: colors.bg.elevated, borderColor: colors.accent.secondary },
                  ]}
                >
                  <Text style={[typography.monoBold, { color: colors.accent.secondary }]}>#</Text>
                </View>
                <View style={styles.peerMain}>
                  <Text style={[typography.title, { color: colors.text.primary }]}>
                    {group.title ?? '#general-nearby'}
                  </Text>
                  <Text style={[typography.caption, { color: colors.text.secondary }]}>
                    Proximity Mesh Room · Local Broadcast
                  </Text>
                </View>
                <View
                  style={[
                    styles.hopPill,
                    { borderColor: colors.accent.secondary, backgroundColor: colors.bg.elevated },
                  ]}
                >
                  <Text style={[typography.mono, { color: colors.accent.secondary }]}>ROOM</Text>
                </View>
              </Pressable>
            ))}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={[typography.body, { color: colors.text.secondary }]}>
              Scanning BLE 0000BC01 beacons...
            </Text>
            <Text style={[typography.caption, { color: colors.text.muted, marginTop: 4 }]}>
              Nearby Bluchart devices will automatically appear on the sonar radar.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const unread = getUnreadForPeer(item.nodeId);
          return (
            <Pressable
              onPress={() => onOpenPeerChat(item)}
              style={[
                styles.peerCard,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: item.isSosActive ? colors.status.danger : colors.border.subtle,
                  borderRadius: radii.card,
                },
              ]}
            >
              <View
                style={[
                  styles.avatarBox,
                  {
                    backgroundColor: colors.bg.elevated,
                    borderColor: item.isDirect ? colors.accent.primary : colors.accent.secondary,
                  },
                ]}
              >
                <Text style={[typography.title, { color: colors.text.primary }]}>
                  {item.displayName.slice(0, 2).toUpperCase()}
                </Text>
              </View>

              <View style={styles.peerMain}>
                <View style={styles.nameRow}>
                  <Text style={[typography.title, { color: colors.text.primary }]}>
                    {item.displayName}
                  </Text>
                  {item.isVerified && (
                    <Text style={[typography.monoBold, { color: colors.accent.primary }]}>
                      {' '}
                      ✓
                    </Text>
                  )}
                </View>
                <Text
                  numberOfLines={1}
                  style={[typography.caption, { color: colors.text.secondary }]}
                >
                  {item.statusText}
                </Text>
                <View style={styles.telemetryRow}>
                  <Text style={[typography.mono, { color: colors.text.muted }]}>
                    #{item.nodeId.slice(0, 6)} · {item.lastRssi} dBm · ~{item.estimatedMeters}m
                  </Text>
                </View>
              </View>

              <View style={styles.rightCol}>
                <SignalBars rssi={item.lastRssi} />
                <View
                  style={[
                    styles.hopPill,
                    {
                      borderColor: item.isDirect
                        ? colors.accent.primary
                        : colors.accent.secondary,
                      backgroundColor: colors.bg.elevated,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.mono,
                      {
                        color: item.isDirect
                          ? colors.accent.primary
                          : colors.accent.secondary,
                      },
                    ]}
                  >
                    {item.isDirect ? 'DIRECT' : `${item.hopCount} HOPS`}
                  </Text>
                </View>
                {unread > 0 && (
                  <View style={[styles.unreadBadge, { backgroundColor: colors.accent.primary }]}>
                    <Text style={[typography.monoBold, { color: '#FFFFFF' }]}>{unread}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        }}
        contentContainerStyle={styles.listContent}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  sheet: {
    flex: 1,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  handleRow: {
    alignItems: 'center',
    paddingBottom: 8,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  listContent: {
    paddingBottom: 24,
    gap: 8,
  },
  groupSection: {
    marginBottom: 8,
  },
  peerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    gap: 12,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peerMain: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  telemetryRow: {
    marginTop: 4,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 16,
  },
  bar: {
    width: 3,
    borderRadius: 1,
  },
  hopPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  emptyBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
});
