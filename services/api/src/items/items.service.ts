import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  lt,
  lte,
  or,
  sql,
  SQL,
} from 'drizzle-orm';
import {
  classifyAndCanonicalizeUrl,
  getTimeBudgetBounds,
  TimeBudgetFilter,
} from '../common/utils/url-classifier';
import { loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import {
  collections,
  highlights,
  itemCollections,
  itemTags,
  MediaItemRow,
  mediaItems,
  playbackProgress,
  tags,
  TranscriptSegment,
  VideoChapter,
} from '../database/schema';
import { QueueService } from '../queue/queue.service';
import { RedisService } from '../redis/redis.service';
import { SearchService } from '../search/search.service';
import { StorageService } from '../storage/storage.service';
import { SyncService } from '../sync/sync.service';
import {
  BatchTriageDto,
  CreateItemDto,
  ListItemsQueryDto,
  TriageItemDto,
  UpdateItemDto,
} from './items.dto';

export interface MediaItemView {
  id: string;
  userId: string;
  sourceType: MediaItemRow['sourceType'];
  canonicalUrl: string;
  originalUrl: string;
  title: string;
  authorName: string | null;
  authorHandle: string | null;
  authorAvatarKey: string | null;
  authorAvatarUrl: string | null;
  previewExcerpt: string | null;
  coverImageKey: string | null;
  coverUrl: string | null;
  coverBlurhash: string | null;
  durationSeconds: number | null;
  readTimeSeconds: number | null;
  readerMarkdown: string | null;
  chapters: VideoChapter[];
  transcript: TranscriptSegment[];
  mediaKeys: string[];
  mediaUrls: string[];
  status: MediaItemRow['status'];
  snoozedUntil: string | null;
  ingestStatus: MediaItemRow['ingestStatus'];
  ingestError: string | null;
  playbackProgress: {
    id: string;
    itemId: string;
    userId: string;
    positionSeconds: number;
    scrollPercent: number;
    completed: boolean;
    updatedAt: string;
  } | null;
  highlightsCount: number;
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

@Injectable()
export class ItemsService {
  private readonly logger = new Logger(ItemsService.name);
  private readonly config = loadConfig();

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
    const { sourceType, canonicalUrl, originalUrl } =
      classifyAndCanonicalizeUrl(dto.url, dto.sourceType);

    const snapshot = dto.snapshot;
    const title = dto.title || snapshot?.title || this.fallbackTitle(canonicalUrl);
    const authorName = dto.authorName || snapshot?.authorName || null;
    const authorHandle = dto.authorHandle || snapshot?.authorHandle || null;
    const rawText = dto.rawText || snapshot?.rawText;
    const rawHtml = dto.rawHtml || snapshot?.rawHtml;
    const coverUrl = dto.coverUrl || snapshot?.coverUrl;
    const mediaUrls = dto.mediaUrls || snapshot?.mediaUrls;
    const previewExcerpt =
      dto.previewExcerpt ||
      snapshot?.previewExcerpt ||
      (rawText ? rawText.slice(0, 280) : null);

    // Estimate read time immediately if extension supplied DOM text
    const readTimeSeconds = rawText
      ? Math.max(30, Math.round((rawText.split(/\s+/).length / 220) * 60))
      : null;

    const [created] = await this.database.db
      .insert(mediaItems)
      .values({
        userId,
        sourceType,
        canonicalUrl,
        originalUrl,
        title,
        authorName,
        authorHandle,
        authorAvatarKey: snapshot?.authorAvatarUrl ?? null,
        previewExcerpt,
        coverImageKey: coverUrl ?? null,
        readTimeSeconds,
        readerMarkdown: rawText ?? null,
        mediaKeysJson: mediaUrls ?? [],
        status: dto.status ?? 'inbox',
        ingestStatus: 'pending',
      })
      .returning();

    if (dto.collectionIds?.length) {
      await this.attachCollections(userId, created.id, dto.collectionIds);
    }

    if (dto.tagNames?.length) {
      await this.attachTagsByName(userId, created.id, dto.tagNames);
    }

    const seq = await this.sync.recordEvent(
      userId,
      'media_item',
      created.id,
      'created',
      {
        sourceType: created.sourceType,
        status: created.status,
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
        rawHtml,
        rawText,
        title: dto.title || snapshot?.title,
        authorName: authorName ?? undefined,
        authorHandle: authorHandle ?? undefined,
        mediaUrls,
      })
      .catch((err: Error) => {
        this.logger.warn(`Ingest enqueue failed for ${created.id}: ${err.message}`);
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
        sourceType: created.sourceType,
        status: created.status,
        ingestStatus: created.ingestStatus,
      },
    });

    const [enqueueResult] = await Promise.all([
      enqueuePromise,
      publishEventPromise,
    ]);

    void this.search.indexMediaItem(created);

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

    if (query.status) {
      conditions.push(eq(mediaItems.status, query.status));
    }
    if (query.sourceType) {
      conditions.push(eq(mediaItems.sourceType, query.sourceType));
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
        ilike(mediaItems.previewExcerpt, pattern),
        ilike(mediaItems.authorName, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    const offset = query.cursor ? Math.max(0, parseInt(query.cursor, 10) || 0) : 0;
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

    if (dto.status === 'snoozed' && !dto.snoozedUntil && !existing.snoozedUntil) {
      throw new BadRequestException(
        'snoozedUntil is required when transitioning status to snoozed',
      );
    }

    const updateValues: Partial<typeof mediaItems.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (dto.title !== undefined) updateValues.title = dto.title;
    if (dto.status !== undefined) {
      updateValues.status = dto.status;
      if (dto.status !== 'snoozed' && dto.snoozedUntil === undefined) {
        updateValues.snoozedUntil = null;
      }
    }
    if (dto.snoozedUntil !== undefined) {
      updateValues.snoozedUntil = dto.snoozedUntil
        ? new Date(dto.snoozedUntil)
        : null;
    }
    if (dto.previewExcerpt !== undefined) {
      updateValues.previewExcerpt = dto.previewExcerpt;
    }
    if (dto.readerMarkdown !== undefined) {
      updateValues.readerMarkdown = dto.readerMarkdown;
    }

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

    if (dto.tagNames !== undefined) {
      await this.database.db
        .delete(itemTags)
        .where(eq(itemTags.itemId, itemId));
      if (dto.tagNames.length > 0) {
        await this.attachTagsByName(userId, itemId, dto.tagNames);
      }
    }

    const seq = await this.sync.recordEvent(
      userId,
      'media_item',
      itemId,
      'updated',
      {
        status: updated.status,
        title: updated.title,
        snoozedUntil: updated.snoozedUntil?.toISOString() ?? null,
      },
    );

    await this.redis.publishUserEvent({
      type: 'item.updated',
      userId,
      itemId,
      seq,
      payload: {
        id: updated.id,
        status: updated.status,
        title: updated.title,
        snoozedUntil: updated.snoozedUntil?.toISOString() ?? null,
      },
    });

    void this.search.indexMediaItem(updated);

    const hydrated = await this.hydrateItems(userId, [updated]);
    return hydrated[0];
  }

  async triage(
    userId: string,
    itemId: string,
    dto: TriageItemDto,
  ): Promise<MediaItemView> {
    if (dto.status === 'snoozed' && !dto.snoozedUntil) {
      throw new BadRequestException(
        'snoozedUntil ISO timestamp is required when snoozing an item',
      );
    }
    return this.update(userId, itemId, {
      status: dto.status,
      snoozedUntil: dto.status === 'snoozed' ? dto.snoozedUntil : null,
    });
  }

  async batchTriage(
    userId: string,
    dto: BatchTriageDto,
  ): Promise<{ updatedCount: number; itemIds: string[] }> {
    if (dto.status === 'snoozed' && !dto.snoozedUntil) {
      throw new BadRequestException(
        'snoozedUntil is required when batch snoozing items',
      );
    }

    const updated = await this.database.db
      .update(mediaItems)
      .set({
        status: dto.status,
        snoozedUntil:
          dto.status === 'snoozed' && dto.snoozedUntil
            ? new Date(dto.snoozedUntil)
            : null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(mediaItems.userId, userId),
          inArray(mediaItems.id, dto.itemIds),
        ),
      )
      .returning({ id: mediaItems.id });

    for (const row of updated) {
      const seq = await this.sync.recordEvent(
        userId,
        'media_item',
        row.id,
        'updated',
        { status: dto.status },
      );
      await this.redis.publishUserEvent({
        type: 'item.updated',
        userId,
        itemId: row.id,
        seq,
        payload: { id: row.id, status: dto.status },
      });
    }

    return {
      updatedCount: updated.length,
      itemIds: updated.map((r) => r.id),
    };
  }

  async remove(userId: string, itemId: string): Promise<{ deleted: boolean }> {
    const [deleted] = await this.database.db
      .delete(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
      .returning();

    if (!deleted) {
      throw new NotFoundException(`Media item ${itemId} not found`);
    }

    if (deleted.coverImageKey) {
      void this.storage.deleteObject(deleted.coverImageKey);
    }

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
   * Anti-Graveyard 60-day auto-fade:
   * Moves untouched inbox items older than `days` (default 60) into 'cold' storage.
   */
  async runAutoFade(
    userId?: string,
    days = this.config.autoFadeDays,
  ): Promise<{ fadedCount: number; itemIds: string[] }> {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const conditions: SQL[] = [
      eq(mediaItems.status, 'inbox'),
      lt(mediaItems.updatedAt, cutoff),
    ];
    if (userId) {
      conditions.push(eq(mediaItems.userId, userId));
    }

    const faded = await this.database.db
      .update(mediaItems)
      .set({
        status: 'cold',
        updatedAt: new Date(),
      })
      .where(and(...conditions))
      .returning({ id: mediaItems.id, userId: mediaItems.userId });

    for (const row of faded) {
      const seq = await this.sync.recordEvent(
        row.userId,
        'media_item',
        row.id,
        'updated',
        { status: 'cold', reason: 'auto_fade' },
      );
      await this.redis.publishUserEvent({
        type: 'item.updated',
        userId: row.userId,
        itemId: row.id,
        seq,
        payload: { id: row.id, status: 'cold', reason: 'auto_fade' },
      });
    }

    return {
      fadedCount: faded.length,
      itemIds: faded.map((r) => r.id),
    };
  }

  /**
   * Wakes snoozed items whose snoozed_until has passed back into inbox.
   */
  async wakeSnoozedItems(): Promise<number> {
    const now = new Date();
    const woken = await this.database.db
      .update(mediaItems)
      .set({
        status: 'inbox',
        snoozedUntil: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(mediaItems.status, 'snoozed'),
          lte(mediaItems.snoozedUntil, now),
        ),
      )
      .returning({ id: mediaItems.id, userId: mediaItems.userId });

    for (const row of woken) {
      const seq = await this.sync.recordEvent(
        row.userId,
        'media_item',
        row.id,
        'updated',
        { status: 'inbox', reason: 'snooze_expired' },
      );
      await this.redis.publishUserEvent({
        type: 'item.updated',
        userId: row.userId,
        itemId: row.id,
        seq,
        payload: { id: row.id, status: 'inbox', reason: 'snooze_expired' },
      });
    }

    return woken.length;
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async scheduledAutoFade(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const { fadedCount } = await this.runAutoFade();
      if (fadedCount > 0) {
        this.logger.log(`Auto-faded ${fadedCount} stale inbox items to cold storage`);
      }
    } catch (err) {
      this.logger.warn(`Scheduled auto-fade skipped: ${(err as Error).message}`);
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scheduledWakeSnoozed(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const countWoken = await this.wakeSnoozedItems();
      if (countWoken > 0) {
        this.logger.log(`Woke ${countWoken} snoozed items back to inbox`);
      }
    } catch (err) {
      this.logger.warn(`Scheduled snooze wake skipped: ${(err as Error).message}`);
    }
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

    const [progressRows, highlightCounts, tagRows, collectionRows] =
      await Promise.all([
        this.database.db
          .select()
          .from(playbackProgress)
          .where(
            and(
              eq(playbackProgress.userId, userId),
              inArray(playbackProgress.itemId, itemIds),
            ),
          ),
        this.database.db
          .select({
            itemId: highlights.itemId,
            cnt: count(),
          })
          .from(highlights)
          .where(
            and(
              eq(highlights.userId, userId),
              inArray(highlights.itemId, itemIds),
            ),
          )
          .groupBy(highlights.itemId),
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

    const progressMap = new Map(progressRows.map((p) => [p.itemId, p]));
    const hlCountMap = new Map(
      highlightCounts.map((h) => [h.itemId, Number(h.cnt)]),
    );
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

    return rows.map((row) => {
      const prog = progressMap.get(row.id);
      const mediaKeys = row.mediaKeysJson ?? [];
      return {
        id: row.id,
        userId: row.userId,
        sourceType: row.sourceType,
        canonicalUrl: row.canonicalUrl,
        originalUrl: row.originalUrl,
        title: row.title || row.canonicalUrl,
        authorName: row.authorName ?? null,
        authorHandle: row.authorHandle ?? null,
        authorAvatarKey: row.authorAvatarKey ?? null,
        authorAvatarUrl: this.storage.resolvePublicUrl(row.authorAvatarKey),
        previewExcerpt: row.previewExcerpt ?? null,
        coverImageKey: row.coverImageKey ?? null,
        coverUrl: this.storage.resolvePublicUrl(row.coverImageKey),
        coverBlurhash: row.coverBlurhash ?? null,
        durationSeconds: row.durationSeconds ?? null,
        readTimeSeconds: row.readTimeSeconds ?? null,
        readerMarkdown: row.readerMarkdown ?? null,
        chapters: row.chaptersJson ?? [],
        transcript: row.transcriptJson ?? [],
        mediaKeys,
        mediaUrls: mediaKeys
          .map((k) => this.storage.resolvePublicUrl(k))
          .filter((u): u is string => Boolean(u)),
        status: row.status,
        snoozedUntil: row.snoozedUntil ? row.snoozedUntil.toISOString() : null,
        ingestStatus: row.ingestStatus,
        ingestError: row.ingestError ?? null,
        playbackProgress: prog
          ? {
              id: prog.id,
              itemId: prog.itemId,
              userId: prog.userId,
              positionSeconds: prog.positionSeconds,
              scrollPercent: prog.scrollPercent,
              completed: prog.completed,
              updatedAt: prog.updatedAt.toISOString(),
            }
          : null,
        highlightsCount: hlCountMap.get(row.id) ?? 0,
        tags: tagsMap.get(row.id) ?? [],
        collections: colMap.get(row.id) ?? [],
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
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
      case 'createdAt':
      default:
        return dir(mediaItems.createdAt);
    }
  }

  private fallbackTitle(url: string): string {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace(/^www\./, '') + parsed.pathname.slice(0, 60);
    } catch {
      return url.slice(0, 80);
    }
  }
}
