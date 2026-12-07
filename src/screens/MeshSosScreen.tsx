import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { DualRadioRouter } from '@/services/bluetooth/DualRadioRouter';
import { useMeshStore } from '@/stores/useMeshStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useTheme } from '@/theme/ThemeProvider';

export const MeshSosScreen: React.FC = () => {
  const { colors, typography, radii } = useTheme();
  const identity = useSettingsStore((s) => s.identity);
  const batterySaverMode = useSettingsStore((s) => s.batterySaverMode);
  const setBatterySaverMode = useSettingsStore((s) => s.setBatterySaverMode);

  const packetsRelayedToday = useMeshStore((s) => s.packetsRelayedToday);
  const queuedRelayCount = useMeshStore((s) => s.queuedRelayCount);
  const isSosBroadcastActive = useMeshStore((s) => s.isSosBroadcastActive);
  const setSosBroadcastActive = useMeshStore((s) => s.setSosBroadcastActive);
  const sosAlerts = useMeshStore((s) => s.sosAlerts);

  const [sosNote, setSosNote] = useState('Emergency assistance needed at cached GPS coordinates.');
  const [activating, setActivating] = useState(false);

  const handleToggleSos = async () => {
    if (isSosBroadcastActive) {
      setSosBroadcastActive(false, null);
      await DualRadioRouter.startRadioStack(false);
      return;
    }
    setActivating(true);
    try {
      const payload = await DualRadioRouter.broadcastSosBeacon(sosNote);
      setSosBroadcastActive(true, payload);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => undefined
      );
    } finally {
      setActivating(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg.primary }]}>
      <View style={styles.header}>
        <Text style={[typography.h2, { color: colors.text.primary }]}>Mesh &amp; SOS Hub</Text>
        <Text style={[typography.mono, { color: colors.accent.secondary }]}>
          STORE-AND-FORWARD RELAY ENGINE
        </Text>
      </View>

      {/* Topology Telemetry Grid */}
      <View style={styles.statsGrid}>
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: colors.bg.elevated,
              borderColor: colors.border.subtle,
              borderRadius: radii.card,
            },
          ]}
        >
          <Text style={[typography.mono, { color: colors.text.muted }]}>LOCAL NODE</Text>
          <Text style={[typography.monoBold, { color: colors.accent.primary, marginTop: 4 }]}>
            #{identity?.nodeId.slice(0, 10) ?? 'INIT'}
          </Text>
        </View>
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: colors.bg.elevated,
              borderColor: colors.border.subtle,
              borderRadius: radii.card,
            },
          ]}
        >
          <Text style={[typography.mono, { color: colors.text.muted }]}>RELAYED TODAY</Text>
          <Text style={[typography.monoBold, { color: colors.accent.secondary, marginTop: 4 }]}>
            {packetsRelayedToday} PKTS · {queuedRelayCount} Q
          </Text>
        </View>
      </View>

      {/* Battery Saver Toggle */}
      <View
        style={[
          styles.toggleRow,
          {
            backgroundColor: colors.bg.elevated,
            borderColor: colors.border.subtle,
            borderRadius: radii.card,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[typography.title, { color: colors.text.primary }]}>
            Low-Power Relay Duty Cycle
          </Text>
          <Text style={[typography.caption, { color: colors.text.secondary }]}>
            Reduces BLE scan cadence when battery drops below 20%
          </Text>
        </View>
        <Switch
          value={batterySaverMode}
          onValueChange={setBatterySaverMode}
          trackColor={{ false: colors.bg.surface, true: colors.accent.primary }}
        />
      </View>

      {/* Emergency SOS Broadcaster */}
      <View
        style={[
          styles.sosCard,
          {
            backgroundColor: colors.bg.elevated,
            borderColor: isSosBroadcastActive ? colors.status.danger : colors.border.subtle,
            borderRadius: radii.card,
          },
        ]}
      >
        <Text style={[typography.title, { color: colors.status.danger }]}>
          OFFLINE EMERGENCY SOS BEACON
        </Text>
        <Text style={[typography.caption, { color: colors.text.secondary, marginTop: 4 }]}>
          Non-connectable BLE broadcast emitting battery %, last cached GNSS position, and emergency
          payload across all nearby mesh hops.
        </Text>

        <TextInput
          value={sosNote}
          onChangeText={setSosNote}
          placeholder="Emergency message..."
          placeholderTextColor={colors.text.muted}
          style={[
            styles.sosInput,
            typography.body,
            {
              color: colors.text.primary,
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        />

        <Pressable
          disabled={activating}
          onLongPress={() => void handleToggleSos()}
          onPress={() => {
            if (isSosBroadcastActive) {
              void handleToggleSos();
            }
          }}
          style={[
            styles.sosBtn,
            {
              backgroundColor: isSosBroadcastActive ? colors.bg.surface : colors.status.danger,
              borderColor: colors.status.danger,
            },
          ]}
        >
          <Text
            style={[
              typography.title,
              { color: isSosBroadcastActive ? colors.status.danger : '#FFFFFF' },
            ]}
          >
            {isSosBroadcastActive
              ? 'SOS BEACON ACTIVE · TAP TO STAND DOWN'
              : activating
              ? 'ARMING BEACON...'
              : 'HOLD TO ACTIVATE SOS BEACON'}
          </Text>
        </Pressable>
      </View>

      {/* Nearby SOS Feed */}
      <Text style={[typography.title, { color: colors.text.primary, marginTop: 16 }]}>
        Nearby SOS Alerts ({sosAlerts.length})
      </Text>
      <FlatList
        data={sosAlerts}
        keyExtractor={(item) => item.sos.sosId}
        contentContainerStyle={styles.feedContent}
        ListEmptyComponent={
          <Text style={[typography.caption, { color: colors.text.muted, marginTop: 8 }]}>
            No nearby SOS beacons detected. Mesh relay listener is active.
          </Text>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.alertCard,
              {
                backgroundColor: colors.bg.elevated,
                borderColor: colors.status.danger,
                borderRadius: radii.card,
              },
            ]}
          >
            <View style={styles.alertTop}>
              <Text style={[typography.title, { color: colors.status.danger }]}>
                🆘 {item.sos.senderName}
              </Text>
              <Text style={[typography.mono, { color: colors.text.secondary }]}>
                {item.hopCount} HOP · {item.sos.batteryPercent}% BAT
              </Text>
            </View>
            <Text style={[typography.body, { color: colors.text.primary, marginTop: 4 }]}>
              {item.sos.message}
            </Text>
            <Text style={[typography.mono, { color: colors.text.muted, marginTop: 6 }]}>
              GNSS:{' '}
              {item.sos.latitude !== null && item.sos.longitude !== null
                ? `${item.sos.latitude}, ${item.sos.longitude}`
                : 'Unavailable (No Cached Fix)'}
            </Text>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  header: {
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    padding: 14,
    borderWidth: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    marginTop: 12,
    gap: 12,
  },
  sosCard: {
    padding: 16,
    borderWidth: 1,
    marginTop: 12,
  },
  sosInput: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  sosBtn: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  feedContent: {
    paddingVertical: 8,
    gap: 8,
  },
  alertCard: {
    padding: 14,
    borderWidth: 1,
  },
  alertTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
