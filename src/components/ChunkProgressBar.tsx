import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

interface ChunkProgressBarProps {
  fileName: string;
  percent: number;
  speedKbps?: number;
}

export const ChunkProgressBar: React.FC<ChunkProgressBarProps> = ({
  fileName,
  percent,
  speedKbps,
}) => {
  const { colors, typography } = useTheme();
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.bg.elevated,
          borderColor: colors.border.subtle,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Text numberOfLines={1} style={[typography.caption, { color: colors.text.primary }]}>
          RFCOMM · {fileName}
        </Text>
        <Text style={[typography.monoBold, { color: colors.accent.secondary }]}>
          {clamped}%{typeof speedKbps === 'number' ? ` · ${speedKbps} KB/s` : ''}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: colors.bg.surface }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${clamped}%`,
              backgroundColor: clamped >= 100 ? colors.accent.primary : colors.accent.secondary,
            },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
});
