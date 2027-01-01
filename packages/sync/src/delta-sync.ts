import type {
  DeltaSyncResponse,
  LiveEvent,
  MediaItem,
  SyncEvent,
} from '@cuedeck/types';
import type { SyncStorageAdapter } from './storage.js';

export type DeltaFetcher = (
  cursor: number,
  limit: number,
) => Promise<DeltaSyncResponse>;

export interface DeltaSyncManagerOptions {
  storage: SyncStorageAdapter;
  cursorStorageKey?: string;
  pageSize?: number;
  maxPagesPerPull?: number;
}

export interface DeltaPullResult {
  previousCursor: number;
  newCursor: number;
  events: SyncEvent[];
  pagesFetched: number;
}

export interface LiveEventCursorCheck {
  accepted: boolean;
  gapDetected: boolean;
  cursor: number;
}

export class DeltaSyncManager {
  private readonly storage: SyncStorageAdapter;
  private readonly cursorStorageKey: string;
  private readonly pageSize: number;
  private readonly maxPagesPerPull: number;
  private cursor = 0;
  private loaded = false;

  constructor(options: DeltaSyncManagerOptions) {
    this.storage = options.storage;
    this.cursorStorageKey = options.cursorStorageKey ?? 'delta_cursor_v1';
    this.pageSize = options.pageSize ?? 100;
    this.maxPagesPerPull = options.maxPagesPerPull ?? 20;
  }

  public async getCursor(): Promise<number> {
    if (!this.loaded) {
      const raw = await this.storage.getItem(this.cursorStorageKey);
      const parsed = raw ? Number(raw) : 0;
      this.cursor = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      this.loaded = true;
    }
    return this.cursor;
  }

  public async setCursor(nextCursor: number): Promise<number> {
    const normalized = Math.max(0, Math.floor(nextCursor));
    this.cursor = normalized;
    this.loaded = true;
    await this.storage.setItem(this.cursorStorageKey, String(normalized));
    return this.cursor;
  }

  public async resetCursor(): Promise<void> {
    await this.setCursor(0);
  }

  /**
   * Pulls incremental sync events from the server until caught up or `maxPagesPerPull` is reached.
   * Deduplicates events by `seq` and advances the persisted cursor monotonically.
   */
  public async pull(
    fetcher: DeltaFetcher,
    onBatch?: (events: SyncEvent[]) => void | Promise<void>,
  ): Promise<DeltaPullResult> {
    const previousCursor = await this.getCursor();
    let currentCursor = previousCursor;
    let pagesFetched = 0;
    const seenSeq = new Set<number>();
    const allEvents: SyncEvent[] = [];

    while (pagesFetched < this.maxPagesPerPull) {
      const page = await fetcher(currentCursor, this.pageSize);
      pagesFetched += 1;

      const freshEvents: SyncEvent[] = [];
      for (const evt of page.events) {
        if (!seenSeq.has(evt.seq) && evt.seq > previousCursor) {
          seenSeq.add(evt.seq);
          freshEvents.push(evt);
          allEvents.push(evt);
        }
      }

      if (freshEvents.length > 0 && onBatch) {
        await onBatch(freshEvents);
      }

      const advancedCursor = Math.max(
        currentCursor,
        page.nextCursor,
        ...freshEvents.map((e) => e.seq),
      );
      currentCursor = advancedCursor;
      await this.setCursor(currentCursor);

      if (!page.hasMore || page.events.length === 0) {
        break;
      }
    }

    return {
      previousCursor,
      newCursor: currentCursor,
      events: allEvents,
      pagesFetched,
    };
  }

  /**
   * Tracks sequence numbers arriving on WebSocket `LiveEvent`s.
   * Signals `gapDetected: true` if an incoming event skipped sequence numbers,
   * prompting the caller to invoke `pull()` for gap-free consistency.
   */
  public async recordLiveEvent(
    event: LiveEvent,
  ): Promise<LiveEventCursorCheck> {
    const current = await this.getCursor();
    if (event.seq === undefined) {
      return { accepted: true, gapDetected: false, cursor: current };
    }
    if (event.seq <= current) {
      return { accepted: false, gapDetected: false, cursor: current };
    }
    const gapDetected = current > 0 && event.seq > current + 1;
    const updated = await this.setCursor(event.seq);
    return { accepted: true, gapDetected, cursor: updated };
  }
}

/**
 * Pure helper to apply ordered `SyncEvent`s to a list of `MediaItem`s idempotently.
 */
export function applySyncEventsToItems(
  items: MediaItem[],
  events: SyncEvent[],
): MediaItem[] {
  const byId = new Map<string, MediaItem>(items.map((item) => [item.id, item]));
  const ordered = [...events].sort((a, b) => a.seq - b.seq);

  for (const event of ordered) {
    if (event.entityType === 'media_item') {
      if (event.action === 'deleted') {
        byId.delete(event.entityId);
        continue;
      }
      const existing = byId.get(event.entityId);
      const patch = event.payload as Partial<MediaItem>;
      if (existing) {
        byId.set(event.entityId, {
          ...existing,
          ...patch,
          updatedAt: patch.updatedAt ?? event.createdAt,
        });
      } else if (patch.id && patch.canonicalUrl && patch.sourceType) {
        byId.set(event.entityId, patch as MediaItem);
      }
    } else if (event.entityType === 'playback_progress') {
      const payload = event.payload as {
        itemId?: string;
        positionSeconds?: number;
        scrollPercent?: number;
        completed?: boolean;
        updatedAt?: string;
      };
      const targetId = payload.itemId ?? event.entityId;
      const existing = byId.get(targetId);
      if (existing && existing.playbackProgress) {
        byId.set(targetId, {
          ...existing,
          playbackProgress: {
            ...existing.playbackProgress,
            positionSeconds:
              payload.positionSeconds ??
              existing.playbackProgress.positionSeconds,
            scrollPercent:
              payload.scrollPercent ?? existing.playbackProgress.scrollPercent,
            completed: payload.completed ?? existing.playbackProgress.completed,
            updatedAt: payload.updatedAt ?? event.createdAt,
          },
        });
      }
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}
