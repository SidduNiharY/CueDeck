import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import { MOBILE_RADII } from '../../src/theme/palette';
import { formatDuration, getSourceLabel } from '../../src/utils/format';
import { searchLibrary } from '../../src/utils/searchEngine';

type SearchScope = 'all' | 'transcripts' | 'items' | 'highlights';

const QUICK_SUGGESTIONS = [
  'deterministic replay',
  'idempotency',
  'autovacuum',
  'blurhash',
  'delta cursors',
  'KEDA',
];

export default function InstantSearchScreen() {
  const router = useRouter();
  const { items, highlights, palette } = useCueDeckStore();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');

  const results = useMemo(
    () => searchLibrary(query, items, highlights),
    [query, items, highlights],
  );

  const showTranscripts = scope === 'all' || scope === 'transcripts';
  const showItems = scope === 'all' || scope === 'items';
  const showHighlights = scope === 'all' || scope === 'highlights';

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <Text style={[styles.viewTitle, { color: palette.ink.primary }]}>
          Instant Search
        </Text>
        <Text style={[styles.subtitle, { color: palette.ink.secondary }]}>
          Typo-tolerant across titles, Reader Markdown, highlights & YouTube
          transcripts.
        </Text>
      </View>

      {/* Search Input */}
      <View style={styles.searchBoxWrap}>
        <View
          style={[
            styles.searchField,
            {
              backgroundColor: palette.bg.surface,
              borderColor: palette.border.strong,
            },
          ]}
        >
          <Ionicons name="search" size={18} color={palette.ink.tertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search videos, transcripts, articles, highlights…"
            placeholderTextColor={palette.ink.tertiary}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.input, { color: palette.ink.primary }]}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10}>
              <Ionicons
                name="close-circle"
                size={18}
                color={palette.ink.tertiary}
              />
            </Pressable>
          ) : null}
        </View>

        {query.trim().length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scopeStrip}
          >
            {(
              [
                { key: 'all', label: `All (${results.totalHits})` },
                {
                  key: 'transcripts',
                  label: `Transcripts (${results.transcripts.length})`,
                },
                { key: 'items', label: `Items (${results.items.length})` },
                {
                  key: 'highlights',
                  label: `Highlights (${results.highlights.length})`,
                },
              ] as const
            ).map((s) => {
              const active = scope === s.key;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => setScope(s.key)}
                  style={[
                    styles.scopePill,
                    {
                      backgroundColor: active
                        ? palette.ink.primary
                        : palette.bg.surface,
                      borderColor: active
                        ? palette.ink.primary
                        : palette.border.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.scopeText,
                      {
                        color: active
                          ? palette.ink.inverse
                          : palette.ink.secondary,
                      },
                    ]}
                  >
                    {s.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.resultsScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {query.trim().length === 0 ? (
          <View style={styles.suggestionsWrap}>
            <Text style={[styles.sectionHeader, { color: palette.ink.tertiary }]}>
              Try Searching Inside Videos & Articles
            </Text>
            <View style={styles.suggestionChips}>
              {QUICK_SUGGESTIONS.map((term) => (
                <Pressable
                  key={term}
                  onPress={() => setQuery(term)}
                  style={[
                    styles.suggestionChip,
                    {
                      backgroundColor: palette.bg.surface,
                      borderColor: palette.border.hairline,
                    },
                  ]}
                >
                  <Ionicons
                    name="sparkles-outline"
                    size={13}
                    color={palette.ink.accent}
                  />
                  <Text
                    style={[
                      styles.suggestionText,
                      { color: palette.ink.primary },
                    ]}
                  >
                    {term}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : results.totalHits === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name="search-outline"
              size={28}
              color={palette.ink.tertiary}
            />
            <Text style={[styles.emptyTitle, { color: palette.ink.primary }]}>
              No matches for “{query}”
            </Text>
            <Text style={[styles.emptySub, { color: palette.ink.secondary }]}>
              Try another keyword — typo-tolerant search indexes titles, spoken
              video transcripts, Reader Markdown, and your highlights.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 18 }}>
            {/* Spoken YouTube Transcript Matches (jump straight to timestamp!) */}
            {showTranscripts && results.transcripts.length > 0 ? (
              <View style={styles.section}>
                <Text
                  style={[styles.sectionHeader, { color: palette.ink.tertiary }]}
                >
                  Spoken in Video Transcripts · Tap to Jump
                </Text>
                {results.transcripts.map((hit) => (
                  <Pressable
                    key={hit.id}
                    onPress={() =>
                      router.push({
                        pathname: '/item/[id]',
                        params: {
                          id: hit.item.id,
                          t: String(Math.floor(hit.startSec)),
                        },
                      })
                    }
                    style={({ pressed }) => [
                      styles.resultCard,
                      {
                        backgroundColor: palette.bg.surface,
                        borderColor: palette.border.hairline,
                        transform: [{ scale: pressed ? 0.985 : 1 }],
                      },
                    ]}
                  >
                    <View style={styles.hitTopRow}>
                      <View
                        style={[
                          styles.tsBadge,
                          { backgroundColor: palette.ink.accentSoft },
                        ]}
                      >
                        <Ionicons
                          name="play"
                          size={10}
                          color={palette.ink.accent}
                        />
                        <Text
                          style={[
                            styles.tsBadgeText,
                            { color: palette.ink.accent },
                          ]}
                        >
                          {hit.timestampLabel}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.hitItemTitle,
                          { color: palette.ink.secondary },
                        ]}
                      >
                        {hit.item.title}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={3}
                      style={[
                        styles.hitSnippet,
                        { color: palette.ink.primary },
                      ]}
                    >
                      “{hit.text}”
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {/* Media Items & Reader Markdown Matches */}
            {showItems && results.items.length > 0 ? (
              <View style={styles.section}>
                <Text
                  style={[styles.sectionHeader, { color: palette.ink.tertiary }]}
                >
                  Library Items & Reader Markdown
                </Text>
                {results.items.map((hit) => {
                  const pt = palette.platforms[hit.item.sourceType];
                  return (
                    <Pressable
                      key={hit.item.id}
                      onPress={() => router.push(`/item/${hit.item.id}`)}
                      style={({ pressed }) => [
                        styles.resultCard,
                        {
                          backgroundColor: palette.bg.surface,
                          borderColor: palette.border.hairline,
                          transform: [{ scale: pressed ? 0.985 : 1 }],
                        },
                      ]}
                    >
                      <View style={styles.hitTopRow}>
                        <View
                          style={[
                            styles.platformPill,
                            { backgroundColor: pt.softBg },
                          ]}
                        >
                          <Text
                            style={[styles.platformPillText, { color: pt.text }]}
                          >
                            {getSourceLabel(hit.item.sourceType)}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.matchBadge,
                            { color: palette.ink.tertiary },
                          ]}
                        >
                          Matched in {hit.matchedIn}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={2}
                        style={[styles.itemTitle, { color: palette.ink.primary }]}
                      >
                        {hit.item.title}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.hitSnippet,
                          { color: palette.ink.secondary },
                        ]}
                      >
                        {hit.snippet}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {/* Highlights Matches */}
            {showHighlights && results.highlights.length > 0 ? (
              <View style={styles.section}>
                <Text
                  style={[styles.sectionHeader, { color: palette.ink.tertiary }]}
                >
                  Highlights & Notes
                </Text>
                {results.highlights.map((hit) => {
                  const sw = palette.highlights[hit.color];
                  const isVideo = hit.kind === 'video_timestamp';
                  return (
                    <Pressable
                      key={hit.highlight.id}
                      onPress={() =>
                        router.push(
                          isVideo
                            ? {
                                pathname: '/item/[id]',
                                params: {
                                  id: hit.highlight.itemId,
                                  t: String(
                                    Math.floor(hit.highlight.startOffsetOrSec),
                                  ),
                                },
                              }
                            : `/item/${hit.highlight.itemId}`,
                        )
                      }
                      style={({ pressed }) => [
                        styles.resultCard,
                        {
                          backgroundColor: palette.bg.surface,
                          borderColor: palette.border.hairline,
                          borderLeftWidth: 3,
                          borderLeftColor: sw.dot,
                          transform: [{ scale: pressed ? 0.985 : 1 }],
                        },
                      ]}
                    >
                      <View style={styles.hitTopRow}>
                        {isVideo ? (
                          <View
                            style={[
                              styles.tsBadge,
                              { backgroundColor: sw.bg },
                            ]}
                          >
                            <Text
                              style={[styles.tsBadgeText, { color: sw.text }]}
                            >
                              {formatDuration(hit.highlight.startOffsetOrSec)}
                            </Text>
                          </View>
                        ) : null}
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.hitItemTitle,
                            { color: palette.ink.secondary },
                          ]}
                        >
                          {hit.itemTitle}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={3}
                        style={[
                          styles.hitSnippet,
                          { color: palette.ink.primary },
                        ]}
                      >
                        “{hit.highlight.quoteText}”
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 3,
  },
  viewTitle: {
    fontSize: 25,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13,
  },
  searchBoxWrap: {
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 10,
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  scopeStrip: {
    gap: 7,
  },
  scopePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  scopeText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  resultsScroll: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 40,
  },
  suggestionsWrap: {
    gap: 10,
    marginTop: 8,
  },
  sectionHeader: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  suggestionChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  suggestionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  section: {
    gap: 9,
  },
  resultCard: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 13,
    gap: 7,
  },
  hitTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  tsBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hitItemTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  platformPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  platformPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  matchBadge: {
    fontSize: 11,
    fontWeight: '500',
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  hitSnippet: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
