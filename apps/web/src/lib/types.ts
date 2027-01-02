export type SourceType =
  | "youtube"
  | "youtube_short"
  | "blog"
  | "linkedin"
  | "x"
  | "other";

export type ContentSection =
  | "videos"
  | "blogs"
  | "linkedin"
  | "x"
  | "other"
  | "ideas";

export type IdeaStatus = "saved" | "planned" | "building" | "implemented";

export type IdeaPriority = "low" | "medium" | "high";

export type IngestStatus = "pending" | "ready" | "partial" | "failed";

export type TimeBudgetFilter = "all" | "quick" | "break" | "deep";

export type ViewMode = "grid" | "list";

export interface IdeaChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Collection {
  id: string;
  name: string;
  color: string;
}

export interface MediaItem {
  id: string;
  sourceType: SourceType;
  canonicalUrl: string;
  originalUrl: string;
  domain: string;
  title: string;
  authorName: string;
  authorHandle?: string | null;
  coverUrl?: string | null;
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
  savedExcerpt?: string;
  coverUrl?: string;
  isIdea?: boolean;
  ideaPriority?: IdeaPriority;
  ideaNotes?: string;
  repoUrl?: string;
  collectionIds?: string[];
  tags?: string[];
}

export interface UpdateItemPatch {
  title?: string;
  isIdea?: boolean;
  ideaStatus?: IdeaStatus;
  ideaPriority?: IdeaPriority;
  ideaNotes?: string;
  ideaChecklist?: IdeaChecklistItem[];
  repoUrl?: string | null;
  savedExcerpt?: string | null;
  collectionIds?: string[];
  tags?: string[];
}

export type OAuthProvider = "google" | "github";

export interface OAuthProvidersStatus {
  providers: {
    google: boolean;
    github: boolean;
  };
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  linkedProviders?: OAuthProvider[];
  hasPassword?: boolean;
  mode: "demo" | "live";
}

export type SyncConnectionState = "live" | "connecting" | "demo";

export interface SearchHit {
  id: string;
  item: MediaItem;
  matchedField: "title" | "idea_notes" | "checklist" | "excerpt" | "tag" | "domain";
  snippet: string;
  score: number;
}

export interface ToastItem {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: "default" | "accent" | "error";
  durationMs?: number;
}
