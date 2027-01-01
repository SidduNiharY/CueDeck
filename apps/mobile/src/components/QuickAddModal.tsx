import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import type { ItemStatus } from '@cuedeck/types';
import { MOBILE_RADII, type QuietStudioPalette } from '../theme/palette';
import { parseShareIntentPayload } from '../utils/shareParser';
import { getSourceLabel } from '../utils/format';

interface QuickAddModalProps {
  visible: boolean;
  palette: QuietStudioPalette;
  onClose: () => void;
  onSubmit: (payload: {
    url: string;
    title?: string;
    status: ItemStatus;
    tags: string[];
  }) => Promise<void>;
}

export function QuickAddModal({
  visible,
  palette,
  onClose,
  onSubmit,
}: QuickAddModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [destination, setDestination] = useState<ItemStatus>('inbox');
  const [saving, setSaving] = useState(false);

  const parsed = useMemo(
    () => parseShareIntentPayload({ webUrl: urlInput, text: urlInput }),
    [urlInput],
  );

  const platformToken = palette.platforms[parsed.sourceType];

  const handlePasteClipboard = async () => {
    try {
      const clip = await Clipboard.getStringAsync();
      if (clip) {
        setUrlInput(clip.trim());
        void Haptics.selectionAsync().catch(() => {});
      }
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const handleSave = async () => {
    if (!parsed.valid || !parsed.canonicalUrl || saving) return;
    setSaving(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
        .filter(Boolean);
      await onSubmit({
        url: parsed.canonicalUrl,
        title: titleInput.trim() || parsed.title,
        status: destination,
        tags,
      });
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
      setUrlInput('');
      setTitleInput('');
      setTagsInput('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.backdrop, { backgroundColor: palette.bg.overlay }]}
      >
        <Pressable style={StyleSheet.create({ f: { flex: 1 } }).f} onPress={onClose} />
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
            <Text style={[styles.heading, { color: palette.ink.primary }]}>
              Quick Capture
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close Quick Capture"
            >
              <Ionicons name="close" size={22} color={palette.ink.secondary} />
            </Pressable>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: palette.ink.secondary }]}>
                Link (YouTube, LinkedIn, X, Blog)
              </Text>
              <Pressable
                onPress={handlePasteClipboard}
                style={[styles.pasteBtn, { backgroundColor: palette.bg.muted }]}
              >
                <Ionicons
                  name="clipboard-outline"
                  size={12}
                  color={palette.ink.accent}
                />
                <Text style={[styles.pasteText, { color: palette.ink.accent }]}>
                  Paste
                </Text>
              </Pressable>
            </View>
            <TextInput
              value={urlInput}
              onChangeText={setUrlInput}
              placeholder="https://youtube.com/watch?v=..."
              placeholderTextColor={palette.ink.tertiary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg.canvas,
                  borderColor: palette.border.strong,
                  color: palette.ink.primary,
                },
              ]}
            />
          </View>

          {parsed.valid ? (
            <View
              style={[
                styles.detectedRow,
                {
                  backgroundColor: platformToken.softBg,
                  borderColor: platformToken.border,
                },
              ]}
            >
              <View
                style={[styles.dot, { backgroundColor: platformToken.solid }]}
              />
              <Text style={[styles.detectedLabel, { color: platformToken.text }]}>
                Detected {getSourceLabel(parsed.sourceType)} · {parsed.domain}
              </Text>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.ink.secondary }]}>
              Optional Title Override
            </Text>
            <TextInput
              value={titleInput}
              onChangeText={setTitleInput}
              placeholder={parsed.valid ? parsed.title : 'Auto-enriched by Go worker'}
              placeholderTextColor={palette.ink.tertiary}
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg.canvas,
                  borderColor: palette.border.hairline,
                  color: palette.ink.primary,
                },
              ]}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.ink.secondary }]}>
              Tags (comma separated)
            </Text>
            <TextInput
              value={tagsInput}
              onChangeText={setTagsInput}
              placeholder="systems, go, weekend"
              placeholderTextColor={palette.ink.tertiary}
              autoCapitalize="none"
              style={[
                styles.input,
                {
                  backgroundColor: palette.bg.canvas,
                  borderColor: palette.border.hairline,
                  color: palette.ink.primary,
                },
              ]}
            />
          </View>

          <View style={styles.destRow}>
            {(['inbox', 'queued'] as const).map((status) => {
              const active = destination === status;
              return (
                <Pressable
                  key={status}
                  onPress={() => setDestination(status)}
                  style={[
                    styles.destChip,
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
                      styles.destText,
                      {
                        color: active ? palette.ink.accent : palette.ink.secondary,
                      },
                    ]}
                  >
                    {status === 'inbox' ? 'Save to Inbox' : 'Add to Queue'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={handleSave}
            disabled={!parsed.valid || saving}
            style={({ pressed }) => [
              styles.submitBtn,
              {
                backgroundColor: parsed.valid
                  ? palette.ink.accent
                  : palette.bg.muted,
                opacity: saving ? 0.7 : 1,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              },
            ]}
          >
            <Ionicons
              name="flash"
              size={16}
              color={parsed.valid ? '#FAF8F4' : palette.ink.tertiary}
            />
            <Text
              style={[
                styles.submitText,
                { color: parsed.valid ? '#FAF8F4' : palette.ink.tertiary },
              ]}
            >
              {saving ? 'Saving…' : 'Capture in <150ms'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
    justifyContent: 'space-between',
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  pasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pasteText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14.5,
  },
  detectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  detectedLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  destRow: {
    flexDirection: 'row',
    gap: 8,
  },
  destChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: 'center',
  },
  destText: {
    fontSize: 13,
    fontWeight: '600',
  },
  submitBtn: {
    minHeight: 46,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 4,
  },
  submitText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
