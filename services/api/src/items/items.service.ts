import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
  SQL,
} from 'drizzle-orm';
import {
  classifyAndCanonicalizeUrl,
  getTimeBudgetBounds,
  TimeBudgetFilter,
} from '../common/utils/url-classifier';
import { DatabaseService } from '../database/database.service';
import {
  collections,
  IdeaChecklistItem,
  IdeaPriority,
  IdeaStatus,
  itemCollections,
  itemTags,
  MediaItemRow,
  mediaItems,
  SourceType,
  tags,
} from '../database/schema';
import { QueueService } from '../queue/queue.service';
import { RedisService } from '../redis/redis.service';
import { SearchService } from '../search/search.service';
import { StorageService } from '../storage/storage.service';
import { SyncService } from '../sync/sync.service';
import {
  CreateItemDto,
  IdeaExportQueryDto,
  ListItemsQueryDto,
  RestoreItemDto,
  UpdateItemDto,
} from './items.dto';

export interface MediaItemView {
  id: string;
  userId: string;
  sourceType: SourceType;
  canonicalUrl: string;
  originalUrl: string;
  domain: string;
  title: string;
  authorName: string | null;
  authorHandle: string | null;
  authorAvatarKey: string | null;
  authorAvatarUrl: string | null;
  coverImageKey: string | null;
  coverUrl: string | null;
  coverBlurhash: string | null;
  durationSeconds: number | null;
  readTimeSeconds: number | null;
  savedExcerpt: string | null;
  isIdea: boolean;
  ideaStatus: IdeaStatus;
  ideaPriority: IdeaPriority;
  ideaNotes: string;
  ideaChecklist: IdeaChecklistItem[];
  repoUrl: string | null;
  ingestStatus: MediaItemRow['ingestStatus'];
  ingestError: string | null;
  tags: Array<{ id: string; userId: string; name: string; createdAt: string }>;
  collections: Array<{
    id: string;
    userId: string;
    name: string;
    icon: string | null;
    color: string | null;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedItemsView {
  items: MediaItemView[];
  nextCursor: string | null;
  totalCount: number;
}

export interface IdeaExportPayloadView {
  format: IdeaExportQueryDto['format'];
  filename: string;
  mimeType: string;
  generatedAt: string;
  itemCount: number;
  content: string;
}

interface DeletedUndoSnapshot {
  row: {
    id: string;
    userId: string;
    sourceType: SourceType;
    canonicalUrl: string;
    originalUrl: string;
    domain: string;
    title: string;
    authorName: string | null;
    authorHandle: string | null;
    authorAvatarKey: string | null;
    savedExcerpt: string | null;
    coverImageKey: string | null;
    coverBlurhash: string | null;
    durationSeconds: number | null;
    readTimeSeconds: number | null;
    isIdea: boolean;
    ideaStatus: IdeaStatus;
    ideaPriority: IdeaPriority;
    ideaNotes: string;
    ideaChecklistJson: IdeaChecklistItem[];
    repoUrl: string | null;
    ingestStatus: MediaItemRow['ingestStatus'];
    ingestError: string | null;
    createdAt: string;
  };
  collectionIds: string[];
  tagNames: string[];
}

const UNDO_CACHE_TTL_SEC = 60;

@Injectable()
export class ItemsService {
  private readonly logger = new Logger(ItemsService.name);
  private readonly localUndoCache = new Map<string, DeletedUndoSnapshot>();

  constructor(
    private readonly database: DatabaseService,
    private readonly queue: QueueService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
    private readonly sync: SyncService,
    private readonly search: SearchService,
  ) {}

  async create(
    userId: string,
    dto: CreateItemDto,
  ): Promise<MediaItemView & { ingestJobId?: string }> {
    const { sourceType, canonicalUrl, originalUrl, domain } =
      classifyAndCanonicalizeUrl(dto.url, dto.sourceType);

    const snapshot = dto.snapshot;
    const title =
      dto.title || snapshot?.title || this.fallbackTitle(canonicalUrl);
    const authorName = dto.authorName || snapshot?.authorName || null;
    const authorHandle = dto.authorHandle || snapshot?.authorHandle || null;
    const rawText = dto.rawText || snapshot?.rawText;
    const coverUrl = dto.coverUrl || snapshot?.coverUrl;
    const savedExcerpt =
      dto.savedExcerpt ||
      snapshot?.savedExcerpt ||
      (rawText ? rawText.slice(0, 1200) : null);

    // Estimate read time immediately if extension supplied excerpt/text for blog
    const readTimeSeconds =
      sourceType === 'blog' && (rawText || savedExcerpt)
        ? Math.max(
            60,
            Math.round(
              ((rawText || savedExcerpt || '').split(/\s+/).length / 220) * 60,
            ),
          )
        : null;

    const mergedTags = this.mergeTagInputs(dto.tagNames, dto.tags);

    const [created] = await this.database.db
      .insert(mediaItems)
      .values({
        userId,
        sourceType,
        canonicalUrl,
        originalUrl,
        domain,
        title,
        authorName,
        authorHandle,
        authorAvatarKey: snapshot?.authorAvatarUrl ?? null,
        savedExcerpt,
        coverImageKey: coverUrl ?? null,
        readTimeSeconds,
        isIdea: dto.isIdea ?? false,
        ideaStatus: dto.ideaStatus ?? 'saved',
        ideaPriority: dto.ideaPriority ?? 'medium',
        ideaNotes: dto.ideaNotes ?? '',
        ideaChecklistJson: dto.ideaChecklist ?? [],
        repoUrl: dto.repoUrl ?? null,
        ingestStatus: 'pending',
      })
      .returning();

    if (dto.collectionIds?.length) {
      await this.attachCollections(userId, created.id, dto.collectionIds);
    }

    if (mergedTags.length > 0) {
      await this.attachTagsByName(userId, created.id, mergedTags);
    }

    const seq = await this.sync.recordEvent(
      userId,
      'media_item',
      created.id,
      'created',
      {
        sourceType: created.sourceType,
        isIdea: created.isIdea,
        ideaStatus: created.ideaStatus,
        title: created.title,
      },
    );

    // Non-blocking enqueue to RabbitMQ so POST /items stays <150ms
    const enqueuePromise = this.queue
      .publishIngestJob({
        itemId: created.id,
        userId,
        url: canonicalUrl,
        sourceType,
        coverUrl,
        savedExcerpt: savedExcerpt ?? undefined,
        rawText,
        title: dto.title || snapshot?.title,
        authorName: authorName ?? undefined,
        authorHandle: authorHandle ?? undefined,
      })
      .catch((err: Error) => {
        this.logger.warn(
          `Ingest enqueue failed for ${created.id}: ${err.message}`,
        );
        return { enqueued: false, jobId: '' };
      });

    const publishEventPromise = this.redis.publishUserEvent({
      type: 'item.created',
      userId,
      itemId: created.id,
      seq,
      payload: {
        id: created.id,
        title: created.title,
        domain: created.domain,
        sourceType: created.sourceType,
        isIdea: created.isIdea,
        ideaStatus: created.ideaStatus,
        ideaPriority: created.ideaPriority,
        ingestStatus: created.ingestStatus,
      },
    });

    const [enqueueResult] = await Promise.all([
      enqueuePromise,
      publishEventPromise,
    ]);

    void this.search.indexMediaItem(created, mergedTags);

    const hydrated = await this.hydrateItems(userId, [created]);
    return {
      ...hydrated[0],
      ingestJobId: enqueueResult.jobId || undefined,
    };
  }

  async findAll(
    userId: string,
    query: ListItemsQueryDto,
  ): Promise<PaginatedItemsView> {
    const conditions: SQL[] = [eq(mediaItems.userId, userId)];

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
    if (query.ingestStatus) {
      conditions.push(eq(mediaItems.ingestStatus, query.ingestStatus));
    }

    const activeBudget: TimeBudgetFilter | undefined =
      query.timeBudget || query.budget;
    if (activeBudget) {
      const bounds = getTimeBudgetBounds(activeBudget);
      const effectiveDuration = sql<number>`COALESCE(${mediaItems.durationSeconds}, ${mediaItems.readTimeSeconds}, 0)`;
      if (bounds.maxSeconds !== null) {
        conditions.push(
          sql`${effectiveDuration} >= ${bounds.minSeconds} AND ${effectiveDuration} <= ${bounds.maxSeconds}`,
        );
      } else {
        conditions.push(sql`${effectiveDuration} >= ${bounds.minSeconds}`);
      }
    }

    if (query.collectionId) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM item_collections ic WHERE ic.item_id = ${mediaItems.id} AND ic.collection_id = ${query.collectionId})`,
      );
    }

    if (query.tagId) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM item_tags it WHERE it.item_id = ${mediaItems.id} AND it.tag_id = ${query.tagId})`,
      );
    }

    if (query.tag) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM item_tags it INNER JOIN tags t ON t.id = it.tag_id WHERE it.item_id = ${mediaItems.id} AND LOWER(t.name) = LOWER(${query.tag}))`,
      );
    }

    if (query.q) {
      const pattern = `%${query.q}%`;
      const searchCond = or(
        ilike(mediaItems.title, pattern),
        ilike(mediaItems.domain, pattern),
        ilike(mediaItems.authorName, pattern),
        ilike(mediaItems.ideaNotes, pattern),
        ilike(mediaItems.savedExcerpt, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    const offset = query.cursor
      ? Math.max(0, parseInt(query.cursor, 10) || 0)
      : 0;
    const whereClause = and(...conditions);

    const [{ total }] = await this.database.db
      .select({ total: count() })
      .from(mediaItems)
      .where(whereClause);

    const orderExpr = this.resolveOrderBy(query.sortBy, query.sortDir);

    const rows = await this.database.db
      .select()
      .from(mediaItems)
      .where(whereClause)
      .orderBy(orderExpr)
      .limit(query.limit + 1)
      .offset(offset);

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const hydrated = await this.hydrateItems(userId, pageRows);

    return {
      items: hydrated,
      nextCursor: hasMore ? String(offset + query.limit) : null,
      totalCount: Number(total),
    };
  }

  async findOne(userId: string, itemId: string): Promise<MediaItemView> {
    const [row] = await this.database.db
      .select()
      .from(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException(`Media item ${itemId} not found`);
    }

    const hydrated = await this.hydrateItems(userId, [row]);
    return hydrated[0];
  }

  async update(
    userId: string,
    itemId: string,
    dto: UpdateItemDto,
  ): Promise<MediaItemView> {
    const [existing] = await this.database.db
      .select()
      .from(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Media item ${itemId} not found`);
    }

    const updateValues: Partial<typeof mediaItems.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (dto.title !== undefined) updateValues.title = dto.title;
    if (dto.savedExcerpt !== undefined) {
      updateValues.savedExcerpt = dto.savedExcerpt;
    }
    if (dto.isIdea !== undefined) updateValues.isIdea = dto.isIdea;
    if (dto.ideaStatus !== undefined) updateValues.ideaStatus = dto.ideaStatus;
    if (dto.ideaPriority !== undefined) {
      updateValues.ideaPriority = dto.ideaPriority;
    }
    if (dto.ideaNotes !== undefined) updateValues.ideaNotes = dto.ideaNotes;
    if (dto.ideaChecklist !== undefined) {
      updateValues.ideaChecklistJson = dto.ideaChecklist;
    }
    if (dto.repoUrl !== undefined) updateValues.repoUrl = dto.repoUrl;

    const [updated] = await this.database.db
      .update(mediaItems)
      .set(updateValues)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
      .returning();

    if (dto.collectionIds !== undefined) {
      await this.database.db
        .delete(itemCollections)
        .where(eq(itemCollections.itemId, itemId));
      if (dto.collectionIds.length > 0) {
        await this.attachCollections(userId, itemId, dto.collectionIds);
      }
    }

    const hasTagUpdate = dto.tagNames !== undefined || dto.tags !== undefined;
    if (hasTagUpdate) {
      const mergedTags = this.mergeTagInputs(dto.tagNames, dto.tags);
      await this.database.db
        .delete(itemTags)
        .where(eq(itemTags.itemId, itemId));
      if (mergedTags.length > 0) {
        await this.attachTagsByName(userId, itemId, mergedTags);
      }
    }

    const seq = await this.sync.recordEvent(
      userId,
      'media_item',
      itemId,
      'updated',
      {
        title: updated.title,
        isIdea: updated.isIdea,
        ideaStatus: updated.ideaStatus,
        ideaPriority: updated.ideaPriority,
        repoUrl: updated.repoUrl,
      },
    );

    await this.redis.publishUserEvent({
      type: 'item.updated',
      userId,
      itemId,
      seq,
      payload: {
        id: updated.id,
        title: updated.title,
        isIdea: updated.isIdea,
        ideaStatus: updated.ideaStatus,
        ideaPriority: updated.ideaPriority,
        ideaNotes: updated.ideaNotes,
        ideaChecklist: updated.ideaChecklistJson,
        repoUrl: updated.repoUrl,
      },
    });

    const hydrated = await this.hydrateItems(userId, [updated]);
    void this.search.indexMediaItem(
      updated,
      hydrated[0].tags.map((t) => t.name),
    );
    return hydrated[0];
  }

  /**
   * 1-click "Done & Delete": deletes the item immediately and stores a
   * short-lived Undo snapshot (60s) so `POST /api/v1/items/restore` can recover it cleanly.
   */
  async remove(userId: string, itemId: string): Promise<{ deleted: boolean }> {
    const [existing] = await this.database.db
      .select()
      .from(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Media item ${itemId} not found`);
    }

    const hydratedBefore = await this.hydrateItems(userId, [existing]);
    const undoSnapshot: DeletedUndoSnapshot = {
      row: {
        id: existing.id,
        userId: existing.userId,
        sourceType: existing.sourceType,
        canonicalUrl: existing.canonicalUrl,
        originalUrl: existing.originalUrl,
        domain: existing.domain,
        title: existing.title,
        authorName: existing.authorName,
        authorHandle: existing.authorHandle,
        authorAvatarKey: existing.authorAvatarKey,
        savedExcerpt: existing.savedExcerpt,
        coverImageKey: existing.coverImageKey,
        coverBlurhash: existing.coverBlurhash,
        durationSeconds: existing.durationSeconds,
        readTimeSeconds: existing.readTimeSeconds,
        isIdea: existing.isIdea,
        ideaStatus: existing.ideaStatus,
        ideaPriority: existing.ideaPriority,
        ideaNotes: existing.ideaNotes,
        ideaChecklistJson: existing.ideaChecklistJson ?? [],
        repoUrl: existing.repoUrl,
        ingestStatus: existing.ingestStatus,
        ingestError: existing.ingestError,
        createdAt: existing.createdAt.toISOString(),
      },
      collectionIds: hydratedBefore[0].collections.map((c) => c.id),
      tagNames: hydratedBefore[0].tags.map((t) => t.name),
    };

    const undoKey = this.undoCacheKey(userId, itemId);
    this.localUndoCache.set(undoKey, undoSnapshot);
    await this.redis.setJson(undoKey, undoSnapshot, UNDO_CACHE_TTL_SEC);

    await this.database.db
      .delete(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)));

    const seq = await this.sync.recordEvent(
      userId,
      'media_item',
      itemId,
      'deleted',
      { id: itemId },
    );

    await this.redis.publishUserEvent({
      type: 'item.deleted',
      userId,
      itemId,
      seq,
      payload: { id: itemId },
    });

    void this.search.removeMediaItem(itemId);

    return { deleted: true };
  }

  /**
   * 5-second Undo restore (`POST /api/v1/items/restore`):
   * Recovers a just-deleted item from Redis/in-memory Undo cache or from the client-supplied item snapshot.
   */
  async restore(userId: string, dto: RestoreItemDto): Promise<MediaItemView> {
    const undoKey = this.undoCacheKey(userId, dto.id);
    const cached =
      (await this.redis.getJson<DeletedUndoSnapshot>(undoKey)) ||
      this.localUndoCache.get(undoKey);

    let insertValues: typeof mediaItems.$inferInsert;
    let collectionIds: string[] = [];
    let tagNames: string[] = [];

    if (cached && cached.row.userId === userId) {
      const r = cached.row;
      insertValues = {
        id: r.id,
        userId,
        sourceType: r.sourceType,
        canonicalUrl: r.canonicalUrl,
        originalUrl: r.originalUrl,
        domain: r.domain,
        title: r.title,
        authorName: r.authorName,
        authorHandle: r.authorHandle,
        authorAvatarKey: r.authorAvatarKey,
        savedExcerpt: r.savedExcerpt,
        coverImageKey: r.coverImageKey,
        coverBlurhash: r.coverBlurhash,
        durationSeconds: r.durationSeconds,
        readTimeSeconds: r.readTimeSeconds,
        isIdea: r.isIdea,
        ideaStatus: r.ideaStatus,
        ideaPriority: r.ideaPriority,
        ideaNotes: r.ideaNotes,
        ideaChecklistJson: r.ideaChecklistJson,
        repoUrl: r.repoUrl,
        ingestStatus: r.ingestStatus,
        ingestError: r.ingestError,
        createdAt: new Date(r.createdAt),
        updatedAt: new Date(),
      };
      collectionIds = cached.collectionIds;
      tagNames = cached.tagNames;
      this.localUndoCache.delete(undoKey);
      await this.redis.del(undoKey);
    } else if (dto.item && (dto.item.canonicalUrl || dto.item.originalUrl)) {
      const rawUrl = dto.item.originalUrl || dto.item.canonicalUrl!;
      const classified = classifyAndCanonicalizeUrl(
        rawUrl,
        dto.item.sourceType,
      );
      insertValues = {
        id: dto.id,
        userId,
        sourceType: classified.sourceType,
        canonicalUrl: dto.item.canonicalUrl || classified.canonicalUrl,
        originalUrl: dto.item.originalUrl || classified.originalUrl,
        domain: dto.item.domain || classified.domain,
        title: dto.item.title || this.fallbackTitle(classified.canonicalUrl),
        authorName: dto.item.authorName ?? null,
        authorHandle: dto.item.authorHandle ?? null,
        authorAvatarKey: dto.item.authorAvatarKey ?? null,
        savedExcerpt: dto.item.savedExcerpt ?? null,
        coverImageKey: dto.item.coverImageKey ?? dto.item.coverUrl ?? null,
        coverBlurhash: dto.item.coverBlurhash ?? null,
        durationSeconds: dto.item.durationSeconds ?? null,
        readTimeSeconds: dto.item.readTimeSeconds ?? null,
        isIdea: dto.item.isIdea ?? false,
        ideaStatus: dto.item.ideaStatus ?? 'saved',
        ideaPriority: dto.item.ideaPriority ?? 'medium',
        ideaNotes: dto.item.ideaNotes ?? '',
        ideaChecklistJson: dto.item.ideaChecklist ?? [],
        repoUrl: dto.item.repoUrl ?? null,
        ingestStatus: dto.item.ingestStatus ?? 'ready',
        ingestError: dto.item.ingestError ?? null,
        updatedAt: new Date(),
      };
      collectionIds = dto.item.collectionIds ?? [];
      tagNames = dto.item.tagNames ?? [];
    } else {
      throw new BadRequestException(
        `No undo snapshot found for item ${dto.id}; include item payload to restore`,
      );
    }

    const [restored] = await this.database.db
      .insert(mediaItems)
      .values(insertValues)
      .onConflictDoUpdate({
        target: mediaItems.id,
        set: {
          title: insertValues.title,
          isIdea: insertValues.isIdea,
          ideaStatus: insertValues.ideaStatus,
          ideaPriority: insertValues.ideaPriority,
          ideaNotes: insertValues.ideaNotes,
          ideaChecklistJson: insertValues.ideaChecklistJson,
          repoUrl: insertValues.repoUrl,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (collectionIds.length > 0) {
      await this.attachCollections(userId, restored.id, collectionIds);
    }
    if (tagNames.length > 0) {
      await this.attachTagsByName(userId, restored.id, tagNames);
    }

    const seq = await this.sync.recordEvent(
      userId,
      'media_item',
      restored.id,
      'created',
      { restored: true, title: restored.title },
    );

    await this.redis.publishUserEvent({
      type: 'item.created',
      userId,
      itemId: restored.id,
      seq,
      payload: {
        id: restored.id,
        title: restored.title,
        sourceType: restored.sourceType,
        isIdea: restored.isIdea,
        restored: true,
      },
    });

    const hydrated = await this.hydrateItems(userId, [restored]);
    void this.search.indexMediaItem(
      restored,
      hydrated[0].tags.map((t) => t.name),
    );
    return hydrated[0];
  }

  /**
   * Exports Ideas (`is_idea = true`) in Markdown, Obsidian, Notion, or JSON format
   * with status, priority, notes, checklist checkboxes (`- [x]` / `- [ ]`), original URL, and `repoUrl`.
   */
  async exportIdeas(
    userId: string,
    query: IdeaExportQueryDto,
  ): Promise<IdeaExportPayloadView> {
    const { items } = await this.findAll(userId, {
      isIdea: true,
      ideaStatus: query.ideaStatus,
      ideaPriority: query.ideaPriority,
      sourceType: query.sourceType,
      collectionId: query.collectionId,
      tag: query.tag,
      sortBy: 'priority',
      sortDir: 'desc',
      limit: 100,
    });

    const generatedAt = new Date().toISOString();
    const dateStamp = generatedAt.slice(0, 10);
    const content = this.formatIdeasExport(query.format, items, generatedAt);
    const isJson = query.format === 'json';

    return {
      format: query.format,
      filename: isJson
        ? `cuedeck-ideas-${dateStamp}.json`
        : `cuedeck-ideas-${query.format}-${dateStamp}.md`,
      mimeType: isJson ? 'application/json' : 'text/markdown; charset=utf-8',
      generatedAt,
      itemCount: items.length,
      content,
    };
  }

  formatIdeasExport(
    format: IdeaExportQueryDto['format'],
    ideas: MediaItemView[],
    generatedAt: string,
  ): string {
    if (format === 'json') {
      return JSON.stringify(
        {
          exportedAt: generatedAt,
          itemCount: ideas.length,
          ideas: ideas.map((idea) => ({
            id: idea.id,
            title: idea.title,
            sourceType: idea.sourceType,
            domain: idea.domain,
            canonicalUrl: idea.canonicalUrl,
            ideaStatus: idea.ideaStatus,
            ideaPriority: idea.ideaPriority,
            ideaNotes: idea.ideaNotes,
            ideaChecklist: idea.ideaChecklist,
            repoUrl: idea.repoUrl,
            tags: idea.tags.map((t) => t.name),
            collections: idea.collections.map((c) => c.name),
          })),
        },
        null,
        2,
      );
    }

    const lines: string[] = [];

    if (format === 'obsidian') {
      const allTags = Array.from(
        new Set(ideas.flatMap((i) => i.tags.map((t) => t.name))),
      );
      lines.push('---');
      lines.push('source: CueDeck');
      lines.push(`exported_at: "${generatedAt}"`);
      lines.push(`ideas: ${ideas.length}`);
      lines.push(
        `tags: [${['cuedeck', 'ideas', ...allTags].map((t) => `"${t}"`).join(', ')}]`,
      );
      lines.push('---');
      lines.push('');
      lines.push('# CueDeck Ideas to Build');
      lines.push('');
    } else if (format === 'notion') {
      lines.push('# CueDeck — Ideas to Build');
      lines.push('');
      lines.push(`> Exported ${generatedAt} · ${ideas.length} idea(s)`);
      lines.push('');
    } else {
      lines.push('# CueDeck Ideas Export');
      lines.push('');
      lines.push(`_Exported on ${generatedAt}_`);
      lines.push('');
    }

    for (const idea of ideas) {
      const doneCount = idea.ideaChecklist.filter((c) => c.done).length;
      const totalChecklist = idea.ideaChecklist.length;
      lines.push(`## ${idea.title}`);

      const metaParts = [
        `**Status:** \`${idea.ideaStatus}\``,
        `**Priority:** \`${idea.ideaPriority}\``,
        `**Source:** ${idea.sourceType} (${idea.domain})`,
        `**Original Link:** ${idea.canonicalUrl}`,
      ];
      if (idea.repoUrl) {
        metaParts.push(`**My Repo / Build:** ${idea.repoUrl}`);
      }
      lines.push(metaParts.join(' · '));

      if (idea.tags.length > 0) {
        lines.push(
          format === 'obsidian'
            ? idea.tags.map((t) => `#${t.name.replace(/\s+/g, '-')}`).join(' ')
            : `**Tags:** ${idea.tags.map((t) => t.name).join(', ')}`,
        );
      }
      lines.push('');

      if (idea.ideaNotes.trim()) {
        if (format === 'obsidian') {
          lines.push('> [!note] Implementation Notes');
          for (const noteLine of idea.ideaNotes.trim().split('\n')) {
            lines.push(`> ${noteLine}`);
          }
        } else {
          lines.push('### Implementation Notes');
          lines.push(idea.ideaNotes.trim());
        }
        lines.push('');
      }

      if (totalChecklist > 0) {
        lines.push(`### Action Checklist (${doneCount}/${totalChecklist})`);
        for (const step of idea.ideaChecklist) {
          lines.push(`- [${step.done ? 'x' : ' '}] ${step.text}`);
        }
        lines.push('');
      }
    }

    return lines.join('\n').trim() + '\n';
  }

  private mergeTagInputs(tagNames?: string[], tagAlias?: string[]): string[] {
    return Array.from(
      new Set(
        [...(tagNames ?? []), ...(tagAlias ?? [])]
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
      ),
    );
  }

  private undoCacheKey(userId: string, itemId: string): string {
    return `cuedeck:undo:${userId}:${itemId}`;
  }

  private async attachCollections(
    userId: string,
    itemId: string,
    collectionIds: string[],
  ): Promise<void> {
    const owned = await this.database.db
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(
          eq(collections.userId, userId),
          inArray(collections.id, collectionIds),
        ),
      );

    if (owned.length === 0) return;

    await this.database.db
      .insert(itemCollections)
      .values(owned.map((c) => ({ itemId, collectionId: c.id })))
      .onConflictDoNothing();
  }

  private async attachTagsByName(
    userId: string,
    itemId: string,
    tagNames: string[],
  ): Promise<void> {
    const normalized = Array.from(
      new Set(tagNames.map((t) => t.trim().toLowerCase()).filter(Boolean)),
    );
    if (normalized.length === 0) return;

    await this.database.db
      .insert(tags)
      .values(normalized.map((name) => ({ userId, name })))
      .onConflictDoNothing();

    const matchedTags = await this.database.db
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.userId, userId), inArray(tags.name, normalized)));

    if (matchedTags.length > 0) {
      await this.database.db
        .insert(itemTags)
        .values(matchedTags.map((t) => ({ itemId, tagId: t.id })))
        .onConflictDoNothing();
    }
  }

  private async hydrateItems(
    userId: string,
    rows: MediaItemRow[],
  ): Promise<MediaItemView[]> {
    if (rows.length === 0) return [];
    const itemIds = rows.map((r) => r.id);

    const [tagRows, collectionRows] = await Promise.all([
      this.database.db
        .select({
          itemId: itemTags.itemId,
          tag: tags,
        })
        .from(itemTags)
        .innerJoin(tags, eq(itemTags.tagId, tags.id))
        .where(inArray(itemTags.itemId, itemIds)),
      this.database.db
        .select({
          itemId: itemCollections.itemId,
          collection: collections,
        })
        .from(itemCollections)
        .innerJoin(
          collections,
          eq(itemCollections.collectionId, collections.id),
        )
        .where(inArray(itemCollections.itemId, itemIds)),
    ]);

    const tagsMap = new Map<string, MediaItemView['tags']>();
    for (const tr of tagRows) {
      const list = tagsMap.get(tr.itemId) || [];
      list.push({
        id: tr.tag.id,
        userId: tr.tag.userId,
        name: tr.tag.name,
        createdAt: tr.tag.createdAt.toISOString(),
      });
      tagsMap.set(tr.itemId, list);
    }

    const colMap = new Map<string, MediaItemView['collections']>();
    for (const cr of collectionRows) {
      const list = colMap.get(cr.itemId) || [];
      list.push({
        id: cr.collection.id,
        userId: cr.collection.userId,
        name: cr.collection.name,
        icon: cr.collection.icon ?? null,
        color: cr.collection.color ?? null,
        createdAt: cr.collection.createdAt.toISOString(),
      });
      colMap.set(cr.itemId, list);
    }

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      sourceType: row.sourceType,
      canonicalUrl: row.canonicalUrl,
      originalUrl: row.originalUrl,
      domain: row.domain,
      title: row.title || row.canonicalUrl,
      authorName: row.authorName ?? null,
      authorHandle: row.authorHandle ?? null,
      authorAvatarKey: row.authorAvatarKey ?? null,
      authorAvatarUrl: this.storage.resolvePublicUrl(row.authorAvatarKey),
      coverImageKey: row.coverImageKey ?? null,
      coverUrl: this.storage.resolvePublicUrl(row.coverImageKey),
      coverBlurhash: row.coverBlurhash ?? null,
      durationSeconds: row.durationSeconds ?? null,
      readTimeSeconds: row.readTimeSeconds ?? null,
      savedExcerpt: row.savedExcerpt ?? null,
      isIdea: row.isIdea,
      ideaStatus: row.ideaStatus,
      ideaPriority: row.ideaPriority,
      ideaNotes: row.ideaNotes ?? '',
      ideaChecklist: row.ideaChecklistJson ?? [],
      repoUrl: row.repoUrl ?? null,
      ingestStatus: row.ingestStatus,
      ingestError: row.ingestError ?? null,
      tags: tagsMap.get(row.id) ?? [],
      collections: colMap.get(row.id) ?? [],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  private resolveOrderBy(
    sortBy: ListItemsQueryDto['sortBy'],
    sortDir: ListItemsQueryDto['sortDir'],
  ) {
    const dir = sortDir === 'asc' ? asc : desc;
    switch (sortBy) {
      case 'updatedAt':
        return dir(mediaItems.updatedAt);
      case 'title':
        return dir(mediaItems.title);
      case 'duration':
        return sortDir === 'asc'
          ? sql`COALESCE(${mediaItems.durationSeconds}, ${mediaItems.readTimeSeconds}, 0) ASC`
          : sql`COALESCE(${mediaItems.durationSeconds}, ${mediaItems.readTimeSeconds}, 0) DESC`;
      case 'priority': {
        const rank = sql`CASE ${mediaItems.ideaPriority} WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END`;
        return sortDir === 'asc' ? sql`${rank} ASC` : sql`${rank} DESC`;
      }
      case 'createdAt':
      default:
        return dir(mediaItems.createdAt);
    }
  }

  private fallbackTitle(url: string): string {
    try {
      const parsed = new URL(url);
      return (
        parsed.hostname.replace(/^www\./, '') + parsed.pathname.slice(0, 60)
      );
    } catch {
      return url.slice(0, 80);
    }
  }
}
