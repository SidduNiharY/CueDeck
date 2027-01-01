import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MOBILE_RADII, type QuietStudioPalette } from '../theme/palette';
import type {
  ReaderFontFamily,
  ReaderFontSize,
  ReaderPreferences,
  ReaderSurface,
} from '../types/mobile';

interface ReaderTypographyModalProps {
  visible: boolean;
  prefs: ReaderPreferences;
  palette: QuietStudioPalette;
  onChange: (patch: Partial<ReaderPreferences>) => void;
  onClose: () => void;
}

const FONT_FAMILIES: Array<{ key: ReaderFontFamily; label: string }> = [
  { key: 'serif', label: 'Editorial Serif' },
  { key: 'sans', label: 'Studio Sans' },
];

const FONT_SIZES: Array<{ key: ReaderFontSize; label: string }> = [
  { key: 'sm', label: 'S' },
  { key: 'md', label: 'M' },
  { key: 'lg', label: 'L' },
  { key: 'xl', label: 'XL' },
];

const SURFACES: Array<{
  key: ReaderSurface;
  label: string;
  bg: string;
  ink: string;
}> = [
  { key: 'paper', label: 'Warm Paper', bg: '#FAF8F4', ink: '#1C1917' },
  { key: 'sepia', label: 'Sepia', bg: '#F4ECD8', ink: '#2C2218' },
  { key: 'ink', label: 'Obsidian Ink', bg: '#101113', ink: '#F3F1EC' },
];

export function ReaderTypographyModal({
  visible,
  prefs,
  palette,
  onChange,
  onClose,
}: ReaderTypographyModalProps) {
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
            <Text style={[styles.title, { color: palette.ink.primary }]}>
              Reading Studio
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={21} color={palette.ink.secondary} />
            </Pressable>
          </View>

          <View style={styles.section}>
            <Text style={[styles.label, { color: palette.ink.secondary }]}>
              Typeface
            </Text>
            <View style={styles.row}>
              {FONT_FAMILIES.map((f) => {
                const active = prefs.fontFamily === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => onChange({ fontFamily: f.key })}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active
                          ? palette.ink.accentSoft
                          : palette.bg.muted,
                        borderColor: active
                          ? palette.ink.accent
                          : palette.border.hairline,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        {
                          color: active ? palette.ink.accent : palette.ink.primary,
                        },
                      ]}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.label, { color: palette.ink.secondary }]}>
              Text Size
            </Text>
            <View style={styles.row}>
              {FONT_SIZES.map((s) => {
                const active = prefs.fontSize === s.key;
                return (
                  <Pressable
                    key={s.key}
                    onPress={() => onChange({ fontSize: s.key })}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active
                          ? palette.ink.accentSoft
                          : palette.bg.muted,
                        borderColor: active
                          ? palette.ink.accent
                          : palette.border.hairline,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        {
                          color: active ? palette.ink.accent : palette.ink.primary,
                        },
                      ]}
                    >
                      {s.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.label, { color: palette.ink.secondary }]}>
              Paper Surface
            </Text>
            <View style={styles.row}>
              {SURFACES.map((surface) => {
                const active = prefs.surface === surface.key;
                return (
                  <Pressable
                    key={surface.key}
                    onPress={() => onChange({ surface: surface.key })}
                    style={[
                      styles.surfacePill,
                      {
                        backgroundColor: surface.bg,
                        borderColor: active
                          ? palette.ink.accent
                          : palette.border.strong,
                        borderWidth: active ? 2 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.surfaceText, { color: surface.ink }]}>
                      {surface.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  pill: {
    flex: 1,
    minHeight: 42,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  surfacePill: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  surfaceText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
