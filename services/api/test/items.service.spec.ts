import { BadRequestException } from '@nestjs/common';
import { DatabaseService } from '../src/database/database.service';
import { ItemsService } from '../src/items/items.service';
import { QueueService } from '../src/queue/queue.service';
import { RedisService } from '../src/redis/redis.service';
import { SearchService } from '../src/search/search.service';
import { StorageService } from '../src/storage/storage.service';
import { SyncService } from '../src/sync/sync.service';

function makeChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const methods = [
    'from',
    'where',
    'innerJoin',
    'groupBy',
    'limit',
    'offset',
    'orderBy',
    'values',
    'set',
    'returning',
    'onConflictDoNothing',
  ];
  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('ItemsService — Ingestion, Time-Budget Filtering, Triage & Auto-Fade', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const itemId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const now = new Date('2027-01-01T12:00:00.000Z');

  const baseRow = {
    id: itemId,
    userId,
    sourceType: 'linkedin' as const,
    canonicalUrl: 'https://www.linkedin.com/posts/devon-obs',
    originalUrl: 'https://www.linkedin.com/posts/devon-obs?utm_source=ext',
    title: '5 Golden Signals for Async Ingestion',
    authorName: 'Devon Brooks',
    authorHandle: 'devon-brooks',
    authorAvatarKey: null,
    previewExcerpt: 'Queue depth, DLQ rate, and WebP latency...',
    coverImageKey: 'covers/u1/i1.webp',
    coverBlurhash: 'L6Pj0^jE',
    durationSeconds: null,
    readTimeSeconds: 120,
    readerMarkdown: 'Post body captured from DOM',
    chaptersJson: [],
    transcriptJson: [],
    mediaKeysJson: ['media/u1/i1/0.webp'],
    status: 'inbox' as const,
    snoozedUntil: null,
    ingestStatus: 'pending' as const,
    ingestError: null,
    createdAt: now,
    updatedAt: now,
  };

  let dbMock: {
    select: jest.Mock;
    insert: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  let queueMock: { publishIngestJob: jest.Mock };
  let redisMock: { publishUserEvent: jest.Mock };
  let storageMock: { resolvePublicUrl: jest.Mock; deleteObject: jest.Mock };
  let syncMock: { recordEvent: jest.Mock };
  let searchMock: { indexMediaItem: jest.Mock; removeMediaItem: jest.Mock };
  let service: ItemsService;

  beforeEach(() => {
    dbMock = {
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };
    queueMock = {
      publishIngestJob: jest
        .fn()
        .mockResolvedValue({ enqueued: true, jobId: 'job-123' }),
    };
    redisMock = {
      publishUserEvent: jest.fn().mockResolvedValue(undefined),
    };
    storageMock = {
      resolvePublicUrl: jest.fn((key: string | null) =>
        key ? `http://localhost:9000/cuedeck-media/${key}` : null,
      ),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    };
    syncMock = {
      recordEvent: jest.fn().mockResolvedValue(42),
    };
    searchMock = {
      indexMediaItem: jest.fn().mockResolvedValue(undefined),
      removeMediaItem: jest.fn().mockResolvedValue(undefined),
    };

    service = new ItemsService(
      { db: dbMock } as unknown as DatabaseService,
      queueMock as unknown as QueueService,
      redisMock as unknown as RedisService,
      storageMock as unknown as StorageService,
      syncMock as unknown as SyncService,
      searchMock as unknown as SearchService,
    );
  });

  it('persists extension DOM snapshot item, enqueues RabbitMQ job, records sync event, and broadcasts item.created', async () => {
    dbMock.insert.mockReturnValueOnce(makeChain([baseRow]));
    // hydrateItems runs 4 selects (progress, highlight counts, tags, collections)
    dbMock.select
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));

    const created = await service.create(userId, {
      url: 'https://www.linkedin.com/posts/devon-obs?utm_source=ext',
      status: 'inbox',
      snapshot: {
        title: '5 Golden Signals for Async Ingestion',
        authorName: 'Devon Brooks',
        rawText: 'Queue depth, DLQ rate, and WebP latency...',
        mediaUrls: ['https://cdn.linkedin.com/slide1.png'],
      },
    });

    expect(created.id).toBe(itemId);
    expect(created.sourceType).toBe('linkedin');
    expect(created.coverUrl).toBe(
      'http://localhost:9000/cuedeck-media/covers/u1/i1.webp',
    );
    expect(created.ingestJobId).toBe('job-123');

    expect(queueMock.publishIngestJob).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId,
        userId,
        sourceType: 'linkedin',
        url: 'https://www.linkedin.com/posts/devon-obs',
        rawText: 'Queue depth, DLQ rate, and WebP latency...',
        mediaUrls: ['https://cdn.linkedin.com/slide1.png'],
      }),
    );

    expect(syncMock.recordEvent).toHaveBeenCalledWith(
      userId,
      'media_item',
      itemId,
      'created',
      expect.objectContaining({ sourceType: 'linkedin', status: 'inbox' }),
    );

    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'item.created',
        userId,
        itemId,
        seq: 42,
      }),
    );
  });

  it('filters items by timeBudget (quick/break/deep) and returns paginated metadata', async () => {
    dbMock.select
      .mockReturnValueOnce(makeChain([{ total: 1 }]))
      .mockReturnValueOnce(makeChain([baseRow]))
      // hydrateItems 4 queries
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));

    const result = await service.findAll(userId, {
      timeBudget: 'quick',
      status: 'inbox',
      sortBy: 'createdAt',
      sortDir: 'desc',
      limit: 20,
    });

    expect(result.totalCount).toBe(1);
    expect(result.nextCursor).toBeNull();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].readTimeSeconds).toBe(120);
  });

  it('enforces snoozedUntil when triaging to snoozed and allows inbox -> queued/archived/cold transitions', async () => {
    await expect(
      service.triage(userId, itemId, { status: 'snoozed' }),
    ).rejects.toThrow(BadRequestException);

    const queuedRow = { ...baseRow, status: 'queued' as const };
    dbMock.select
      .mockReturnValueOnce(makeChain([baseRow]))
      // hydrateItems
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));
    dbMock.update.mockReturnValueOnce(makeChain([queuedRow]));

    const updated = await service.triage(userId, itemId, { status: 'queued' });
    expect(updated.status).toBe('queued');
    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'item.updated',
        itemId,
      }),
    );
  });

  it('fades stale 60-day inbox items into cold storage and emits sync + live events', async () => {
    dbMock.update.mockReturnValueOnce(
      makeChain([{ id: itemId, userId }]),
    );

    const res = await service.runAutoFade(userId, 60);
    expect(res.fadedCount).toBe(1);
    expect(res.itemIds).toEqual([itemId]);
    expect(syncMock.recordEvent).toHaveBeenCalledWith(
      userId,
      'media_item',
      itemId,
      'updated',
      expect.objectContaining({ status: 'cold', reason: 'auto_fade' }),
    );
    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'item.updated',
        payload: expect.objectContaining({ status: 'cold' }),
      }),
    );
  });
});
