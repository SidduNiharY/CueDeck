import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { and, desc, eq, ilike, inArray, or, sql, SQL } from 'drizzle-orm';
import { MeiliSearch } from 'meilisearch';
import { loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import {
  ContentSection,
  IdeaPriority,
  IdeaStatus,
  itemTags,
  MediaItemRow,
  mediaItems,
  SourceType,
  tags,
} from '../database/schema';
import { StorageService } from '../storage/storage.service';
import { MetricsService } from '../telemetry/metrics.service';

export const INDEX_MEDIA_ITEMS = 'media_items';

export type SearchMatchedField =
  | 'title'
  | 'domain'
  | 'author_name'
  | 'tags'
  | 'idea_notes'
  | 'idea_checklist_text'
  | 'saved_excerpt';

export interface SearchQueryInput {
  q: string;
  section?: ContentSection;
  sourceType?: SourceType;
  isIdea?: boolean;
  ideaStatus?: IdeaStatus;
  ideaPriority?: IdeaPriority;
  limit: number;
}

export interface MediaItemHitView {
  id: string;
  title: string;
  domain: string;
  sourceType: SourceType;
  authorName: string | null;
  canonicalUrl: string;
  coverUrl: string | null;
  coverBlurhash: string | null;
  durationSeconds: number | null;
  readTimeSeconds: number | null;
  isIdea: boolean;
  ideaStatus: IdeaStatus;
  ideaPriority: IdeaPriority;
  tags: string[];
  snippet: string;
  matchedField?: SearchMatchedField;
  score?: number;
}

export interface SearchResultView {
  query: string;
  engine: 'meilisearch' | 'postgres_fallback';
  processingTimeMs: number;
  items: MediaItemHitView[];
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
    const index = this.client.index(INDEX_MEDIA_ITEMS);
    await Promise.all([
      index.updateSearchableAttributes([
        'title',
        'domain',
        'author_name',
        'tags',
        'idea_notes',
        'idea_checklist_text',
        'saved_excerpt',
      ]),
      index.updateFilterableAttributes([
        'user_id',
        'source_type',
        'is_idea',
        'idea_status',
        'idea_priority',
        'tags',
        'duration_seconds',
        'read_time_seconds',
      ]),
      index.updateSortableAttributes([
        'created_at',
        'updated_at',
        'duration_seconds',
        'read_time_seconds',
      ]),
    ]);
  }

  async search(
    userId: string,
    query: SearchQueryInput,
  ): Promise<SearchResultView> {
    const startedAt = Date.now();
    try {
      const result = await this.searchMeilisearch(userId, query, startedAt);
      const sec = (Date.now() - startedAt) / 1000;
      this.metrics.searchDurationSeconds.observe({ engine: 'meilisearch' }, sec);
      this.metrics.cuedeckSearchDurationSeconds.observe(
        { engine: 'meilisearch' },
        sec,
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
      const sec = (Date.now() - startedAt) / 1000;
      this.metrics.searchDurationSeconds.observe(
        { engine: 'postgres_fallback' },
        sec,
      );
      this.metrics.cuedeckSearchDurationSeconds.observe(
        { engine: 'postgres_fallback' },
        sec,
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
    const filters = [`user_id = "${escapedUser}"`];

    if (query.section) {
      switch (query.section) {
        case 'videos':
          filters.push(
            `(source_type = "youtube" OR source_type = "youtube_short")`,
          );
          break;
        case 'blogs':
          filters.push(`source_type = "blog"`);
          break;
        case 'linkedin':
          filters.push(`source_type = "linkedin"`);
          break;
        case 'x':
          filters.push(`source_type = "x"`);
          break;
        case 'other':
          filters.push(`source_type = "other"`);
          break;
        case 'ideas':
          filters.push(`is_idea = true`);
          break;
      }
    }

    if (query.sourceType) {
      filters.push(`source_type = "${query.sourceType}"`);
    }
    if (query.isIdea !== undefined) {
      filters.push(`is_idea = ${query.isIdea ? 'true' : 'false'}`);
    }
    if (query.ideaStatus) {
      filters.push(`idea_status = "${query.ideaStatus}"`);
    }
    if (query.ideaPriority) {
      filters.push(`idea_priority = "${query.ideaPriority}"`);
    }

    const res = await this.client.index(INDEX_MEDIA_ITEMS).search(query.q, {
      limit: query.limit,
      filter: filters.join(' AND '),
      attributesToCrop: ['idea_notes', 'idea_checklist_text', 'saved_excerpt'],
      cropLength: 160,
      attributesToHighlight: [
        'title',
        'domain',
        'author_name',
        'idea_notes',
        'idea_checklist_text',
        'saved_excerpt',
      ],
    });

    const needle = query.q.toLowerCase();
    const items: MediaItemHitView[] = (
      res.hits as Array<Record<string, unknown>>
    ).map((h) => {
      const formatted = h._formatted as Record<string, string> | undefined;
      const title = String(h.title || h.canonical_url || 'Untitled');
      const domain = String(h.domain || '');
      const authorName = h.author_name ? String(h.author_name) : null;
      const ideaNotes = String(h.idea_notes || '');
      const checklistText = String(h.idea_checklist_text || '');
      const savedExcerpt = String(h.saved_excerpt || '');
      const itemTagNames = Array.isArray(h.tags)
        ? (h.tags as unknown[]).map(String)
        : [];

      const matchedField = this.detectMatchedField(
        needle,
        title,
        domain,
        authorName,
        itemTagNames,
        ideaNotes,
        checklistText,
        savedExcerpt,
      );

      const snippet =
        (matchedField === 'idea_notes' && formatted?.idea_notes) ||
        (matchedField === 'idea_checklist_text' &&
          formatted?.idea_checklist_text) ||
        (matchedField === 'saved_excerpt' && formatted?.saved_excerpt) ||
        formatted?.idea_notes ||
        formatted?.saved_excerpt ||
        ideaNotes.slice(0, 160) ||
        savedExcerpt.slice(0, 160) ||
        domain;

      const coverKeyOrUrl =
        (h.cover_url as string | null) ??
        (h.cover_image_key as string | null) ??
        null;

      return {
        id: String(h.id),
        title,
        domain,
        sourceType: (h.source_type as SourceType) || 'other',
        authorName,
        canonicalUrl: String(h.canonical_url || ''),
        coverUrl: this.storage.resolvePublicUrl(coverKeyOrUrl),
        coverBlurhash: h.cover_blurhash ? String(h.cover_blurhash) : null,
        durationSeconds:
          typeof h.duration_seconds === 'number' ? h.duration_seconds : null,
        readTimeSeconds:
          typeof h.read_time_seconds === 'number' ? h.read_time_seconds : null,
        isIdea: Boolean(h.is_idea),
        ideaStatus: (h.idea_status as IdeaStatus) || 'saved',
        ideaPriority: (h.idea_priority as IdeaPriority) || 'medium',
        tags: itemTagNames,
        snippet,
        matchedField,
      };
    });

    return {
      query: query.q,
      engine: 'meilisearch',
      processingTimeMs: Date.now() - startedAt,
      items,
      totalHits: items.length,
    };
  }

  async searchPostgresFallback(
    userId: string,
    query: SearchQueryInput,
    startedAt = Date.now(),
  ): Promise<SearchResultView> {
    const pattern = `%${query.q}%`;
    const needle = query.q.toLowerCase();

    const conditions: SQL[] = [
      eq(mediaItems.userId, userId),
      or(
        ilike(mediaItems.title, pattern),
        ilike(mediaItems.domain, pattern),
        ilike(mediaItems.authorName, pattern),
        ilike(mediaItems.ideaNotes, pattern),
        ilike(mediaItems.savedExcerpt, pattern),
        ilike(mediaItems.canonicalUrl, pattern),
        sql`CAST(${mediaItems.ideaChecklistJson} AS text) ILIKE ${pattern}`,
        sql`EXISTS (SELECT 1 FROM item_tags it INNER JOIN tags t ON t.id = it.tag_id WHERE it.item_id = ${mediaItems.id} AND t.name ILIKE ${pattern})`,
      )!,
    ];

    if (query.section) {
      switch (query.section) {
        case 'videos':
          conditions.push(
            inArray(mediaItems.sourceType, ['youtube', 'youtube_short']),
          );
          break;
        case 'blogs':
          conditions.push(eq(mediaItems.sourceType, 'blog'));
          break;
        case 'linkedin':
          conditions.push(eq(mediaItems.sourceType, 'linkedin'));
          break;
        case 'x':
          conditions.push(eq(mediaItems.sourceType, 'x'));
          break;
        case 'other':
          conditions.push(eq(mediaItems.sourceType, 'other'));
          break;
        case 'ideas':
          conditions.push(eq(mediaItems.isIdea, true));
          break;
      }
    }

    if (query.sourceType) {
      conditions.push(eq(mediaItems.sourceType, query.sourceType));
    }
    if (query.isIdea !== undefined) {
      conditions.push(eq(mediaItems.isIdea, query.isIdea));
    }
    if (query.ideaStatus) {
      conditions.push(eq(mediaItems.ideaStatus, query.ideaStatus));
    }
    if (query.ideaPriority) {
      conditions.push(eq(mediaItems.ideaPriority, query.ideaPriority));
    }

    const matchedItems = await this.database.db
      .select()
      .from(mediaItems)
      .where(and(...conditions))
      .orderBy(desc(mediaItems.updatedAt))
      .limit(query.limit);

    const itemIds = matchedItems.map((m) => m.id);
    const tagsByItem = new Map<string, string[]>();
    if (itemIds.length > 0) {
      const tagRows = await this.database.db
        .select({ itemId: itemTags.itemId, name: tags.name })
        .from(itemTags)
        .innerJoin(tags, eq(itemTags.tagId, tags.id))
        .where(inArray(itemTags.itemId, itemIds));

      for (const tr of tagRows) {
        const list = tagsByItem.get(tr.itemId) || [];
        list.push(tr.name);
        tagsByItem.set(tr.itemId, list);
      }
    }

    const items: MediaItemHitView[] = matchedItems.map((row) => {
      const checklistText = (row.ideaChecklistJson ?? [])
        .map((c) => c.text)
        .join(' · ');
      const itemTagNames = tagsByItem.get(row.id) ?? [];
      const matchedField = this.detectMatchedField(
        needle,
        row.title,
        row.domain,
        row.authorName ?? null,
        itemTagNames,
        row.ideaNotes,
        checklistText,
        row.savedExcerpt ?? '',
      );

      const snippetSource =
        matchedField === 'idea_notes'
          ? row.ideaNotes
          : matchedField === 'idea_checklist_text'
            ? checklistText
            : matchedField === 'saved_excerpt'
              ? row.savedExcerpt || ''
              : row.ideaNotes || row.savedExcerpt || row.title || row.domain;

      return {
        id: row.id,
        title: row.title || row.canonicalUrl,
        domain: row.domain,
        sourceType: row.sourceType,
        authorName: row.authorName ?? null,
        canonicalUrl: row.canonicalUrl,
        coverUrl: this.storage.resolvePublicUrl(row.coverImageKey),
        coverBlurhash: row.coverBlurhash ?? null,
        durationSeconds: row.durationSeconds ?? null,
        readTimeSeconds: row.readTimeSeconds ?? null,
        isIdea: row.isIdea,
        ideaStatus: row.ideaStatus,
        ideaPriority: row.ideaPriority,
        tags: itemTagNames,
        snippet: this.buildSnippet(snippetSource, needle),
        matchedField,
      };
    });

    return {
      query: query.q,
      engine: 'postgres_fallback',
      processingTimeMs: Date.now() - startedAt,
      items,
      totalHits: items.length,
    };
  }

  async indexMediaItem(
    item: MediaItemRow,
    tagNames: string[] = [],
  ): Promise<void> {
    try {
      const checklistText = (item.ideaChecklistJson ?? [])
        .map((c) => c.text)
        .join(' ');
      await this.client.index(INDEX_MEDIA_ITEMS).addDocuments([
        {
          id: item.id,
          user_id: item.userId,
          source_type: item.sourceType,
          canonical_url: item.canonicalUrl,
          domain: item.domain,
          title: item.title || item.canonicalUrl,
          author_name: item.authorName,
          saved_excerpt: item.savedExcerpt,
          idea_notes: item.ideaNotes,
          idea_checklist_text: checklistText,
          is_idea: item.isIdea,
          idea_status: item.ideaStatus,
          idea_priority: item.ideaPriority,
          tags: tagNames,
          cover_image_key: item.coverImageKey,
          cover_url: this.storage.resolvePublicUrl(item.coverImageKey),
          cover_blurhash: item.coverBlurhash,
          duration_seconds: item.durationSeconds,
          read_time_seconds: item.readTimeSeconds,
          created_at: item.createdAt.toISOString(),
          updated_at: item.updatedAt.toISOString(),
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

  private detectMatchedField(
    needle: string,
    title: string,
    domain: string,
    authorName: string | null,
    tagNames: string[],
    ideaNotes: string,
    checklistText: string,
    savedExcerpt: string,
  ): SearchMatchedField {
    if (title.toLowerCase().includes(needle)) return 'title';
    if (ideaNotes.toLowerCase().includes(needle)) return 'idea_notes';
    if (checklistText.toLowerCase().includes(needle)) {
      return 'idea_checklist_text';
    }
    if (tagNames.some((t) => t.toLowerCase().includes(needle))) return 'tags';
    if (authorName && authorName.toLowerCase().includes(needle)) {
      return 'author_name';
    }
    if (domain.toLowerCase().includes(needle)) return 'domain';
    if (savedExcerpt.toLowerCase().includes(needle)) return 'saved_excerpt';
    return 'title';
  }

  private buildSnippet(text: string, needle: string): string {
    if (!text) return '';
    const idx = text.toLowerCase().indexOf(needle);
    if (idx === -1) return text.slice(0, 160);
    const start = Math.max(0, idx - 50);
    const end = Math.min(text.length, idx + needle.length + 90);
    return (
      (start > 0 ? '…' : '') +
      text.slice(start, end) +
      (end < text.length ? '…' : '')
    );
  }
}
