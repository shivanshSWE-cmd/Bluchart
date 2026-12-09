import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

interface BluchartLogoProps {
  size?: number;
  showWordmark?: boolean;
}

/**
 * TextFun-inspired Bluchart emblem combining:
 * - "Blu": Electric Blue -> Indigo -> Cyan gradient squircle
 * - "chart": Chat speech bubble housing ascending Bluetooth signal chart bars
 */
export const BluchartLogo: React.FC<BluchartLogoProps> = ({
  size = 44,
  showWordmark = false,
}) => {
  const { colors, typography } = useTheme();

  return (
    <View style={styles.row}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="bluchartBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#6C5CE7" />
            <Stop offset="50%" stopColor="#2979FF" />
            <Stop offset="100%" stopColor="#00D2FF" />
          </LinearGradient>
          <LinearGradient id="barGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <Stop offset="0%" stopColor="#2979FF" />
            <Stop offset="100%" stopColor="#00D2FF" />
          </LinearGradient>
        </Defs>

        {/* Rounded Squircle Badge */}
        <Rect x="4" y="4" width="92" height="92" rx="24" fill="url(#bluchartBg)" />

        {/* Speech Bubble Silhouette */}
        <Path
          d="M24 30 C24 24.477 28.477 20 34 20 H66 C71.523 20 76 24.477 76 30 V56 C76 61.523 71.523 66 66 66 H45 L31 78 V66 H34 C28.477 66 24 61.523 24 56 Z"
          fill="#FFFFFF"
        />

        {/* Ascending Signal Chart Bars inside Chat Bubble */}
        <Rect x="36" y="44" width="6" height="12" rx="3" fill="url(#barGrad)" />
        <Rect x="47" y="36" width="6" height="20" rx="3" fill="url(#barGrad)" />
        <Rect x="58" y="29" width="6" height="27" rx="3" fill="url(#barGrad)" />

        {/* TextFun-inspired Spark Dot */}
        <Circle cx="73" cy="23" r="5" fill="#FF4757" />
      </Svg>

      {showWordmark && (
        <View>
          <Text style={[typography.h2, { color: colors.text.primary }]}>Bluchart</Text>
          <Text style={[typography.mono, { color: colors.accent.secondary }]}>
            OFFLINE P2P MESH
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
