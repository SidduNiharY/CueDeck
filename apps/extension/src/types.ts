import type {
  ContentSection,
  ExtensionDomSnapshot,
  IdeaPriority,
  SourceType,
} from '@cuedeck/types';

export interface CapturedPageData {
  url: string;
  canonicalUrl: string;
  domain: string;
  sourceType: SourceType;
  section: Exclude<ContentSection, 'ideas'>;
  title: string;
  authorName?: string;
  authorHandle?: string;
  authorAvatarUrl?: string;
  coverUrl?: string;
  savedExcerpt?: string;
  rawText?: string;
  durationSeconds?: number;
  readTimeSeconds?: number;
  excerptBackupCaptured: boolean;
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
  autoSaveExcerpt: boolean;
  defaultCollectionId?: string;
}

export interface RecentSaveEntry {
  id: string;
  url: string;
  domain: string;
  title: string;
  sourceType: SourceType;
  section: ContentSection;
  coverUrl?: string;
  authorName?: string;
  authorHandle?: string;
  savedAt: string;
  status: 'saved' | 'queued' | 'demo';
  isIdea: boolean;
  ideaPriority?: IdeaPriority;
  excerptBackupCaptured: boolean;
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
  isIdea?: boolean;
  ideaPriority?: IdeaPriority;
  ideaNotes?: string;
  collectionIds?: string[];
  tagNames?: string[];
  saveExcerptBackup?: boolean;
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
  autoSaveExcerpt: true,
};
