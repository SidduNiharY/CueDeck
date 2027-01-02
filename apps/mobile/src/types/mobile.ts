import type {
  ContentSection,
  DevicePlatform,
  IdeaChecklistItem,
  IdeaExportFormat,
  IdeaPriority,
  IdeaStatus,
  IngestStatus,
  SourceType,
  TimeBudgetFilter,
} from '@cuedeck/types';

export type {
  ContentSection,
  DevicePlatform,
  IdeaChecklistItem,
  IdeaExportFormat,
  IdeaPriority,
  IdeaStatus,
  IngestStatus,
  SourceType,
  TimeBudgetFilter,
};

export type DeckSection = Exclude<ContentSection, 'ideas'>;

export interface MobileMediaItem {
  id: string;
  sourceType: SourceType;
  canonicalUrl: string;
  originalUrl: string;
  domain: string;
  title: string;
  authorName: string;
  authorHandle?: string | null;
  coverUrl?: string | null;
  coverAccentHex?: string;
  coverBlurhash?: string | null;
  durationSeconds?: number | null;
  readTimeSeconds?: number | null;
  savedExcerpt?: string | null;
  isIdea: boolean;
  ideaStatus: IdeaStatus;
  ideaPriority: IdeaPriority;
  ideaNotes: string;
  ideaChecklist: IdeaChecklistItem[];
  repoUrl?: string | null;
  ingestStatus: IngestStatus;
  collectionIds: string[];
  tags: string[];
  savedFrom?: DevicePlatform;
  createdAt: string;
  updatedAt: string;
}

export interface MobileProject {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export type SyncConnectionStatus = 'live' | 'syncing' | 'offline' | 'demo';

export interface DeletedItemToast {
  item: MobileMediaItem;
  deletedAt: number;
}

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
  section: DeckSection;
  domain: string;
  title: string;
  authorHandle?: string;
  authorName?: string;
  savedExcerpt?: string;
  reason?: string;
}
