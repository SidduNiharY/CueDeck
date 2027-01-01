import { z } from 'zod';
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_KINDS,
  SOURCE_TYPES,
} from './constants.js';

export const HighlightKindSchema = z.enum(HIGHLIGHT_KINDS);
export type HighlightKind = z.infer<typeof HighlightKindSchema>;

export const HighlightColorSchema = z.enum(HIGHLIGHT_COLORS);
export type HighlightColor = z.infer<typeof HighlightColorSchema>;

export const HighlightSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
  userId: z.string().uuid(),
  kind: HighlightKindSchema,
  quoteText: z.string().min(1),
  note: z.string().nullable(),
  color: HighlightColorSchema,
  startOffsetOrSec: z.number().min(0),
  endOffsetOrSec: z.number().min(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Highlight = z.infer<typeof HighlightSchema>;

export const HighlightItemContextSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  sourceType: z.enum(SOURCE_TYPES),
  canonicalUrl: z.string().url(),
  authorName: z.string().nullable(),
  coverUrl: z.string().url().nullable().optional(),
  tags: z.array(z.string()).default([]),
});
export type HighlightItemContext = z.infer<typeof HighlightItemContextSchema>;

export const HighlightWithItemSchema = HighlightSchema.extend({
  item: HighlightItemContextSchema,
});
export type HighlightWithItem = z.infer<typeof HighlightWithItemSchema>;

export const CreateHighlightDtoSchema = z.object({
  itemId: z.string().uuid(),
  kind: HighlightKindSchema,
  quoteText: z.string().trim().min(1).max(10_000),
  note: z.string().max(10_000).nullable().optional(),
  color: HighlightColorSchema.optional().default('amber'),
  startOffsetOrSec: z.number().min(0),
  endOffsetOrSec: z.number().min(0),
});
export type CreateHighlightDto = z.infer<typeof CreateHighlightDtoSchema>;

export const UpdateHighlightDtoSchema = z.object({
  quoteText: z.string().trim().min(1).max(10_000).optional(),
  note: z.string().max(10_000).nullable().optional(),
  color: HighlightColorSchema.optional(),
  startOffsetOrSec: z.number().min(0).optional(),
  endOffsetOrSec: z.number().min(0).optional(),
});
export type UpdateHighlightDto = z.infer<typeof UpdateHighlightDtoSchema>;

export const HighlightFilterQuerySchema = z.object({
  itemId: z.string().uuid().optional(),
  kind: HighlightKindSchema.optional(),
  color: HighlightColorSchema.optional(),
  sourceType: z.enum(SOURCE_TYPES).optional(),
  tag: z.string().optional(),
  q: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
});
export type HighlightFilterQuery = z.infer<typeof HighlightFilterQuerySchema>;

export const HighlightExportFormatSchema = z.enum([
  'markdown',
  'obsidian',
  'notion',
  'json',
]);
export type HighlightExportFormat = z.infer<typeof HighlightExportFormatSchema>;

export const HighlightExportQuerySchema = z.object({
  format: HighlightExportFormatSchema.optional().default('markdown'),
  itemId: z.string().uuid().optional(),
  kind: HighlightKindSchema.optional(),
  color: HighlightColorSchema.optional(),
  tag: z.string().optional(),
});
export type HighlightExportQuery = z.infer<typeof HighlightExportQuerySchema>;

export const HighlightExportPayloadSchema = z.object({
  format: HighlightExportFormatSchema,
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  generatedAt: z.string().datetime(),
  itemCount: z.number().int().nonnegative(),
  highlightCount: z.number().int().nonnegative(),
  content: z.string(),
});
export type HighlightExportPayload = z.infer<
  typeof HighlightExportPayloadSchema
>;
