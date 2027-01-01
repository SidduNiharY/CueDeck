import { DatabaseService } from '../src/database/database.service';
import { HighlightsService } from '../src/highlights/highlights.service';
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
    'limit',
    'offset',
    'orderBy',
    'values',
    'set',
    'returning',
  ];
  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('HighlightsService — Universal Highlights & Markdown/Obsidian Export', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const ytItemId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const hlId = '8d9e6679-7425-40de-944b-e07fc1f90ae8';
  const now = new Date('2027-01-01T15:00:00.000Z');

  const ytItem = {
    id: ytItemId,
    userId,
    sourceType: 'youtube' as const,
    canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    title: 'Event-Driven Pipelines with RabbitMQ & Go',
    authorName: 'Systems Engineering Weekly',
    coverImageKey: 'covers/u1/yt.webp',
  };

  const videoHighlightRow = {
    id: hlId,
    itemId: ytItemId,
    userId,
    kind: 'video_timestamp' as const,
    quoteText: 'Archiving covers as WebP with BlurHash prevents expired CDN links.',
    note: 'Key CueDeck architecture win',
    color: 'sky' as const,
    startOffsetOrSec: 374,
    endOffsetOrSec: 408,
    createdAt: now,
    updatedAt: now,
  };

  let dbMock: {
    select: jest.Mock;
    insert: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  let redisMock: { publishUserEvent: jest.Mock };
  let syncMock: { recordEvent: jest.Mock };
  let searchMock: { indexHighlight: jest.Mock; removeHighlight: jest.Mock };
  let storageMock: { resolvePublicUrl: jest.Mock };
  let service: HighlightsService;

  beforeEach(() => {
    dbMock = {
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };
    redisMock = { publishUserEvent: jest.fn().mockResolvedValue(undefined) };
    syncMock = { recordEvent: jest.fn().mockResolvedValue(15) };
    searchMock = {
      indexHighlight: jest.fn().mockResolvedValue(undefined),
      removeHighlight: jest.fn().mockResolvedValue(undefined),
    };
    storageMock = {
      resolvePublicUrl: jest.fn((k: string | null) =>
        k ? `http://localhost:9000/cuedeck-media/${k}` : null,
      ),
    };

    service = new HighlightsService(
      { db: dbMock } as unknown as DatabaseService,
      redisMock as unknown as RedisService,
      syncMock as unknown as SyncService,
      searchMock as unknown as SearchService,
      storageMock as unknown as StorageService,
    );
  });

  it('creates a video timestamp highlight, broadcasts highlight.created, and indexes in Meilisearch', async () => {
    dbMock.select.mockReturnValueOnce(makeChain([ytItem]));
    dbMock.insert.mockReturnValueOnce(makeChain([videoHighlightRow]));

    const created = await service.create(userId, {
      itemId: ytItemId,
      kind: 'video_timestamp',
      quoteText: videoHighlightRow.quoteText,
      note: videoHighlightRow.note,
      color: 'sky',
      startOffsetOrSec: 374,
      endOffsetOrSec: 408,
    });

    expect(created.id).toBe(hlId);
    expect(created.kind).toBe('video_timestamp');
    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'highlight.created',
        userId,
        itemId: ytItemId,
      }),
    );
    expect(searchMock.indexHighlight).toHaveBeenCalled();
  });

  it('exports highlights in standard Markdown format with formatted video timestamps', async () => {
    dbMock.select
      .mockReturnValueOnce(makeChain([{ total: 1 }]))
      .mockReturnValueOnce(
        makeChain([{ highlight: videoHighlightRow, item: ytItem }]),
      )
      .mockReturnValueOnce(makeChain([{ itemId: ytItemId, name: 'architecture' }]));

    const payload = await service.exportHighlights(userId, {
      format: 'markdown',
    });

    expect(payload.format).toBe('markdown');
    expect(payload.itemCount).toBe(1);
    expect(payload.highlightCount).toBe(1);
    expect(payload.content).toContain('# CueDeck Highlights Export');
    expect(payload.content).toContain('## Event-Driven Pipelines with RabbitMQ & Go');
    expect(payload.content).toContain('**[06:14 – 06:48]**');
    expect(payload.content).toContain('Key CueDeck architecture win');
  });

  it('exports highlights in Obsidian format with YAML frontmatter, hashtags, and callout blocks', async () => {
    dbMock.select
      .mockReturnValueOnce(makeChain([{ total: 1 }]))
      .mockReturnValueOnce(
        makeChain([{ highlight: videoHighlightRow, item: ytItem }]),
      )
      .mockReturnValueOnce(makeChain([{ itemId: ytItemId, name: 'distributed systems' }]));

    const payload = await service.exportHighlights(userId, {
      format: 'obsidian',
    });

    expect(payload.format).toBe('obsidian');
    expect(payload.filename).toMatch(/^cuedeck-highlights-obsidian-.*\.md$/);
    expect(payload.content).toContain('---');
    expect(payload.content).toContain('source: CueDeck');
    expect(payload.content).toContain('#distributed-systems');
    expect(payload.content).toContain('> [!tip] [06:14 – 06:48] (sky)');
  });
});
