import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  IDEA_PRIORITIES,
  IDEA_STATUSES,
  type IdeaChecklistItem,
} from '@cuedeck/types';
import { CoverPreview } from '../../src/components/CoverPreview';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import { MOBILE_RADII } from '../../src/theme/palette';
import { getOpenInLabel, getSourceLabel } from '../../src/utils/format';

/**
 * CueDeck v2 Lightweight Idea Detail Sheet.
 * Never mimics YouTube, LinkedIn, X, or Blogs: provides direct external redirect,
 * 1-click Done & Delete, Idea status/priority/notes/checklist, Repo URL, Projects/Tags,
 * and a collapsed plain-text Excerpt Backup accordion.
 */
export default function IdeaDetailSheet() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const itemId = typeof params.id === 'string' ? params.id : '';

  const {
    palette,
    projects,
    getItemById,
    updateItem,
    doneAndDeleteItem,
  } = useCueDeckStore();

  const item = getItemById(itemId);

  const [notesDraft, setNotesDraft] = useState(item?.ideaNotes ?? '');
  const [repoDraft, setRepoDraft] = useState(item?.repoUrl ?? '');
  const [newStepText, setNewStepText] = useState('');
  const [newTagText, setNewTagText] = useState('');
  const [excerptOpen, setExcerptOpen] = useState(false);

  useEffect(() => {
    if (item) {
      setNotesDraft(item.ideaNotes);
      setRepoDraft(item.repoUrl ?? '');
    }
  }, [item?.id]);

  if (!item) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      >
        <View style={styles.missingWrap}>
          <Text style={[styles.missingTitle, { color: palette.ink.primary }]}>
            Link not found
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.backPill, { backgroundColor: palette.ink.accent }]}
          >
            <Text style={{ color: '#FAF8F4', fontWeight: '700' }}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const totalSteps = item.ideaChecklist.length;
  const doneSteps = item.ideaChecklist.filter((c) => c.done).length;
  const progressPct =
    totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;

  const handleNotesChange = (text: string) => {
    setNotesDraft(text);
    void updateItem(item.id, {
      ideaNotes: text,
      isIdea: text.trim().length > 0 ? true : item.isIdea,
    });
  };

  const handleRepoChange = (text: string) => {
    setRepoDraft(text);
    const trimmed = text.trim();
    void updateItem(item.id, { repoUrl: trimmed.length > 0 ? trimmed : null });
  };

  const handleAddChecklistStep = () => {
    const trimmed = newStepText.trim();
    if (!trimmed) return;
    const nextStep: IdeaChecklistItem = {
      id: `chk_${Date.now().toString(36)}`,
      text: trimmed,
      done: false,
    };
    setNewStepText('');
    void Haptics.selectionAsync().catch(() => {});
    void updateItem(item.id, {
      isIdea: true,
      ideaChecklist: [...item.ideaChecklist, nextStep],
    });
  };

  const handleToggleStep = (stepId: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const next = item.ideaChecklist.map((s) =>
      s.id === stepId ? { ...s, done: !s.done } : s,
    );
    void updateItem(item.id, { ideaChecklist: next });
  };

  const handleRemoveStep = (stepId: string) => {
    const next = item.ideaChecklist.filter((s) => s.id !== stepId);
    void updateItem(item.id, { ideaChecklist: next });
  };

  const handleToggleProject = (projId: string) => {
    const has = item.collectionIds.includes(projId);
    const next = has
      ? item.collectionIds.filter((id) => id !== projId)
      : [...item.collectionIds, projId];
    void updateItem(item.id, { collectionIds: next });
  };

  const handleAddTag = () => {
    const cleaned = newTagText.trim().toLowerCase().replace(/^#/, '');
    if (!cleaned || item.tags.includes(cleaned)) {
      setNewTagText('');
      return;
    }
    setNewTagText('');
    void updateItem(item.id, { tags: [...item.tags, cleaned] });
  };

  const handleRemoveTag = (tag: string) => {
    void updateItem(item.id, { tags: item.tags.filter((t) => t !== tag) });
  };

  const handleDoneAndDelete = () => {
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => {});
    void doneAndDeleteItem(item.id);
    router.back();
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      {/* Top Sheet Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: palette.border.hairline },
        ]}
      >
        <View style={styles.headerLeft}>
          <Text style={[styles.headerBadge, { color: palette.ink.accent }]}>
            {getSourceLabel(item.sourceType)} · {item.domain}
          </Text>
        </View>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Close Idea Sheet"
        >
          <Ionicons name="close" size={23} color={palette.ink.secondary} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Preview Thumbnail (tap redirects to external app) */}
          <Pressable
            onPress={() => void Linking.openURL(item.canonicalUrl)}
            style={[
              styles.coverWrap,
              { borderColor: palette.border.hairline },
            ]}
          >
            <CoverPreview item={item} palette={palette} compact />
          </Pressable>

          <Text style={[styles.title, { color: palette.ink.primary }]}>
            {item.title}
          </Text>

          {/* Primary Actions: Open in Native App ↗ + Done & Delete */}
          <View style={styles.ctaRow}>
            <Pressable
              onPress={() => void Linking.openURL(item.canonicalUrl)}
              style={({ pressed }) => [
                styles.primaryCta,
                {
                  backgroundColor: palette.ink.accent,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              <Text style={styles.primaryCtaText}>
                {getOpenInLabel(item.sourceType)}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleDoneAndDelete}
              style={({ pressed }) => [
                styles.doneBtn,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.strong,
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                },
              ]}
            >
              <Ionicons
                name="checkmark-done-outline"
                size={16}
                color={palette.status.live}
              />
              <Text style={[styles.doneBtnText, { color: palette.ink.primary }]}>
                Done & Delete
              </Text>
            </Pressable>
          </View>

          {/* Save as Idea Toggle */}
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              void updateItem(item.id, { isIdea: !item.isIdea });
            }}
            style={[
              styles.ideaToggleCard,
              {
                backgroundColor: item.isIdea
                  ? palette.ink.accentSoft
                  : palette.bg.surface,
                borderColor: item.isIdea
                  ? palette.ink.accent
                  : palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name={item.isIdea ? 'bulb' : 'bulb-outline'}
              size={20}
              color={item.isIdea ? palette.ink.accent : palette.ink.secondary}
            />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.ideaToggleTitle,
                  {
                    color: item.isIdea
                      ? palette.ink.accent
                      : palette.ink.primary,
                  },
                ]}
              >
                {item.isIdea ? 'Saved in Ideas to Build' : 'Save as Idea to Implement Later'}
              </Text>
              <Text style={[styles.ideaToggleSub, { color: palette.ink.tertiary }]}>
                Track build status, implementation notes, checklist & repo link
              </Text>
            </View>
            <Ionicons
              name={item.isIdea ? 'checkmark-circle' : 'ellipse-outline'}
              size={21}
              color={item.isIdea ? palette.ink.accent : palette.ink.tertiary}
            />
          </Pressable>

          {/* Idea Status & Priority Controls */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: palette.ink.tertiary }]}>
              Status
            </Text>
            <View style={styles.rowWrap}>
              {IDEA_STATUSES.map((st) => {
                const active = item.ideaStatus === st;
                const tok = palette.ideaStatus[st];
                return (
                  <Pressable
                    key={st}
                    onPress={() =>
                      void updateItem(item.id, { isIdea: true, ideaStatus: st })
                    }
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? tok.bg : palette.bg.surface,
                        borderColor: active ? tok.dot : palette.border.hairline,
                      },
                    ]}
                  >
                    <View style={[styles.dot, { backgroundColor: tok.dot }]} />
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? tok.text : palette.ink.secondary },
                      ]}
                    >
                      {tok.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: palette.ink.tertiary }]}>
              Priority
            </Text>
            <View style={styles.rowWrap}>
              {IDEA_PRIORITIES.map((prio) => {
                const active = item.ideaPriority === prio;
                const tok = palette.ideaPriority[prio];
                return (
                  <Pressable
                    key={prio}
                    onPress={() =>
                      void updateItem(item.id, {
                        isIdea: true,
                        ideaPriority: prio,
                      })
                    }
                    style={[
                      styles.chip,
                      {
                        flex: 1,
                        justifyContent: 'center',
                        backgroundColor: active ? tok.bg : palette.bg.surface,
                        borderColor: active ? tok.dot : palette.border.hairline,
                      },
                    ]}
                  >
                    <View style={[styles.dot, { backgroundColor: tok.dot }]} />
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? tok.text : palette.ink.secondary },
                      ]}
                    >
                      {tok.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Implementation Notes (Markdown) */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: palette.ink.tertiary }]}>
              Implementation Notes (Markdown)
            </Text>
            <TextInput
              value={notesDraft}
              onChangeText={handleNotesChange}
              multiline
              numberOfLines={4}
              placeholder="Why I saved this / How I will build it…"
              placeholderTextColor={palette.ink.tertiary}
              style={[
                styles.notesInput,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.hairline,
                  color: palette.ink.primary,
                },
              ]}
            />
          </View>

          {/* Action Checklist */}
          <View style={styles.sectionBlock}>
            <View style={styles.checklistHeader}>
              <Text
                style={[styles.sectionLabel, { color: palette.ink.tertiary }]}
              >
                Action Checklist
              </Text>
              {totalSteps > 0 ? (
                <Text
                  style={[styles.checklistPct, { color: palette.ink.accent }]}
                >
                  {doneSteps}/{totalSteps} ({progressPct}%)
                </Text>
              ) : null}
            </View>

            {totalSteps > 0 ? (
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: palette.bg.muted },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${progressPct}%`,
                      backgroundColor: palette.ink.accent,
                    },
                  ]}
                />
              </View>
            ) : null}

            <View style={{ gap: 7 }}>
              {item.ideaChecklist.map((step) => (
                <View
                  key={step.id}
                  style={[
                    styles.stepRow,
                    {
                      backgroundColor: palette.bg.surface,
                      borderColor: palette.border.hairline,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => handleToggleStep(step.id)}
                    style={styles.stepToggle}
                  >
                    <Ionicons
                      name={step.done ? 'checkbox' : 'square-outline'}
                      size={19}
                      color={
                        step.done ? palette.status.live : palette.ink.tertiary
                      }
                    />
                    <Text
                      style={[
                        styles.stepText,
                        {
                          color: step.done
                            ? palette.ink.tertiary
                            : palette.ink.primary,
                          textDecorationLine: step.done
                            ? 'line-through'
                            : 'none',
                        },
                      ]}
                    >
                      {step.text}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleRemoveStep(step.id)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={15}
                      color={palette.ink.tertiary}
                    />
                  </Pressable>
                </View>
              ))}
            </View>

            <View
              style={[
                styles.addStepRow,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.hairline,
                },
              ]}
            >
              <TextInput
                value={newStepText}
                onChangeText={setNewStepText}
                placeholder="Add implementation step…"
                placeholderTextColor={palette.ink.tertiary}
                onSubmitEditing={handleAddChecklistStep}
                style={[styles.addStepInput, { color: palette.ink.primary }]}
              />
              <Pressable
                onPress={handleAddChecklistStep}
                style={[
                  styles.addStepBtn,
                  { backgroundColor: palette.ink.accentSoft },
                ]}
              >
                <Ionicons name="add" size={18} color={palette.ink.accent} />
              </Pressable>
            </View>
          </View>

          {/* Optional My Repo / Build URL */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: palette.ink.tertiary }]}>
              My Repo / Build URL (optional)
            </Text>
            <View
              style={[
                styles.repoRow,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.hairline,
                },
              ]}
            >
              <TextInput
                value={repoDraft}
                onChangeText={handleRepoChange}
                placeholder="https://github.com/you/project"
                placeholderTextColor={palette.ink.tertiary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[styles.repoInput, { color: palette.ink.primary }]}
              />
              {/^https?:\/\//i.test(repoDraft.trim()) ? (
                <Pressable
                  onPress={() => void Linking.openURL(repoDraft.trim())}
                  style={[
                    styles.repoOpenBtn,
                    { backgroundColor: palette.ink.accentSoft },
                  ]}
                >
                  <Ionicons
                    name="open-outline"
                    size={16}
                    color={palette.ink.accent}
                  />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Projects / Folders */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: palette.ink.tertiary }]}>
              Projects
            </Text>
            <View style={styles.rowWrap}>
              {projects.map((proj) => {
                const active = item.collectionIds.includes(proj.id);
                return (
                  <Pressable
                    key={proj.id}
                    onPress={() => handleToggleProject(proj.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active
                          ? palette.ink.accentSoft
                          : palette.bg.surface,
                        borderColor: active
                          ? palette.ink.accent
                          : palette.border.hairline,
                      },
                    ]}
                  >
                    <View style={[styles.dot, { backgroundColor: proj.color }]} />
                    <Text
                      style={[
                        styles.chipText,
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
            </View>
          </View>

          {/* Tags */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionLabel, { color: palette.ink.tertiary }]}>
              Tags
            </Text>
            <View style={styles.rowWrap}>
              {item.tags.map((tag) => (
                <Pressable
                  key={tag}
                  onPress={() => handleRemoveTag(tag)}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: palette.bg.muted,
                      borderColor: palette.border.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[styles.tagText, { color: palette.ink.secondary }]}
                  >
                    #{tag}
                  </Text>
                  <Ionicons
                    name="close"
                    size={12}
                    color={palette.ink.tertiary}
                  />
                </Pressable>
              ))}
            </View>
            <View
              style={[
                styles.addStepRow,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.hairline,
                },
              ]}
            >
              <TextInput
                value={newTagText}
                onChangeText={setNewTagText}
                placeholder="Add tag…"
                placeholderTextColor={palette.ink.tertiary}
                autoCapitalize="none"
                onSubmitEditing={handleAddTag}
                style={[styles.addStepInput, { color: palette.ink.primary }]}
              />
              <Pressable
                onPress={handleAddTag}
                style={[
                  styles.addStepBtn,
                  { backgroundColor: palette.bg.muted },
                ]}
              >
                <Ionicons name="add" size={18} color={palette.ink.secondary} />
              </Pressable>
            </View>
          </View>

          {/* Collapsed Saved Excerpt Backup Accordion (CLOSED by default) */}
          {item.savedExcerpt ? (
            <View
              style={[
                styles.accordionCard,
                {
                  backgroundColor: palette.bg.chrome,
                  borderColor: palette.border.hairline,
                },
              ]}
            >
              <Pressable
                onPress={() => setExcerptOpen((prev) => !prev)}
                style={styles.accordionHeader}
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={15}
                  color={palette.ink.tertiary}
                />
                <Text
                  style={[
                    styles.accordionTitle,
                    { color: palette.ink.secondary },
                  ]}
                >
                  Saved Excerpt Backup
                </Text>
                <Ionicons
                  name={excerptOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={palette.ink.tertiary}
                />
              </Pressable>
              {excerptOpen ? (
                <Text
                  selectable
                  style={[
                    styles.accordionBody,
                    { color: palette.ink.secondary },
                  ]}
                >
                  {item.savedExcerpt}
                </Text>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  missingTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  backPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flex: 1,
  },
  headerBadge: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 54,
  },
  coverWrap: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryCta: {
    flex: 1.2,
    minHeight: 46,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryCtaText: {
    color: '#FAF8F4',
    fontSize: 14,
    fontWeight: '700',
  },
  doneBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  doneBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  ideaToggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
  },
  ideaToggleTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  ideaToggleSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 12,
    minHeight: 100,
    fontSize: 14,
    lineHeight: 20,
  },
  checklistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  checklistPct: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: 5,
    borderRadius: 3,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  stepToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  stepText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
  },
  addStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 5,
    gap: 8,
  },
  addStepInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 6,
  },
  addStepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 5,
    gap: 8,
  },
  repoInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 6,
  },
  repoOpenBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  accordionCard: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 8,
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  accordionBody: {
    fontSize: 13,
    lineHeight: 19,
  },
});
