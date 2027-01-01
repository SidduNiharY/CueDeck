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
  HIGHLIGHT_COLORS,
  type HighlightColor,
  type HighlightKind,
} from '@cuedeck/types';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import { MOBILE_RADII } from '../../src/theme/palette';
import type { MobileHighlight, MobileMediaItem } from '../../src/types/mobile';
import {
  formatDuration,
  getSourceLabel,
  relativeDate,
} from '../../src/utils/format';
import {
  formatHighlightsMarkdown,
  type MobileExportFormat,
} from '../../src/utils/markdownExport';

type KindFilter = 'all' | HighlightKind;
type ColorFilter = 'all' | HighlightColor;

export default function HighlightsVaultScreen() {
  const router = useRouter();
  const { items, highlights, palette } = useCueDeckStore();

  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [colorFilter, setColorFilter] = useState<ColorFilter>('all');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] =
    useState<MobileExportFormat>('markdown');
  const [copiedBanner, setCopiedBanner] = useState(false);

  const itemsById = useMemo(() => {
    const map = new Map<string, MobileMediaItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const filteredHighlights = useMemo(() => {
    return highlights.filter((hl) => {
      if (kindFilter !== 'all' && hl.kind !== kindFilter) return false;
      if (colorFilter !== 'all' && hl.color !== colorFilter) return false;
      return true;
    });
  }, [highlights, kindFilter, colorFilter]);

  const exportMarkdown = useMemo(
    () =>
      formatHighlightsMarkdown(filteredHighlights, itemsById, exportFormat),
    [filteredHighlights, itemsById, exportFormat],
  );

  const handleOpenHighlight = (hl: MobileHighlight) => {
    if (hl.kind === 'video_timestamp') {
      router.push({
        pathname: '/item/[id]',
        params: {
          id: hl.itemId,
          t: String(Math.floor(hl.startOffsetOrSec)),
        },
      });
    } else {
      router.push(`/item/${hl.itemId}`);
    }
  };

  const handleCopyMarkdown = async () => {
    await Clipboard.setStringAsync(exportMarkdown);
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => {});
    setCopiedBanner(true);
    setTimeout(() => setCopiedBanner(false), 1800);
  };

  const handleShareMarkdown = async () => {
    try {
      await Share.share({
        title: 'CueDeck Highlights Export',
        message: exportMarkdown,
      });
    } catch {
      // Ignore share cancellation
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
            Highlights Vault
          </Text>
          <Text style={[styles.subtitle, { color: palette.ink.secondary }]}>
            {filteredHighlights.length} text passages & video moments
          </Text>
        </View>
        <Pressable
          onPress={() => setExportOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Export Highlights to Markdown"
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

      {/* Kind Segmented Filter */}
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
              { key: 'all', label: 'All' },
              { key: 'text', label: 'Text' },
              { key: 'video_timestamp', label: 'Video Timestamps' },
            ] as const
          ).map((tab) => {
            const active = kindFilter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setKindFilter(tab.key)}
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
              </Pressable>
            );
          })}
        </View>

        {/* Highlight Color Swatch Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.swatchStrip}
        >
          <Pressable
            onPress={() => setColorFilter('all')}
            style={[
              styles.swatchPill,
              {
                backgroundColor:
                  colorFilter === 'all'
                    ? palette.ink.primary
                    : palette.bg.surface,
                borderColor:
                  colorFilter === 'all'
                    ? palette.ink.primary
                    : palette.border.hairline,
              },
            ]}
          >
            <Text
              style={[
                styles.swatchText,
                {
                  color:
                    colorFilter === 'all'
                      ? palette.ink.inverse
                      : palette.ink.secondary,
                },
              ]}
            >
              All Colors
            </Text>
          </Pressable>
          {HIGHLIGHT_COLORS.map((swatchKey) => {
            const sw = palette.highlights[swatchKey];
            const active = colorFilter === swatchKey;
            return (
              <Pressable
                key={swatchKey}
                onPress={() => setColorFilter(swatchKey)}
                style={[
                  styles.swatchPill,
                  {
                    backgroundColor: active ? sw.bg : palette.bg.surface,
                    borderColor: active ? sw.dot : palette.border.hairline,
                  },
                ]}
              >
                <View style={[styles.swatchDot, { backgroundColor: sw.dot }]} />
                <Text
                  style={[
                    styles.swatchText,
                    { color: active ? sw.text : palette.ink.secondary },
                  ]}
                >
                  {sw.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Highlights List */}
      <FlatList
        data={filteredHighlights}
        keyExtractor={(hl) => hl.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item: hl }) => {
          const sourceItem = itemsById.get(hl.itemId);
          const sw = palette.highlights[hl.color];
          const isVideo = hl.kind === 'video_timestamp';

          return (
            <Pressable
              onPress={() => handleOpenHighlight(hl)}
              accessibilityRole="button"
              accessibilityLabel={
                isVideo
                  ? `Jump to ${formatDuration(hl.startOffsetOrSec)} in ${sourceItem?.title ?? 'video'}`
                  : `Open highlight in ${sourceItem?.title ?? 'article'}`
              }
              style={({ pressed }) => [
                styles.hlCard,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.hairline,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                },
              ]}
            >
              <View style={[styles.colorBar, { backgroundColor: sw.dot }]} />
              <View style={styles.hlBody}>
                <View style={styles.hlMetaRow}>
                  {isVideo ? (
                    <View
                      style={[
                        styles.timestampPill,
                        { backgroundColor: sw.bg, borderColor: sw.border },
                      ]}
                    >
                      <Ionicons name="play" size={10} color={sw.dot} />
                      <Text style={[styles.timestampText, { color: sw.text }]}>
                        {formatDuration(hl.startOffsetOrSec)} –{' '}
                        {formatDuration(hl.endOffsetOrSec)}
                      </Text>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.timestampPill,
                        { backgroundColor: sw.bg, borderColor: sw.border },
                      ]}
                    >
                      <Text style={[styles.timestampText, { color: sw.text }]}>
                        Text Quote
                      </Text>
                    </View>
                  )}
                  <Text style={[styles.dateText, { color: palette.ink.tertiary }]}>
                    {relativeDate(hl.createdAt)}
                  </Text>
                </View>

                <Text style={[styles.quoteText, { color: palette.ink.primary }]}>
                  “{hl.quoteText}”
                </Text>

                {hl.note ? (
                  <View
                    style={[
                      styles.noteBox,
                      {
                        backgroundColor: palette.bg.canvas,
                        borderColor: palette.border.hairline,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.noteText, { color: palette.ink.secondary }]}
                    >
                      {hl.note}
                    </Text>
                  </View>
                ) : null}

                {sourceItem ? (
                  <View style={styles.sourceRow}>
                    <Text
                      numberOfLines={1}
                      style={[styles.sourceTitle, { color: palette.ink.tertiary }]}
                    >
                      {getSourceLabel(sourceItem.sourceType)} · {sourceItem.title}
                    </Text>
                    <Ionicons
                      name={isVideo ? 'play-forward-outline' : 'chevron-forward'}
                      size={14}
                      color={palette.ink.accent}
                    />
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }}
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
              name="bookmarks-outline"
              size={28}
              color={palette.ink.tertiary}
            />
            <Text style={[styles.emptyTitle, { color: palette.ink.primary }]}>
              No matching highlights
            </Text>
            <Text style={[styles.emptySub, { color: palette.ink.secondary }]}>
              Highlight passages in Reader Mode or tap Highlight Moment while
              watching YouTube talks.
            </Text>
          </View>
        }
      />

      {/* Export Markdown / Obsidian / Notion Sheet */}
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
                Export Vault ({filteredHighlights.length})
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
                {exportMarkdown}
              </Text>
            </ScrollView>

            <View style={styles.exportActions}>
              <Pressable
                onPress={() => void handleCopyMarkdown()}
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
                  style={[
                    styles.actionBtnText,
                    { color: palette.ink.primary },
                  ]}
                >
                  {copiedBanner ? 'Copied!' : 'Copy Markdown'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleShareMarkdown()}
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  swatchStrip: {
    gap: 7,
    paddingRight: 12,
  },
  swatchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  swatchDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  swatchText: {
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 40,
  },
  hlCard: {
    flexDirection: 'row',
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 12,
  },
  colorBar: {
    width: 4,
  },
  hlBody: {
    flex: 1,
    padding: 14,
    gap: 8,
  },
  hlMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timestampPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
  },
  timestampText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dateText: {
    fontSize: 11.5,
  },
  quoteText: {
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '500',
  },
  noteBox: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  noteText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  sourceTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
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
    gap: 8,
  },
  formatPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formatPillText: {
    fontSize: 13,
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
