import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { QuietStudioPalette } from '../theme/palette';
import type { SyncConnectionStatus } from '../types/mobile';

interface SyncStatusPillProps {
  status: SyncConnectionStatus;
  pendingCount: number;
  palette: QuietStudioPalette;
  onPress?: () => void;
}

export function SyncStatusPill({
  status,
  pendingCount,
  palette,
  onPress,
}: SyncStatusPillProps) {
  const config = (() => {
    if (status === 'live') {
      return {
        dot: palette.status.live,
        bg: palette.status.liveBg,
        label: 'Live Sync',
      };
    }
    if (status === 'syncing') {
      return {
        dot: palette.status.syncing,
        bg: palette.status.syncingBg,
        label: 'Syncing…',
      };
    }
    if (status === 'offline' || pendingCount > 0) {
      return {
        dot: palette.status.syncing,
        bg: palette.status.syncingBg,
        label: pendingCount > 0 ? `Queued (${pendingCount})` : 'Offline Queue',
      };
    }
    return {
      dot: palette.status.demo,
      bg: palette.status.demoBg,
      label: 'Studio Demo',
    };
  })();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Sync status: ${config.label}`}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: config.bg,
          borderColor: palette.border.hairline,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: config.dot }]} />
      <Text style={[styles.label, { color: palette.ink.secondary }]}>
        {config.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  label: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
