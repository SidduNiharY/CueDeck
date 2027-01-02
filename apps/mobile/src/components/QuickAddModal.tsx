import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { IDEA_PRIORITIES, type IdeaPriority } from '@cuedeck/types';
import { MOBILE_RADII, type QuietStudioPalette } from '../theme/palette';
import type { MobileProject } from '../types/mobile';
import { getSectionLabel, getSourceLabel } from '../utils/format';
import { parseShareIntentPayload } from '../utils/shareParser';

interface QuickAddModalProps {
  visible: boolean;
  palette: QuietStudioPalette;
  projects: readonly MobileProject[];
  onClose: () => void;
  onSubmit: (payload: {
    url: string;
    title?: string;
    isIdea: boolean;
    ideaPriority: IdeaPriority;
    ideaNotes: string;
    collectionIds: string[];
    tags: string[];
  }) => Promise<void>;
}

export function QuickAddModal({
  visible,
  palette,
  projects,
  onClose,
  onSubmit,
}: QuickAddModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [isIdea, setIsIdea] = useState(false);
  const [priority, setPriority] = useState<IdeaPriority>('medium');
  const [quickNote, setQuickNote] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [tagsInput, setTagsInput] = useState('');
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
      // Ignore clipboard denial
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
        isIdea,
        ideaPriority: priority,
        ideaNotes: quickNote.trim(),
        collectionIds: selectedProjectId ? [selectedProjectId] : [],
        tags,
      });
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
      setUrlInput('');
      setTitleInput('');
      setIsIdea(false);
      setPriority('medium');
      setQuickNote('');
      setSelectedProjectId(null);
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
            <Text style={[styles.heading, { color: palette.ink.primary }]}>
              Quick Save Link
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close Quick Save"
            >
              <Ionicons name="close" size={22} color={palette.ink.secondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: palette.ink.secondary }]}>
                  URL (Videos, Blogs, LinkedIn, X, Other)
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
                placeholder="https://youtube.com/watch?v=... or github.com/..."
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
                  Auto-routed to {getSectionLabel(parsed.section)} (
                  {getSourceLabel(parsed.sourceType)} · {parsed.domain})
                </Text>
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.ink.secondary }]}>
                Optional Title
              </Text>
              <TextInput
                value={titleInput}
                onChangeText={setTitleInput}
                placeholder={parsed.valid ? parsed.title : 'Auto-enriched preview title'}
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

            {/* Save straight to Ideas to Build toggle */}
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync().catch(() => {});
                setIsIdea((prev) => !prev);
              }}
              style={[
                styles.ideaToggleRow,
                {
                  backgroundColor: isIdea
                    ? palette.ink.accentSoft
                    : palette.bg.canvas,
                  borderColor: isIdea
                    ? palette.ink.accent
                    : palette.border.hairline,
                },
              ]}
            >
              <Ionicons
                name={isIdea ? 'bulb' : 'bulb-outline'}
                size={18}
                color={isIdea ? palette.ink.accent : palette.ink.secondary}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.ideaToggleTitle,
                    { color: isIdea ? palette.ink.accent : palette.ink.primary },
                  ]}
                >
                  Save straight to Ideas to Build
                </Text>
                <Text
                  style={[styles.ideaToggleSub, { color: palette.ink.tertiary }]}
                >
                  Track status, implementation notes & checklist
                </Text>
              </View>
              <Ionicons
                name={isIdea ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={isIdea ? palette.ink.accent : palette.ink.tertiary}
              />
            </Pressable>

            {isIdea ? (
              <View style={styles.ideaExtras}>
                <View style={styles.priorityRow}>
                  {IDEA_PRIORITIES.map((p) => {
                    const active = priority === p;
                    const token = palette.ideaPriority[p];
                    return (
                      <Pressable
                        key={p}
                        onPress={() => setPriority(p)}
                        style={[
                          styles.priorityChip,
                          {
                            backgroundColor: active ? token.bg : palette.bg.muted,
                            borderColor: active
                              ? token.dot
                              : palette.border.hairline,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.priorityChipText,
                            {
                              color: active ? token.text : palette.ink.secondary,
                            },
                          ]}
                        >
                          {token.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={quickNote}
                  onChangeText={setQuickNote}
                  placeholder="Why I saved this / How I will build it…"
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
            ) : null}

            {/* Optional Project Selector */}
            {projects.length > 0 ? (
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: palette.ink.secondary }]}>
                  Project (optional)
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.projectStrip}
                >
                  {projects.map((proj) => {
                    const active = selectedProjectId === proj.id;
                    return (
                      <Pressable
                        key={proj.id}
                        onPress={() =>
                          setSelectedProjectId(active ? null : proj.id)
                        }
                        style={[
                          styles.projectChip,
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
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: proj.color },
                          ]}
                        />
                        <Text
                          style={[
                            styles.projectChipText,
                            {
                              color: active
                                ? palette.ink.accent
                                : palette.ink.secondary,
                            },
                          ]}
                        >
                          {proj.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.ink.secondary }]}>
                Tags (comma separated)
              </Text>
              <TextInput
                value={tagsInput}
                onChangeText={setTagsInput}
                placeholder="systems, go, ui-craft"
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
          </ScrollView>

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
              {saving
                ? 'Saving…'
                : isIdea
                  ? 'Save to Ideas & Deck'
                  : 'Save to Deck'}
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
    maxHeight: '88%',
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
  scrollBody: {
    gap: 12,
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
    flex: 1,
  },
  ideaToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  ideaToggleTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  ideaToggleSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  ideaExtras: {
    gap: 8,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  priorityChip: {
    flex: 1,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityChipText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  projectStrip: {
    gap: 7,
  },
  projectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  projectChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  submitBtn: {
    minHeight: 46,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  submitText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
