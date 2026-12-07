import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeychainIdentityService } from '@/services/crypto/KeychainIdentityService';
import { useChatStore } from '@/stores/useChatStore';
import { usePeerStore } from '@/stores/usePeerStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useTheme } from '@/theme/ThemeProvider';

export const ProfileSettingsScreen: React.FC = () => {
  const { colors, typography, radii, mode, toggleTheme } = useTheme();
  const identity = useSettingsStore((s) => s.identity);
  const setIdentity = useSettingsStore((s) => s.setIdentity);
  const meshRelayTtl = useSettingsStore((s) => s.meshRelayTtl);
  const setMeshRelayTtl = useSettingsStore((s) => s.setMeshRelayTtl);
  const maxAutoAcceptFileMb = useSettingsStore((s) => s.maxAutoAcceptFileMb);
  const setMaxAutoAcceptFileMb = useSettingsStore((s) => s.setMaxAutoAcceptFileMb);
  const wipeAllLocalData = useSettingsStore((s) => s.wipeAllLocalData);
  const clearPeers = usePeerStore((s) => s.clearPeers);
  const clearChats = useChatStore((s) => s.clearChats);

  const [displayName, setDisplayName] = useState(identity?.displayName ?? '');
  const [statusText, setStatusText] = useState(identity?.statusText ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveProfile = async () => {
    if (!displayName.trim()) return;
    const updated = await KeychainIdentityService.saveIdentityProfile({
      displayName,
      avatarId: identity?.avatarId ?? 'hexagon',
      statusText,
    });
    setIdentity(updated);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleWipeDatabase = () => {
    Alert.alert(
      'Wipe Local Database & Identity',
      'This deletes all offline messages, file transfer bitmaps, peers, and your X25519 keypair.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Wipe Everything',
          style: 'destructive',
          onPress: () => {
            clearPeers();
            clearChats();
            void wipeAllLocalData();
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg.primary }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[typography.h2, { color: colors.text.primary }]}>
        Identity &amp; Radio Settings
      </Text>

      {/* Public Key & Node ID Card */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.bg.elevated,
            borderColor: colors.border.subtle,
            borderRadius: radii.card,
          },
        ]}
      >
        <Text style={[typography.monoBold, { color: colors.accent.primary }]}>
          NODE ID: #{identity?.nodeId ?? 'UNINITIALIZED'}
        </Text>
        <Text style={[typography.mono, { color: colors.text.secondary, marginTop: 8 }]}>
          X25519 PUBKEY:
        </Text>
        <Text
          selectable
          style={[
            typography.mono,
            styles.pubKeyBox,
            {
              color: colors.text.primary,
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        >
          {identity?.publicKeyHex ?? 'Pending Keygen'}
        </Text>
      </View>

      {/* Profile Editor */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.bg.elevated,
            borderColor: colors.border.subtle,
            borderRadius: radii.card,
          },
        ]}
      >
        <Text style={[typography.title, { color: colors.text.primary }]}>Profile</Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Display Name"
          placeholderTextColor={colors.text.muted}
          style={[
            styles.input,
            typography.body,
            {
              color: colors.text.primary,
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        />
        <TextInput
          value={statusText}
          onChangeText={setStatusText}
          placeholder="Status message"
          placeholderTextColor={colors.text.muted}
          style={[
            styles.input,
            typography.body,
            {
              color: colors.text.primary,
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        />
        <Pressable
          onPress={() => void handleSaveProfile()}
          style={[styles.primaryBtn, { backgroundColor: colors.accent.primary }]}
        >
          <Text style={[typography.title, { color: '#000000' }]}>
            {savedNotice ? 'Profile Saved ✓' : 'Update Broadcast Identity'}
          </Text>
        </Pressable>
      </View>

      {/* Theme & Radio Parameters */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.bg.elevated,
            borderColor: colors.border.subtle,
            borderRadius: radii.card,
            gap: 16,
          },
        ]}
      >
        <View style={styles.rowBetween}>
          <View>
            <Text style={[typography.title, { color: colors.text.primary }]}>
              Tactical AMOLED Dark Mode
            </Text>
            <Text style={[typography.caption, { color: colors.text.secondary }]}>
              Active Theme: {mode.toUpperCase()}
            </Text>
          </View>
          <Switch
            value={mode === 'dark'}
            onValueChange={toggleTheme}
            trackColor={{ false: colors.bg.surface, true: colors.accent.primary }}
          />
        </View>

        <View style={styles.rowBetween}>
          <View>
            <Text style={[typography.title, { color: colors.text.primary }]}>
              Mesh Relay Max TTL Hops
            </Text>
            <Text style={[typography.mono, { color: colors.accent.secondary }]}>
              {meshRelayTtl} HOPS (1–5)
            </Text>
          </View>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => setMeshRelayTtl(meshRelayTtl - 1)}
              style={[styles.stepBtn, { borderColor: colors.border.subtle }]}
            >
              <Text style={[typography.title, { color: colors.text.primary }]}>-</Text>
            </Pressable>
            <Pressable
              onPress={() => setMeshRelayTtl(meshRelayTtl + 1)}
              style={[styles.stepBtn, { borderColor: colors.border.subtle }]}
            >
              <Text style={[typography.title, { color: colors.text.primary }]}>+</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.rowBetween}>
          <View>
            <Text style={[typography.title, { color: colors.text.primary }]}>
              Auto-Accept RFCOMM Files
            </Text>
            <Text style={[typography.mono, { color: colors.accent.secondary }]}>
              UP TO {maxAutoAcceptFileMb} MB
            </Text>
          </View>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => setMaxAutoAcceptFileMb(maxAutoAcceptFileMb - 1)}
              style={[styles.stepBtn, { borderColor: colors.border.subtle }]}
            >
              <Text style={[typography.title, { color: colors.text.primary }]}>-</Text>
            </Pressable>
            <Pressable
              onPress={() => setMaxAutoAcceptFileMb(maxAutoAcceptFileMb + 1)}
              style={[styles.stepBtn, { borderColor: colors.border.subtle }]}
            >
              <Text style={[typography.title, { color: colors.text.primary }]}>+</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Danger Zone */}
      <Pressable
        onPress={handleWipeDatabase}
        style={[
          styles.wipeBtn,
          {
            backgroundColor: colors.bg.elevated,
            borderColor: colors.status.danger,
            borderRadius: radii.card,
          },
        ]}
      >
        <Text style={[typography.title, { color: colors.status.danger }]}>
          Wipe Local SQLite Database &amp; Keypair
        </Text>
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  card: {
    padding: 16,
    borderWidth: 1,
  },
  pubKeyBox: {
    marginTop: 6,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  input: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  primaryBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepper: {
    flexDirection: 'row',
    gap: 8,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wipeBtn: {
    paddingVertical: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
});
