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
import type { ItemStatus, SourceType } from '@cuedeck/types';
import { MediaCard } from '../../src/components/MediaCard';
import { QuickAddModal } from '../../src/components/QuickAddModal';
import { SnoozeModal } from '../../src/components/SnoozeModal';
import { SyncStatusPill } from '../../src/components/SyncStatusPill';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import type { MobileMediaItem } from '../../src/types/mobile';

type TriageTab = 'inbox' | 'snoozed' | 'archived';
type PlatformFilter = 'all' | SourceType;

const PLATFORM_CHIPS: ReadonlyArray<{ key: PlatformFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'youtube_short', label: 'Shorts' },
  { key: 'blog', label: 'Blogs' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'x', label: 'X' },
];

export default function InboxScreen() {
  const router = useRouter();
  const {
    items,
    highlights,
    palette,
    themeMode,
    syncStatus,
    pendingMutationCount,
    isRefreshing,
    toggleTheme,
    captureItem,
    updateItemStatus,
    snoozeItem,
    refreshLibrary,
  } = useCueDeckStore();

  const [triageTab, setTriageTab] = useState<TriageTab>('inbox');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [snoozeTarget, setSnoozeTarget] = useState<MobileMediaItem | null>(null);

  const counts = useMemo(() => {
    let inbox = 0;
    let snoozed = 0;
    let archived = 0;
    for (const item of items) {
      if (item.status === 'inbox' || item.status === 'queued') inbox += 1;
      else if (item.status === 'snoozed') snoozed += 1;
      else if (item.status === 'archived' || item.status === 'cold') archived += 1;
    }
    return { inbox, snoozed, archived };
  }, [items]);

  const highlightCountByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const hl of highlights) {
      map.set(hl.itemId, (map.get(hl.itemId) ?? 0) + 1);
    }
    return map;
  }, [highlights]);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      const matchesStatus =
        triageTab === 'inbox'
          ? item.status === 'inbox' || item.status === 'queued'
          : triageTab === 'snoozed'
            ? item.status === 'snoozed'
            : item.status === 'archived' || item.status === 'cold';
      if (!matchesStatus) return false;
      if (platformFilter !== 'all' && item.sourceType !== platformFilter) {
        return false;
      }
      return true;
    });
  }, [items, triageTab, platformFilter]);

  const handleOpenItem = (item: MobileMediaItem) => {
    router.push(`/item/${item.id}`);
  };

  const handleToggleQueue = (item: MobileMediaItem) => {
    const nextStatus: ItemStatus = item.status === 'queued' ? 'inbox' : 'queued';
    void updateItemStatus(item.id, nextStatus);
  };

  const handleArchive = (item: MobileMediaItem) => {
    const nextStatus: ItemStatus =
      item.status === 'archived' || item.status === 'cold' ? 'inbox' : 'archived';
    void updateItemStatus(item.id, nextStatus);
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
            <Ionicons name="bookmark" size={14} color="#FAF8F4" />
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
            accessibilityLabel="Toggle Light and Dark Theme"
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

      {/* Triage Segmented Control */}
      <View style={styles.controlsWrap}>
        <View
          style={[
            styles.segmentedTrack,
            {
              backgroundColor: palette.bg.muted,
              borderColor: palette.border.hairline,
            },
          ]}
        >
          {(
            [
              { key: 'inbox', label: 'Inbox', count: counts.inbox },
              { key: 'snoozed', label: 'Snoozed', count: counts.snoozed },
              { key: 'archived', label: 'Archived', count: counts.archived },
            ] as const
          ).map((tab) => {
            const active = triageTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setTriageTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[
                  styles.segmentBtn,
                  active && {
                    backgroundColor: palette.bg.surface,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    {
                      color: active
                        ? palette.ink.primary
                        : palette.ink.secondary,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
                <Text
                  style={[
                    styles.segmentCount,
                    {
                      color: active
                        ? palette.ink.accent
                        : palette.ink.tertiary,
                    },
                  ]}
                >
                  {tab.count}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Platform filter strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          {PLATFORM_CHIPS.map((chip) => {
            const active = platformFilter === chip.key;
            return (
              <Pressable
                key={chip.key}
                onPress={() => setPlatformFilter(chip.key)}
                style={[
                  styles.filterChip,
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
                    styles.filterChipText,
                    {
                      color: active
                        ? palette.ink.inverse
                        : palette.ink.secondary,
                    },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Editorial Feed */}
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
            highlightsCount={highlightCountByItem.get(item.id) ?? 0}
            onOpen={handleOpenItem}
            onToggleQueue={handleToggleQueue}
            onArchive={handleArchive}
            onSnooze={setSnoozeTarget}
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
              Quiet Studio Clear
            </Text>
            <Text style={[styles.emptySub, { color: palette.ink.secondary }]}>
              No items match this filter. Share any YouTube, LinkedIn, X, or
              blog link from another app or tap + to capture.
            </Text>
          </View>
        }
      />

      {/* Quick Add FAB */}
      <Pressable
        onPress={() => setQuickAddOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Quick Capture Link"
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
        onClose={() => setQuickAddOpen(false)}
        onSubmit={async ({ url, title, status, tags }) => {
          await captureItem({ url, title, status, tags });
        }}
      />

      <SnoozeModal
        visible={Boolean(snoozeTarget)}
        itemTitle={snoozeTarget?.title}
        palette={palette}
        onClose={() => setSnoozeTarget(null)}
        onSelectSnooze={(iso) => {
          if (snoozeTarget) {
            void snoozeItem(snoozeTarget.id, iso);
          }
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
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 10,
  },
  segmentedTrack: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  segmentCount: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  filterStrip: {
    gap: 7,
    paddingRight: 12,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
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
