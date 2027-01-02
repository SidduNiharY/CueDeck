import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MOBILE_RADII, type QuietStudioPalette } from '../theme/palette';
import type { MobileMediaItem } from '../types/mobile';
import { relativeDate } from '../utils/format';
import { CoverPreview } from './CoverPreview';

interface MediaCardProps {
  item: MobileMediaItem;
  palette: QuietStudioPalette;
  onOpenIdeaPanel: (item: MobileMediaItem) => void;
  onToggleIdea: (item: MobileMediaItem) => void;
  onDoneAndDelete: (item: MobileMediaItem) => void;
  compactCover?: boolean;
}

/**
 * CueDeck v2 Visual-First Link Card with Split Action:
 * - Tapping thumbnail redirects straight to native app / external URL (`Linking.openURL`).
 * - Tapping footer / Notes opens the lightweight CueDeck Idea Panel (`/item/[id]`).
 * - 1-click "Done & Delete" removes watch/read-once links with 5s Undo support.
 */
export function MediaCard({
  item,
  palette,
  onOpenIdeaPanel,
  onToggleIdea,
  onDoneAndDelete,
  compactCover = false,
}: MediaCardProps) {
  const statusToken = palette.ideaStatus[item.ideaStatus];
  const priorityToken = palette.ideaPriority[item.ideaPriority];

  const totalSteps = item.ideaChecklist.length;
  const doneSteps = item.ideaChecklist.filter((c) => c.done).length;

  const handleOpenExternal = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    void Linking.openURL(item.canonicalUrl);
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.bg.surface,
          borderColor: palette.border.hairline,
        },
      ]}
    >
      {/* Thumbnail -> Direct Redirect to Native App / External URL */}
      <Pressable
        onPress={handleOpenExternal}
        accessibilityRole="link"
        accessibilityLabel={`Open ${item.title} in external app`}
        style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}
      >
        <CoverPreview item={item} palette={palette} compact={compactCover} />
      </Pressable>

      {/* Footer -> Opens CueDeck Idea Detail Sheet */}
      <Pressable
        onPress={() => onOpenIdeaPanel(item)}
        accessibilityRole="button"
        accessibilityLabel={`Open Idea notes for ${item.title}`}
        style={({ pressed }) => [
          styles.body,
          { backgroundColor: pressed ? palette.bg.surfaceHover : 'transparent' },
        ]}
      >
        <View style={styles.metaRow}>
          <Text
            numberOfLines={1}
            style={[styles.domainText, { color: palette.ink.secondary }]}
          >
            {item.domain}
          </Text>
          <Text style={[styles.dotSep, { color: palette.ink.tertiary }]}>·</Text>
          <Text style={[styles.dateText, { color: palette.ink.tertiary }]}>
            {relativeDate(item.createdAt)}
          </Text>

          {item.isIdea ? (
            <View
              style={[
                styles.ideaPill,
                {
                  backgroundColor: statusToken.bg,
                  borderColor: statusToken.border,
                },
              ]}
            >
              <View
                style={[styles.statusDot, { backgroundColor: statusToken.dot }]}
              />
              <Text style={[styles.ideaPillText, { color: statusToken.text }]}>
                {statusToken.label}
                {totalSteps > 0 ? ` · ${doneSteps}/${totalSteps}` : ''}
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

        {item.ideaNotes.trim().length > 0 ? (
          <Text
            numberOfLines={1}
            style={[styles.noteLine, { color: palette.ink.secondary }]}
          >
            {item.ideaNotes.trim()}
          </Text>
        ) : null}

        {(item.tags.length > 0 || item.isIdea) && (
          <View style={styles.tagRow}>
            {item.isIdea ? (
              <View
                style={[
                  styles.priorityPill,
                  { backgroundColor: priorityToken.bg },
                ]}
              >
                <Text
                  style={[styles.priorityText, { color: priorityToken.text }]}
                >
                  {priorityToken.label}
                </Text>
              </View>
            ) : null}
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
          </View>
        )}

        {/* Action Row: Idea Notes | Save as Idea | Done & Delete */}
        <View
          style={[
            styles.actionRow,
            { borderTopColor: palette.border.hairline },
          ]}
        >
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onOpenIdeaPanel(item);
            }}
            accessibilityRole="button"
            accessibilityLabel="Open Idea Panel"
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: palette.bg.muted,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons
              name="document-text-outline"
              size={14}
              color={palette.ink.secondary}
            />
            <Text style={[styles.actionLabel, { color: palette.ink.primary }]}>
              Notes
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                () => {},
              );
              onToggleIdea(item);
            }}
            accessibilityRole="button"
            accessibilityLabel={item.isIdea ? 'Saved as Idea' : 'Save as Idea'}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: item.isIdea
                  ? palette.ink.accentSoft
                  : palette.bg.muted,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons
              name={item.isIdea ? 'bulb' : 'bulb-outline'}
              size={14}
              color={item.isIdea ? palette.ink.accent : palette.ink.secondary}
            />
            <Text
              style={[
                styles.actionLabel,
                {
                  color: item.isIdea ? palette.ink.accent : palette.ink.primary,
                },
              ]}
            >
              {item.isIdea ? 'Idea' : 'Save Idea'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              void Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success,
              ).catch(() => {});
              onDoneAndDelete(item);
            }}
            accessibilityRole="button"
            accessibilityLabel="Done and Delete"
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: palette.bg.muted,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons
              name="checkmark-done-outline"
              size={14}
              color={palette.status.live}
            />
            <Text style={[styles.actionLabel, { color: palette.ink.primary }]}>
              Done
            </Text>
          </Pressable>
        </View>
      </Pressable>
    </View>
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
  domainText: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: '48%',
  },
  dotSep: {
    fontSize: 12,
  },
  dateText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  ideaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    marginLeft: 'auto',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  ideaPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  title: {
    fontSize: 15.5,
    lineHeight: 20.5,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  noteLine: {
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  priorityPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  priorityText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  actionBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
});
