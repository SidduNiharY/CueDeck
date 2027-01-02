import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { QuietStudioPalette } from '../theme/palette';
import type { MobileMediaItem } from '../types/mobile';
import {
  deterministicSeed,
  formatDuration,
  formatReadTime,
  getSourceLabel,
} from '../utils/format';

interface CoverPreviewProps {
  item: MobileMediaItem;
  palette: QuietStudioPalette;
  compact?: boolean;
}

const FALLBACK_WASHES_LIGHT = [
  '#F5EDE3',
  '#EBF2EE',
  '#ECF1F8',
  '#F4ECEF',
  '#F1EEF7',
] as const;

const FALLBACK_WASHES_DARK = [
  '#1C1917',
  '#151E1B',
  '#161C24',
  '#20181C',
  '#1B1924',
] as const;

/**
 * CueDeck v2 Visual Thumbnail & Minimal Typographic Fallback Cover.
 * Never mimics any source platform UI (no tweet chrome, no carousel frames, no playback bars).
 */
export function CoverPreview({ item, palette, compact = false }: CoverPreviewProps) {
  const platformToken = palette.platforms[item.sourceType];
  const isVideo =
    item.sourceType === 'youtube' || item.sourceType === 'youtube_short';
  const isBlog = item.sourceType === 'blog';

  const seed = deterministicSeed(`${item.id}:${item.domain}:${item.title}`);
  const washList =
    palette.mode === 'dark' ? FALLBACK_WASHES_DARK : FALLBACK_WASHES_LIGHT;
  const fallbackBg = washList[seed % washList.length]!;

  const durationLabel = isVideo
    ? item.durationSeconds
      ? formatDuration(item.durationSeconds)
      : null
    : isBlog && item.readTimeSeconds
      ? formatReadTime(item.readTimeSeconds)
      : null;

  const hasRemoteCover =
    typeof item.coverUrl === 'string' && /^https?:\/\//i.test(item.coverUrl);

  const stageHeight = compact ? 128 : 156;

  return (
    <View
      style={[
        styles.stage,
        {
          height: stageHeight,
          backgroundColor: fallbackBg,
          borderBottomColor: palette.border.hairline,
        },
      ]}
    >
      {hasRemoteCover ? (
        <Image
          source={{ uri: item.coverUrl! }}
          style={styles.coverImage}
          resizeMode="cover"
        />
      ) : (
        /* Clean minimal typographic fallback cover (title + domain + subtle accent) */
        <View style={styles.typoStage}>
          <View style={styles.editorialTop}>
            <View
              style={[
                styles.accentRule,
                { backgroundColor: item.coverAccentHex ?? platformToken.solid },
              ]}
            />
            <Text
              numberOfLines={1}
              style={[styles.domainMono, { color: palette.ink.tertiary }]}
            >
              {item.domain}
            </Text>
          </View>
          <Text
            numberOfLines={3}
            style={[styles.editorialHeadline, { color: palette.ink.primary }]}
          >
            {item.title}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.editorialAuthor, { color: palette.ink.secondary }]}
          >
            {item.authorName}
          </Text>
        </View>
      )}

      {/* Top-left subtle source badge */}
      <View
        style={[
          styles.platformPill,
          {
            backgroundColor: palette.bg.elevated,
            borderColor: palette.border.hairline,
          },
        ]}
      >
        <View
          style={[styles.platformDot, { backgroundColor: platformToken.solid }]}
        />
        <Text style={[styles.platformLabel, { color: palette.ink.primary }]}>
          {getSourceLabel(item.sourceType)}
        </Text>
      </View>

      {/* Top-right explicit Open ↗ direct-redirect affordance */}
      <View style={styles.openPill}>
        <Text style={styles.openPillText}>Open</Text>
        <Ionicons name="arrow-up-outline" size={11} color="#FAF8F4" style={styles.diagIcon} />
      </View>

      {/* Bottom-left duration / read-time pill (Videos & Blogs only) */}
      {durationLabel ? (
        <View style={styles.durationPill}>
          <Text style={styles.durationText}>{durationLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    borderBottomWidth: 1,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  typoStage: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 38,
    paddingBottom: 32,
    justifyContent: 'center',
    gap: 7,
  },
  editorialTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accentRule: {
    width: 18,
    height: 3,
    borderRadius: 2,
  },
  domainMono: {
    fontSize: 11,
    fontWeight: '500',
  },
  editorialHeadline: {
    fontSize: 15.5,
    lineHeight: 20.5,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  editorialAuthor: {
    fontSize: 12,
    fontWeight: '500',
  },
  platformPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  platformDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  platformLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  openPill: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(28, 25, 23, 0.78)',
  },
  openPillText: {
    color: '#FAF8F4',
    fontSize: 11,
    fontWeight: '600',
  },
  diagIcon: {
    transform: [{ rotate: '45deg' }],
  },
  durationPill: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: 'rgba(28, 25, 23, 0.82)',
  },
  durationText: {
    color: '#FAF8F4',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
