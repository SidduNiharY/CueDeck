import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MediaCard } from '../../src/components/MediaCard';
import { SnoozeModal } from '../../src/components/SnoozeModal';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import type { MobileMediaItem } from '../../src/types/mobile';
import {
  computeTimeBudgetCounts,
  filterByTimeBudget,
  getEffectiveDurationSeconds,
  TIME_BUDGET_SEGMENTS,
  type QueueTimeBudgetOption,
} from '../../src/utils/timeBudget';

export default function QueueScreen() {
  const router = useRouter();
  const {
    items,
    highlights,
    palette,
    updateItemStatus,
    snoozeItem,
  } = useCueDeckStore();

  const [selectedBudget, setSelectedBudget] =
    useState<QueueTimeBudgetOption>('quick');
  const [snoozeTarget, setSnoozeTarget] = useState<MobileMediaItem | null>(null);

  // Active consumption pool: queued items first, followed by inbox items
  const activePool = useMemo(() => {
    const eligible = items.filter(
      (item) => item.status === 'queued' || item.status === 'inbox',
    );
    return eligible.sort((a, b) => {
      if (a.status === 'queued' && b.status !== 'queued') return -1;
      if (a.status !== 'queued' && b.status === 'queued') return 1;
      const aProg = a.playbackProgress?.positionSeconds ?? a.playbackProgress?.scrollPercent ?? 0;
      const bProg = b.playbackProgress?.positionSeconds ?? b.playbackProgress?.scrollPercent ?? 0;
      if (aProg > 0 && bProg === 0) return -1;
      if (aProg === 0 && bProg > 0) return 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [items]);

  const bucketCounts = useMemo(
    () => computeTimeBudgetCounts(activePool),
    [activePool],
  );

  const filteredItems = useMemo(
    () => filterByTimeBudget(activePool, selectedBudget),
    [activePool, selectedBudget],
  );

  const totalMinutes = useMemo(() => {
    const totalSec = filteredItems.reduce(
      (acc, item) => acc + getEffectiveDurationSeconds(item),
      0,
    );
    return Math.max(1, Math.round(totalSec / 60));
  }, [filteredItems]);

  const highlightCountByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const hl of highlights) {
      map.set(hl.itemId, (map.get(hl.itemId) ?? 0) + 1);
    }
    return map;
  }, [highlights]);

  const handleSelectBudget = (budget: QueueTimeBudgetOption) => {
    setSelectedBudget(budget);
    void Haptics.selectionAsync().catch(() => {});
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <Text style={[styles.viewTitle, { color: palette.ink.primary }]}>
          Smart Queues
        </Text>
        <Text style={[styles.subtitle, { color: palette.ink.secondary }]}>
          Pick by available time — watch or read without decision fatigue.
        </Text>
      </View>

      {/* Time-Budget Segmented Control */}
      <View style={styles.segmentWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.segmentStrip}
        >
          {TIME_BUDGET_SEGMENTS.map((seg) => {
            const active = selectedBudget === seg.key;
            const count = bucketCounts[seg.key];
            return (
              <Pressable
                key={seg.key}
                onPress={() => handleSelectBudget(seg.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.budgetPill,
                  {
                    backgroundColor: active
                      ? palette.ink.accent
                      : palette.bg.surface,
                    borderColor: active
                      ? palette.ink.accent
                      : palette.border.hairline,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  },
                ]}
              >
                <Text
                  style={[
                    styles.budgetLabel,
                    { color: active ? '#FAF8F4' : palette.ink.primary },
                  ]}
                >
                  {seg.label}
                </Text>
                <View
                  style={[
                    styles.countBadge,
                    {
                      backgroundColor: active
                        ? 'rgba(250, 248, 244, 0.22)'
                        : palette.bg.muted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.countText,
                      { color: active ? '#FAF8F4' : palette.ink.secondary },
                    ]}
                  >
                    {count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Quiet duration summary strip */}
        <View
          style={[
            styles.summaryBar,
            {
              backgroundColor: palette.bg.chrome,
              borderColor: palette.border.hairline,
            },
          ]}
        >
          <Ionicons
            name="hourglass-outline"
            size={14}
            color={palette.ink.accent}
          />
          <Text style={[styles.summaryText, { color: palette.ink.secondary }]}>
            {filteredItems.length}{' '}
            {filteredItems.length === 1 ? 'item' : 'items'} · ~{totalMinutes}{' '}
            min total
          </Text>
        </View>
      </View>

      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            palette={palette}
            compactCover
            highlightsCount={highlightCountByItem.get(item.id) ?? 0}
            onOpen={(target) => router.push(`/item/${target.id}`)}
            onToggleQueue={(target) =>
              void updateItemStatus(
                target.id,
                target.status === 'queued' ? 'inbox' : 'queued',
              )
            }
            onArchive={(target) => void updateItemStatus(target.id, 'archived')}
            onSnooze={setSnoozeTarget}
          />
        )}
        ListEmptyComponent={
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
              name="checkmark-done-outline"
              size={28}
              color={palette.ink.tertiary}
            />
            <Text style={[styles.emptyTitle, { color: palette.ink.primary }]}>
              No items in this time budget
            </Text>
            <Text style={[styles.emptySub, { color: palette.ink.secondary }]}>
              Switch budgets above or queue more videos and articles from your
              Inbox.
            </Text>
          </View>
        }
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
  segmentWrap: {
    gap: 10,
    paddingBottom: 10,
  },
  segmentStrip: {
    paddingHorizontal: 16,
    gap: 8,
  },
  budgetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
  },
  budgetLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  countBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  summaryBar: {
    marginHorizontal: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 40,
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
