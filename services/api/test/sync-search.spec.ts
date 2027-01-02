import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../src/database/database.service';
import { RedisService } from '../src/redis/redis.service';
import { SearchService } from '../src/search/search.service';
import { StorageService } from '../src/storage/storage.service';
import { SyncGateway } from '../src/sync/sync.gateway';
import { SyncService } from '../src/sync/sync.service';
import { MetricsService } from '../src/telemetry/metrics.service';

function makeChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const methods = [
    'from',
    'where',
    'innerJoin',
    'limit',
    'orderBy',
    'values',
    'returning',
  ];
  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('Delta Sync, Native WebSocket Gateway & Unified v2 Media Search Fallback', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const itemId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

  it('authenticates native WebSocket client, responds to ping/pong, and fans out v2 Redis events', async () => {
    const jwtService = new JwtService({
      secret: 'cuedeck-dev-jwt-secret-change-in-production',
    });
    const token = await jwtService.signAsync({
      sub: userId,
      email: 'alex@cuedeck.dev',
      type: 'access',
    });

    const redis = new RedisService();
    const metrics = new MetricsService();
    const syncMock = { getDelta: jest.fn() } as unknown as SyncService;
    const gateway = new SyncGateway(jwtService, redis, syncMock, metrics);
    gateway.onModuleInit();

    const sentFrames: string[] = [];
    const fakeSocket = {
      readyState: 1,
      on: jest.fn(),
      send: jest.fn((data: string) => sentFrames.push(data)),
      close: jest.fn(),
    };

    await gateway.handleRawMessage(
      fakeSocket as never,
      JSON.stringify({ type: 'auth', token }),
    );
    await gateway.handleRawMessage(
      fakeSocket as never,
      JSON.stringify({ type: 'ping', ts: 123456 }),
    );

    await redis.publishUserEvent({
      type: 'item.updated',
      userId,
      itemId,
      payload: { isIdea: true, ideaStatus: 'building' },
    });

    const parsed = sentFrames.map(
      (f) =>
        JSON.parse(f) as {
          type: string;
          ts?: number;
          event?: { type: string };
        },
    );
    expect(parsed[0].type).toBe('connected');
    expect(parsed[1]).toEqual({ type: 'pong', ts: 123456 });
    expect(parsed[2].type).toBe('event');
    expect(parsed[2].event?.type).toBe('item.updated');

    gateway.handleDisconnect(fakeSocket as never);
    gateway.onModuleDestroy();
  });

  it('falls back to PostgreSQL ILIKE search across ideaNotes, checklist, and savedExcerpt when Meilisearch is unavailable', async () => {
    const dbMock = {
      select: jest
        .fn()
        .mockReturnValueOnce(
          makeChain([
            {
              id: itemId,
              userId,
              sourceType: 'youtube',
              canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
              domain: 'youtube.com',
              title: 'Event-Driven Go Workers',
              authorName: 'Systems Weekly',
              coverImageKey: 'covers/u1/keda.webp',
              coverBlurhash: 'L45#;oM{',
              durationSeconds: 1842,
              readTimeSeconds: null,
              isIdea: true,
              ideaStatus: 'building',
              ideaPriority: 'high',
              ideaNotes: 'Scale workers 1->20 with KEDA ScaledObject',
              ideaChecklistJson: [
                { id: 'c1', text: 'Configure RabbitMQ queue trigger', done: false },
              ],
              savedExcerpt: 'Async media pipelines with RabbitMQ.',
            },
          ]),
        )
        .mockReturnValueOnce(
          makeChain([{ itemId, name: 'keda' }]),
        ),
    };

    const storageMock = {
      resolvePublicUrl: jest.fn((k: string | null) =>
        k ? `http://localhost:9000/cuedeck-media/${k}` : null,
      ),
    };
    const metrics = new MetricsService();
    const searchService = new SearchService(
      { db: dbMock } as unknown as DatabaseService,
      storageMock as unknown as StorageService,
      metrics,
    );

    // Force Meilisearch failure to exercise PostgreSQL ILIKE fallback
    (
      searchService as unknown as {
        client: { index: () => { search: jest.Mock } };
      }
    ).client = {
      index: () => ({
        search: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      }),
    };

    const result = await searchService.search(userId, {
      q: 'KEDA',
      section: 'ideas',
      limit: 10,
    });

    expect(result.engine).toBe('postgres_fallback');
    expect(result.totalHits).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe(itemId);
    expect(result.items[0].isIdea).toBe(true);
    expect(result.items[0].matchedField).toBe('idea_notes');
    expect(result.items[0].tags).toEqual(['keda']);
  });
});
