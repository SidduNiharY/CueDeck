import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { getSectionForSourceType } from '@cuedeck/types';
import { MediaCard } from '../../src/components/MediaCard';
import { QuickAddModal } from '../../src/components/QuickAddModal';
import { SyncStatusPill } from '../../src/components/SyncStatusPill';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import type { DeckSection, MobileMediaItem } from '../../src/types/mobile';
import {
  computeTimeBudgetCounts,
  filterByTimeBudget,
  TIME_BUDGET_SEGMENTS,
  type TimeBudgetOption,
} from '../../src/utils/timeBudget';

const SECTION_TABS: ReadonlyArray<{
  key: DeckSection;
  label: string;
  icon: string;
}> = [
  { key: 'videos', label: 'Videos', icon: 'play-circle-outline' },
  { key: 'blogs', label: 'Blogs', icon: 'document-text-outline' },
  { key: 'linkedin', label: 'LinkedIn', icon: 'briefcase-outline' },
  { key: 'x', label: 'X', icon: 'chatbubble-ellipses-outline' },
  { key: 'other', label: 'Other', icon: 'link-outline' },
];

export default function SectionsDeckScreen() {
  const router = useRouter();
  const {
    items,
    projects,
    palette,
    themeMode,
    syncStatus,
    pendingMutationCount,
    isRefreshing,
    toggleTheme,
    captureItem,
    toggleIdea,
    doneAndDeleteItem,
    refreshLibrary,
  } = useCueDeckStore();

  const [activeSection, setActiveSection] = useState<DeckSection>('videos');
  const [timeBudget, setTimeBudget] = useState<TimeBudgetOption>('all');
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const sectionCounts = useMemo(() => {
    const counts: Record<DeckSection, number> = {
      videos: 0,
      blogs: 0,
      linkedin: 0,
      x: 0,
      other: 0,
    };
    for (const item of items) {
      const sec = getSectionForSourceType(item.sourceType);
      counts[sec] += 1;
    }
    return counts;
  }, [items]);

  const sectionItems = useMemo(
    () =>
      items.filter(
        (item) => getSectionForSourceType(item.sourceType) === activeSection,
      ),
    [items, activeSection],
  );

  const supportsTimeBudget =
    activeSection === 'videos' || activeSection === 'blogs';

  const budgetCounts = useMemo(
    () => computeTimeBudgetCounts(sectionItems),
    [sectionItems],
  );

  const visibleItems = useMemo(() => {
    if (!supportsTimeBudget) return sectionItems;
    return filterByTimeBudget(sectionItems, timeBudget);
  }, [sectionItems, supportsTimeBudget, timeBudget]);

  const handleSelectSection = (sec: DeckSection) => {
    setActiveSection(sec);
    setTimeBudget('all');
    void Haptics.selectionAsync().catch(() => {});
  };

  const handleOpenIdeaPanel = (item: MobileMediaItem) => {
    router.push(`/item/${item.id}`);
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top']}
    >
      {/* Top Studio Header */}
      <View style={styles.topBar}>
        <View style={styles.brandCluster}>
          <View
            style={[styles.brandBadge, { backgroundColor: palette.ink.accent }]}
          >
            <Ionicons name="layers" size={14} color="#FAF8F4" />
          </View>
          <Text style={[styles.brandTitle, { color: palette.ink.primary }]}>
            CueDeck
          </Text>
        </View>

        <View style={styles.headerActions}>
          <SyncStatusPill
            status={syncStatus}
            pendingCount={pendingMutationCount}
            palette={palette}
            onPress={() => void refreshLibrary()}
          />
          <Pressable
            onPress={() => router.push('/auth')}
            accessibilityRole="button"
            accessibilityLabel="Account and Sign In"
            style={[
              styles.iconButton,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name="person-circle-outline"
              size={18}
              color={palette.ink.secondary}
            />
          </Pressable>
          <Pressable
            onPress={() => router.push('/share')}
            accessibilityRole="button"
            accessibilityLabel="Open Share Sheet Capture"
            style={[
              styles.iconButton,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name="share-outline"
              size={17}
              color={palette.ink.secondary}
            />
          </Pressable>
          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel="Toggle Warm Paper and Obsidian Ink Theme"
            style={[
              styles.iconButton,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name={themeMode === 'dark' ? 'sunny-outline' : 'moon-outline'}
              size={17}
              color={palette.ink.secondary}
            />
          </Pressable>
        </View>
      </View>

      {/* Dedicated Content Section Switcher (Videos / Blogs / LinkedIn / X / Other) */}
      <View style={styles.controlsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sectionStrip}
        >
          {SECTION_TABS.map((tab) => {
            const active = activeSection === tab.key;
            const count = sectionCounts[tab.key];
            return (
              <Pressable
                key={tab.key}
                onPress={() => handleSelectSection(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[
                  styles.sectionPill,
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
                <Ionicons
                  name={tab.icon}
                  size={14}
                  color={active ? palette.ink.inverse : palette.ink.secondary}
                />
                <Text
                  style={[
                    styles.sectionLabel,
                    {
                      color: active ? palette.ink.inverse : palette.ink.primary,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
                <Text
                  style={[
                    styles.sectionCount,
                    {
                      color: active
                        ? palette.ink.inverse
                        : palette.ink.tertiary,
                      opacity: active ? 0.8 : 1,
                    },
                  ]}
                >
                  {count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Time-Budget Pills on Videos & Blogs */}
        {supportsTimeBudget ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.budgetStrip}
          >
            {TIME_BUDGET_SEGMENTS.map((seg) => {
              const active = timeBudget === seg.key;
              return (
                <Pressable
                  key={seg.key}
                  onPress={() => {
                    setTimeBudget(seg.key);
                    void Haptics.selectionAsync().catch(() => {});
                  }}
                  style={[
                    styles.budgetChip,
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
                      styles.budgetText,
                      {
                        color: active
                          ? palette.ink.accent
                          : palette.ink.secondary,
                      },
                    ]}
                  >
                    {seg.label}
                  </Text>
                  <Text
                    style={[
                      styles.budgetCount,
                      {
                        color: active
                          ? palette.ink.accent
                          : palette.ink.tertiary,
                      },
                    ]}
                  >
                    {budgetCounts[seg.key]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Visual Link Deck */}
      <FlatList
        data={visibleItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.feedContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refreshLibrary()}
            tintColor={palette.ink.accent}
          />
        }
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            palette={palette}
            onOpenIdeaPanel={handleOpenIdeaPanel}
            onToggleIdea={(target) => void toggleIdea(target.id)}
            onDoneAndDelete={(target) => void doneAndDeleteItem(target.id)}
          />
        )}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyState,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name="sparkles-outline"
              size={28}
              color={palette.ink.tertiary}
            />
            <Text style={[styles.emptyTitle, { color: palette.ink.primary }]}>
              Section Clear
            </Text>
            <Text style={[styles.emptySub, { color: palette.ink.secondary }]}>
              No links in this section yet. Share from any app or tap + to add
              a link — CueDeck auto-sorts it cleanly.
            </Text>
          </View>
        }
      />

      {/* Quick Add FAB */}
      <Pressable
        onPress={() => setQuickAddOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Quick Save Link"
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: palette.ink.accent,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        <Ionicons name="add" size={26} color="#FAF8F4" />
      </Pressable>

      <QuickAddModal
        visible={quickAddOpen}
        palette={palette}
        projects={projects}
        onClose={() => setQuickAddOpen(false)}
        onSubmit={async (payload) => {
          const saved = await captureItem(payload);
          const nextSection = getSectionForSourceType(saved.item.sourceType);
          setActiveSection(nextSection);
          setTimeBudget('all');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  brandCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsWrap: {
    gap: 9,
    paddingBottom: 10,
  },
  sectionStrip: {
    paddingHorizontal: 16,
    gap: 8,
  },
  sectionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionCount: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  budgetStrip: {
    paddingHorizontal: 16,
    gap: 7,
  },
  budgetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  budgetText: {
    fontSize: 12,
    fontWeight: '600',
  },
  budgetCount: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  feedContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 96,
  },
  emptyState: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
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
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 18,
    width: 54,
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },
});
