import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { OpusVoiceService } from '@/services/transfer/OpusVoiceService';
import { useTheme } from '@/theme/ThemeProvider';
import type { MessageRow, MessageStatus } from '@/types/db.types';

interface MessageBubbleProps {
  message: MessageRow;
  isOwn: boolean;
  voiceWaveform?: number[];
  voiceDurationMs?: number;
}

const renderDeliveryStage = (
  status: MessageStatus,
  colors: ReturnType<typeof useTheme>['colors']
): { label: string; color: string } => {
  switch (status) {
    case 'Queued':
      return { label: '◷ Queued', color: colors.status.warning };
    case 'Transmitting':
      return { label: '⌁ Sending', color: colors.accent.secondary };
    case 'Delivered':
      return { label: '✓ Delivered', color: colors.text.secondary };
    case 'Verified':
      return { label: '✓✓ Verified', color: colors.accent.primary };
  }
};

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isOwn,
  voiceWaveform,
  voiceDurationMs,
}) => {
  const { colors, typography } = useTheme();
  const [isPlaying, setIsPlaying] = useState(false);

  const stage = renderDeliveryStage(message.status, colors);
  const timeStr = new Date(message.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handlePlayVoice = () => {
    if (!message.media_uri) return;
    setIsPlaying(true);
    void OpusVoiceService.playVoiceNote(message.media_uri, () => setIsPlaying(false));
  };

  return (
    <View style={[styles.row, isOwn ? styles.rowRight : styles.rowLeft]}>
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isOwn ? colors.bg.elevated : colors.bg.surface,
            borderColor: isOwn ? colors.accent.primary : colors.border.subtle,
            borderBottomRightRadius: isOwn ? 4 : 18,
            borderBottomLeftRadius: isOwn ? 18 : 4,
          },
        ]}
      >
        {message.content_type === 'VOICE' ? (
          <Pressable onPress={handlePlayVoice} style={styles.voiceBox}>
            <View style={[styles.playBtn, { backgroundColor: colors.accent.primary }]}>
              <Text style={[typography.monoBold, { color: '#000000' }]}>
                {isPlaying ? '■' : '▶'}
              </Text>
            </View>
            <View style={styles.waveRow}>
              {(voiceWaveform ?? [0.4, 0.7, 0.5, 0.9, 0.6, 0.8, 0.4, 0.6, 0.9, 0.5]).map(
                (amp, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.waveBar,
                      {
                        height: Math.max(6, Math.round(amp * 24)),
                        backgroundColor: isPlaying
                          ? colors.accent.secondary
                          : colors.accent.primary,
                      },
                    ]}
                  />
                )
              )}
            </View>
            <Text style={[typography.mono, { color: colors.text.secondary }]}>
              {((voiceDurationMs ?? 3000) / 1000).toFixed(1)}s
            </Text>
          </Pressable>
        ) : message.content_type === 'FILE' || message.content_type === 'IMAGE' ? (
          <View style={styles.fileBox}>
            <Text style={[typography.monoBold, { color: colors.accent.secondary }]}>
              📎 {message.content_type}
            </Text>
            <Text style={[typography.body, { color: colors.text.primary }]}>
              {message.body ?? 'Encrypted Attachment'}
            </Text>
            {typeof message.media_size === 'number' && (
              <Text style={[typography.mono, { color: colors.text.muted }]}>
                {(message.media_size / 1024).toFixed(1)} KB · LZ4 + AES-GCM
              </Text>
            )}
          </View>
        ) : (
          <Text style={[typography.body, { color: colors.text.primary }]}>{message.body}</Text>
        )}

        <View style={styles.metaRow}>
          <Text style={[typography.mono, { color: colors.text.muted, fontSize: 10 }]}>
            {timeStr}
            {message.hop_count > 1 ? ` · ${message.hop_count} hops` : ''}
          </Text>
          {isOwn && (
            <Text style={[typography.monoBold, { color: stage.color, fontSize: 10 }]}>
              {stage.label}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    marginVertical: 4,
    flexDirection: 'row',
  },
  rowRight: {
    justifyContent: 'flex-end',
  },
  rowLeft: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 6,
  },
  voiceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 26,
  },
  waveBar: {
    width: 3,
    borderRadius: 2,
  },
  fileBox: {
    gap: 4,
  },
});
