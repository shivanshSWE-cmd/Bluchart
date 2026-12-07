import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { EcdhSessionManager } from '@/services/crypto/EcdhSessionManager';
import { useTheme } from '@/theme/ThemeProvider';
import type { Peer } from '@/types/peer.types';

interface SafetyNumberModalProps {
  visible: boolean;
  localPublicKeyHex: string;
  peer: Peer | null;
  onClose: () => void;
  onToggleVerified: (verified: boolean) => void;
}

export const SafetyNumberModal: React.FC<SafetyNumberModalProps> = ({
  visible,
  localPublicKeyHex,
  peer,
  onClose,
  onToggleVerified,
}) => {
  const { colors, typography, radii } = useTheme();

  if (!peer) {
    return null;
  }

  const verification = peer.publicKey
    ? EcdhSessionManager.computeSafetyVerification(localPublicKeyHex, peer.publicKey)
    : null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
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
          <Text style={[typography.h2, { color: colors.text.primary }]}>
            Verify Peer Identity
          </Text>
          <Text style={[typography.caption, { color: colors.text.secondary, marginTop: 4 }]}>
            Compare this 6-digit Safety Code and 4-emoji fingerprint with {peer.displayName} in
            person to prevent MITM attacks.
          </Text>

          {verification ? (
            <View
              style={[
                styles.codePanel,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.border.subtle,
                  borderRadius: radii.card,
                },
              ]}
            >
              <Text style={styles.emojiStrip}>{verification.emojis.join('   ')}</Text>
              <Text style={[typography.monoBold, styles.numericCode, { color: colors.accent.primary }]}>
                {verification.numericCode.slice(0, 3)} {verification.numericCode.slice(3)}
              </Text>
              <Text style={[typography.mono, { color: colors.text.muted }]}>
                SHA-256: {verification.fingerprintHex}
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.codePanel,
                {
                  backgroundColor: colors.bg.surface,
                  borderColor: colors.status.warning,
                  borderRadius: radii.card,
                },
              ]}
            >
              <Text style={[typography.body, { color: colors.status.warning }]}>
                Waiting for X25519 key handshake with peer...
              </Text>
            </View>
          )}

          <View style={styles.actionsRow}>
            <Pressable
              onPress={() => onToggleVerified(!peer.isVerified)}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: peer.isVerified ? colors.bg.surface : colors.accent.primary,
                  borderColor: colors.accent.primary,
                },
              ]}
            >
              <Text
                style={[
                  typography.title,
                  { color: peer.isVerified ? colors.accent.primary : '#000000' },
                ]}
              >
                {peer.isVerified ? 'Verified ✓ (Tap to Unverify)' : 'Mark Peer Verified'}
              </Text>
            </Pressable>

            <Pressable
              onPress={onClose}
              style={[styles.secondaryBtn, { borderColor: colors.border.subtle }]}
            >
              <Text style={[typography.title, { color: colors.text.secondary }]}>Close</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    padding: 24,
    borderWidth: 1,
  },
  codePanel: {
    marginTop: 16,
    padding: 16,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  emojiStrip: {
    fontSize: 28,
  },
  numericCode: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 3,
  },
  actionsRow: {
    marginTop: 20,
    gap: 10,
  },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
});
