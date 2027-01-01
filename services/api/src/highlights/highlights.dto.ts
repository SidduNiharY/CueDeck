import { z } from 'zod';

export const highlightKindSchema = z.enum(['text', 'video_timestamp']);
export const highlightColorSchema = z.enum([
  'amber',
  'emerald',
  'sky',
  'rose',
  'violet',
]);
export const highlightSourceTypeSchema = z.enum([
  'youtube',
  'youtube_short',
  'linkedin',
  'x',
  'blog',
]);

export const createHighlightSchema = z.object({
  itemId: z.string().uuid(),
  kind: highlightKindSchema,
  quoteText: z.string().trim().min(1).max(10_000),
  note: z.string().max(10_000).nullable().optional(),
  color: highlightColorSchema.optional().default('amber'),
  startOffsetOrSec: z.number().min(0),
  endOffsetOrSec: z.number().min(0),
});
export type CreateHighlightDto = z.infer<typeof createHighlightSchema>;

export const updateHighlightSchema = z.object({
  quoteText: z.string().trim().min(1).max(10_000).optional(),
  note: z.string().max(10_000).nullable().optional(),
  color: highlightColorSchema.optional(),
  startOffsetOrSec: z.number().min(0).optional(),
  endOffsetOrSec: z.number().min(0).optional(),
});
export type UpdateHighlightDto = z.infer<typeof updateHighlightSchema>;

export const listHighlightsQuerySchema = z.object({
  itemId: z.string().uuid().optional(),
  kind: highlightKindSchema.optional(),
  color: highlightColorSchema.optional(),
  sourceType: highlightSourceTypeSchema.optional(),
  tag: z.string().trim().optional(),
  q: z.string().trim().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
});
export type ListHighlightsQueryDto = z.infer<typeof listHighlightsQuerySchema>;

export const exportHighlightsQuerySchema = z.object({
  format: z
    .enum(['markdown', 'obsidian', 'notion', 'json'])
    .optional()
    .default('markdown'),
  itemId: z.string().uuid().optional(),
  kind: highlightKindSchema.optional(),
  color: highlightColorSchema.optional(),
  tag: z.string().trim().optional(),
});
export type ExportHighlightsQueryDto = z.infer<
  typeof exportHighlightsQuerySchema
>;
