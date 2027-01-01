import type {
  DevicePlatform,
  HighlightColor,
  HighlightKind,
  IngestStatus,
  ItemStatus,
  MediaChapter,
  SourceType,
  TimeBudgetFilter,
  TranscriptSegment,
} from '@cuedeck/types';

export type {
  DevicePlatform,
  HighlightColor,
  HighlightKind,
  IngestStatus,
  ItemStatus,
  MediaChapter,
  SourceType,
  TimeBudgetFilter,
  TranscriptSegment,
};

export interface MobilePlaybackProgress {
  itemId: string;
  positionSeconds: number;
  scrollPercent: number;
  completed: boolean;
  updatedAt: string;
}

export interface MobileChapter extends MediaChapter {
  summary?: string;
}

export interface ThreadPost {
  id: string;
  index: number;
  text: string;
  timestamp: string;
  mediaCaption?: string;
}

export interface CarouselSlide {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  caption: string;
  accentHex: string;
  imageUrl?: string;
}

export interface MobileMediaItem {
  id: string;
  sourceType: SourceType;
  canonicalUrl: string;
  originalUrl: string;
  domain: string;
  title: string;
  authorName: string;
  authorHandle?: string;
  authorRole?: string;
  previewExcerpt: string;
  coverUrl?: string | null;
  coverAccentHex?: string;
  coverBlurhash?: string | null;
  youtubeVideoId?: string;
  durationSeconds?: number | null;
  readTimeSeconds?: number | null;
  readerMarkdown?: string | null;
  chapters?: MobileChapter[];
  transcript?: TranscriptSegment[];
  carouselSlides?: CarouselSlide[];
  threadPosts?: ThreadPost[];
  status: ItemStatus;
  snoozedUntil?: string | null;
  ingestStatus: IngestStatus;
  collectionIds: string[];
  tags: string[];
  playbackProgress?: MobilePlaybackProgress | null;
  savedFrom?: DevicePlatform;
  createdAt: string;
  updatedAt: string;
}

export interface MobileHighlight {
  id: string;
  itemId: string;
  kind: HighlightKind;
  quoteText: string;
  note?: string | null;
  color: HighlightColor;
  startOffsetOrSec: number;
  endOffsetOrSec: number;
  createdAt: string;
  updatedAt: string;
}

export interface MobileCollection {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export type ReaderFontFamily = 'serif' | 'sans';
export type ReaderFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type ReaderSurface = 'paper' | 'sepia' | 'ink';

export interface ReaderPreferences {
  fontFamily: ReaderFontFamily;
  fontSize: ReaderFontSize;
  surface: ReaderSurface;
}

export type SyncConnectionStatus = 'live' | 'syncing' | 'offline' | 'demo';

export interface RawSharePayload {
  webUrl?: string | null;
  text?: string | null;
  title?: string | null;
  description?: string | null;
  files?: Array<{
    path: string;
    mimeType?: string | null;
    fileName?: string | null;
  }> | null;
}

export interface ParsedSharePayload {
  valid: boolean;
  url: string | null;
  canonicalUrl: string | null;
  sourceType: SourceType;
  domain: string;
  title: string;
  authorHandle?: string;
  authorName?: string;
  previewExcerpt?: string;
  rawText?: string;
  youtubeVideoId?: string;
  startSeconds?: number;
  mediaUris: string[];
  reason?: string;
}
