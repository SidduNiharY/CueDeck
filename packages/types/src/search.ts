import { z } from 'zod';
import {
  CONTENT_SECTIONS,
  IDEA_PRIORITIES,
  IDEA_STATUSES,
  SOURCE_TYPES,
} from './constants.js';

export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(300),
  section: z.enum(CONTENT_SECTIONS).optional(),
  sourceType: z.enum(SOURCE_TYPES).optional(),
  isIdea: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (typeof v === 'string' ? v === 'true' : v))
    .optional(),
  ideaStatus: z.enum(IDEA_STATUSES).optional(),
  ideaPriority: z.enum(IDEA_PRIORITIES).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
export type SearchQuery = z.infer<typeof SearchQuerySchema>;

export const SearchMatchedFieldSchema = z.enum([
  'title',
  'domain',
  'author_name',
  'tags',
  'idea_notes',
  'idea_checklist_text',
  'saved_excerpt',
]);
export type SearchMatchedField = z.infer<typeof SearchMatchedFieldSchema>;

export const MediaItemHitSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  domain: z.string(),
  sourceType: z.enum(SOURCE_TYPES),
  authorName: z.string().nullable(),
  canonicalUrl: z.string().url(),
  coverUrl: z.string().url().nullable().optional(),
  coverBlurhash: z.string().nullable().optional(),
  durationSeconds: z.number().int().nonnegative().nullable().optional(),
  readTimeSeconds: z.number().int().nonnegative().nullable().optional(),
  isIdea: z.boolean().default(false),
  ideaStatus: z.enum(IDEA_STATUSES).default('saved'),
  ideaPriority: z.enum(IDEA_PRIORITIES).default('medium'),
  tags: z.array(z.string()).default([]),
  snippet: z.string(),
  matchedField: SearchMatchedFieldSchema.optional(),
  score: z.number().optional(),
});
export type MediaItemHit = z.infer<typeof MediaItemHitSchema>;

export const SearchResultSchema = z.object({
  query: z.string(),
  engine: z.enum(['meilisearch', 'postgres_fallback']),
  processingTimeMs: z.number().nonnegative(),
  items: z.array(MediaItemHitSchema),
  totalHits: z.number().int().nonnegative(),
});
export type SearchResult = z.infer<typeof SearchResultSchema>;
