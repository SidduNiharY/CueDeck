import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import {
  mediaItems,
  playbackProgress,
  PlaybackProgressRow,
} from '../database/schema';
import { RedisService } from '../redis/redis.service';
import { SyncService } from '../sync/sync.service';
import { UpsertPlaybackDto } from './playback.dto';

export interface PlaybackProgressView {
  id: string;
  itemId: string;
  userId: string;
  positionSeconds: number;
  scrollPercent: number;
  completed: boolean;
  updatedAt: string;
}

@Injectable()
export class PlaybackService {
  constructor(
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
    private readonly sync: SyncService,
  ) {}

  async getForItem(
    userId: string,
    itemId: string,
  ): Promise<PlaybackProgressView | null> {
    const [row] = await this.database.db
      .select()
      .from(playbackProgress)
      .where(
        and(
          eq(playbackProgress.userId, userId),
          eq(playbackProgress.itemId, itemId),
        ),
      )
      .limit(1);

    return row ? this.serialize(row) : null;
  }

  async listRecent(userId: string, limit = 20): Promise<PlaybackProgressView[]> {
    const rows = await this.database.db
      .select()
      .from(playbackProgress)
      .where(eq(playbackProgress.userId, userId))
      .orderBy(desc(playbackProgress.updatedAt))
      .limit(limit);

    return rows.map((r) => this.serialize(r));
  }

  async upsert(
    userId: string,
    itemId: string,
    dto: UpsertPlaybackDto,
  ): Promise<PlaybackProgressView> {
    const [item] = await this.database.db
      .select({ id: mediaItems.id })
      .from(mediaItems)
      .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
      .limit(1);

    if (!item) {
      throw new NotFoundException(`Media item ${itemId} not found`);
    }

    const [existing] = await this.database.db
      .select()
      .from(playbackProgress)
      .where(
        and(
          eq(playbackProgress.userId, userId),
          eq(playbackProgress.itemId, itemId),
        ),
      )
      .limit(1);

    const nextPosition = dto.positionSeconds ?? existing?.positionSeconds ?? 0;
    const nextScroll = dto.scrollPercent ?? existing?.scrollPercent ?? 0;
    const nextCompleted =
      dto.completed ?? existing?.completed ?? nextScroll >= 98;
    const now = new Date();

    const [saved] = await this.database.db
      .insert(playbackProgress)
      .values({
        userId,
        itemId,
        positionSeconds: nextPosition,
        scrollPercent: nextScroll,
        completed: nextCompleted,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [playbackProgress.userId, playbackProgress.itemId],
        set: {
          positionSeconds: nextPosition,
          scrollPercent: nextScroll,
          completed: nextCompleted,
          updatedAt: now,
        },
      })
      .returning();

    const view = this.serialize(saved);

    const seq = await this.sync.recordEvent(
      userId,
      'playback_progress',
      itemId,
      'updated',
      {
        positionSeconds: view.positionSeconds,
        scrollPercent: view.scrollPercent,
        completed: view.completed,
      },
    );

    await this.redis.publishUserEvent({
      type: 'playback.updated',
      userId,
      itemId,
      seq,
      payload: view as unknown as Record<string, unknown>,
    });

    return view;
  }

  private serialize(row: PlaybackProgressRow): PlaybackProgressView {
    return {
      id: row.id,
      itemId: row.itemId,
      userId: row.userId,
      positionSeconds: row.positionSeconds,
      scrollPercent: row.scrollPercent,
      completed: row.completed,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
