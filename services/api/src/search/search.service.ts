import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { MeiliSearch } from 'meilisearch';
import { loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import {
  HighlightRow,
  highlights,
  ItemStatus,
  MediaItemRow,
  mediaItems,
  SourceType,
} from '../database/schema';
import { StorageService } from '../storage/storage.service';
import { MetricsService } from '../telemetry/metrics.service';

export const INDEX_MEDIA_ITEMS = 'media_items';
export const INDEX_TRANSCRIPTS = 'transcripts';
export const INDEX_HIGHLIGHTS = 'highlights';

export type SearchScope = 'all' | 'items' | 'transcripts' | 'highlights';

export interface SearchQueryInput {
  q: string;
  type: SearchScope;
  sourceType?: SourceType;
  status?: ItemStatus;
  limit: number;
}

export interface MediaItemHitView {
  id: string;
  title: string;
  sourceType: SourceType;
  status: ItemStatus;
  authorName: string | null;
  canonicalUrl: string;
  coverUrl: string | null;
  coverBlurhash: string | null;
  durationSeconds: number | null;
  readTimeSeconds: number | null;
  snippet: string;
  score?: number;
}

export interface TranscriptHitView {
  id: string;
  itemId: string;
  title: string;
  sourceType: SourceType;
  coverUrl: string | null;
  startSec: number;
  endSec: number;
  text: string;
  highlightedSnippet?: string;
  score?: number;
}

export interface HighlightHitView {
  id: string;
  itemId: string;
  itemTitle: string;
  sourceType: SourceType;
  kind: HighlightRow['kind'];
  color: HighlightRow['color'];
  quoteText: string;
  note: string | null;
  startOffsetOrSec: number;
  endOffsetOrSec: number;
  highlightedSnippet?: string;
  score?: number;
}

export interface SearchResultView {
  query: string;
  engine: 'meilisearch' | 'postgres_fallback';
  processingTimeMs: number;
  items: MediaItemHitView[];
  transcripts: TranscriptHitView[];
  highlights: HighlightHitView[];
  totalHits: number;
}

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);
  private readonly client: MeiliSearch;

  constructor(
    private readonly database: DatabaseService,
    private readonly storage: StorageService,
    private readonly metrics: MetricsService,
  ) {
    const config = loadConfig();
    this.client = new MeiliSearch({
      host: config.meilisearchUrl,
      apiKey: config.meilisearchKey,
    });
  }

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    await this.configureIndexes().catch((err: Error) => {
      this.logger.warn(
        `Meilisearch index configuration skipped (${err.message}); PostgreSQL fallback active`,
      );
    });
  }

  async configureIndexes(): Promise<void> {
    await Promise.all([
      this.client
        .index(INDEX_MEDIA_ITEMS)
        .updateFilterableAttributes(['user_id', 'source_type', 'status']),
      this.client
        .index(INDEX_TRANSCRIPTS)
        .updateFilterableAttributes(['user_id', 'item_id', 'source_type']),
      this.client
        .index(INDEX_HIGHLIGHTS)
        .updateFilterableAttributes(['user_id', 'item_id', 'kind', 'color', 'source_type']),
    ]);
  }

  async search(
    userId: string,
    query: SearchQueryInput,
  ): Promise<SearchResultView> {
    const startedAt = Date.now();
    try {
      const result = await this.searchMeilisearch(userId, query, startedAt);
      this.metrics.searchDurationSeconds.observe(
        { engine: 'meilisearch' },
        (Date.now() - startedAt) / 1000,
      );
      this.metrics.cuedeckSearchDurationSeconds.observe(
        { engine: 'meilisearch' },
        (Date.now() - startedAt) / 1000,
      );
      return result;
    } catch (err) {
      this.logger.warn(
        `Meilisearch search failed (${(err as Error).message}); using PostgreSQL ILIKE fallback`,
      );
      const fallback = await this.searchPostgresFallback(
        userId,
        query,
        startedAt,
      );
      this.metrics.searchDurationSeconds.observe(
        { engine: 'postgres_fallback' },
        (Date.now() - startedAt) / 1000,
      );
      this.metrics.cuedeckSearchDurationSeconds.observe(
        { engine: 'postgres_fallback' },
        (Date.now() - startedAt) / 1000,
      );
      return fallback;
    }
  }

  private async searchMeilisearch(
    userId: string,
    query: SearchQueryInput,
    startedAt: number,
  ): Promise<SearchResultView> {
    const escapedUser = userId.replace(/"/g, '\\"');
    const itemFilters = [`user_id = "${escapedUser}"`];
    if (query.sourceType) itemFilters.push(`source_type = "${query.sourceType}"`);
    if (query.status) itemFilters.push(`status = "${query.status}"`);

    const transcriptFilters = [`user_id = "${escapedUser}"`];
    if (query.sourceType) {
      transcriptFilters.push(`source_type = "${query.sourceType}"`);
    }

    const highlightFilters = [`user_id = "${escapedUser}"`];
    if (query.sourceType) {
      highlightFilters.push(`source_type = "${query.sourceType}"`);
    }

    const wantItems = query.type === 'all' || query.type === 'items';
    const wantTranscripts = query.type === 'all' || query.type === 'transcripts';
    const wantHighlights = query.type === 'all' || query.type === 'highlights';

    const [itemsRes, transcriptsRes, highlightsRes] = await Promise.all([
      wantItems
        ? this.client.index(INDEX_MEDIA_ITEMS).search(query.q, {
            limit: query.limit,
            filter: itemFilters.join(' AND '),
            attributesToCrop: ['preview_excerpt', 'reader_markdown'],
            cropLength: 180,
            attributesToHighlight: ['title', 'preview_excerpt', 'reader_markdown'],
          })
        : Promise.resolve({ hits: [] }),
      wantTranscripts
        ? this.client.index(INDEX_TRANSCRIPTS).search(query.q, {
            limit: query.limit,
            filter: transcriptFilters.join(' AND '),
            attributesToHighlight: ['text'],
          })
        : Promise.resolve({ hits: [] }),
      wantHighlights
        ? this.client.index(INDEX_HIGHLIGHTS).search(query.q, {
            limit: query.limit,
            filter: highlightFilters.join(' AND '),
            attributesToHighlight: ['quote_text', 'note'],
          })
        : Promise.resolve({ hits: [] }),
    ]);

    const items: MediaItemHitView[] = (
      itemsRes.hits as Array<Record<string, unknown>>
    ).map((h) => {
      const formatted = h._formatted as Record<string, string> | undefined;
      return {
        id: String(h.id),
        title: String(h.title || h.canonical_url || 'Untitled'),
        sourceType: (h.source_type as SourceType) || 'blog',
        status: (h.status as ItemStatus) || 'inbox',
        authorName: h.author_name ? String(h.author_name) : null,
        canonicalUrl: String(h.canonical_url || ''),
        coverUrl: this.storage.resolvePublicUrl(
          (h.cover_image_key as string | null) ?? null,
        ),
        coverBlurhash: h.cover_blurhash ? String(h.cover_blurhash) : null,
        durationSeconds:
          typeof h.duration_seconds === 'number' ? h.duration_seconds : null,
        readTimeSeconds:
          typeof h.read_time_seconds === 'number' ? h.read_time_seconds : null,
        snippet:
          formatted?.preview_excerpt ||
          formatted?.reader_markdown ||
          String(h.preview_excerpt || ''),
      };
    });

    const transcripts: TranscriptHitView[] = (
      transcriptsRes.hits as Array<Record<string, unknown>>
    ).map((h) => {
      const formatted = h._formatted as Record<string, string> | undefined;
      return {
        id: String(h.id),
        itemId: String(h.item_id),
        title: String(h.title || 'Untitled Video'),
        sourceType: (h.source_type as SourceType) || 'youtube',
        coverUrl: this.storage.resolvePublicUrl(
          (h.cover_image_key as string | null) ?? null,
        ),
        startSec: Number(h.start_sec ?? 0),
        endSec: Number(h.end_sec ?? 0),
        text: String(h.text || ''),
        highlightedSnippet: formatted?.text || String(h.text || ''),
      };
    });

    const highlightHits: HighlightHitView[] = (
      highlightsRes.hits as Array<Record<string, unknown>>
    ).map((h) => {
      const formatted = h._formatted as Record<string, string> | undefined;
      return {
        id: String(h.id),
        itemId: String(h.item_id),
        itemTitle: String(h.item_title || 'Untitled'),
        sourceType: (h.source_type as SourceType) || 'blog',
        kind: (h.kind as HighlightRow['kind']) || 'text',
        color: (h.color as HighlightRow['color']) || 'amber',
        quoteText: String(h.quote_text || ''),
        note: h.note ? String(h.note) : null,
        startOffsetOrSec: Number(h.start_offset_or_sec ?? 0),
        endOffsetOrSec: Number(h.end_offset_or_sec ?? 0),
        highlightedSnippet: formatted?.quote_text || String(h.quote_text || ''),
      };
    });

    return {
      query: query.q,
      engine: 'meilisearch',
      processingTimeMs: Date.now() - startedAt,
      items,
      transcripts,
      highlights: highlightHits,
      totalHits: items.length + transcripts.length + highlightHits.length,
    };
  }

  async searchPostgresFallback(
    userId: string,
    query: SearchQueryInput,
    startedAt = Date.now(),
  ): Promise<SearchResultView> {
    const pattern = `%${query.q}%`;
    const needle = query.q.toLowerCase();

    const wantItems = query.type === 'all' || query.type === 'items';
    const wantTranscripts = query.type === 'all' || query.type === 'transcripts';
    const wantHighlights = query.type === 'all' || query.type === 'highlights';

    let itemHits: MediaItemHitView[] = [];
    if (wantItems) {
      const itemConditions = [
        eq(mediaItems.userId, userId),
        or(
          ilike(mediaItems.title, pattern),
          ilike(mediaItems.previewExcerpt, pattern),
          ilike(mediaItems.readerMarkdown, pattern),
          ilike(mediaItems.authorName, pattern),
          ilike(mediaItems.canonicalUrl, pattern),
        ),
      ];
      if (query.sourceType) {
        itemConditions.push(eq(mediaItems.sourceType, query.sourceType));
      }
      if (query.status) {
        itemConditions.push(eq(mediaItems.status, query.status));
      }

      const matchedItems = await this.database.db
        .select()
        .from(mediaItems)
        .where(and(...itemConditions))
        .orderBy(desc(mediaItems.createdAt))
        .limit(query.limit);

      itemHits = matchedItems.map((row) => ({
        id: row.id,
        title: row.title || row.canonicalUrl,
        sourceType: row.sourceType,
        status: row.status,
        authorName: row.authorName ?? null,
        canonicalUrl: row.canonicalUrl,
        coverUrl: this.storage.resolvePublicUrl(row.coverImageKey),
        coverBlurhash: row.coverBlurhash ?? null,
        durationSeconds: row.durationSeconds ?? null,
        readTimeSeconds: row.readTimeSeconds ?? null,
        snippet: this.buildSnippet(
          row.previewExcerpt || row.readerMarkdown || row.title || '',
          needle,
        ),
      }));
    }

    const transcriptHits: TranscriptHitView[] = [];
    if (wantTranscripts) {
      const tConditions = [eq(mediaItems.userId, userId)];
      if (query.sourceType) {
        tConditions.push(eq(mediaItems.sourceType, query.sourceType));
      }
      const candidateItems = await this.database.db
        .select()
        .from(mediaItems)
        .where(and(...tConditions))
        .orderBy(desc(mediaItems.createdAt))
        .limit(100);

      for (const item of candidateItems) {
        const segments = item.transcriptJson || [];
        for (let idx = 0; idx < segments.length; idx++) {
          const seg = segments[idx];
          if (seg.text && seg.text.toLowerCase().includes(needle)) {
            transcriptHits.push({
              id: `${item.id}_${idx}`,
              itemId: item.id,
              title: item.title || item.canonicalUrl,
              sourceType: item.sourceType,
              coverUrl: this.storage.resolvePublicUrl(item.coverImageKey),
              startSec: seg.startSec,
              endSec: seg.endSec,
              text: seg.text,
              highlightedSnippet: seg.text,
            });
            if (transcriptHits.length >= query.limit) break;
          }
        }
        if (transcriptHits.length >= query.limit) break;
      }
    }

    let highlightHits: HighlightHitView[] = [];
    if (wantHighlights) {
      const hRows = await this.database.db
        .select({
          highlight: highlights,
          itemTitle: mediaItems.title,
          itemUrl: mediaItems.canonicalUrl,
          sourceType: mediaItems.sourceType,
        })
        .from(highlights)
        .innerJoin(mediaItems, eq(highlights.itemId, mediaItems.id))
        .where(
          and(
            eq(highlights.userId, userId),
            query.sourceType
              ? eq(mediaItems.sourceType, query.sourceType)
              : undefined,
            or(
              ilike(highlights.quoteText, pattern),
              ilike(highlights.note, pattern),
            ),
          ),
        )
        .orderBy(desc(highlights.createdAt))
        .limit(query.limit);

      highlightHits = hRows.map((row) => ({
        id: row.highlight.id,
        itemId: row.highlight.itemId,
        itemTitle: row.itemTitle || row.itemUrl,
        sourceType: row.sourceType,
        kind: row.highlight.kind,
        color: row.highlight.color,
        quoteText: row.highlight.quoteText,
        note: row.highlight.note ?? null,
        startOffsetOrSec: row.highlight.startOffsetOrSec,
        endOffsetOrSec: row.highlight.endOffsetOrSec,
        highlightedSnippet: row.highlight.quoteText,
      }));
    }

    return {
      query: query.q,
      engine: 'postgres_fallback',
      processingTimeMs: Date.now() - startedAt,
      items: itemHits,
      transcripts: transcriptHits,
      highlights: highlightHits,
      totalHits: itemHits.length + transcriptHits.length + highlightHits.length,
    };
  }

  async indexMediaItem(item: MediaItemRow): Promise<void> {
    try {
      await this.client.index(INDEX_MEDIA_ITEMS).addDocuments([
        {
          id: item.id,
          user_id: item.userId,
          source_type: item.sourceType,
          status: item.status,
          canonical_url: item.canonicalUrl,
          title: item.title || item.canonicalUrl,
          author_name: item.authorName,
          preview_excerpt: item.previewExcerpt,
          reader_markdown: item.readerMarkdown,
          cover_image_key: item.coverImageKey,
          cover_blurhash: item.coverBlurhash,
          duration_seconds: item.durationSeconds,
          read_time_seconds: item.readTimeSeconds,
          created_at: item.createdAt.toISOString(),
        },
      ]);
    } catch {
      return;
    }
  }

  async removeMediaItem(itemId: string): Promise<void> {
    try {
      await this.client.index(INDEX_MEDIA_ITEMS).deleteDocument(itemId);
    } catch {
      return;
    }
  }

  async indexHighlight(
    highlight: HighlightRow,
    item: Pick<MediaItemRow, 'title' | 'canonicalUrl' | 'sourceType'>,
  ): Promise<void> {
    try {
      await this.client.index(INDEX_HIGHLIGHTS).addDocuments([
        {
          id: highlight.id,
          item_id: highlight.itemId,
          user_id: highlight.userId,
          item_title: item.title || item.canonicalUrl,
          source_type: item.sourceType,
          kind: highlight.kind,
          color: highlight.color,
          quote_text: highlight.quoteText,
          note: highlight.note,
          start_offset_or_sec: highlight.startOffsetOrSec,
          end_offset_or_sec: highlight.endOffsetOrSec,
          created_at: highlight.createdAt.toISOString(),
        },
      ]);
    } catch {
      return;
    }
  }

  async removeHighlight(highlightId: string): Promise<void> {
    try {
      await this.client.index(INDEX_HIGHLIGHTS).deleteDocument(highlightId);
    } catch {
      return;
    }
  }

  private buildSnippet(text: string, needle: string): string {
    if (!text) return '';
    const idx = text.toLowerCase().indexOf(needle);
    if (idx === -1) return text.slice(0, 180);
    const start = Math.max(0, idx - 60);
    const end = Math.min(text.length, idx + needle.length + 100);
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }
}
