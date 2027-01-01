import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { WebView } from 'react-native-webview';
import { HighlightMomentModal } from '../../src/components/HighlightMomentModal';
import { InlineHighlightModal } from '../../src/components/InlineHighlightModal';
import { ReaderTypographyModal } from '../../src/components/ReaderTypographyModal';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import { MOBILE_RADII } from '../../src/theme/palette';
import {
  formatDuration,
  formatReadTime,
  getSourceLabel,
} from '../../src/utils/format';

const FONT_SIZE_MAP = {
  sm: { body: 15, lineHeight: 25 },
  md: { body: 17, lineHeight: 29 },
  lg: { body: 19, lineHeight: 32 },
  xl: { body: 21, lineHeight: 35 },
} as const;

export default function ItemDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; t?: string }>();
  const itemId = typeof params.id === 'string' ? params.id : '';
  const initialJumpSec =
    typeof params.t === 'string' && !Number.isNaN(Number(params.t))
      ? Math.max(0, Math.floor(Number(params.t)))
      : null;

  const {
    palette,
    readerPrefs,
    setReaderPrefs,
    getItemById,
    getHighlightsForItem,
    updateItemStatus,
    updatePlaybackProgress,
    createHighlight,
  } = useCueDeckStore();

  const item = getItemById(itemId);
  const itemHighlights = getHighlightsForItem(itemId);

  const isVideo =
    item?.sourceType === 'youtube' || item?.sourceType === 'youtube_short';

  const durationSec = item?.durationSeconds ?? 600;
  const startingPosition =
    initialJumpSec ?? item?.playbackProgress?.positionSeconds ?? 0;

  // Video Studio state
  const [currentSec, setCurrentSec] = useState<number>(startingPosition);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showLiveEmbed, setShowLiveEmbed] = useState(false);
  const [transcriptFilter, setTranscriptFilter] = useState('');
  const [momentModalOpen, setMomentModalOpen] = useState(false);

  // Reader Mode state
  const [scrollPercent, setScrollPercent] = useState<number>(
    item?.playbackProgress?.scrollPercent ?? 0,
  );
  const [typographyOpen, setTypographyOpen] = useState(false);
  const [inlineHighlightOpen, setInlineHighlightOpen] = useState(false);
  const [selectedPassage, setSelectedPassage] = useState('');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const lastSyncedRef = useRef<number>(startingPosition);
  const lastScrollSyncedRef = useRef<number>(
    item?.playbackProgress?.scrollPercent ?? 0,
  );

  // Handle deep-link timestamp jumps
  useEffect(() => {
    if (initialJumpSec !== null) {
      setCurrentSec(initialJumpSec);
    }
  }, [initialJumpSec]);

  // Built-in studio playback ticker (syncs every 5 seconds to store / backend)
  useEffect(() => {
    if (!isVideo || !isPlaying || !item) return;
    const timer = setInterval(() => {
      setCurrentSec((prev) => {
        const next = Math.min(durationSec, prev + 1);
        if (Math.abs(next - lastSyncedRef.current) >= 5 || next >= durationSec) {
          lastSyncedRef.current = next;
          void updatePlaybackProgress(item.id, {
            positionSeconds: next,
            completed: next >= durationSec - 3,
          });
        }
        if (next >= durationSec) {
          setIsPlaying(false);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isVideo, isPlaying, durationSec, item, updatePlaybackProgress]);

  const seekTo = (sec: number) => {
    if (!item) return;
    const clamped = Math.max(0, Math.min(durationSec, Math.floor(sec)));
    setCurrentSec(clamped);
    lastSyncedRef.current = clamped;
    void Haptics.selectionAsync().catch(() => {});
    void updatePlaybackProgress(item.id, {
      positionSeconds: clamped,
      completed: clamped >= durationSec - 3,
    });
  };

  const activeChapterIndex = useMemo(() => {
    if (!item?.chapters || item.chapters.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < item.chapters.length; i += 1) {
      if (currentSec >= item.chapters[i]!.startSec) {
        idx = i;
      }
    }
    return idx;
  }, [item?.chapters, currentSec]);

  const visibleTranscript = useMemo(() => {
    const segs = item?.transcript ?? [];
    const q = transcriptFilter.trim().toLowerCase();
    if (!q) return segs;
    return segs.filter((s) => s.text.toLowerCase().includes(q));
  }, [item?.transcript, transcriptFilter]);

  const currentMomentQuote = useMemo(() => {
    const segs = item?.transcript ?? [];
    const matched = segs.filter(
      (s) => s.endSec >= currentSec - 15 && s.startSec <= currentSec + 15,
    );
    if (matched.length > 0) {
      return matched.map((s) => s.text).join(' ');
    }
    return `Key moment at ${formatDuration(currentSec)} in "${item?.title ?? ''}"`;
  }, [item?.transcript, item?.title, currentSec]);

  if (!item) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      >
        <View style={styles.missingWrap}>
          <Text style={[styles.missingTitle, { color: palette.ink.primary }]}>
            Item not found
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.backPill, { backgroundColor: palette.ink.accent }]}
          >
            <Text style={{ color: '#FAF8F4', fontWeight: '700' }}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // Reader Mode surface palette (Paper / Sepia / Obsidian Ink)
  const readerSurfaceColors = (() => {
    if (isVideo) {
      return {
        bg: palette.bg.canvas,
        ink: palette.ink.primary,
        secondary: palette.ink.secondary,
      };
    }
    if (readerPrefs.surface === 'sepia') {
      return { bg: '#F4ECD8', ink: '#2C2218', secondary: '#5E4B38' };
    }
    if (readerPrefs.surface === 'ink') {
      return { bg: '#101113', ink: '#F3F1EC', secondary: '#A7A49E' };
    }
    return { bg: '#FAF8F4', ink: '#1C1917', secondary: '#57534E' };
  })();

  const typographyMetrics = FONT_SIZE_MAP[readerPrefs.fontSize];
  const readerFontFamily =
    readerPrefs.fontFamily === 'serif' ? 'Georgia' : undefined;

  const handleReaderScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const maxScroll = Math.max(1, contentSize.height - layoutMeasurement.height);
    const pct = Math.min(100, Math.max(0, Math.round((contentOffset.y / maxScroll) * 100)));
    setScrollPercent(pct);
    if (Math.abs(pct - lastScrollSyncedRef.current) >= 8 || pct >= 95) {
      lastScrollSyncedRef.current = pct;
      void updatePlaybackProgress(item.id, {
        scrollPercent: pct,
        completed: pct >= 95,
      });
    }
  };

  const markdownBlocks = (item.readerMarkdown ?? '')
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const carouselWidth = Dimensions.get('window').width - 36;

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: readerSurfaceColors.bg }]}
      edges={['top', 'bottom']}
    >
      {/* Top Hairline Progress Bar */}
      <View
        style={[
          styles.topProgressTrack,
          { backgroundColor: palette.border.hairline },
        ]}
      >
        <View
          style={[
            styles.topProgressFill,
            {
              backgroundColor: palette.ink.accent,
              width: `${
                isVideo
                  ? Math.min(100, Math.round((currentSec / Math.max(1, durationSec)) * 100))
                  : scrollPercent
              }%`,
            },
          ]}
        />
      </View>

      {/* Quiet Floating Utility Header */}
      <View
        style={[
          styles.utilityHeader,
          { borderBottomColor: palette.border.hairline },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.headerBackBtn}
        >
          <Ionicons name="chevron-back" size={22} color={readerSurfaceColors.ink} />
          <Text
            style={[styles.headerBackText, { color: readerSurfaceColors.secondary }]}
          >
            {getSourceLabel(item.sourceType)}
          </Text>
        </Pressable>

        <View style={styles.headerRight}>
          {!isVideo ? (
            <Pressable
              onPress={() => setTypographyOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Typography settings"
              style={[
                styles.headerIconBtn,
                { borderColor: palette.border.hairline },
              ]}
            >
              <Text
                style={[styles.aaLabel, { color: readerSurfaceColors.ink }]}
              >
                Aa
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => {
              if (isVideo) {
                setMomentModalOpen(true);
              } else {
                setSelectedPassage(item.previewExcerpt);
                setInlineHighlightOpen(true);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Create Highlight"
            style={[
              styles.headerIconBtn,
              {
                backgroundColor: palette.ink.accentSoft,
                borderColor: palette.ink.accent,
              },
            ]}
          >
            <Ionicons
              name="bookmark-outline"
              size={16}
              color={palette.ink.accent}
            />
          </Pressable>

          <Pressable
            onPress={() =>
              void updateItemStatus(
                item.id,
                item.status === 'archived' ? 'inbox' : 'archived',
              )
            }
            accessibilityRole="button"
            accessibilityLabel="Archive item"
            style={[
              styles.headerIconBtn,
              { borderColor: palette.border.hairline },
            ]}
          >
            <Ionicons
              name={
                item.status === 'archived'
                  ? 'checkmark-circle'
                  : 'archive-outline'
              }
              size={17}
              color={readerSurfaceColors.secondary}
            />
          </Pressable>

          <Pressable
            onPress={() => void Linking.openURL(item.canonicalUrl)}
            accessibilityRole="button"
            accessibilityLabel="Open original URL"
            style={[
              styles.headerIconBtn,
              { borderColor: palette.border.hairline },
            ]}
          >
            <Ionicons
              name="open-outline"
              size={16}
              color={readerSurfaceColors.secondary}
            />
          </Pressable>
        </View>
      </View>

      {isVideo ? (
        /* ========================== YOUTUBE STUDIO PLAYER ========================== */
        <ScrollView
          contentContainerStyle={styles.studioContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Distraction-Free 16:9 Stage */}
          <View
            style={[
              styles.playerStage,
              {
                backgroundColor: '#141519',
                borderColor: palette.border.hairline,
              },
            ]}
          >
            {showLiveEmbed && item.youtubeVideoId ? (
              <WebView
                source={{
                  uri: `https://www.youtube-nocookie.com/embed/${item.youtubeVideoId}?start=${Math.floor(currentSec)}&rel=0&modestbranding=1`,
                }}
                style={styles.webview}
                allowsInlineMediaPlayback
                allowsFullscreenVideo
                javaScriptEnabled
              />
            ) : (
              <View style={styles.studioDeck}>
                <View style={styles.studioTopRow}>
                  <View style={styles.resumeBadge}>
                    <View
                      style={[
                        styles.liveDot,
                        { backgroundColor: palette.ink.accent },
                      ]}
                    />
                    <Text style={styles.resumeBadgeText}>
                      {isPlaying
                        ? `Playing · ${formatDuration(currentSec)}`
                        : currentSec > 0
                          ? `Resume at ${formatDuration(currentSec)}`
                          : 'Distraction-Free Studio'}
                    </Text>
                  </View>
                  {item.youtubeVideoId ? (
                    <Pressable
                      onPress={() => setShowLiveEmbed(true)}
                      style={styles.embedToggleBtn}
                    >
                      <Text style={styles.embedToggleText}>YouTube Embed</Text>
                    </Pressable>
                  ) : null}
                </View>

                <Text numberOfLines={2} style={styles.stageTitle}>
                  {item.title}
                </Text>

                {/* Transport Controls */}
                <View style={styles.transportRow}>
                  <Pressable
                    onPress={() => seekTo(currentSec - 15)}
                    style={styles.seekBtn}
                    accessibilityLabel="Rewind 15 seconds"
                  >
                    <Ionicons name="play-back" size={18} color="#FAF8F4" />
                    <Text style={styles.seekLabel}>15s</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      void Haptics.impactAsync(
                        Haptics.ImpactFeedbackStyle.Light,
                      ).catch(() => {});
                      setIsPlaying((p) => !p);
                    }}
                    style={[
                      styles.playBigBtn,
                      { backgroundColor: palette.ink.accent },
                    ]}
                    accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
                  >
                    <Ionicons
                      name={isPlaying ? 'pause' : 'play'}
                      size={24}
                      color="#FAF8F4"
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => seekTo(currentSec + 15)}
                    style={styles.seekBtn}
                    accessibilityLabel="Forward 15 seconds"
                  >
                    <Text style={styles.seekLabel}>15s</Text>
                    <Ionicons name="play-forward" size={18} color="#FAF8F4" />
                  </Pressable>
                </View>

                {/* Scrubber Bar */}
                <View style={styles.scrubberWrap}>
                  <View style={styles.scrubberTrack}>
                    <View
                      style={[
                        styles.scrubberFill,
                        {
                          width: `${Math.min(100, Math.round((currentSec / Math.max(1, durationSec)) * 100))}%`,
                          backgroundColor: palette.ink.accent,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.timeRow}>
                    <Text style={styles.timeMono}>
                      {formatDuration(currentSec)}
                    </Text>
                    <Text style={styles.timeMono}>
                      {formatDuration(durationSec)}
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </View>

          {showLiveEmbed ? (
            <Pressable
              onPress={() => setShowLiveEmbed(false)}
              style={[
                styles.backToDeckBtn,
                {
                  backgroundColor: palette.bg.surface,
                  borderColor: palette.border.hairline,
                },
              ]}
            >
              <Text style={[styles.backToDeckText, { color: palette.ink.secondary }]}>
                Switch to Offline Studio Controls & Synced Timeline
              </Text>
            </Pressable>
          ) : null}

          {/* Title & Author */}
          <View style={styles.metaHeader}>
            <Text style={[styles.itemHeading, { color: palette.ink.primary }]}>
              {item.title}
            </Text>
            <Text style={[styles.itemAuthor, { color: palette.ink.secondary }]}>
              {item.authorName}
              {item.authorRole ? ` · ${item.authorRole}` : ''}
            </Text>
          </View>

          {/* 1-Tap Highlight Moment Bar */}
          <Pressable
            onPress={() => {
              void Haptics.impactAsync(
                Haptics.ImpactFeedbackStyle.Medium,
              ).catch(() => {});
              setMomentModalOpen(true);
            }}
            style={({ pressed }) => [
              styles.highlightMomentBar,
              {
                backgroundColor: palette.ink.accentSoft,
                borderColor: palette.ink.accent,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              },
            ]}
          >
            <Ionicons name="sparkles" size={18} color={palette.ink.accent} />
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.momentBarTitle, { color: palette.ink.accent }]}
              >
                Highlight Moment ({formatDuration(Math.max(0, currentSec - 15))}{' '}
                – {formatDuration(Math.min(durationSec, currentSec + 15))})
              </Text>
              <Text
                style={[styles.momentBarSub, { color: palette.ink.secondary }]}
              >
                Auto-captures transcript quote + pins timestamp to Vault
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={palette.ink.accent}
            />
          </Pressable>

          {/* Chapter Markers Strip */}
          {item.chapters && item.chapters.length > 0 ? (
            <View style={styles.sectionBlock}>
              <Text
                style={[styles.sectionLabel, { color: palette.ink.tertiary }]}
              >
                Chapters ({item.chapters.length})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chapterStrip}
              >
                {item.chapters.map((ch, idx) => {
                  const active = idx === activeChapterIndex;
                  return (
                    <Pressable
                      key={`${ch.startSec}-${ch.title}`}
                      onPress={() => seekTo(ch.startSec)}
                      style={[
                        styles.chapterPill,
                        {
                          backgroundColor: active
                            ? palette.ink.accent
                            : palette.bg.surface,
                          borderColor: active
                            ? palette.ink.accent
                            : palette.border.hairline,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chapterTime,
                          {
                            color: active
                              ? 'rgba(250,248,244,0.85)'
                              : palette.ink.accent,
                          },
                        ]}
                      >
                        {formatDuration(ch.startSec)}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.chapterTitle,
                          { color: active ? '#FAF8F4' : palette.ink.primary },
                        ]}
                      >
                        {ch.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Interactive Transcript Lines */}
          {item.transcript && item.transcript.length > 0 ? (
            <View style={styles.sectionBlock}>
              <View style={styles.transcriptHeader}>
                <Text
                  style={[styles.sectionLabel, { color: palette.ink.tertiary }]}
                >
                  Interactive Transcript · Tap Any Line to Seek
                </Text>
              </View>

              <TextInput
                value={transcriptFilter}
                onChangeText={setTranscriptFilter}
                placeholder="Filter inside this video transcript…"
                placeholderTextColor={palette.ink.tertiary}
                style={[
                  styles.transcriptInput,
                  {
                    backgroundColor: palette.bg.surface,
                    borderColor: palette.border.hairline,
                    color: palette.ink.primary,
                  },
                ]}
              />

              <View style={{ gap: 8 }}>
                {visibleTranscript.map((seg, idx) => {
                  const active =
                    currentSec >= seg.startSec && currentSec < seg.endSec;
                  return (
                    <Pressable
                      key={`${seg.startSec}-${idx}`}
                      onPress={() => seekTo(seg.startSec)}
                      style={[
                        styles.transcriptRow,
                        {
                          backgroundColor: active
                            ? palette.ink.accentSoft
                            : palette.bg.surface,
                          borderColor: active
                            ? palette.ink.accent
                            : palette.border.hairline,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.transcriptTs,
                          { color: palette.ink.accent },
                        ]}
                      >
                        {formatDuration(seg.startSec)}
                      </Text>
                      <Text
                        style={[
                          styles.transcriptText,
                          { color: palette.ink.primary },
                        ]}
                      >
                        {seg.text}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Video Highlights Saved for this Item */}
          {itemHighlights.length > 0 ? (
            <View style={styles.sectionBlock}>
              <Text
                style={[styles.sectionLabel, { color: palette.ink.tertiary }]}
              >
                Pinned Moments ({itemHighlights.length})
              </Text>
              {itemHighlights.map((hl) => {
                const sw = palette.highlights[hl.color];
                return (
                  <Pressable
                    key={hl.id}
                    onPress={() => seekTo(hl.startOffsetOrSec)}
                    style={[
                      styles.inlineHlCard,
                      {
                        backgroundColor: sw.bg,
                        borderColor: sw.border,
                      },
                    ]}
                  >
                    <Text style={[styles.inlineHlTs, { color: sw.text }]}>
                      {formatDuration(hl.startOffsetOrSec)} –{' '}
                      {formatDuration(hl.endOffsetOrSec)}
                    </Text>
                    <Text
                      style={[
                        styles.inlineHlQuote,
                        { color: palette.ink.primary },
                      ]}
                    >
                      “{hl.quoteText}”
                    </Text>
                    {hl.note ? (
                      <Text
                        style={[
                          styles.inlineHlNote,
                          { color: palette.ink.secondary },
                        ]}
                      >
                        {hl.note}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      ) : (
        /* ========================== DISTRACTION-FREE READER MODE ========================== */
        <ScrollView
          contentContainerStyle={styles.readerContent}
          onScroll={handleReaderScroll}
          scrollEventThrottle={120}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.readerMeta}>
            <Text
              style={[
                styles.readerDomain,
                { color: palette.ink.accent },
              ]}
            >
              {item.domain} · {formatReadTime(item.readTimeSeconds)} ·{' '}
              {scrollPercent}% read
            </Text>
            <Text
              style={[
                styles.readerTitle,
                {
                  color: readerSurfaceColors.ink,
                  fontFamily: readerFontFamily,
                },
              ]}
            >
              {item.title}
            </Text>
            <Text
              style={[
                styles.readerAuthor,
                { color: readerSurfaceColors.secondary },
              ]}
            >
              {item.authorName}
              {item.authorHandle ? ` (${item.authorHandle})` : ''}
              {item.authorRole ? ` · ${item.authorRole}` : ''}
            </Text>
          </View>

          {/* LinkedIn Swipeable Carousel Strip */}
          {item.sourceType === 'linkedin' &&
          item.carouselSlides &&
          item.carouselSlides.length > 0 ? (
            <View style={styles.carouselSection}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={(e) => {
                  const idx = Math.round(
                    e.nativeEvent.contentOffset.x / Math.max(1, carouselWidth),
                  );
                  setActiveSlideIdx(idx);
                }}
                scrollEventThrottle={60}
              >
                {item.carouselSlides.map((slide) => (
                  <View
                    key={slide.id}
                    style={[
                      styles.carouselSlide,
                      {
                        width: carouselWidth,
                        backgroundColor: palette.bg.surface,
                        borderColor: palette.border.strong,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.carouselAccent,
                        { backgroundColor: slide.accentHex },
                      ]}
                    />
                    <Text
                      style={[
                        styles.carouselCount,
                        { color: palette.ink.tertiary },
                      ]}
                    >
                      Slide {slide.index} / {item.carouselSlides!.length}
                    </Text>
                    <Text
                      style={[
                        styles.carouselHeading,
                        { color: palette.ink.primary },
                      ]}
                    >
                      {slide.title}
                    </Text>
                    <Text
                      style={[
                        styles.carouselSub,
                        { color: palette.ink.secondary },
                      ]}
                    >
                      {slide.subtitle}
                    </Text>
                    <Text
                      style={[
                        styles.carouselCaption,
                        { color: palette.ink.tertiary },
                      ]}
                    >
                      {slide.caption}
                    </Text>
                  </View>
                ))}
              </ScrollView>
              <View style={styles.dotsRow}>
                {item.carouselSlides.map((slide, idx) => (
                  <View
                    key={slide.id}
                    style={[
                      styles.carouselDot,
                      {
                        backgroundColor:
                          idx === activeSlideIdx
                            ? palette.ink.accent
                            : palette.border.strong,
                        width: idx === activeSlideIdx ? 18 : 6,
                      },
                    ]}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {/* X Unrolled Thread Timeline */}
          {item.sourceType === 'x' &&
          item.threadPosts &&
          item.threadPosts.length > 0 ? (
            <View style={styles.threadWrap}>
              {item.threadPosts.map((post, idx) => (
                <Pressable
                  key={post.id}
                  onLongPress={() => {
                    setSelectedPassage(post.text);
                    setInlineHighlightOpen(true);
                  }}
                  onPress={() => {
                    setSelectedPassage(post.text);
                    setInlineHighlightOpen(true);
                  }}
                  style={styles.threadRow}
                >
                  <View style={styles.threadRail}>
                    <View
                      style={[
                        styles.threadNumber,
                        {
                          backgroundColor: palette.ink.accentSoft,
                          borderColor: palette.ink.accent,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.threadNumberText,
                          { color: palette.ink.accent },
                        ]}
                      >
                        {post.index}
                      </Text>
                    </View>
                    {idx < item.threadPosts!.length - 1 ? (
                      <View
                        style={[
                          styles.threadLine,
                          { backgroundColor: palette.border.strong },
                        ]}
                      />
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.threadCard,
                      {
                        backgroundColor: palette.bg.surface,
                        borderColor: palette.border.hairline,
                      },
                    ]}
                  >
                    <View style={styles.threadMeta}>
                      <Text
                        style={[
                          styles.threadAuthor,
                          { color: palette.ink.primary },
                        ]}
                      >
                        {item.authorName}
                      </Text>
                      <Text
                        style={[
                          styles.threadTime,
                          { color: palette.ink.tertiary },
                        ]}
                      >
                        {post.timestamp}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: readerSurfaceColors.ink,
                        fontSize: typographyMetrics.body,
                        lineHeight: typographyMetrics.lineHeight,
                        fontFamily: readerFontFamily,
                      }}
                    >
                      {post.text}
                    </Text>
                    {post.mediaCaption ? (
                      <View
                        style={[
                          styles.mediaCaptionBox,
                          {
                            backgroundColor: palette.bg.muted,
                            borderColor: palette.border.hairline,
                          },
                        ]}
                      >
                        <Ionicons
                          name="image-outline"
                          size={14}
                          color={palette.ink.secondary}
                        />
                        <Text
                          style={[
                            styles.mediaCaptionText,
                            { color: palette.ink.secondary },
                          ]}
                        >
                          {post.mediaCaption}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Clean Reader Markdown Prose (Tap any paragraph to highlight inline) */}
          {markdownBlocks.length > 0 ? (
            <View style={styles.proseWrap}>
              <Text
                style={[
                  styles.tapHint,
                  { color: readerSurfaceColors.secondary },
                ]}
              >
                Tap any paragraph to save an inline highlight
              </Text>
              {markdownBlocks.map((block, idx) => {
                if (block.startsWith('## ')) {
                  return (
                    <Text
                      key={idx}
                      style={[
                        styles.proseH2,
                        {
                          color: readerSurfaceColors.ink,
                          fontFamily: readerFontFamily,
                        },
                      ]}
                    >
                      {block.replace(/^##\s+/, '')}
                    </Text>
                  );
                }
                if (block.startsWith('> ')) {
                  const quote = block.replace(/^>\s+/, '');
                  return (
                    <Pressable
                      key={idx}
                      onPress={() => {
                        setSelectedPassage(quote);
                        setInlineHighlightOpen(true);
                      }}
                      style={[
                        styles.proseQuote,
                        {
                          borderLeftColor: palette.ink.accent,
                          backgroundColor: palette.ink.accentSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: readerSurfaceColors.ink,
                          fontSize: typographyMetrics.body,
                          lineHeight: typographyMetrics.lineHeight,
                          fontStyle: 'italic',
                          fontFamily: readerFontFamily,
                        }}
                      >
                        {quote}
                      </Text>
                    </Pressable>
                  );
                }
                const cleanParagraph = block.replace(/\*\*/g, '');
                return (
                  <Pressable
                    key={idx}
                    onPress={() => {
                      setSelectedPassage(cleanParagraph);
                      setInlineHighlightOpen(true);
                    }}
                  >
                    <Text
                      style={{
                        color: readerSurfaceColors.ink,
                        fontSize: typographyMetrics.body,
                        lineHeight: typographyMetrics.lineHeight,
                        fontFamily: readerFontFamily,
                      }}
                    >
                      {cleanParagraph}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {/* Highlights saved on this article */}
          {itemHighlights.length > 0 ? (
            <View style={styles.sectionBlock}>
              <Text
                style={[styles.sectionLabel, { color: palette.ink.tertiary }]}
              >
                Your Highlights ({itemHighlights.length})
              </Text>
              {itemHighlights.map((hl) => {
                const sw = palette.highlights[hl.color];
                return (
                  <View
                    key={hl.id}
                    style={[
                      styles.inlineHlCard,
                      {
                        backgroundColor: sw.bg,
                        borderColor: sw.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.inlineHlQuote,
                        { color: readerSurfaceColors.ink },
                      ]}
                    >
                      “{hl.quoteText}”
                    </Text>
                    {hl.note ? (
                      <Text
                        style={[
                          styles.inlineHlNote,
                          { color: readerSurfaceColors.secondary },
                        ]}
                      >
                        {hl.note}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      )}

      {/* Modals */}
      <HighlightMomentModal
        visible={momentModalOpen}
        startSec={Math.max(0, currentSec - 15)}
        endSec={Math.min(durationSec, currentSec + 15)}
        initialQuote={currentMomentQuote}
        palette={palette}
        onClose={() => setMomentModalOpen(false)}
        onSave={async ({ quoteText, note, color, startSec, endSec }) => {
          await createHighlight({
            itemId: item.id,
            kind: 'video_timestamp',
            quoteText,
            note,
            color,
            startOffsetOrSec: startSec,
            endOffsetOrSec: endSec,
          });
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          ).catch(() => {});
        }}
      />

      <InlineHighlightModal
        visible={inlineHighlightOpen}
        initialPassage={selectedPassage}
        palette={palette}
        onClose={() => setInlineHighlightOpen(false)}
        onSave={async ({ quoteText, note, color }) => {
          await createHighlight({
            itemId: item.id,
            kind: 'text',
            quoteText,
            note,
            color,
            startOffsetOrSec: 0,
            endOffsetOrSec: quoteText.length,
          });
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          ).catch(() => {});
        }}
      />

      <ReaderTypographyModal
        visible={typographyOpen}
        prefs={readerPrefs}
        palette={palette}
        onChange={setReaderPrefs}
        onClose={() => setTypographyOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  missingTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  backPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  topProgressTrack: {
    height: 2.5,
    width: '100%',
  },
  topProgressFill: {
    height: 2.5,
  },
  utilityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  headerBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
  },
  headerBackText: {
    fontSize: 14,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aaLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  studioContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 48,
  },
  playerStage: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: '#101113',
  },
  studioDeck: {
    flex: 1,
    padding: 14,
    justifyContent: 'space-between',
  },
  studioTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resumeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  resumeBadgeText: {
    color: '#FAF8F4',
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  embedToggleBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  embedToggleText: {
    color: '#FAF8F4',
    fontSize: 11,
    fontWeight: '600',
  },
  stageTitle: {
    color: '#FAF8F4',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  seekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  seekLabel: {
    color: '#FAF8F4',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  playBigBtn: {
    width: 50,
    height: 50,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrubberWrap: {
    gap: 5,
  },
  scrubberTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  scrubberFill: {
    height: 4,
    borderRadius: 2,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeMono: {
    color: 'rgba(250,248,244,0.8)',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  backToDeckBtn: {
    borderRadius: 9,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: 'center',
  },
  backToDeckText: {
    fontSize: 12,
    fontWeight: '600',
  },
  metaHeader: {
    gap: 4,
  },
  itemHeading: {
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 27,
    letterSpacing: -0.4,
  },
  itemAuthor: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  highlightMomentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
  },
  momentBarTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  momentBarSub: {
    fontSize: 12,
    marginTop: 2,
  },
  sectionBlock: {
    gap: 10,
    marginTop: 6,
  },
  sectionLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  chapterStrip: {
    gap: 8,
  },
  chapterPill: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    maxWidth: 210,
    gap: 3,
  },
  chapterTime: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  chapterTitle: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  transcriptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  transcriptInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  transcriptRow: {
    flexDirection: 'row',
    gap: 10,
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  transcriptTs: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    minWidth: 42,
  },
  transcriptText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  inlineHlCard: {
    borderRadius: 11,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  inlineHlTs: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  inlineHlQuote: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  inlineHlNote: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  readerContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 60,
    gap: 18,
  },
  readerMeta: {
    gap: 8,
  },
  readerDomain: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  readerTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  readerAuthor: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  carouselSection: {
    gap: 10,
  },
  carouselSlide: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 18,
    gap: 8,
    minHeight: 170,
    justifyContent: 'center',
  },
  carouselAccent: {
    width: 34,
    height: 4,
    borderRadius: 2,
  },
  carouselCount: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  carouselHeading: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  carouselSub: {
    fontSize: 14,
    fontWeight: '500',
  },
  carouselCaption: {
    fontSize: 12,
    marginTop: 4,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  carouselDot: {
    height: 6,
    borderRadius: 999,
  },
  threadWrap: {
    gap: 0,
  },
  threadRow: {
    flexDirection: 'row',
    gap: 10,
  },
  threadRail: {
    alignItems: 'center',
    width: 26,
  },
  threadNumber: {
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadNumberText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  threadLine: {
    width: 1.5,
    flex: 1,
    marginVertical: 4,
  },
  threadCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    marginBottom: 12,
    gap: 8,
  },
  threadMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  threadAuthor: {
    fontSize: 13,
    fontWeight: '700',
  },
  threadTime: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  mediaCaptionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  mediaCaptionText: {
    flex: 1,
    fontSize: 12,
  },
  proseWrap: {
    gap: 14,
  },
  tapHint: {
    fontSize: 11.5,
    fontStyle: 'italic',
  },
  proseH2: {
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 27,
    marginTop: 8,
    letterSpacing: -0.3,
  },
  proseQuote: {
    borderLeftWidth: 3,
    paddingLeft: 14,
    paddingVertical: 10,
    paddingRight: 12,
    borderRadius: 6,
  },
});
