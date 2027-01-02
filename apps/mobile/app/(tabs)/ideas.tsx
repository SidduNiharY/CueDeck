import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  IDEA_PRIORITIES,
  IDEA_STATUSES,
  type IdeaExportFormat,
  type IdeaPriority,
  type IdeaStatus,
} from '@cuedeck/types';
import { MediaCard } from '../../src/components/MediaCard';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import { MOBILE_RADII } from '../../src/theme/palette';
import { formatIdeasExport } from '../../src/utils/markdownExport';

type StatusFilter = 'all' | IdeaStatus;
type PriorityFilter = 'all' | IdeaPriority;

export default function IdeasScreen() {
  const router = useRouter();
  const { items, palette, toggleIdea, doneAndDeleteItem } = useCueDeckStore();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] =
    useState<IdeaExportFormat>('markdown');
  const [copiedBanner, setCopiedBanner] = useState(false);

  const allIdeas = useMemo(() => items.filter((item) => item.isIdea), [items]);

  const filteredIdeas = useMemo(() => {
    return allIdeas.filter((item) => {
      if (statusFilter !== 'all' && item.ideaStatus !== statusFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && item.ideaPriority !== priorityFilter) {
        return false;
      }
      return true;
    });
  }, [allIdeas, statusFilter, priorityFilter]);

  const exportedContent = useMemo(
    () => formatIdeasExport(filteredIdeas, exportFormat),
    [filteredIdeas, exportFormat],
  );

  const handleCopy = async () => {
    await Clipboard.setStringAsync(exportedContent);
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => {});
    setCopiedBanner(true);
    setTimeout(() => setCopiedBanner(false), 1800);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        title: 'CueDeck Ideas to Build',
        message: exportedContent,
      });
    } catch {
      // Ignore cancel
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top']}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.viewTitle, { color: palette.ink.primary }]}>
            Ideas to Build
          </Text>
          <Text style={[styles.subtitle, { color: palette.ink.secondary }]}>
            {filteredIdeas.length} saved implementation{' '}
            {filteredIdeas.length === 1 ? 'idea' : 'ideas'}
          </Text>
        </View>
        <Pressable
          onPress={() => setExportOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Export Ideas"
          style={({ pressed }) => [
            styles.exportBtn,
            {
              backgroundColor: palette.ink.accent,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          <Ionicons name="share-outline" size={15} color="#FAF8F4" />
          <Text style={styles.exportBtnText}>Export</Text>
        </Pressable>
      </View>

      {/* Status & Priority Filter Rails */}
      <View style={styles.controlsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          <Pressable
            onPress={() => setStatusFilter('all')}
            style={[
              styles.pill,
              {
                backgroundColor:
                  statusFilter === 'all'
                    ? palette.ink.primary
                    : palette.bg.surface,
                borderColor:
                  statusFilter === 'all'
                    ? palette.ink.primary
                    : palette.border.hairline,
              },
            ]}
          >
            <Text
              style={[
                styles.pillText,
                {
                  color:
                    statusFilter === 'all'
                      ? palette.ink.inverse
                      : palette.ink.secondary,
                },
              ]}
            >
              All ({allIdeas.length})
            </Text>
          </Pressable>

          {IDEA_STATUSES.map((st) => {
            const active = statusFilter === st;
            const tok = palette.ideaStatus[st];
            const count = allIdeas.filter((i) => i.ideaStatus === st).length;
            return (
              <Pressable
                key={st}
                onPress={() => setStatusFilter(st)}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? tok.bg : palette.bg.surface,
                    borderColor: active ? tok.dot : palette.border.hairline,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: tok.dot }]} />
                <Text
                  style={[
                    styles.pillText,
                    { color: active ? tok.text : palette.ink.secondary },
                  ]}
                >
                  {tok.label} ({count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          <Pressable
            onPress={() => setPriorityFilter('all')}
            style={[
              styles.priorityPill,
              {
                backgroundColor:
                  priorityFilter === 'all'
                    ? palette.bg.muted
                    : palette.bg.surface,
                borderColor:
                  priorityFilter === 'all'
                    ? palette.border.strong
                    : palette.border.hairline,
              },
            ]}
          >
            <Text
              style={[styles.priorityText, { color: palette.ink.secondary }]}
            >
              Any Priority
            </Text>
          </Pressable>
          {IDEA_PRIORITIES.map((prio) => {
            const active = priorityFilter === prio;
            const tok = palette.ideaPriority[prio];
            return (
              <Pressable
                key={prio}
                onPress={() => setPriorityFilter(active ? 'all' : prio)}
                style={[
                  styles.priorityPill,
                  {
                    backgroundColor: active ? tok.bg : palette.bg.surface,
                    borderColor: active ? tok.dot : palette.border.hairline,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: tok.dot }]} />
                <Text
                  style={[
                    styles.priorityText,
                    { color: active ? tok.text : palette.ink.secondary },
                  ]}
                >
                  {tok.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filteredIdeas}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            palette={palette}
            compactCover
            onOpenIdeaPanel={(target) => router.push(`/item/${target.id}`)}
            onToggleIdea={(target) => void toggleIdea(target.id)}
            onDoneAndDelete={(target) => void doneAndDeleteItem(target.id)}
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
              name="bulb-outline"
              size={28}
              color={palette.ink.tertiary}
            />
            <Text style={[styles.emptyTitle, { color: palette.ink.primary }]}>
              No matching ideas
            </Text>
            <Text style={[styles.emptySub, { color: palette.ink.secondary }]}>
              Tap “Save Idea” on any link in your Deck to track notes, action
              checklists, and your GitHub build repo.
            </Text>
          </View>
        }
      />

      {/* Export Ideas Modal (Markdown / Obsidian / Notion / JSON) */}
      <Modal
        visible={exportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExportOpen(false)}
      >
        <View style={[styles.backdrop, { backgroundColor: palette.bg.overlay }]}>
          <Pressable style={{ flex: 1 }} onPress={() => setExportOpen(false)} />
          <View
            style={[
              styles.exportSheet,
              {
                backgroundColor: palette.bg.elevated,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: palette.ink.primary }]}>
                Export Ideas ({filteredIdeas.length})
              </Text>
              <Pressable onPress={() => setExportOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={21} color={palette.ink.secondary} />
              </Pressable>
            </View>

            <View style={styles.formatRow}>
              {(
                [
                  { key: 'markdown', label: 'Markdown' },
                  { key: 'obsidian', label: 'Obsidian' },
                  { key: 'notion', label: 'Notion' },
                  { key: 'json', label: 'JSON' },
                ] as const
              ).map((fmt) => {
                const active = exportFormat === fmt.key;
                return (
                  <Pressable
                    key={fmt.key}
                    onPress={() => setExportFormat(fmt.key)}
                    style={[
                      styles.formatPill,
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
                        styles.formatPillText,
                        {
                          color: active
                            ? palette.ink.accent
                            : palette.ink.secondary,
                        },
                      ]}
                    >
                      {fmt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView
              style={[
                styles.previewScroll,
                {
                  backgroundColor: palette.bg.canvas,
                  borderColor: palette.border.hairline,
                },
              ]}
            >
              <Text
                selectable
                style={[styles.previewCode, { color: palette.ink.secondary }]}
              >
                {exportedContent}
              </Text>
            </ScrollView>

            <View style={styles.exportActions}>
              <Pressable
                onPress={() => void handleCopy()}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: palette.bg.muted,
                    borderColor: palette.border.hairline,
                  },
                ]}
              >
                <Ionicons
                  name={copiedBanner ? 'checkmark' : 'copy-outline'}
                  size={16}
                  color={palette.ink.primary}
                />
                <Text
                  style={[styles.actionBtnText, { color: palette.ink.primary }]}
                >
                  {copiedBanner ? 'Copied!' : 'Copy'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleShare()}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: palette.ink.accent,
                    borderColor: palette.ink.accent,
                  },
                ]}
              >
                <Ionicons name="share-outline" size={16} color="#FAF8F4" />
                <Text style={[styles.actionBtnText, { color: '#FAF8F4' }]}>
                  Share
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 12,
  },
  viewTitle: {
    fontSize: 25,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  exportBtnText: {
    color: '#FAF8F4',
    fontSize: 13,
    fontWeight: '700',
  },
  controlsWrap: {
    gap: 8,
    paddingBottom: 10,
  },
  filterStrip: {
    paddingHorizontal: 16,
    gap: 7,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  priorityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  priorityText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 50,
  },
  emptyCard: {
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
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  exportSheet: {
    borderTopLeftRadius: MOBILE_RADII.sheet,
    borderTopRightRadius: MOBILE_RADII.sheet,
    borderTopWidth: 1,
    padding: 20,
    gap: 14,
    maxHeight: '82%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  formatRow: {
    flexDirection: 'row',
    gap: 6,
  },
  formatPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  previewScroll: {
    maxHeight: 240,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  previewCode: {
    fontSize: 12,
    lineHeight: 18,
  },
  exportActions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
