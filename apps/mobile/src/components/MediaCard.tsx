import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MOBILE_RADII, type QuietStudioPalette } from '../theme/palette';
import type { MobileMediaItem } from '../types/mobile';
import { formatSnoozeLabel, relativeDate } from '../utils/format';
import { CoverPreview } from './CoverPreview';

interface MediaCardProps {
  item: MobileMediaItem;
  palette: QuietStudioPalette;
  highlightsCount?: number;
  onOpen: (item: MobileMediaItem) => void;
  onToggleQueue: (item: MobileMediaItem) => void;
  onArchive: (item: MobileMediaItem) => void;
  onSnooze: (item: MobileMediaItem) => void;
  compactCover?: boolean;
}

export function MediaCard({
  item,
  palette,
  highlightsCount = 0,
  onOpen,
  onToggleQueue,
  onArchive,
  onSnooze,
  compactCover = false,
}: MediaCardProps) {
  const isQueued = item.status === 'queued';
  const isArchived = item.status === 'archived';
  const isSnoozed = item.status === 'snoozed';

  const triggerHaptic = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.title}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: palette.bg.surface,
          borderColor: palette.border.hairline,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
    >
      <CoverPreview item={item} palette={palette} compact={compactCover} />

      <View style={styles.body}>
        <View style={styles.metaRow}>
          <Text
            numberOfLines={1}
            style={[styles.authorText, { color: palette.ink.secondary }]}
          >
            {item.authorName}
          </Text>
          <Text style={[styles.dotSep, { color: palette.ink.tertiary }]}>·</Text>
          <Text style={[styles.dateText, { color: palette.ink.tertiary }]}>
            {relativeDate(item.createdAt)}
          </Text>
          {item.ingestStatus === 'pending' ? (
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: palette.status.syncingBg },
              ]}
            >
              <Text
                style={[styles.statusBadgeText, { color: palette.status.syncing }]}
              >
                Enriching…
              </Text>
            </View>
          ) : null}
          {isSnoozed ? (
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: palette.ink.accentSoft },
              ]}
            >
              <Text
                style={[styles.statusBadgeText, { color: palette.ink.accent }]}
              >
                Until {formatSnoozeLabel(item.snoozedUntil)}
              </Text>
            </View>
          ) : null}
        </View>

        <Text
          numberOfLines={2}
          style={[styles.title, { color: palette.ink.primary }]}
        >
          {item.title}
        </Text>

        {item.previewExcerpt ? (
          <Text
            numberOfLines={2}
            style={[styles.excerpt, { color: palette.ink.secondary }]}
          >
            {item.previewExcerpt}
          </Text>
        ) : null}

        {/* Tags & highlight count */}
        {(item.tags.length > 0 || highlightsCount > 0) && (
          <View style={styles.tagRow}>
            {item.tags.slice(0, 3).map((tag) => (
              <View
                key={tag}
                style={[styles.tagPill, { backgroundColor: palette.bg.muted }]}
              >
                <Text style={[styles.tagText, { color: palette.ink.secondary }]}>
                  #{tag}
                </Text>
              </View>
            ))}
            {highlightsCount > 0 ? (
              <View
                style={[
                  styles.tagPill,
                  { backgroundColor: palette.highlights.amber.bg },
                ]}
              >
                <Ionicons
                  name="bookmark"
                  size={10}
                  color={palette.highlights.amber.dot}
                />
                <Text
                  style={[
                    styles.tagText,
                    { color: palette.highlights.amber.text },
                  ]}
                >
                  {highlightsCount}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        {/* Quick-Triage Action Bar (44px touch targets) */}
        <View
          style={[
            styles.triageRow,
            { borderTopColor: palette.border.hairline },
          ]}
        >
          <Pressable
            onPress={() => {
              triggerHaptic();
              onToggleQueue(item);
            }}
            accessibilityRole="button"
            accessibilityLabel={isQueued ? 'Move to Inbox' : 'Add to Queue'}
            style={({ pressed }) => [
              styles.triageButton,
              {
                backgroundColor: isQueued
                  ? palette.ink.accentSoft
                  : palette.bg.muted,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons
              name={isQueued ? 'checkmark-circle' : 'layers-outline'}
              size={14}
              color={isQueued ? palette.ink.accent : palette.ink.secondary}
            />
            <Text
              style={[
                styles.triageLabel,
                {
                  color: isQueued ? palette.ink.accent : palette.ink.primary,
                },
              ]}
            >
              {isQueued ? 'Queued' : 'Queue'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              triggerHaptic();
              onSnooze(item);
            }}
            accessibilityRole="button"
            accessibilityLabel="Snooze item"
            style={({ pressed }) => [
              styles.triageButton,
              {
                backgroundColor: palette.bg.muted,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons
              name="time-outline"
              size={14}
              color={palette.ink.secondary}
            />
            <Text style={[styles.triageLabel, { color: palette.ink.primary }]}>
              Snooze
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              triggerHaptic();
              onArchive(item);
            }}
            accessibilityRole="button"
            accessibilityLabel={isArchived ? 'Restore to Inbox' : 'Archive item'}
            style={({ pressed }) => [
              styles.triageButton,
              {
                backgroundColor: palette.bg.muted,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons
              name={isArchived ? 'arrow-undo-outline' : 'archive-outline'}
              size={14}
              color={palette.ink.secondary}
            />
            <Text style={[styles.triageLabel, { color: palette.ink.primary }]}>
              {isArchived ? 'Restore' : 'Archive'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 14,
  },
  body: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 7,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  authorText: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: '55%',
  },
  dotSep: {
    fontSize: 12,
  },
  dateText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 'auto',
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  title: {
    fontSize: 15.5,
    lineHeight: 20.5,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  excerpt: {
    fontSize: 13,
    lineHeight: 18.5,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '500',
  },
  triageRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  triageButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  triageLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
});
