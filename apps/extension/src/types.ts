import type { ExtensionDomSnapshot, SourceType } from '@cuedeck/types';

export interface CapturedPageData {
  url: string;
  canonicalUrl: string;
  sourceType: SourceType;
  title: string;
  authorName?: string;
  authorHandle?: string;
  authorAvatarUrl?: string;
  coverUrl?: string;
  previewExcerpt?: string;
  rawText?: string;
  rawHtml?: string;
  mediaUrls: string[];
  durationSeconds?: number;
  readTimeSeconds?: number;
  currentTimestampSeconds?: number;
  slideCount?: number;
  threadCount?: number;
  domSnapshotCaptured: boolean;
  publishedAt?: string;
  selectedText?: string;
  snapshot: ExtensionDomSnapshot;
}

export interface ExtensionSettings {
  apiBaseUrl: string;
  authToken: string;
  webAppUrl: string;
  theme: 'system' | 'light' | 'dark';
  demoMode: boolean;
  autoCaptureDom: boolean;
  defaultCollectionId?: string;
}

export interface RecentSaveEntry {
  id: string;
  url: string;
  title: string;
  sourceType: SourceType;
  coverUrl?: string;
  authorName?: string;
  authorHandle?: string;
  savedAt: string;
  status: 'saved' | 'queued' | 'demo';
  domSnapshotCaptured: boolean;
  currentTimestampSeconds?: number;
}

export interface ExtensionCollectionOption {
  id: string;
  name: string;
  color?: string | null;
}

export interface CaptureRequestMessage {
  type: 'CUEDECK_CAPTURE_PAGE';
  selectedText?: string;
}

export interface QuickSaveRequestMessage {
  type: 'CUEDECK_QUICK_SAVE';
  capture: CapturedPageData;
  titleOverride?: string;
  collectionIds?: string[];
  tagNames?: string[];
  captureSnapshot?: boolean;
}

export interface FlushQueueMessage {
  type: 'CUEDECK_FLUSH_QUEUE';
}

export interface GetQueueStatusMessage {
  type: 'CUEDECK_GET_QUEUE_STATUS';
}

export type ExtensionMessage =
  | CaptureRequestMessage
  | QuickSaveRequestMessage
  | FlushQueueMessage
  | GetQueueStatusMessage;

export interface SaveResultPayload {
  ok: boolean;
  status: 'saved' | 'queued' | 'demo' | 'error';
  itemId?: string;
  error?: string;
  queuedCount: number;
  entry?: RecentSaveEntry;
}

export interface QueueStatusPayload {
  pendingCount: number;
  deadLetterCount: number;
}

export const DEFAULT_EXTENSION_SETTINGS: ExtensionSettings = {
  apiBaseUrl: 'http://localhost:4000/api/v1',
  authToken: '',
  webAppUrl: 'http://localhost:3000',
  theme: 'system',
  demoMode: true,
  autoCaptureDom: true,
};
