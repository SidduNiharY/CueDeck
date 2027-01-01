import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import { syncEvents } from '../database/schema';

export type SyncEntityType =
  | 'media_item'
  | 'highlight'
  | 'playback_progress'
  | 'collection'
  | 'tag';

export type SyncAction = 'created' | 'updated' | 'enriched' | 'deleted';

export interface SyncEventView {
  seq: number;
  userId: string;
  entityType: string;
  entityId: string;
  action: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface DeltaSyncResponseView {
  cursor: number;
  nextCursor: number;
  hasMore: boolean;
  serverTime: string;
  events: SyncEventView[];
}

@Injectable()
export class SyncService {
  constructor(private readonly database: DatabaseService) {}

  async recordEvent(
    userId: string,
    entityType: SyncEntityType,
    entityId: string,
    action: SyncAction,
    payload: Record<string, unknown> = {},
  ): Promise<number> {
    const [inserted] = await this.database.db
      .insert(syncEvents)
      .values({
        userId,
        entityType,
        entityId,
        action,
        payload,
      })
      .returning({ seq: syncEvents.seq });

    return Number(inserted.seq);
  }

  async getDelta(
    userId: string,
    cursor = 0,
    limit = 100,
  ): Promise<DeltaSyncResponseView> {
    const safeLimit = Math.min(Math.max(limit, 1), 500);
    const rows = await this.database.db
      .select()
      .from(syncEvents)
      .where(and(eq(syncEvents.userId, userId), gt(syncEvents.seq, cursor)))
      .orderBy(asc(syncEvents.seq))
      .limit(safeLimit + 1);

    const hasMore = rows.length > safeLimit;
    const page = hasMore ? rows.slice(0, safeLimit) : rows;
    const nextCursor =
      page.length > 0 ? Number(page[page.length - 1].seq) : cursor;

    return {
      cursor,
      nextCursor,
      hasMore,
      serverTime: new Date().toISOString(),
      events: page.map((row) => ({
        seq: Number(row.seq),
        userId: row.userId,
        entityType: row.entityType,
        entityId: row.entityId,
        action: row.action,
        payload: row.payload ?? {},
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }
}
