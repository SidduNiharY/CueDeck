import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../src/database/database.service';
import { PlaybackService } from '../src/playback/playback.service';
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
    'onConflictDoUpdate',
    'returning',
  ];
  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe('Playback Sync, Delta Sync, WebSocket Gateway & Search Fallback', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const itemId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const now = new Date('2027-01-01T16:00:00.000Z');

  it('upserts playback progress at 14:32 (872s) and broadcasts playback.updated across devices', async () => {
    const dbMock = {
      select: jest
        .fn()
        .mockReturnValueOnce(makeChain([{ id: itemId }]))
        .mockReturnValueOnce(makeChain([])),
      insert: jest.fn().mockReturnValueOnce(
        makeChain([
          {
            id: '990e8400-e29b-41d4-a716-446655440009',
            itemId,
            userId,
            positionSeconds: 872,
            scrollPercent: 0,
            completed: false,
            updatedAt: now,
          },
        ]),
      ),
    };
    const redisMock = { publishUserEvent: jest.fn().mockResolvedValue(undefined) };
    const syncMock = { recordEvent: jest.fn().mockResolvedValue(88) };

    const service = new PlaybackService(
      { db: dbMock } as unknown as DatabaseService,
      redisMock as unknown as RedisService,
      syncMock as unknown as SyncService,
    );

    const saved = await service.upsert(userId, itemId, {
      positionSeconds: 872,
    });

    expect(saved.positionSeconds).toBe(872);
    expect(saved.completed).toBe(false);
    expect(syncMock.recordEvent).toHaveBeenCalledWith(
      userId,
      'playback_progress',
      itemId,
      'updated',
      expect.objectContaining({ positionSeconds: 872 }),
    );
    expect(redisMock.publishUserEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'playback.updated',
        userId,
        itemId,
        seq: 88,
      }),
    );
  });

  it('authenticates native WebSocket client, responds to ping/pong, and fans out live Redis events', async () => {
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
      type: 'playback.updated',
      userId,
      itemId,
      payload: { positionSeconds: 872 },
    });

    const parsed = sentFrames.map((f) => JSON.parse(f) as { type: string; ts?: number; event?: { type: string } });
    expect(parsed[0].type).toBe('connected');
    expect(parsed[1]).toEqual({ type: 'pong', ts: 123456 });
    expect(parsed[2].type).toBe('event');
    expect(parsed[2].event?.type).toBe('playback.updated');

    gateway.handleDisconnect(fakeSocket as never);
    gateway.onModuleDestroy();
  });

  it('falls back to PostgreSQL ILIKE search with timestamped video transcript hits when Meilisearch is unavailable', async () => {
    const dbMock = {
      select: jest
        .fn()
        .mockReturnValueOnce(makeChain([])) // media_items ILIKE
        .mockReturnValueOnce(
          makeChain([
            {
              id: itemId,
              userId,
              sourceType: 'youtube',
              canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
              title: 'KEDA Autoscaling Deep Dive',
              coverImageKey: 'covers/u1/keda.webp',
              transcriptJson: [
                {
                  startSec: 872,
                  endSec: 894,
                  text: 'KEDA watches the RabbitMQ queue length and scales Go workers.',
                },
              ],
            },
          ]),
        ) // transcript scan
        .mockReturnValueOnce(makeChain([])), // highlights ILIKE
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

    // Force Meilisearch client failure to test graceful fallback
    (
      searchService as unknown as { client: { index: () => { search: jest.Mock } } }
    ).client = {
      index: () => ({
        search: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      }),
    };

    const result = await searchService.search(userId, {
      q: 'RabbitMQ',
      type: 'all',
      limit: 10,
    });

    expect(result.engine).toBe('postgres_fallback');
    expect(result.transcripts).toHaveLength(1);
    expect(result.transcripts[0].itemId).toBe(itemId);
    expect(result.transcripts[0].startSec).toBe(872);
    expect(result.transcripts[0].endSec).toBe(894);
    expect(result.totalHits).toBe(1);
  });
});
