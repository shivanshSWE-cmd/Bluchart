import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { BluchartLogo } from '@/components/BluchartLogo';
import { DualRadioRouter } from '@/services/bluetooth/DualRadioRouter';
import { KeychainIdentityService } from '@/services/crypto/KeychainIdentityService';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useTheme } from '@/theme/ThemeProvider';
import { requestAllRadioPermissions } from '@/utils/permissionsHelper';

const AVATARS = [
  { id: 'hexagon', glyph: '⬡', label: 'Hex' },
  { id: 'radar', glyph: '◎', label: 'Sonar' },
  { id: 'shield', glyph: '◈', label: 'Shield' },
  { id: 'bolt', glyph: '⚡', label: 'Pulse' },
  { id: 'compass', glyph: '✦', label: 'Beacon' },
] as const;

export const OnboardingScreen: React.FC = () => {
  const { colors, typography, radii } = useTheme();
  const setIdentity = useSettingsStore((s) => s.setIdentity);
  const setOnboardingComplete = useSettingsStore((s) => s.setOnboardingComplete);
  const setPermissionsGranted = useSettingsStore((s) => s.setPermissionsGranted);

  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState('');
  const [statusText, setStatusText] = useState('Offline Mesh Ready');
  const [avatarId, setAvatarId] = useState<string>('hexagon');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerateIdentity = async () => {
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Enter a callsign of at least 2 characters.');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      const profile = await KeychainIdentityService.saveIdentityProfile({
        displayName: trimmed,
        avatarId,
        statusText,
      });
      setIdentity(profile);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      setStep(2);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed generating X25519 keys');
    } finally {
      setBusy(false);
    }
  };

  const handleActivateRadio = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await requestAllRadioPermissions();
      setPermissionsGranted(result.bluetoothGranted);
      if (result.bluetoothGranted) {
        await DualRadioRouter.startRadioStack(false);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      setOnboardingComplete(true);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not activate Bluetooth radio');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: colors.bg.primary }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerBlock}>
          <BluchartLogo size={52} showWordmark />
          <Text style={[typography.h1, { color: colors.text.primary, marginTop: 14 }]}>
            {step === 1 ? 'Create Local Node Identity' : 'Activate Bluetooth Mesh Radio'}
          </Text>
          <Text style={[typography.body, { color: colors.text.secondary, marginTop: 6 }]}>
            {step === 1
              ? 'Zero phone numbers, zero emails, zero servers. Your X25519 cryptographic identity stays inside your device hardware.'
              : 'Bluchart uses dual-radio BLE + Classic RFCOMM for offline messaging, SOS beacons, and file relay.'}
          </Text>
        </View>

        {step === 1 ? (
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
            <Text style={[typography.caption, { color: colors.text.secondary }]}>
              SELECT GEOMETRIC AVATAR
            </Text>
            <View style={styles.avatarRow}>
              {AVATARS.map((item) => {
                const selected = avatarId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setAvatarId(item.id)}
                    style={[
                      styles.avatarOption,
                      {
                        backgroundColor: selected ? colors.bg.surface : colors.bg.primary,
                        borderColor: selected ? colors.accent.primary : colors.border.subtle,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 22,
                        color: selected ? colors.accent.primary : colors.text.secondary,
                      }}
                    >
                      {item.glyph}
                    </Text>
                    <Text
                      style={[
                        typography.mono,
                        { color: selected ? colors.accent.primary : colors.text.muted },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[typography.caption, { color: colors.text.secondary, marginTop: 16 }]}>
              DISPLAY NAME / CALLSIGN
            </Text>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="e.g. Nomad-04"
              placeholderTextColor={colors.text.muted}
              maxLength={24}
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

            <Text style={[typography.caption, { color: colors.text.secondary, marginTop: 16 }]}>
              STATUS BROADCAST
            </Text>
            <TextInput
              value={statusText}
              onChangeText={setStatusText}
              placeholder="Offline Mesh Ready"
              placeholderTextColor={colors.text.muted}
              maxLength={48}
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

            {errorMsg && (
              <Text style={[typography.caption, { color: colors.status.danger, marginTop: 12 }]}>
                {errorMsg}
              </Text>
            )}

            <Pressable
              disabled={busy}
              onPress={handleGenerateIdentity}
              style={[styles.ctaButton, { backgroundColor: colors.accent.primary }]}
            >
              <Text style={[typography.title, { color: '#FFFFFF' }]}>
                {busy ? 'Generating X25519 Keypair...' : 'Generate Keypair & Continue'}
              </Text>
            </Pressable>
          </View>
        ) : (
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
            <Text style={[typography.title, { color: colors.text.primary }]}>
              Unified Radio Permission Card
            </Text>
            <View style={styles.permList}>
              {[
                ['BLUETOOTH_SCAN / CONNECT / ADVERTISE', 'Discover peers & relay mesh packets'],
                ['ACCESS_FINE_LOCATION', 'Required by Android BLE scanner & offline GNSS SOS'],
                ['POST_NOTIFICATIONS', 'Persistent low-priority radio foreground service'],
                ['RECORD_AUDIO', 'Hold-to-talk 16 kbps walkie-talkie voice notes'],
              ].map(([title, desc]) => (
                <View
                  key={title}
                  style={[
                    styles.permRow,
                    { backgroundColor: colors.bg.surface, borderColor: colors.border.subtle },
                  ]}
                >
                  <Text style={[typography.monoBold, { color: colors.accent.secondary }]}>
                    {title}
                  </Text>
                  <Text style={[typography.caption, { color: colors.text.secondary }]}>
                    {desc}
                  </Text>
                </View>
              ))}
            </View>

            {errorMsg && (
              <Text style={[typography.caption, { color: colors.status.danger, marginTop: 12 }]}>
                {errorMsg}
              </Text>
            )}

            <Pressable
              disabled={busy}
              onPress={handleActivateRadio}
              style={[styles.ctaButton, { backgroundColor: colors.accent.primary }]}
            >
              <Text style={[typography.title, { color: '#FFFFFF' }]}>
                {busy ? 'Activating Radio...' : 'Activate Radio'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 24,
    paddingTop: 56,
    gap: 24,
  },
  headerBlock: {
    gap: 4,
  },
  card: {
    padding: 20,
    borderWidth: 1,
  },
  avatarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },
  avatarOption: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  input: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  permList: {
    marginTop: 14,
    gap: 8,
  },
  permRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  ctaButton: {
    marginTop: 20,
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
});
