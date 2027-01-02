import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import {
  getSectionForSourceType,
  IDEA_PRIORITIES,
  type IdeaPriority,
} from '@cuedeck/types';
import { useShareCapture } from '../src/hooks/useShareCapture';
import { useCueDeckStore } from '../src/store/cuedeckStore';
import { MOBILE_RADII } from '../src/theme/palette';
import { getSectionLabel, getSourceLabel } from '../src/utils/format';
import { parseShareIntentPayload } from '../src/utils/shareParser';

export default function ShareCaptureScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    url?: string;
    text?: string;
    title?: string;
  }>();
  const { palette } = useCueDeckStore();

  const fallbackPayload = useMemo(
    () => ({
      webUrl: typeof params.url === 'string' ? params.url : undefined,
      text: typeof params.text === 'string' ? params.text : undefined,
      title: typeof params.title === 'string' ? params.title : undefined,
    }),
    [params.url, params.text, params.title],
  );

  const {
    hasIncomingShare,
    parsed,
    phase,
    result,
    errorMessage,
    saveShare,
    dismissShare,
  } = useShareCapture(fallbackPayload);

  const [manualUrl, setManualUrl] = useState(parsed.canonicalUrl ?? '');
  const [customTitle, setCustomTitle] = useState(
    parsed.valid ? parsed.title : '',
  );
  const [isIdea, setIsIdea] = useState(false);
  const [priority, setPriority] = useState<IdeaPriority>('medium');
  const [quickNote, setQuickNote] = useState('');

  useEffect(() => {
    if (parsed.canonicalUrl) {
      setManualUrl(parsed.canonicalUrl);
    }
    if (parsed.valid && parsed.title) {
      setCustomTitle(parsed.title);
    }
  }, [parsed.canonicalUrl, parsed.title, parsed.valid]);

  // Auto-dismiss cleanly after brief haptic confirmation on native share intent
  useEffect(() => {
    if (phase === 'saved' && hasIncomingShare) {
      const timer = setTimeout(() => {
        dismissShare();
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)');
        }
      }, 1150);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [phase, hasIncomingShare, dismissShare, router]);

  const livePreview = useMemo(
    () =>
      manualUrl.trim()
        ? parseShareIntentPayload({ webUrl: manualUrl, text: manualUrl })
        : parsed,
    [manualUrl, parsed],
  );

  const handleClose = () => {
    dismissShare();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleSave = async () => {
    await saveShare({
      url: manualUrl.trim() || undefined,
      title: customTitle.trim() || undefined,
      isIdea,
      ideaPriority: priority,
      ideaNotes: quickNote.trim(),
    });
  };

  const platformToken = palette.platforms[livePreview.sourceType];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      <View
        style={[
          styles.header,
          { borderBottomColor: palette.border.hairline },
        ]}
      >
        <View style={styles.brandRow}>
          <View
            style={[styles.brandMark, { backgroundColor: palette.ink.accent }]}
          >
            <Ionicons name="layers" size={13} color="#FAF8F4" />
          </View>
          <View>
            <Text style={[styles.headerTitle, { color: palette.ink.primary }]}>
              Save to CueDeck
            </Text>
            <Text style={[styles.headerSub, { color: palette.ink.tertiary }]}>
              Instant Share Sheet · Auto-Routes by Section
            </Text>
          </View>
        </View>
        <Pressable
          onPress={handleClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Dismiss Share Sheet"
        >
          <Ionicons name="close" size={22} color={palette.ink.secondary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {phase === 'saved' && result ? (
          <View
            style={[
              styles.confirmationCard,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <View
              style={[
                styles.successCircle,
                { backgroundColor: palette.status.liveBg },
              ]}
            >
              <Ionicons
                name="checkmark"
                size={28}
                color={palette.status.live}
              />
            </View>
            <Text style={[styles.savedHeading, { color: palette.ink.primary }]}>
              Saved to{' '}
              {getSectionLabel(getSectionForSourceType(result.item.sourceType))}
              {result.item.isIdea ? ' + Ideas' : ''}
            </Text>
            <Text
              numberOfLines={2}
              style={[styles.savedTitle, { color: palette.ink.secondary }]}
            >
              {result.item.title}
            </Text>

            <View style={styles.metaPillsRow}>
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor: platformToken.softBg,
                    borderColor: platformToken.border,
                  },
                ]}
              >
                <Text style={[styles.pillText, { color: platformToken.text }]}>
                  {getSourceLabel(result.item.sourceType)}
                </Text>
              </View>
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor: palette.bg.muted,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Text
                  style={[styles.pillText, { color: palette.ink.secondary }]}
                >
                  {result.elapsedMs}ms
                </Text>
              </View>
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor:
                      result.persistedMode === 'live'
                        ? palette.status.liveBg
                        : palette.status.syncingBg,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    {
                      color:
                        result.persistedMode === 'live'
                          ? palette.status.live
                          : palette.status.syncing,
                    },
                  ]}
                >
                  {result.persistedMode === 'live'
                    ? 'Synced Live'
                    : result.persistedMode === 'queued_offline'
                      ? 'Queued Offline'
                      : 'Saved Locally'}
                </Text>
              </View>
            </View>

            <View style={styles.savedActions}>
              <Pressable
                onPress={() => {
                  const id = result.item.id;
                  dismissShare();
                  router.replace(`/item/${id}`);
                }}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: palette.ink.accent, flex: 1 },
                ]}
              >
                <Text style={styles.primaryBtnText}>Edit Idea Notes</Text>
              </Pressable>
              <Pressable
                onPress={handleClose}
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: palette.bg.muted,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { color: palette.ink.primary },
                  ]}
                >
                  Done
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            {/* Auto-routed section badge */}
            <View style={styles.platformRow}>
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor: platformToken.softBg,
                    borderColor: platformToken.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: platformToken.solid },
                  ]}
                />
                <Text style={[styles.pillText, { color: platformToken.text }]}>
                  Section: {getSectionLabel(livePreview.section)} (
                  {getSourceLabel(livePreview.sourceType)})
                </Text>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.ink.secondary }]}>
                Shared URL
              </Text>
              <TextInput
                value={manualUrl}
                onChangeText={setManualUrl}
                placeholder="Paste a YouTube, Blog, LinkedIn, X, or GitHub URL"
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

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.ink.secondary }]}>
                Title
              </Text>
              <TextInput
                value={customTitle}
                onChangeText={setCustomTitle}
                placeholder="Auto-detected from share payload"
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

            {/* Quick "Save as Idea" toggle + Priority + 1-line note */}
            <Pressable
              onPress={() => setIsIdea((prev) => !prev)}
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
              <Text
                style={[
                  styles.ideaToggleText,
                  { color: isIdea ? palette.ink.accent : palette.ink.primary },
                ]}
              >
                Save as Idea to Implement Later
              </Text>
              <Ionicons
                name={isIdea ? 'checkmark-circle' : 'ellipse-outline'}
                size={19}
                color={isIdea ? palette.ink.accent : palette.ink.tertiary}
              />
            </Pressable>

            {isIdea ? (
              <View style={styles.ideaExtras}>
                <View style={styles.priorityRow}>
                  {IDEA_PRIORITIES.map((p) => {
                    const active = priority === p;
                    const tok = palette.ideaPriority[p];
                    return (
                      <Pressable
                        key={p}
                        onPress={() => setPriority(p)}
                        style={[
                          styles.priorityChip,
                          {
                            backgroundColor: active ? tok.bg : palette.bg.muted,
                            borderColor: active
                              ? tok.dot
                              : palette.border.hairline,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.priorityChipText,
                            {
                              color: active ? tok.text : palette.ink.secondary,
                            },
                          ]}
                        >
                          {tok.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={quickNote}
                  onChangeText={setQuickNote}
                  placeholder="Quick note: Why I saved this…"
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

            {errorMessage ? (
              <Text style={[styles.errorText, { color: palette.status.error }]}>
                {errorMessage}
              </Text>
            ) : null}

            <Pressable
              onPress={handleSave}
              disabled={phase === 'saving' || !manualUrl.trim()}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: manualUrl.trim()
                    ? palette.ink.accent
                    : palette.bg.muted,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              {phase === 'saving' ? (
                <ActivityIndicator color="#FAF8F4" size="small" />
              ) : (
                <Ionicons
                  name="flash"
                  size={16}
                  color={manualUrl.trim() ? '#FAF8F4' : palette.ink.tertiary}
                />
              )}
              <Text
                style={[
                  styles.primaryBtnText,
                  {
                    color: manualUrl.trim() ? '#FAF8F4' : palette.ink.tertiary,
                  },
                ]}
              >
                {phase === 'saving'
                  ? 'Saving…'
                  : isIdea
                    ? 'Save Idea & Dismiss'
                    : 'Save & Dismiss'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Quick presets to test all v2 section auto-routes in simulator */}
        {!hasIncomingShare && phase !== 'saved' ? (
          <View style={styles.presetsSection}>
            <Text style={[styles.presetsLabel, { color: palette.ink.tertiary }]}>
              Simulate Native Share Intent
            </Text>
            <View style={styles.presetsRow}>
              {[
                {
                  label: 'YouTube Video',
                  url: 'https://youtu.be/aqz-KE-bpKQ?si=abc123',
                  title: 'Durable Execution Engines Keynote',
                },
                {
                  label: 'LinkedIn Post',
                  url: 'https://www.linkedin.com/posts/arjunmehta_meilisearch-latency-tips?utm_source=share',
                  title: 'Meilisearch Latency Tips',
                },
                {
                  label: 'X Post',
                  url: 'https://x.com/priyanair_ui/status/1892041182904?s=20&t=xyz',
                  title: 'Interaction Craft Details',
                },
                {
                  label: 'GitHub Repo (Other)',
                  url: 'https://github.com/tauri-apps/tauri?utm_source=mobile',
                  title: 'Tauri v2 Native Desktop Framework',
                },
              ].map((preset) => (
                <Pressable
                  key={preset.label}
                  onPress={() => {
                    setManualUrl(preset.url);
                    setCustomTitle(preset.title);
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: palette.bg.surface,
                      borderColor: palette.border.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      { color: palette.ink.secondary },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11.5,
  },
  content: {
    padding: 18,
    gap: 16,
  },
  card: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  confirmationCard: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  successCircle: {
    width: 54,
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  savedHeading: {
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  savedTitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  savedActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    width: '100%',
  },
  platformRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  ideaToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  ideaToggleText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
  },
  ideaExtras: {
    gap: 8,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 7,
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
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    color: '#FAF8F4',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  secondaryBtnText: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  presetsSection: {
    gap: 8,
  },
  presetsLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
