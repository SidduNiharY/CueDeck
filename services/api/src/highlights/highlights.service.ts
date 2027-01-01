import { Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
  SQL,
} from 'drizzle-orm';
import { formatSecondsToTimestamp } from '../common/utils/url-classifier';
import { DatabaseService } from '../database/database.service';
import {
  HighlightRow,
  highlights,
  itemTags,
  mediaItems,
  SourceType,
  tags,
} from '../database/schema';
import { RedisService } from '../redis/redis.service';
import { SearchService } from '../search/search.service';
import { StorageService } from '../storage/storage.service';
import { SyncService } from '../sync/sync.service';
import {
  CreateHighlightDto,
  ExportHighlightsQueryDto,
  ListHighlightsQueryDto,
  UpdateHighlightDto,
} from './highlights.dto';

export interface HighlightView {
  id: string;
  itemId: string;
  userId: string;
  kind: HighlightRow['kind'];
  quoteText: string;
  note: string | null;
  color: HighlightRow['color'];
  startOffsetOrSec: number;
  endOffsetOrSec: number;
  createdAt: string;
  updatedAt: string;
}

export interface HighlightWithItemView extends HighlightView {
  item: {
    id: string;
    title: string;
    sourceType: SourceType;
    canonicalUrl: string;
    authorName: string | null;
    coverUrl: string | null;
    tags: string[];
  };
}

export interface HighlightExportPayloadView {
  format: ExportHighlightsQueryDto['format'];
  filename: string;
  mimeType: string;
  generatedAt: string;
  itemCount: number;
  highlightCount: number;
  content: string;
}

@Injectable()
export class HighlightsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
    private readonly sync: SyncService,
    private readonly search: SearchService,
    private readonly storage: StorageService,
  ) {}

  async create(userId: string, dto: CreateHighlightDto): Promise<HighlightView> {
    const [item] = await this.database.db
      .select()
      .from(mediaItems)
      .where(and(eq(mediaItems.id, dto.itemId), eq(mediaItems.userId, userId)))
      .limit(1);

    if (!item) {
      throw new NotFoundException(`Media item ${dto.itemId} not found`);
    }

    const [created] = await this.database.db
      .insert(highlights)
      .values({
        itemId: dto.itemId,
        userId,
        kind: dto.kind,
        quoteText: dto.quoteText,
        note: dto.note ?? null,
        color: dto.color ?? 'amber',
        startOffsetOrSec: dto.startOffsetOrSec,
        endOffsetOrSec: dto.endOffsetOrSec,
      })
      .returning();

    const seq = await this.sync.recordEvent(
      userId,
      'highlight',
      created.id,
      'created',
      {
        itemId: created.itemId,
        kind: created.kind,
        color: created.color,
      },
    );

    const view = this.serialize(created);

    await this.redis.publishUserEvent({
      type: 'highlight.created',
      userId,
      itemId: created.itemId,
      seq,
      payload: view as unknown as Record<string, unknown>,
    });

    void this.search.indexHighlight(created, item);

    return view;
  }

  async findAll(
    userId: string,
    query: ListHighlightsQueryDto,
  ): Promise<{
    highlights: HighlightWithItemView[];
    nextCursor: string | null;
    totalCount: number;
  }> {
    const conditions: SQL[] = [eq(highlights.userId, userId)];

    if (query.itemId) conditions.push(eq(highlights.itemId, query.itemId));
    if (query.kind) conditions.push(eq(highlights.kind, query.kind));
    if (query.color) conditions.push(eq(highlights.color, query.color));
    if (query.sourceType) {
      conditions.push(eq(mediaItems.sourceType, query.sourceType));
    }
    if (query.tag) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM item_tags it INNER JOIN tags t ON t.id = it.tag_id WHERE it.item_id = ${mediaItems.id} AND LOWER(t.name) = LOWER(${query.tag}))`,
      );
    }
    if (query.q) {
      const pattern = `%${query.q}%`;
      const searchCond = or(
        ilike(highlights.quoteText, pattern),
        ilike(highlights.note, pattern),
        ilike(mediaItems.title, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    const offset = query.cursor ? Math.max(0, parseInt(query.cursor, 10) || 0) : 0;
    const whereClause = and(...conditions);

    const [{ total }] = await this.database.db
      .select({ total: count() })
      .from(highlights)
      .innerJoin(mediaItems, eq(highlights.itemId, mediaItems.id))
      .where(whereClause);

    const rows = await this.database.db
      .select({
        highlight: highlights,
        item: mediaItems,
      })
      .from(highlights)
      .innerJoin(mediaItems, eq(highlights.itemId, mediaItems.id))
      .where(whereClause)
      .orderBy(desc(highlights.createdAt))
      .limit(query.limit + 1)
      .offset(offset);

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;

    const itemIds = Array.from(new Set(pageRows.map((r) => r.item.id)));
    const tagMap = new Map<string, string[]>();
    if (itemIds.length > 0) {
      const tagRows = await this.database.db
        .select({ itemId: itemTags.itemId, name: tags.name })
        .from(itemTags)
        .innerJoin(tags, eq(itemTags.tagId, tags.id))
        .where(inArray(itemTags.itemId, itemIds));

      for (const tr of tagRows) {
        const list = tagMap.get(tr.itemId) || [];
        list.push(tr.name);
        tagMap.set(tr.itemId, list);
      }
    }

    const results: HighlightWithItemView[] = pageRows.map((r) => ({
      ...this.serialize(r.highlight),
      item: {
        id: r.item.id,
        title: r.item.title || r.item.canonicalUrl,
        sourceType: r.item.sourceType,
        canonicalUrl: r.item.canonicalUrl,
        authorName: r.item.authorName ?? null,
        coverUrl: this.storage.resolvePublicUrl(r.item.coverImageKey),
        tags: tagMap.get(r.item.id) ?? [],
      },
    }));

    return {
      highlights: results,
      nextCursor: hasMore ? String(offset + query.limit) : null,
      totalCount: Number(total),
    };
  }

  async findOne(userId: string, id: string): Promise<HighlightView> {
    const [row] = await this.database.db
      .select()
      .from(highlights)
      .where(and(eq(highlights.id, id), eq(highlights.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException(`Highlight ${id} not found`);
    }

    return this.serialize(row);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateHighlightDto,
  ): Promise<HighlightView> {
    const updateValues: Partial<typeof highlights.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (dto.quoteText !== undefined) updateValues.quoteText = dto.quoteText;
    if (dto.note !== undefined) updateValues.note = dto.note;
    if (dto.color !== undefined) updateValues.color = dto.color;
    if (dto.startOffsetOrSec !== undefined) {
      updateValues.startOffsetOrSec = dto.startOffsetOrSec;
    }
    if (dto.endOffsetOrSec !== undefined) {
      updateValues.endOffsetOrSec = dto.endOffsetOrSec;
    }

    const [updated] = await this.database.db
      .update(highlights)
      .set(updateValues)
      .where(and(eq(highlights.id, id), eq(highlights.userId, userId)))
      .returning();

    if (!updated) {
      throw new NotFoundException(`Highlight ${id} not found`);
    }

    const seq = await this.sync.recordEvent(
      userId,
      'highlight',
      updated.id,
      'updated',
      { color: updated.color, note: updated.note },
    );

    const view = this.serialize(updated);
    await this.redis.publishUserEvent({
      type: 'highlight.updated',
      userId,
      itemId: updated.itemId,
      seq,
      payload: view as unknown as Record<string, unknown>,
    });

    const [item] = await this.database.db
      .select()
      .from(mediaItems)
      .where(eq(mediaItems.id, updated.itemId))
      .limit(1);
    if (item) {
      void this.search.indexHighlight(updated, item);
    }

    return view;
  }

  async remove(userId: string, id: string): Promise<void> {
    const [deleted] = await this.database.db
      .delete(highlights)
      .where(and(eq(highlights.id, id), eq(highlights.userId, userId)))
      .returning();

    if (!deleted) {
      throw new NotFoundException(`Highlight ${id} not found`);
    }

    const seq = await this.sync.recordEvent(
      userId,
      'highlight',
      id,
      'deleted',
      { id, itemId: deleted.itemId },
    );

    await this.redis.publishUserEvent({
      type: 'highlight.deleted',
      userId,
      itemId: deleted.itemId,
      seq,
      payload: { id, itemId: deleted.itemId },
    });

    void this.search.removeHighlight(id);
  }

  async exportHighlights(
    userId: string,
    query: ExportHighlightsQueryDto,
  ): Promise<HighlightExportPayloadView> {
    const { highlights: all } = await this.findAll(userId, {
      itemId: query.itemId,
      kind: query.kind,
      color: query.color,
      tag: query.tag,
      limit: 200,
    });

    const generatedAt = new Date().toISOString();
    const dateStamp = generatedAt.slice(0, 10);

    // Group highlights by item
    const grouped = new Map<
      string,
      { item: HighlightWithItemView['item']; items: HighlightWithItemView[] }
    >();
    for (const h of all) {
      const existing = grouped.get(h.item.id);
      if (existing) {
        existing.items.push(h);
      } else {
        grouped.set(h.item.id, { item: h.item, items: [h] });
      }
    }

    const groups = Array.from(grouped.values());
    const content = this.formatExport(query.format, groups, generatedAt);
    const isJson = query.format === 'json';

    return {
      format: query.format,
      filename: isJson
        ? `cuedeck-highlights-${dateStamp}.json`
        : `cuedeck-highlights-${query.format}-${dateStamp}.md`,
      mimeType: isJson ? 'application/json' : 'text/markdown; charset=utf-8',
      generatedAt,
      itemCount: groups.length,
      highlightCount: all.length,
      content,
    };
  }

  formatExport(
    format: ExportHighlightsQueryDto['format'],
    groups: Array<{
      item: HighlightWithItemView['item'];
      items: HighlightWithItemView[];
    }>,
    generatedAt: string,
  ): string {
    if (format === 'json') {
      return JSON.stringify(
        {
          exportedAt: generatedAt,
          sources: groups.map((g) => ({
            ...g.item,
            highlights: g.items.map(({ item: _i, ...rest }) => rest),
          })),
        },
        null,
        2,
      );
    }

    const lines: string[] = [];

    if (format === 'obsidian') {
      const allTags = Array.from(
        new Set(groups.flatMap((g) => g.item.tags)),
      );
      lines.push('---');
      lines.push('source: CueDeck');
      lines.push(`exported_at: "${generatedAt}"`);
      lines.push(`items: ${groups.length}`);
      lines.push(
        `highlights: ${groups.reduce((acc, g) => acc + g.items.length, 0)}`,
      );
      lines.push(
        `tags: [${['cuedeck', 'highlights', ...allTags].map((t) => `"${t}"`).join(', ')}]`,
      );
      lines.push('---');
      lines.push('');
      lines.push('# CueDeck Highlights Vault');
      lines.push('');
    } else {
      lines.push('# CueDeck Highlights Export');
      lines.push('');
      lines.push(`_Exported on ${generatedAt}_`);
      lines.push('');
    }

    for (const group of groups) {
      const { item, items } = group;
      lines.push(`## ${item.title}`);
      const metaParts = [
        `**Source:** ${item.sourceType}`,
        item.authorName ? `**Author:** ${item.authorName}` : null,
        `**Link:** ${item.canonicalUrl}`,
      ].filter(Boolean);
      lines.push(metaParts.join(' · '));

      if (item.tags.length > 0) {
        lines.push(
          format === 'obsidian'
            ? item.tags.map((t) => `#${t.replace(/\s+/g, '-')}`).join(' ')
            : `**Tags:** ${item.tags.join(', ')}`,
        );
      }
      lines.push('');

      for (const hl of items) {
        const isVideo = hl.kind === 'video_timestamp';
        const rangeLabel = isVideo
          ? `[${formatSecondsToTimestamp(hl.startOffsetOrSec)} – ${formatSecondsToTimestamp(hl.endOffsetOrSec)}]`
          : '';

        if (format === 'obsidian') {
          const callout = isVideo ? 'tip' : 'quote';
          lines.push(
            `> [!${callout}] ${rangeLabel ? `${rangeLabel} ` : ''}(${hl.color})`,
          );
          lines.push(`> ${hl.quoteText}`);
          if (hl.note) {
            lines.push(`>`);
            lines.push(`> **Note:** ${hl.note}`);
          }
          lines.push('');
        } else {
          lines.push(
            `> ${rangeLabel ? `**${rangeLabel}** ` : ''}${hl.quoteText}`,
          );
          if (hl.note) {
            lines.push(`- **Note** _(${hl.color})_: ${hl.note}`);
          } else {
            lines.push(`- _Tag: ${hl.color}_`);
          }
          lines.push('');
        }
      }
    }

    return lines.join('\n').trim() + '\n';
  }

  private serialize(row: HighlightRow): HighlightView {
    return {
      id: row.id,
      itemId: row.itemId,
      userId: row.userId,
      kind: row.kind,
      quoteText: row.quoteText,
      note: row.note ?? null,
      color: row.color,
      startOffsetOrSec: row.startOffsetOrSec,
      endOffsetOrSec: row.endOffsetOrSec,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
