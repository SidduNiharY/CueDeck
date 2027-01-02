import { z } from 'zod';
import {
  CONTENT_SECTIONS,
  IDEA_PRIORITIES,
  IDEA_STATUSES,
  INGEST_STATUSES,
  SOURCE_TYPES,
  TIME_BUDGET_FILTERS,
} from './constants.js';
import { CollectionSchema, TagSchema } from './collections.js';

export const SourceTypeSchema = z.enum(SOURCE_TYPES);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const ContentSectionSchema = z.enum(CONTENT_SECTIONS);
export type ContentSection = z.infer<typeof ContentSectionSchema>;

export const IdeaStatusSchema = z.enum(IDEA_STATUSES);
export type IdeaStatus = z.infer<typeof IdeaStatusSchema>;

export const IdeaPrioritySchema = z.enum(IDEA_PRIORITIES);
export type IdeaPriority = z.infer<typeof IdeaPrioritySchema>;

export const IngestStatusSchema = z.enum(INGEST_STATUSES);
export type IngestStatus = z.infer<typeof IngestStatusSchema>;

export const TimeBudgetFilterSchema = z.enum(TIME_BUDGET_FILTERS);
export type TimeBudgetFilter = z.infer<typeof TimeBudgetFilterSchema>;

export const IdeaChecklistItemSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(500),
  done: z.boolean().default(false),
});
export type IdeaChecklistItem = z.infer<typeof IdeaChecklistItemSchema>;

/**
 * Lightweight preview + plain-text backup snapshot captured by the browser extension
 * or mobile Share Sheet (never used to mimic the source platform).
 */
export const ExtensionDomSnapshotSchema = z.object({
  title: z.string().max(500).optional(),
  authorName: z.string().max(200).optional(),
  authorHandle: z.string().max(120).optional(),
  authorAvatarUrl: z.string().url().optional(),
  coverUrl: z.string().url().optional(),
  savedExcerpt: z.string().max(10_000).optional(),
  rawText: z.string().max(20_000).optional(),
  publishedAt: z.string().datetime().optional(),
});
export type ExtensionDomSnapshot = z.infer<typeof ExtensionDomSnapshotSchema>;

export const MediaItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  sourceType: SourceTypeSchema,
  canonicalUrl: z.string().url(),
  originalUrl: z.string().url(),
  domain: z.string(),
  title: z.string(),
  authorName: z.string().nullable(),
  authorHandle: z.string().nullable(),
  authorAvatarKey: z.string().nullable(),
  authorAvatarUrl: z.string().url().nullable().optional(),
  coverImageKey: z.string().nullable(),
  coverUrl: z.string().url().nullable().optional(),
  coverBlurhash: z.string().nullable(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  readTimeSeconds: z.number().int().nonnegative().nullable(),
  savedExcerpt: z.string().nullable(),
  isIdea: z.boolean().default(false),
  ideaStatus: IdeaStatusSchema.default('saved'),
  ideaPriority: IdeaPrioritySchema.default('medium'),
  ideaNotes: z.string().default(''),
  ideaChecklist: z.array(IdeaChecklistItemSchema).default([]),
  repoUrl: z.string().url().nullable(),
  ingestStatus: IngestStatusSchema,
  ingestError: z.string().nullable(),
  tags: z.array(TagSchema).default([]),
  collections: z.array(CollectionSchema).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MediaItem = z.infer<typeof MediaItemSchema>;

const NullableOptionalUrlSchema = z
  .union([z.string().url().max(2048), z.literal(''), z.null()])
  .transform((v) => (v === '' ? null : v))
  .optional();

export const CreateItemDtoSchema = z.object({
  url: z.string().url().max(2048),
  sourceType: SourceTypeSchema.optional(),
  title: z.string().max(500).optional(),
  authorName: z.string().max(200).optional(),
  authorHandle: z.string().max(120).optional(),
  coverUrl: z.string().url().max(2048).optional(),
  savedExcerpt: z.string().max(10_000).optional(),
  rawText: z.string().max(20_000).optional(),
  snapshot: ExtensionDomSnapshotSchema.optional(),
  isIdea: z.boolean().optional().default(false),
  ideaStatus: IdeaStatusSchema.optional().default('saved'),
  ideaPriority: IdeaPrioritySchema.optional().default('medium'),
  ideaNotes: z.string().max(50_000).optional().default(''),
  ideaChecklist: z.array(IdeaChecklistItemSchema).max(100).optional(),
  repoUrl: NullableOptionalUrlSchema,
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type CreateItemDto = z.infer<typeof CreateItemDtoSchema>;

export const UpdateItemDtoSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  savedExcerpt: z.string().max(10_000).nullable().optional(),
  isIdea: z.boolean().optional(),
  ideaStatus: IdeaStatusSchema.optional(),
  ideaPriority: IdeaPrioritySchema.optional(),
  ideaNotes: z.string().max(50_000).optional(),
  ideaChecklist: z.array(IdeaChecklistItemSchema).max(100).optional(),
  repoUrl: NullableOptionalUrlSchema,
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type UpdateItemDto = z.infer<typeof UpdateItemDtoSchema>;

/**
 * Payload for `POST /api/v1/items/restore` supporting 5-second Undo after 1-click Done & Delete.
 */
export const RestoreItemDtoSchema = z.object({
  id: z.string().uuid(),
  item: MediaItemSchema.partial().optional(),
});
export type RestoreItemDto = z.infer<typeof RestoreItemDtoSchema>;

export const ItemSortFieldSchema = z.enum([
  'createdAt',
  'updatedAt',
  'duration',
  'title',
  'priority',
]);
export type ItemSortField = z.infer<typeof ItemSortFieldSchema>;

export const SortDirectionSchema = z.enum(['asc', 'desc']);
export type SortDirection = z.infer<typeof SortDirectionSchema>;

export const ItemFilterQuerySchema = z.object({
  section: ContentSectionSchema.optional(),
  sourceType: SourceTypeSchema.optional(),
  isIdea: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (typeof v === 'string' ? v === 'true' : v))
    .optional(),
  ideaStatus: IdeaStatusSchema.optional(),
  ideaPriority: IdeaPrioritySchema.optional(),
  timeBudget: TimeBudgetFilterSchema.optional(),
  collectionId: z.string().uuid().optional(),
  tagId: z.string().uuid().optional(),
  tag: z.string().optional(),
  ingestStatus: IngestStatusSchema.optional(),
  q: z.string().optional(),
  sortBy: ItemSortFieldSchema.optional().default('createdAt'),
  sortDir: SortDirectionSchema.optional().default('desc'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});
export type ItemFilterQuery = z.infer<typeof ItemFilterQuerySchema>;

export const PaginatedItemsResponseSchema = z.object({
  items: z.array(MediaItemSchema),
  nextCursor: z.string().nullable(),
  totalCount: z.number().int().nonnegative(),
});
export type PaginatedItemsResponse = z.infer<
  typeof PaginatedItemsResponseSchema
>;

export const IdeaExportFormatSchema = z.enum([
  'markdown',
  'obsidian',
  'notion',
  'json',
]);
export type IdeaExportFormat = z.infer<typeof IdeaExportFormatSchema>;

export const IdeaExportQuerySchema = z.object({
  format: IdeaExportFormatSchema.optional().default('markdown'),
  ideaStatus: IdeaStatusSchema.optional(),
  ideaPriority: IdeaPrioritySchema.optional(),
  sourceType: SourceTypeSchema.optional(),
  collectionId: z.string().uuid().optional(),
  tag: z.string().optional(),
});
export type IdeaExportQuery = z.infer<typeof IdeaExportQuerySchema>;

export const IdeaExportPayloadSchema = z.object({
  format: IdeaExportFormatSchema,
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  generatedAt: z.string().datetime(),
  itemCount: z.number().int().nonnegative(),
  content: z.string(),
});
export type IdeaExportPayload = z.infer<typeof IdeaExportPayloadSchema>;

export const MediaUploadResponseSchema = z.object({
  key: z.string().min(1),
  url: z.string().url(),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  blurhash: z.string().nullable().optional(),
});
export type MediaUploadResponse = z.infer<typeof MediaUploadResponseSchema>;

const KNOWN_BLOG_HOSTS = new Set([
  'medium.com',
  'dev.to',
  'substack.com',
  'hashnode.dev',
  'martinfowler.com',
  'overreacted.io',
  'jvns.ca',
  'kentcdodds.com',
  'joshwcomeau.com',
  'paulgraham.com',
  'netflixtechblog.com',
  'engineering.fb.com',
  'stripe.com',
  'blog.cloudflare.com',
  'vercel.com',
  'emilkowal.ski',
]);

const KNOWN_OTHER_HOSTS = new Set([
  'github.com',
  'gitlab.com',
  'npmjs.com',
  'crates.io',
  'figma.com',
  'linear.app',
  'notion.so',
  'producthunt.com',
  'news.ycombinator.com',
  'reddit.com',
  'arxiv.org',
]);

/**
 * Extracts a clean display domain (without leading `www.`) from a URL.
 */
export function extractDomainFromUrl(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Deterministic classifier mapping a saved URL to one of CueDeck v2's 6 source types:
 * `'youtube' | 'youtube_short' | 'blog' | 'linkedin' | 'x' | 'other'`.
 */
export function detectSourceTypeFromUrl(rawUrl: string): SourceType {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname.toLowerCase();

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtu.be'
    ) {
      if (path.startsWith('/shorts/')) {
        return 'youtube_short';
      }
      return 'youtube';
    }
    if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
      return 'linkedin';
    }
    if (
      host === 'x.com' ||
      host === 'twitter.com' ||
      host === 'mobile.twitter.com'
    ) {
      return 'x';
    }
    if (KNOWN_OTHER_HOSTS.has(host)) {
      return 'other';
    }
    if (
      KNOWN_BLOG_HOSTS.has(host) ||
      host.startsWith('blog.') ||
      host.endsWith('.substack.com') ||
      host.endsWith('.medium.com') ||
      host.endsWith('.hashnode.dev') ||
      host.endsWith('.github.io') ||
      /\/(blog|blogs|post|posts|article|articles|engineering|essay|essays|writing|notes)\b/.test(
        path,
      )
    ) {
      return 'blog';
    }
    return 'other';
  } catch {
    return 'other';
  }
}

/**
 * Maps a `SourceType` to its dedicated CueDeck v2 sidebar section.
 */
export function getSectionForSourceType(
  sourceType: SourceType,
): Exclude<ContentSection, 'ideas'> {
  switch (sourceType) {
    case 'youtube':
    case 'youtube_short':
      return 'videos';
    case 'blog':
      return 'blogs';
    case 'linkedin':
      return 'linkedin';
    case 'x':
      return 'x';
    case 'other':
      return 'other';
  }
}
