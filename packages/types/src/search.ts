import { z } from 'zod';
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_KINDS,
  ITEM_STATUSES,
  SOURCE_TYPES,
} from './constants.js';

export const SearchScopeSchema = z.enum([
  'all',
  'items',
  'transcripts',
  'highlights',
]);
export type SearchScope = z.infer<typeof SearchScopeSchema>;

export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(300),
  type: SearchScopeSchema.optional().default('all'),
  sourceType: z.enum(SOURCE_TYPES).optional(),
  status: z.enum(ITEM_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
export type SearchQuery = z.infer<typeof SearchQuerySchema>;

export const MediaItemHitSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  sourceType: z.enum(SOURCE_TYPES),
  status: z.enum(ITEM_STATUSES),
  authorName: z.string().nullable(),
  canonicalUrl: z.string().url(),
  coverUrl: z.string().url().nullable().optional(),
  coverBlurhash: z.string().nullable().optional(),
  durationSeconds: z.number().int().nonnegative().nullable().optional(),
  readTimeSeconds: z.number().int().nonnegative().nullable().optional(),
  snippet: z.string(),
  score: z.number().optional(),
});
export type MediaItemHit = z.infer<typeof MediaItemHitSchema>;

export const TranscriptHitSchema = z.object({
  id: z.string(),
  itemId: z.string().uuid(),
  title: z.string(),
  sourceType: z.enum(SOURCE_TYPES),
  coverUrl: z.string().url().nullable().optional(),
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  text: z.string(),
  highlightedSnippet: z.string().optional(),
  score: z.number().optional(),
});
export type TranscriptHit = z.infer<typeof TranscriptHitSchema>;

export const HighlightHitSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
  itemTitle: z.string(),
  sourceType: z.enum(SOURCE_TYPES),
  kind: z.enum(HIGHLIGHT_KINDS),
  color: z.enum(HIGHLIGHT_COLORS),
  quoteText: z.string(),
  note: z.string().nullable(),
  startOffsetOrSec: z.number().min(0),
  endOffsetOrSec: z.number().min(0),
  highlightedSnippet: z.string().optional(),
  score: z.number().optional(),
});
export type HighlightHit = z.infer<typeof HighlightHitSchema>;

export const SearchResultSchema = z.object({
  query: z.string(),
  engine: z.enum(['meilisearch', 'postgres_fallback']),
  processingTimeMs: z.number().nonnegative(),
  items: z.array(MediaItemHitSchema),
  transcripts: z.array(TranscriptHitSchema),
  highlights: z.array(HighlightHitSchema),
  totalHits: z.number().int().nonnegative(),
});
export type SearchResult = z.infer<typeof SearchResultSchema>;
