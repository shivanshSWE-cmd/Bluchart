import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import type { Peer } from '@/types/peer.types';
import { nodeIdToRadarAngle, rssiToRadarRadius } from '@/utils/rssiToDistance';

interface SonarRadarProps {
  peers: Peer[];
  isScanning: boolean;
  localNodeId: string;
  onSelectPeer: (peer: Peer) => void;
}

const RADAR_SIZE = 256;
const CENTER = RADAR_SIZE / 2;
const OUTER_RADIUS = 112;

export const SonarRadar: React.FC<SonarRadarProps> = ({
  peers,
  isScanning,
  localNodeId,
  onSelectPeer,
}) => {
  const { colors, typography } = useTheme();
  const sweepAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isScanning) {
      sweepAnim.stopAnimation();
      pulseAnim.stopAnimation();
      return;
    }

    const sweepLoop = Animated.loop(
      Animated.timing(sweepAnim, {
        toValue: 1,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );

    sweepLoop.start();
    pulseLoop.start();

    return () => {
      sweepLoop.stop();
      pulseLoop.stop();
    };
  }, [isScanning, sweepAnim, pulseAnim]);

  const rotation = sweepAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 1],
  });

  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.55, 0.2, 0],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.bg.primary }]}>
      <View style={styles.radarBox}>
        <Svg width={RADAR_SIZE} height={RADAR_SIZE}>
          {/* Crosshair Axes */}
          <Line
            x1={CENTER}
            y1={CENTER - OUTER_RADIUS}
            x2={CENTER}
            y2={CENTER + OUTER_RADIUS}
            stroke={colors.border.subtle}
            strokeWidth={1}
          />
          <Line
            x1={CENTER - OUTER_RADIUS}
            y1={CENTER}
            x2={CENTER + OUTER_RADIUS}
            y2={CENTER}
            stroke={colors.border.subtle}
            strokeWidth={1}
          />
          {/* Outer Ring: Edge ~25m+ */}
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={OUTER_RADIUS}
            stroke={colors.border.subtle}
            strokeWidth={1.2}
            fill="none"
          />
          {/* Middle Ring: Near ~10m */}
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={OUTER_RADIUS * 0.66}
            stroke={colors.border.subtle}
            strokeWidth={1.2}
            strokeDasharray="4 4"
            fill="none"
          />
          {/* Inner Ring: Immediate ~2m */}
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={OUTER_RADIUS * 0.34}
            stroke={colors.accent.primary}
            strokeOpacity={0.35}
            strokeWidth={1.2}
            fill="none"
          />
        </Svg>

        {/* Expanding Sonar Ping */}
        {isScanning && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.pulseRing,
              {
                borderColor: colors.accent.primary,
                opacity: pulseOpacity,
                transform: [{ scale: pulseScale }],
              },
            ]}
          />
        )}

        {/* Rotating Radar Sweep Line */}
        {isScanning && (
          <Animated.View
            pointerEvents="none"
            style={[styles.sweepContainer, { transform: [{ rotate: rotation }] }]}
          >
            <View style={[styles.sweepBeam, { backgroundColor: colors.accent.primary }]} />
          </Animated.View>
        )}

        {/* Center Local Node Marker */}
        <View
          style={[
            styles.centerNode,
            {
              backgroundColor: colors.accent.primary,
              borderColor: colors.bg.primary,
            },
          ]}
        />

        {/* Plotted Peer Blips */}
        {peers.map((peer) => {
          const angle = nodeIdToRadarAngle(peer.nodeId);
          const normRadius = rssiToRadarRadius(peer.lastRssi, peer.isDirect);
          const rPx = normRadius * OUTER_RADIUS;
          const x = CENTER + Math.cos(angle) * rPx;
          const y = CENTER + Math.sin(angle) * rPx;

          const blipColor = peer.isSosActive
            ? colors.status.danger
            : peer.isDirect
            ? colors.accent.primary
            : colors.accent.secondary;

          return (
            <Pressable
              key={peer.nodeId}
              onPress={() => onSelectPeer(peer)}
              style={[
                styles.blipHitbox,
                {
                  left: x - 20,
                  top: y - 20,
                },
              ]}
            >
              <View
                style={[
                  styles.blipDot,
                  {
                    backgroundColor: blipColor,
                    borderColor: peer.isDirect ? colors.bg.primary : colors.accent.secondary,
                    borderStyle: peer.isDirect ? 'solid' : 'dashed',
                  },
                ]}
              />
              <Text
                numberOfLines={1}
                style={[
                  typography.mono,
                  styles.blipLabel,
                  {
                    color: colors.text.primary,
                    backgroundColor: colors.bg.elevated,
                    borderColor: colors.border.subtle,
                  },
                ]}
              >
                {peer.displayName.slice(0, 8)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Ring Telemetry Footer */}
      <View style={styles.legendRow}>
        <Text style={[typography.mono, { color: colors.accent.primary }]}>
          ● &lt;2m DIRECT
        </Text>
        <Text style={[typography.mono, { color: colors.text.muted }]}>·</Text>
        <Text style={[typography.mono, { color: colors.accent.secondary }]}>
          ◌ MESH RELAY
        </Text>
        <Text style={[typography.mono, { color: colors.text.muted }]}>·</Text>
        <Text style={[typography.mono, { color: colors.text.secondary }]}>
          #{localNodeId.slice(0, 6)}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  radarBox: {
    width: RADAR_SIZE,
    height: RADAR_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    width: OUTER_RADIUS * 2,
    height: OUTER_RADIUS * 2,
    borderRadius: OUTER_RADIUS,
    borderWidth: 1.5,
  },
  sweepContainer: {
    position: 'absolute',
    width: RADAR_SIZE,
    height: RADAR_SIZE,
    alignItems: 'center',
  },
  sweepBeam: {
    width: 2,
    height: OUTER_RADIUS,
    marginTop: CENTER - OUTER_RADIUS,
    opacity: 0.7,
    borderRadius: 1,
  },
  centerNode: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  blipHitbox: {
    position: 'absolute',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blipDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  blipLabel: {
    fontSize: 10,
    lineHeight: 12,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    marginTop: 2,
    overflow: 'hidden',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
});
