import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

interface PTTButtonProps {
  isRecording: boolean;
  elapsedMs: number;
  onPressIn: () => void;
  onPressOut: () => void;
}

export const PTTButton: React.FC<PTTButtonProps> = ({
  isRecording,
  elapsedMs,
  onPressIn,
  onPressOut,
}) => {
  const { colors, typography } = useTheme();
  const seconds = (elapsedMs / 1000).toFixed(1);

  return (
    <View style={styles.wrapper}>
      {isRecording && (
        <View
          style={[
            styles.timerPill,
            { backgroundColor: colors.bg.surface, borderColor: colors.accent.primary },
          ]}
        >
          <Text style={[typography.monoBold, { color: colors.accent.primary }]}>
            ● {seconds}s
          </Text>
        </View>
      )}
      <Pressable
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[
          styles.button,
          {
            backgroundColor: isRecording ? colors.accent.primary : colors.bg.surface,
            borderColor: isRecording ? colors.accent.primary : colors.border.subtle,
          },
        ]}
      >
        <Text
          style={[
            typography.monoBold,
            { color: isRecording ? '#FFFFFF' : colors.accent.primary },
          ]}
        >
          PTT
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  button: {
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
