import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { QuietStudioPalette } from '../theme/palette';
import type { MobileMediaItem } from '../types/mobile';
import {
  deterministicSeed,
  formatDuration,
  formatReadTime,
  getInitials,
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
  '#1E1A18',
  '#16201C',
  '#171D26',
  '#22191D',
  '#1D1A26',
] as const;

export function CoverPreview({ item, palette, compact = false }: CoverPreviewProps) {
  const platformToken = palette.platforms[item.sourceType];
  const isVideo =
    item.sourceType === 'youtube' || item.sourceType === 'youtube_short';
  const isShort = item.sourceType === 'youtube_short';
  const isLinkedIn = item.sourceType === 'linkedin';
  const isX = item.sourceType === 'x';

  const seed = deterministicSeed(`${item.id}:${item.title}`);
  const washList =
    palette.mode === 'dark' ? FALLBACK_WASHES_DARK : FALLBACK_WASHES_LIGHT;
  const fallbackBg = washList[seed % washList.length]!;

  const durationLabel = isVideo
    ? formatDuration(item.durationSeconds)
    : formatReadTime(item.readTimeSeconds);

  const progressRatio = (() => {
    const progress = item.playbackProgress;
    if (!progress) return 0;
    if (isVideo && item.durationSeconds && item.durationSeconds > 0) {
      return Math.min(1, Math.max(0, progress.positionSeconds / item.durationSeconds));
    }
    if (!isVideo && progress.scrollPercent > 0) {
      return Math.min(1, Math.max(0, progress.scrollPercent / 100));
    }
    return 0;
  })();

  const hasRemoteCover =
    typeof item.coverUrl === 'string' && /^https?:\/\//i.test(item.coverUrl);

  const stageHeight = compact ? 132 : 168;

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
      ) : isShort ? (
        /* YouTube Short centered portrait stage */
        <View style={styles.shortStage}>
          <View
            style={[
              styles.shortPortraitFrame,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.strong,
              },
            ]}
          >
            <View
              style={[
                styles.playCircleSmall,
                { backgroundColor: platformToken.solid },
              ]}
            >
              <Ionicons name="play" size={14} color="#FFFFFF" />
            </View>
            <Text
              numberOfLines={3}
              style={[styles.shortTitle, { color: palette.ink.primary }]}
            >
              {item.title}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.shortAuthor, { color: palette.ink.tertiary }]}
            >
              {item.authorHandle ?? item.authorName}
            </Text>
          </View>
        </View>
      ) : isX ? (
        /* Deterministic X Thread editorial typographic quote cover */
        <View style={styles.typoStage}>
          <View style={styles.typoHeaderRow}>
            <View
              style={[
                styles.initialsCircle,
                { backgroundColor: platformToken.softBg, borderColor: platformToken.border },
              ]}
            >
              <Text style={[styles.initialsText, { color: platformToken.text }]}>
                {getInitials(item.authorName)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={[styles.typoAuthor, { color: palette.ink.primary }]}
              >
                {item.authorName}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.typoHandle, { color: palette.ink.tertiary }]}
              >
                {item.authorHandle ?? '@x'}
              </Text>
            </View>
            <View
              style={[
                styles.xMarkBadge,
                { backgroundColor: platformToken.softBg },
              ]}
            >
              <Text style={[styles.xMarkText, { color: platformToken.text }]}>
                𝕏
              </Text>
            </View>
          </View>
          <Text
            numberOfLines={3}
            style={[styles.typoQuote, { color: palette.ink.primary }]}
          >
            “{item.threadPosts?.[0]?.text ?? item.previewExcerpt}”
          </Text>
        </View>
      ) : isLinkedIn && item.carouselSlides && item.carouselSlides.length > 0 ? (
        /* LinkedIn slide 1 editorial stage */
        <View style={styles.typoStage}>
          <View style={styles.slideDeckRow}>
            <View
              style={[
                styles.slideCard,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.strong,
                },
              ]}
            >
              <View
                style={[
                  styles.slideAccentBar,
                  { backgroundColor: platformToken.solid },
                ]}
              />
              <Text
                numberOfLines={2}
                style={[styles.slideHeading, { color: palette.ink.primary }]}
              >
                {item.carouselSlides[0]!.title}
              </Text>
              <Text
                numberOfLines={2}
                style={[styles.slideSub, { color: palette.ink.secondary }]}
              >
                {item.carouselSlides[0]!.subtitle}
              </Text>
            </View>
          </View>
        </View>
      ) : (
        /* YouTube / Blog deterministic editorial cover artwork */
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
          {isVideo ? (
            <View style={styles.videoMetaRow}>
              <View
                style={[
                  styles.playCircleSmall,
                  { backgroundColor: platformToken.solid },
                ]}
              >
                <Ionicons name="play" size={12} color="#FFFFFF" />
              </View>
              <Text
                numberOfLines={1}
                style={[styles.editorialAuthor, { color: palette.ink.secondary }]}
              >
                {item.authorName}
              </Text>
            </View>
          ) : (
            <Text
              numberOfLines={1}
              style={[styles.editorialAuthor, { color: palette.ink.secondary }]}
            >
              {item.authorName}
              {item.authorRole ? ` · ${item.authorRole}` : ''}
            </Text>
          )}
        </View>
      )}

      {/* Top-left platform badge */}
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
          {isShort ? 'SHORT' : getSourceLabel(item.sourceType)}
        </Text>
      </View>

      {/* Top-right metadata badge (LinkedIn carousel count / X thread count / Chapters) */}
      {isLinkedIn && item.carouselSlides && item.carouselSlides.length > 1 ? (
        <View
          style={[
            styles.metaCornerPill,
            { backgroundColor: 'rgba(28, 25, 23, 0.78)' },
          ]}
        >
          <Ionicons name="layers-outline" size={11} color="#FAF8F4" />
          <Text style={styles.cornerPillText}>
            1/{item.carouselSlides.length}
          </Text>
        </View>
      ) : isX && item.threadPosts && item.threadPosts.length > 1 ? (
        <View
          style={[
            styles.metaCornerPill,
            { backgroundColor: 'rgba(28, 25, 23, 0.78)' },
          ]}
        >
          <Text style={styles.cornerPillText}>
            Thread · {item.threadPosts.length}
          </Text>
        </View>
      ) : isVideo && item.chapters && item.chapters.length > 0 ? (
        <View
          style={[
            styles.metaCornerPill,
            { backgroundColor: 'rgba(28, 25, 23, 0.78)' },
          ]}
        >
          <Text style={styles.cornerPillText}>
            {item.chapters.length} ch
          </Text>
        </View>
      ) : null}

      {/* Bottom-left duration / read-time pill */}
      <View style={styles.durationPill}>
        <Text style={styles.durationText}>{durationLabel}</Text>
      </View>

      {/* Bottom-right resume badge when in progress */}
      {item.playbackProgress &&
      !item.playbackProgress.completed &&
      ((isVideo && item.playbackProgress.positionSeconds > 5) ||
        (!isVideo && item.playbackProgress.scrollPercent > 5)) ? (
        <View
          style={[
            styles.resumePill,
            { backgroundColor: palette.ink.accent },
          ]}
        >
          <Text style={styles.resumeText}>
            {isVideo
              ? `Resume ${formatDuration(item.playbackProgress.positionSeconds)}`
              : `${Math.round(item.playbackProgress.scrollPercent)}% read`}
          </Text>
        </View>
      ) : null}

      {/* Bottom hairline progress bar */}
      {progressRatio > 0 ? (
        <View
          style={[
            styles.progressTrack,
            { backgroundColor: 'rgba(28, 25, 23, 0.14)' },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.round(progressRatio * 100)}%`,
                backgroundColor: palette.ink.accent,
              },
            ]}
          />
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
  shortStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  shortPortraitFrame: {
    width: 112,
    height: '100%',
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  shortTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 15,
  },
  shortAuthor: {
    fontSize: 10,
    fontWeight: '500',
  },
  typoStage: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 40,
    paddingBottom: 34,
    justifyContent: 'center',
    gap: 8,
  },
  typoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  initialsCircle: {
    width: 30,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontSize: 11,
    fontWeight: '700',
  },
  typoAuthor: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  typoHandle: {
    fontSize: 11,
  },
  xMarkBadge: {
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  xMarkText: {
    fontSize: 12,
    fontWeight: '700',
  },
  typoQuote: {
    fontSize: 13.5,
    lineHeight: 19,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  slideDeckRow: {
    flex: 1,
    justifyContent: 'center',
  },
  slideCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 5,
  },
  slideAccentBar: {
    width: 28,
    height: 3,
    borderRadius: 2,
    marginBottom: 2,
  },
  slideHeading: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  slideSub: {
    fontSize: 12,
    lineHeight: 16,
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
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  videoMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playCircleSmall: {
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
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
  metaCornerPill: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  cornerPillText: {
    color: '#FAF8F4',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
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
  resumePill: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  resumeText: {
    color: '#FAF8F4',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  progressFill: {
    height: 3,
  },
});
