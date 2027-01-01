export type SourceType =
  | "youtube"
  | "youtube_short"
  | "linkedin"
  | "x"
  | "blog";

export type ItemStatus = "inbox" | "queued" | "archived" | "snoozed" | "cold";

export type IngestStatus = "pending" | "ready" | "partial" | "failed";

export type HighlightKind = "text" | "video_timestamp";

export type HighlightColor = "amber" | "emerald" | "sky" | "rose" | "violet";

export type TimeBudgetFilter = "all" | "quick" | "break" | "deep";

export type ViewMode = "grid" | "list";

export type ReaderSurface = "paper" | "sepia" | "dark";

export type SidebarSection =
  | "inbox"
  | "queued"
  | "archived"
  | "snoozed"
  | "cold"
  | "vault";

export interface VideoChapter {
  title: string;
  startSec: number;
  endSec?: number;
  summary?: string;
}

export interface TranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export interface ThreadPost {
  id: string;
  index: number;
  text: string;
  timestamp: string;
  mediaUrl?: string;
  mediaCaption?: string;
}

export interface CarouselSlide {
  imageUrl: string;
  caption?: string;
}

export interface PlaybackProgress {
  itemId: string;
  positionSeconds: number;
  scrollPercent: number;
  completed: boolean;
  updatedAt: string;
}

export interface Collection {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface Tag {
  id: string;
  name: string;
}

export interface Highlight {
  id: string;
  itemId: string;
  kind: HighlightKind;
  quoteText: string;
  note?: string;
  color: HighlightColor;
  startOffsetOrSec: number;
  endOffsetOrSec: number;
  createdAt: string;
  updatedAt: string;
}

export interface MediaItem {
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
  coverUrl?: string;
  coverBlurhash?: string;
  youtubeVideoId?: string;
  durationSeconds?: number;
  readTimeSeconds?: number;
  readerMarkdown?: string;
  chapters?: VideoChapter[];
  transcript?: TranscriptSegment[];
  carouselSlides?: CarouselSlide[];
  threadPosts?: ThreadPost[];
  status: ItemStatus;
  snoozedUntil?: string;
  ingestStatus: IngestStatus;
  collectionIds: string[];
  tags: string[];
  playbackProgress?: PlaybackProgress;
  savedFrom?: "web" | "ios" | "android" | "macos" | "extension";
  createdAt: string;
  updatedAt: string;
}

export interface CreateItemInput {
  url: string;
  sourceType?: SourceType;
  title?: string;
  authorName?: string;
  authorHandle?: string;
  rawText?: string;
  collectionIds?: string[];
  tags?: string[];
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  mode: "demo" | "live";
}

export type SyncConnectionState = "live" | "connecting" | "demo";

export interface SearchHit {
  id: string;
  itemId: string;
  item: MediaItem;
  kind: "title" | "content" | "highlight" | "transcript";
  title: string;
  snippet: string;
  timestampSec?: number;
  highlightColor?: HighlightColor;
  score: number;
}

export interface ToastItem {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: "default" | "accent" | "error";
}
