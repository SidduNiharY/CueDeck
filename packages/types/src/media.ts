import { z } from 'zod';
import {
  INGEST_STATUSES,
  ITEM_STATUSES,
  SOURCE_TYPES,
  TIME_BUDGET_FILTERS,
} from './constants.js';
import { CollectionSchema, TagSchema } from './collections.js';
import { PlaybackProgressSchema } from './playback.js';

export const SourceTypeSchema = z.enum(SOURCE_TYPES);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const ItemStatusSchema = z.enum(ITEM_STATUSES);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const IngestStatusSchema = z.enum(INGEST_STATUSES);
export type IngestStatus = z.infer<typeof IngestStatusSchema>;

export const TimeBudgetFilterSchema = z.enum(TIME_BUDGET_FILTERS);
export type TimeBudgetFilter = z.infer<typeof TimeBudgetFilterSchema>;

export const MediaChapterSchema = z.object({
  title: z.string().min(1),
  startSec: z.number().min(0),
  endSec: z.number().min(0).optional(),
});
export type MediaChapter = z.infer<typeof MediaChapterSchema>;

export const TranscriptSegmentSchema = z.object({
  index: z.number().int().nonnegative().optional(),
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  text: z.string(),
  speaker: z.string().nullable().optional(),
});
export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const ExtensionDomSnapshotSchema = z.object({
  rawHtml: z.string().max(2_000_000).optional(),
  rawText: z.string().max(500_000).optional(),
  title: z.string().max(500).optional(),
  authorName: z.string().max(200).optional(),
  authorHandle: z.string().max(120).optional(),
  authorAvatarUrl: z.string().url().optional(),
  coverUrl: z.string().url().optional(),
  mediaUrls: z.array(z.string().url()).max(20).optional(),
  previewExcerpt: z.string().max(1000).optional(),
  publishedAt: z.string().datetime().optional(),
});
export type ExtensionDomSnapshot = z.infer<typeof ExtensionDomSnapshotSchema>;

export const MediaItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  sourceType: SourceTypeSchema,
  canonicalUrl: z.string().url(),
  originalUrl: z.string().url(),
  title: z.string(),
  authorName: z.string().nullable(),
  authorHandle: z.string().nullable(),
  authorAvatarKey: z.string().nullable(),
  authorAvatarUrl: z.string().url().nullable().optional(),
  previewExcerpt: z.string().nullable(),
  coverImageKey: z.string().nullable(),
  coverUrl: z.string().url().nullable().optional(),
  coverBlurhash: z.string().nullable(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  readTimeSeconds: z.number().int().nonnegative().nullable(),
  readerMarkdown: z.string().nullable(),
  chapters: z.array(MediaChapterSchema).default([]),
  transcript: z.array(TranscriptSegmentSchema).default([]),
  mediaKeys: z.array(z.string()).default([]),
  mediaUrls: z.array(z.string().url()).default([]),
  status: ItemStatusSchema,
  snoozedUntil: z.string().datetime().nullable(),
  ingestStatus: IngestStatusSchema,
  ingestError: z.string().nullable(),
  playbackProgress: PlaybackProgressSchema.nullable().optional(),
  highlightsCount: z.number().int().nonnegative().default(0),
  tags: z.array(TagSchema).default([]),
  collections: z.array(CollectionSchema).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MediaItem = z.infer<typeof MediaItemSchema>;

export const CreateItemDtoSchema = z.object({
  url: z.string().url().max(2048),
  sourceType: SourceTypeSchema.optional(),
  title: z.string().max(500).optional(),
  authorName: z.string().max(200).optional(),
  authorHandle: z.string().max(120).optional(),
  coverUrl: z.string().url().optional(),
  previewExcerpt: z.string().max(1000).optional(),
  rawHtml: z.string().max(2_000_000).optional(),
  rawText: z.string().max(500_000).optional(),
  mediaUrls: z.array(z.string().url()).max(20).optional(),
  snapshot: ExtensionDomSnapshotSchema.optional(),
  status: ItemStatusSchema.optional().default('inbox'),
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type CreateItemDto = z.infer<typeof CreateItemDtoSchema>;

export const UpdateItemDtoSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  status: ItemStatusSchema.optional(),
  snoozedUntil: z.string().datetime().nullable().optional(),
  previewExcerpt: z.string().max(1000).nullable().optional(),
  readerMarkdown: z.string().nullable().optional(),
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type UpdateItemDto = z.infer<typeof UpdateItemDtoSchema>;

export const SnoozeItemDtoSchema = z.object({
  snoozedUntil: z.string().datetime(),
});
export type SnoozeItemDto = z.infer<typeof SnoozeItemDtoSchema>;

export const BatchTriageDtoSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1).max(100),
  status: ItemStatusSchema,
  snoozedUntil: z.string().datetime().nullable().optional(),
});
export type BatchTriageDto = z.infer<typeof BatchTriageDtoSchema>;

export const ItemSortFieldSchema = z.enum([
  'createdAt',
  'updatedAt',
  'duration',
  'title',
]);
export type ItemSortField = z.infer<typeof ItemSortFieldSchema>;

export const SortDirectionSchema = z.enum(['asc', 'desc']);
export type SortDirection = z.infer<typeof SortDirectionSchema>;

export const ItemFilterQuerySchema = z.object({
  status: ItemStatusSchema.optional(),
  sourceType: SourceTypeSchema.optional(),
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

export const MediaUploadResponseSchema = z.object({
  key: z.string().min(1),
  url: z.string().url(),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  blurhash: z.string().nullable().optional(),
});
export type MediaUploadResponse = z.infer<typeof MediaUploadResponseSchema>;

/**
 * Helper to detect a CueDeck SourceType from a URL.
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
    return 'blog';
  } catch {
    return 'blog';
  }
}
