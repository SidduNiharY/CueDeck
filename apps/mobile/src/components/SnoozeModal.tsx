import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MOBILE_RADII, type QuietStudioPalette } from '../theme/palette';

interface SnoozeModalProps {
  visible: boolean;
  itemTitle?: string;
  palette: QuietStudioPalette;
  onClose: () => void;
  onSelectSnooze: (isoTimestamp: string) => void;
}

function getSnoozePresets(): Array<{ label: string; subtitle: string; iso: string }> {
  const now = new Date();

  const laterToday = new Date(now.getTime() + 4 * 3_600_000);

  const tomorrow = new Date(now.getTime() + 86_400_000);
  tomorrow.setHours(9, 0, 0, 0);

  const weekend = new Date(now);
  const daysToSat = (6 - weekend.getDay() + 7) % 7 || 7;
  weekend.setDate(weekend.getDate() + daysToSat);
  weekend.setHours(10, 0, 0, 0);

  const nextWeek = new Date(now.getTime() + 7 * 86_400_000);
  nextWeek.setHours(9, 0, 0, 0);

  return [
    {
      label: 'Later Today',
      subtitle: laterToday.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      }),
      iso: laterToday.toISOString(),
    },
    {
      label: 'Tomorrow Morning',
      subtitle: '9:00 AM',
      iso: tomorrow.toISOString(),
    },
    {
      label: 'This Weekend',
      subtitle: weekend.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      iso: weekend.toISOString(),
    },
    {
      label: 'Next Week',
      subtitle: nextWeek.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      iso: nextWeek.toISOString(),
    },
  ];
}

export function SnoozeModal({
  visible,
  itemTitle,
  palette,
  onClose,
  onSelectSnooze,
}: SnoozeModalProps) {
  const presets = getSnoozePresets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: palette.bg.overlay }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.bg.elevated,
              borderColor: palette.border.hairline,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: palette.ink.primary }]}>
                Snooze Until
              </Text>
              {itemTitle ? (
                <Text
                  numberOfLines={1}
                  style={[styles.subtitle, { color: palette.ink.tertiary }]}
                >
                  {itemTitle}
                </Text>
              ) : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={21} color={palette.ink.secondary} />
            </Pressable>
          </View>

          <View style={styles.list}>
            {presets.map((preset) => (
              <Pressable
                key={preset.label}
                onPress={() => {
                  onSelectSnooze(preset.iso);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.optionRow,
                  {
                    backgroundColor: pressed
                      ? palette.bg.surfaceHover
                      : palette.bg.surface,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Ionicons
                  name="time-outline"
                  size={18}
                  color={palette.ink.accent}
                />
                <Text
                  style={[styles.optionLabel, { color: palette.ink.primary }]}
                >
                  {preset.label}
                </Text>
                <Text
                  style={[styles.optionSub, { color: palette.ink.tertiary }]}
                >
                  {preset.subtitle}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: MOBILE_RADII.sheet,
    borderTopRightRadius: MOBILE_RADII.sheet,
    borderTopWidth: 1,
    padding: 20,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12.5,
    marginTop: 2,
  },
  list: {
    gap: 8,
  },
  optionRow: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  optionLabel: {
    fontSize: 14.5,
    fontWeight: '600',
    flex: 1,
  },
  optionSub: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
});
