import { z } from 'zod';

export const sourceTypeSchema = z.enum([
  'youtube',
  'youtube_short',
  'linkedin',
  'x',
  'blog',
]);

export const itemStatusSchema = z.enum([
  'inbox',
  'queued',
  'archived',
  'snoozed',
  'cold',
]);

export const ingestStatusSchema = z.enum([
  'pending',
  'ready',
  'partial',
  'failed',
]);

export const timeBudgetSchema = z.enum(['quick', 'break', 'deep']);

export const extensionSnapshotSchema = z.object({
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

export const createItemSchema = z.object({
  url: z.string().trim().url().max(2048),
  sourceType: sourceTypeSchema.optional(),
  title: z.string().max(500).optional(),
  authorName: z.string().max(200).optional(),
  authorHandle: z.string().max(120).optional(),
  coverUrl: z.string().url().optional(),
  previewExcerpt: z.string().max(1000).optional(),
  rawHtml: z.string().max(2_000_000).optional(),
  rawText: z.string().max(500_000).optional(),
  mediaUrls: z.array(z.string().url()).max(20).optional(),
  snapshot: extensionSnapshotSchema.optional(),
  status: itemStatusSchema.optional().default('inbox'),
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type CreateItemDto = z.infer<typeof createItemSchema>;

export const updateItemSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  status: itemStatusSchema.optional(),
  snoozedUntil: z.string().datetime().nullable().optional(),
  previewExcerpt: z.string().max(1000).nullable().optional(),
  readerMarkdown: z.string().nullable().optional(),
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type UpdateItemDto = z.infer<typeof updateItemSchema>;

export const triageItemSchema = z.object({
  status: itemStatusSchema,
  snoozedUntil: z.string().datetime().nullable().optional(),
});
export type TriageItemDto = z.infer<typeof triageItemSchema>;

export const snoozeItemSchema = z.object({
  snoozedUntil: z.string().datetime(),
});
export type SnoozeItemDto = z.infer<typeof snoozeItemSchema>;

export const batchTriageSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1).max(100),
  status: itemStatusSchema,
  snoozedUntil: z.string().datetime().nullable().optional(),
});
export type BatchTriageDto = z.infer<typeof batchTriageSchema>;

export const listItemsQuerySchema = z.object({
  status: itemStatusSchema.optional(),
  sourceType: sourceTypeSchema.optional(),
  timeBudget: timeBudgetSchema.optional(),
  budget: timeBudgetSchema.optional(), // alias supported alongside timeBudget
  collectionId: z.string().uuid().optional(),
  tagId: z.string().uuid().optional(),
  tag: z.string().trim().optional(),
  ingestStatus: ingestStatusSchema.optional(),
  q: z.string().trim().optional(),
  sortBy: z
    .enum(['createdAt', 'updatedAt', 'duration', 'title'])
    .optional()
    .default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});
export type ListItemsQueryDto = z.infer<typeof listItemsQuerySchema>;
