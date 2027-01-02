import { z } from 'zod';

export const sourceTypeSchema = z.enum([
  'youtube',
  'youtube_short',
  'blog',
  'linkedin',
  'x',
  'other',
]);

export const contentSectionSchema = z.enum([
  'videos',
  'blogs',
  'linkedin',
  'x',
  'other',
  'ideas',
]);

export const ideaStatusSchema = z.enum([
  'saved',
  'planned',
  'building',
  'implemented',
]);

export const ideaPrioritySchema = z.enum(['low', 'medium', 'high']);

export const ingestStatusSchema = z.enum([
  'pending',
  'ready',
  'partial',
  'failed',
]);

export const timeBudgetSchema = z.enum(['quick', 'break', 'deep']);

export const ideaChecklistItemSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(500),
  done: z.boolean().default(false),
});

const nullableOptionalUrlSchema = z
  .union([z.string().trim().url().max(2048), z.literal(''), z.null()])
  .transform((v) => (v === '' ? null : v))
  .optional();

export const extensionSnapshotSchema = z.object({
  title: z.string().max(500).optional(),
  authorName: z.string().max(200).optional(),
  authorHandle: z.string().max(120).optional(),
  authorAvatarUrl: z.string().url().optional(),
  coverUrl: z.string().url().optional(),
  savedExcerpt: z.string().max(10_000).optional(),
  rawText: z.string().max(20_000).optional(),
  publishedAt: z.string().datetime().optional(),
});

export const createItemSchema = z.object({
  url: z.string().trim().url().max(2048),
  sourceType: sourceTypeSchema.optional(),
  title: z.string().max(500).optional(),
  authorName: z.string().max(200).optional(),
  authorHandle: z.string().max(120).optional(),
  coverUrl: z.string().url().max(2048).optional(),
  savedExcerpt: z.string().max(10_000).optional(),
  rawText: z.string().max(20_000).optional(),
  snapshot: extensionSnapshotSchema.optional(),
  isIdea: z.boolean().optional().default(false),
  ideaStatus: ideaStatusSchema.optional().default('saved'),
  ideaPriority: ideaPrioritySchema.optional().default('medium'),
  ideaNotes: z.string().max(50_000).optional().default(''),
  ideaChecklist: z.array(ideaChecklistItemSchema).max(100).optional(),
  repoUrl: nullableOptionalUrlSchema,
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type CreateItemDto = z.infer<typeof createItemSchema>;

export const updateItemSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  savedExcerpt: z.string().max(10_000).nullable().optional(),
  isIdea: z.boolean().optional(),
  ideaStatus: ideaStatusSchema.optional(),
  ideaPriority: ideaPrioritySchema.optional(),
  ideaNotes: z.string().max(50_000).optional(),
  ideaChecklist: z.array(ideaChecklistItemSchema).max(100).optional(),
  repoUrl: nullableOptionalUrlSchema,
  collectionIds: z.array(z.string().uuid()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(50)).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).optional(),
});
export type UpdateItemDto = z.infer<typeof updateItemSchema>;

export const restoreItemSchema = z.object({
  id: z.string().uuid(),
  item: z
    .object({
      sourceType: sourceTypeSchema.optional(),
      canonicalUrl: z.string().url().optional(),
      originalUrl: z.string().url().optional(),
      domain: z.string().optional(),
      title: z.string().optional(),
      authorName: z.string().nullable().optional(),
      authorHandle: z.string().nullable().optional(),
      authorAvatarKey: z.string().nullable().optional(),
      coverImageKey: z.string().nullable().optional(),
      coverUrl: z.string().url().nullable().optional(),
      coverBlurhash: z.string().nullable().optional(),
      durationSeconds: z.number().int().nonnegative().nullable().optional(),
      readTimeSeconds: z.number().int().nonnegative().nullable().optional(),
      savedExcerpt: z.string().nullable().optional(),
      isIdea: z.boolean().optional(),
      ideaStatus: ideaStatusSchema.optional(),
      ideaPriority: ideaPrioritySchema.optional(),
      ideaNotes: z.string().optional(),
      ideaChecklist: z.array(ideaChecklistItemSchema).optional(),
      repoUrl: nullableOptionalUrlSchema,
      ingestStatus: ingestStatusSchema.optional(),
      ingestError: z.string().nullable().optional(),
      collectionIds: z.array(z.string().uuid()).optional(),
      tagNames: z.array(z.string()).optional(),
    })
    .optional(),
});
export type RestoreItemDto = z.infer<typeof restoreItemSchema>;

export const listItemsQuerySchema = z.object({
  section: contentSectionSchema.optional(),
  sourceType: sourceTypeSchema.optional(),
  isIdea: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (typeof v === 'string' ? v === 'true' : v))
    .optional(),
  ideaStatus: ideaStatusSchema.optional(),
  ideaPriority: ideaPrioritySchema.optional(),
  timeBudget: timeBudgetSchema.optional(),
  budget: timeBudgetSchema.optional(), // alias supported alongside timeBudget
  collectionId: z.string().uuid().optional(),
  tagId: z.string().uuid().optional(),
  tag: z.string().trim().optional(),
  ingestStatus: ingestStatusSchema.optional(),
  q: z.string().trim().optional(),
  sortBy: z
    .enum(['createdAt', 'updatedAt', 'duration', 'title', 'priority'])
    .optional()
    .default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});
export type ListItemsQueryDto = z.infer<typeof listItemsQuerySchema>;

export const ideaExportQuerySchema = z.object({
  format: z
    .enum(['markdown', 'obsidian', 'notion', 'json'])
    .optional()
    .default('markdown'),
  ideaStatus: ideaStatusSchema.optional(),
  ideaPriority: ideaPrioritySchema.optional(),
  sourceType: sourceTypeSchema.optional(),
  collectionId: z.string().uuid().optional(),
  tag: z.string().trim().optional(),
});
export type IdeaExportQueryDto = z.infer<typeof ideaExportQuerySchema>;
