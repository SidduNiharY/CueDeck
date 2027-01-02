import React, { useMemo, useState } from 'react';
import {
  Linking,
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
import { getSourceLabel } from '../../src/utils/format';
import { searchLibrary } from '../../src/utils/searchEngine';

const QUICK_SUGGESTIONS = [
  'idempotency',
  'blurhash',
  'delta cursors',
  'KEDA',
  'tauri',
  'tabular-nums',
];

const MATCHED_FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  domain: 'Domain',
  author_name: 'Author',
  tags: 'Tag',
  idea_notes: 'Idea Notes',
  idea_checklist_text: 'Checklist',
  saved_excerpt: 'Excerpt Backup',
};

export default function InstantSearchScreen() {
  const router = useRouter();
  const { items, palette } = useCueDeckStore();

  const [query, setQuery] = useState('');
  const [ideasOnly, setIdeasOnly] = useState(false);

  const pool = useMemo(
    () => (ideasOnly ? items.filter((i) => i.isIdea) : items),
    [items, ideasOnly],
  );

  const results = useMemo(() => searchLibrary(query, pool), [query, pool]);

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
          Search titles, domains, tags, Idea notes, checklists & excerpt backups.
        </Text>
      </View>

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
            placeholder="Search links, Idea notes, checklist steps…"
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

        <View style={styles.scopeRow}>
          {(
            [
              { key: false, label: 'All Links' },
              { key: true, label: 'Ideas to Build Only' },
            ] as const
          ).map((opt) => {
            const active = ideasOnly === opt.key;
            return (
              <Pressable
                key={String(opt.key)}
                onPress={() => setIdeasOnly(opt.key)}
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
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.resultsScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {query.trim().length === 0 ? (
          <View style={styles.suggestionsWrap}>
            <Text style={[styles.sectionHeader, { color: palette.ink.tertiary }]}>
              Try Searching Across Links & Idea Notes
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
              Try another keyword — typo-tolerant search indexes titles,
              domains, tags, Idea notes, checklists, and excerpt backups.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={[styles.sectionHeader, { color: palette.ink.tertiary }]}>
              {results.totalHits} {results.totalHits === 1 ? 'Result' : 'Results'}
            </Text>
            {results.items.map((hit) => {
              const pt = palette.platforms[hit.item.sourceType];
              const st = palette.ideaStatus[hit.item.ideaStatus];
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
                    {hit.item.isIdea ? (
                      <View
                        style={[
                          styles.platformPill,
                          { backgroundColor: st.bg },
                        ]}
                      >
                        <Text
                          style={[styles.platformPillText, { color: st.text }]}
                        >
                          {st.label}
                        </Text>
                      </View>
                    ) : null}
                    <Text
                      style={[
                        styles.matchBadge,
                        { color: palette.ink.tertiary },
                      ]}
                    >
                      {MATCHED_FIELD_LABELS[hit.matchedField] ?? hit.matchedField}
                    </Text>

                    <Pressable
                      onPress={() => void Linking.openURL(hit.item.canonicalUrl)}
                      hitSlop={8}
                      accessibilityRole="link"
                      accessibilityLabel={`Open ${hit.item.title} directly`}
                      style={[
                        styles.directOpenBtn,
                        { backgroundColor: palette.bg.muted },
                      ]}
                    >
                      <Text
                        style={[
                          styles.directOpenText,
                          { color: palette.ink.accent },
                        ]}
                      >
                        Open ↗
                      </Text>
                    </Pressable>
                  </View>

                  <Text
                    numberOfLines={2}
                    style={[styles.itemTitle, { color: palette.ink.primary }]}
                  >
                    {hit.item.title}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={[styles.hitSnippet, { color: palette.ink.secondary }]}
                  >
                    {hit.snippet}
                  </Text>
                </Pressable>
              );
            })}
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
  scopeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scopePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  scopeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  resultsScroll: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 48,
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
  resultCard: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 13,
    gap: 7,
  },
  hitTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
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
    flex: 1,
  },
  directOpenBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  directOpenText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  hitSnippet: {
    fontSize: 13,
    lineHeight: 18.5,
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
