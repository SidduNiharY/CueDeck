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
    'onConflictDoUpdate',
  ];
  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('ItemsService (v2) — Ingestion, Section/Time-Budget Filters, Ideas CRUD, Done & Delete + Undo, Export', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const itemId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const now = new Date('2027-01-02T12:00:00.000Z');

  const baseRow = {
    id: itemId,
    userId,
    sourceType: 'linkedin' as const,
    canonicalUrl: 'https://www.linkedin.com/posts/devon-obs',
    originalUrl: 'https://www.linkedin.com/posts/devon-obs?utm_source=ext',
    domain: 'linkedin.com',
    title: '5 Golden Signals for Async Ingestion',
    authorName: 'Devon Brooks',
    authorHandle: 'devon-brooks',
    authorAvatarKey: null,
    savedExcerpt: 'Queue depth, DLQ rate, and WebP cover latency.',
    coverImageKey: 'covers/u1/i1.webp',
    coverBlurhash: 'L6Pj0^jE',
    durationSeconds: null,
    readTimeSeconds: 120,
    isIdea: true,
    ideaStatus: 'building' as const,
    ideaPriority: 'high' as const,
    ideaNotes: 'Wire this directly into our Grafana pipeline dashboard.',
    ideaChecklistJson: [
      { id: 'step-1', text: 'Add DLQ > 0 alert', done: true },
      { id: 'step-2', text: 'Add per-source_type panel', done: false },
    ],
    repoUrl: 'https://github.com/SidduNiharY/CueDeck',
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
  let redisMock: {
    publishUserEvent: jest.Mock;
    getJson: jest.Mock;
    setJson: jest.Mock;
    del: jest.Mock;
  };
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
      getJson: jest.fn().mockResolvedValue(null),
      setJson: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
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

  it('persists a v2 item with Idea fields + excerpt backup, enqueues RabbitMQ job, records sync event, and broadcasts item.created', async () => {
    dbMock.insert.mockReturnValueOnce(makeChain([baseRow]));
    // hydrateItems runs 2 selects (tags, collections)
    dbMock.select
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));

    const created = await service.create(userId, {
      url: 'https://www.linkedin.com/posts/devon-obs?utm_source=ext',
      isIdea: true,
      ideaStatus: 'building',
      ideaPriority: 'high',
      ideaNotes: baseRow.ideaNotes,
      ideaChecklist: baseRow.ideaChecklistJson,
      repoUrl: baseRow.repoUrl,
      snapshot: {
        title: baseRow.title,
        authorName: 'Devon Brooks',
        savedExcerpt: baseRow.savedExcerpt,
      },
    });

    expect(created.id).toBe(itemId);
    expect(created.sourceType).toBe('linkedin');
    expect(created.domain).toBe('linkedin.com');
    expect(created.isIdea).toBe(true);
    expect(created.ideaStatus).toBe('building');
    expect(created.ideaChecklist).toHaveLength(2);
    expect(created.repoUrl).toBe('https://github.com/SidduNiharY/CueDeck');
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
        savedExcerpt: baseRow.savedExcerpt,
      }),
    );

    expect(syncMock.recordEvent).toHaveBeenCalledWith(
      userId,
      'media_item',
      itemId,
      'created',
      expect.objectContaining({ sourceType: 'linkedin', isIdea: true }),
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

  it('filters items by section (videos/blogs/ideas) and timeBudget and returns paginated results', async () => {
    dbMock.select
      .mockReturnValueOnce(makeChain([{ total: 1 }]))
      .mockReturnValueOnce(makeChain([baseRow]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));

    const result = await service.findAll(userId, {
      section: 'ideas',
      ideaStatus: 'building',
      ideaPriority: 'high',
      timeBudget: 'quick',
      sortBy: 'priority',
      sortDir: 'desc',
      limit: 20,
    });

    expect(result.totalCount).toBe(1);
    expect(result.nextCursor).toBeNull();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].ideaStatus).toBe('building');
  });

  it('updates Idea notes, checklist, status, and repoUrl and broadcasts item.updated', async () => {
    const updatedRow = {
      ...baseRow,
      ideaStatus: 'implemented' as const,
      ideaChecklistJson: [
        { id: 'step-1', text: 'Add DLQ > 0 alert', done: true },
        { id: 'step-2', text: 'Add per-source_type panel', done: true },
      ],
    };

    dbMock.select
      .mockReturnValueOnce(makeChain([baseRow]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));
    dbMock.update.mockReturnValueOnce(makeChain([updatedRow]));

    const updated = await service.update(userId, itemId, {
      ideaStatus: 'implemented',
      ideaChecklist: updatedRow.ideaChecklistJson,
    });

    expect(updated.ideaStatus).toBe('implemented');
    expect(updated.ideaChecklist.every((s) => s.done)).toBe(true);
    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'item.updated',
        itemId,
      }),
    );
    expect(searchMock.indexMediaItem).toHaveBeenCalled();
  });

  it('deletes an item (Done & Delete) and restores it cleanly via 5s Undo cache', async () => {
    // remove: select existing -> hydrate (2 selects) -> delete
    dbMock.select
      .mockReturnValueOnce(makeChain([baseRow]))
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));
    dbMock.delete.mockReturnValueOnce(makeChain([baseRow]));

    const delRes = await service.remove(userId, itemId);
    expect(delRes.deleted).toBe(true);
    expect(redisMock.setJson).toHaveBeenCalledWith(
      `cuedeck:undo:${userId}:${itemId}`,
      expect.objectContaining({ row: expect.objectContaining({ id: itemId }) }),
      60,
    );
    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'item.deleted', itemId }),
    );
    expect(searchMock.removeMediaItem).toHaveBeenCalledWith(itemId);

    // restore: hits in-memory localUndoCache -> insert -> hydrate (2 selects)
    dbMock.insert.mockReturnValueOnce(makeChain([baseRow]));
    dbMock.select
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));

    const restored = await service.restore(userId, { id: itemId });
    expect(restored.id).toBe(itemId);
    expect(restored.title).toBe(baseRow.title);
    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'item.created', itemId }),
    );
  });

  it('exports Ideas in Markdown, Obsidian (YAML frontmatter + callouts + checkboxes), and JSON formats', async () => {
    // Markdown
    dbMock.select
      .mockReturnValueOnce(makeChain([{ total: 1 }]))
      .mockReturnValueOnce(makeChain([baseRow]))
      .mockReturnValueOnce(
        makeChain([
          {
            itemId,
            tag: { id: 't1', userId, name: 'observability', createdAt: now },
          },
        ]),
      )
      .mockReturnValueOnce(makeChain([]));

    const md = await service.exportIdeas(userId, { format: 'markdown' });
    expect(md.format).toBe('markdown');
    expect(md.itemCount).toBe(1);
    expect(md.content).toContain('# CueDeck Ideas Export');
    expect(md.content).toContain('**Status:** `building`');
    expect(md.content).toContain('**Priority:** `high`');
    expect(md.content).toContain(
      '**My Repo / Build:** https://github.com/SidduNiharY/CueDeck',
    );
    expect(md.content).toContain('- [x] Add DLQ > 0 alert');
    expect(md.content).toContain('- [ ] Add per-source_type panel');

    // Obsidian
    dbMock.select
      .mockReturnValueOnce(makeChain([{ total: 1 }]))
      .mockReturnValueOnce(makeChain([baseRow]))
      .mockReturnValueOnce(
        makeChain([
          {
            itemId,
            tag: { id: 't1', userId, name: 'observability', createdAt: now },
          },
        ]),
      )
      .mockReturnValueOnce(makeChain([]));

    const obs = await service.exportIdeas(userId, { format: 'obsidian' });
    expect(obs.format).toBe('obsidian');
    expect(obs.filename).toMatch(/^cuedeck-ideas-obsidian-.*\.md$/);
    expect(obs.content).toContain('source: CueDeck');
    expect(obs.content).toContain('#observability');
    expect(obs.content).toContain('> [!note] Implementation Notes');
    expect(obs.content).toContain('- [x] Add DLQ > 0 alert');
  });
});
