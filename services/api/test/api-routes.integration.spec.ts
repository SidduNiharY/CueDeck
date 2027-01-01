import {
  BadRequestException,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import { DatabaseService } from '../src/database/database.service';
import { HighlightsController } from '../src/highlights/highlights.controller';
import { HighlightsService } from '../src/highlights/highlights.service';
import { createItemSchema } from '../src/items/items.dto';
import { ItemsController } from '../src/items/items.controller';
import { ItemsService } from '../src/items/items.service';
import { PlaybackController } from '../src/playback/playback.controller';
import { PlaybackService } from '../src/playback/playback.service';
import { AdminQueueController } from '../src/queue/admin-queue.controller';
import { QueueService } from '../src/queue/queue.service';
import { RedisService } from '../src/redis/redis.service';
import { SearchController } from '../src/search/search.controller';
import { SearchService } from '../src/search/search.service';
import { MediaController } from '../src/storage/media.controller';
import { StorageService } from '../src/storage/storage.service';
import { SyncController } from '../src/sync/sync.controller';
import { SyncService } from '../src/sync/sync.service';
import { MetricsService } from '../src/telemetry/metrics.service';
import { TelemetryController } from '../src/telemetry/telemetry.controller';

describe('CueDeck API Module Integration (DI, Guards, Validation, Controllers, Telemetry)', () => {
  let moduleRef: TestingModule;
  let accessToken: string;

  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const itemId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const authUser = { userId, email: 'alex@cuedeck.dev' };

  const itemsServiceMock = {
    create: jest.fn().mockResolvedValue({
      id: itemId,
      userId,
      sourceType: 'youtube',
      canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      originalUrl: 'https://youtu.be/dQw4w9WgXcQ',
      title: 'Test Video',
      status: 'inbox',
      ingestStatus: 'pending',
    }),
    findAll: jest.fn().mockResolvedValue({
      items: [],
      nextCursor: null,
      totalCount: 0,
    }),
    triage: jest.fn().mockResolvedValue({ id: itemId, status: 'queued' }),
    runAutoFade: jest.fn().mockResolvedValue({ fadedCount: 2, itemIds: [] }),
    batchTriage: jest.fn().mockResolvedValue({ updatedCount: 1, itemIds: [itemId] }),
  };

  const highlightsServiceMock = {
    exportHighlights: jest.fn().mockResolvedValue({
      format: 'obsidian',
      filename: 'cuedeck-highlights-obsidian-2027-01-01.md',
      mimeType: 'text/markdown; charset=utf-8',
      generatedAt: '2027-01-01T16:00:00.000Z',
      itemCount: 1,
      highlightCount: 2,
      content: '---\nsource: CueDeck\n---\n',
    }),
  };

  const playbackServiceMock = {
    upsert: jest.fn().mockResolvedValue({
      id: '990e8400-e29b-41d4-a716-446655440009',
      itemId,
      userId,
      positionSeconds: 420,
      scrollPercent: 0,
      completed: false,
      updatedAt: '2027-01-01T16:00:00.000Z',
    }),
  };

  const searchServiceMock = {
    search: jest.fn().mockResolvedValue({
      query: 'KEDA',
      engine: 'meilisearch',
      processingTimeMs: 12,
      items: [],
      transcripts: [
        {
          id: `${itemId}_0`,
          itemId,
          title: 'KEDA Deep Dive',
          sourceType: 'youtube',
          startSec: 872,
          endSec: 894,
          text: 'KEDA autoscales Go workers from RabbitMQ depth.',
        },
      ],
      highlights: [],
      totalHits: 1,
    }),
  };

  const syncServiceMock = {
    getDelta: jest.fn().mockResolvedValue({
      cursor: 0,
      nextCursor: 5,
      hasMore: false,
      serverTime: '2027-01-01T16:00:00.000Z',
      events: [],
    }),
  };

  const queueServiceMock = {
    isConnected: jest.fn().mockReturnValue(true),
    inspectDlq: jest.fn().mockResolvedValue({
      queue: 'ingest.dlq',
      messageCount: 0,
      messages: [],
    }),
    replayDlq: jest.fn().mockResolvedValue({
      replayedCount: 1,
      failedCount: 0,
      targetQueue: 'ingest.metadata',
      replayedJobIds: ['job-replay-1'],
      itemIds: [],
    }),
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'cuedeck-dev-jwt-secret-change-in-production',
        }),
      ],
      controllers: [
        TelemetryController,
        AuthController,
        ItemsController,
        HighlightsController,
        PlaybackController,
        SearchController,
        SyncController,
        AdminQueueController,
        MediaController,
      ],
      providers: [
        JwtAuthGuard,
        MetricsService,
        {
          provide: DatabaseService,
          useValue: { ping: jest.fn().mockResolvedValue(true), db: {} },
        },
        {
          provide: RedisService,
          useValue: { ping: jest.fn().mockResolvedValue(true) },
        },
        { provide: QueueService, useValue: queueServiceMock },
        { provide: AuthService, useValue: {} },
        { provide: ItemsService, useValue: itemsServiceMock },
        { provide: HighlightsService, useValue: highlightsServiceMock },
        { provide: PlaybackService, useValue: playbackServiceMock },
        { provide: SearchService, useValue: searchServiceMock },
        { provide: SyncService, useValue: syncServiceMock },
        { provide: StorageService, useValue: { uploadBuffer: jest.fn() } },
      ],
    }).compile();

    const jwt = moduleRef.get(JwtService);
    accessToken = await jwt.signAsync({
      sub: userId,
      email: 'alex@cuedeck.dev',
      type: 'access',
    });
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('returns healthy status from /healthz and Prometheus metrics from /metrics', async () => {
    const telemetry = moduleRef.get(TelemetryController);
    const health = await telemetry.healthz();
    expect(health.status).toBe('ok');
    expect(health.service).toBe('cuedeck-api');
    expect(health.services).toEqual({
      postgres: 'up',
      redis: 'up',
      rabbitmq: 'up',
    });

    const headers: Record<string, string> = {};
    let body = '';
    await telemetry.getMetrics({
      setHeader: (k: string, v: string) => {
        headers[k] = v;
      },
      send: (text: string) => {
        body = text;
      },
    } as never);

    expect(headers['Content-Type']).toContain('text/plain');
    expect(body).toContain('cuedeck_http_request_duration_seconds');
    expect(body).toContain('cuedeck_api_http_request_duration_seconds');
    expect(body).toContain('cuedeck_search_duration_seconds');
    expect(body).toContain('cuedeck_ws_connected_clients');
  });

  it('enforces Bearer JWT authentication in JwtAuthGuard and attaches CurrentUser', async () => {
    const guard = moduleRef.get(JwtAuthGuard);

    const makeCtx = (authHeader?: string) => {
      const req: { headers: Record<string, string>; user?: unknown } = {
        headers: authHeader ? { authorization: authHeader } : {},
      };
      return {
        req,
        ctx: {
          switchToHttp: () => ({ getRequest: () => req }),
        } as unknown as ExecutionContext,
      };
    };

    await expect(guard.canActivate(makeCtx().ctx)).rejects.toThrow(
      UnauthorizedException,
    );

    const valid = makeCtx(`Bearer ${accessToken}`);
    expect(await guard.canActivate(valid.ctx)).toBe(true);
    expect(valid.req.user).toEqual({
      userId,
      email: 'alex@cuedeck.dev',
      deviceId: undefined,
    });
  });

  it('validates DTOs via ZodValidationPipe and delegates across Items, Playback, Highlights, Search, Sync & Admin DLQ controllers', async () => {
    const pipe = new ZodValidationPipe(createItemSchema);
    expect(() => pipe.transform({ url: 'not-a-valid-url' })).toThrow(
      BadRequestException,
    );

    const itemsCtrl = moduleRef.get(ItemsController);
    const created = await itemsCtrl.create(
      authUser,
      pipe.transform({ url: 'https://youtu.be/dQw4w9WgXcQ' }),
    );
    expect(created.id).toBe(itemId);

    const playbackCtrl = moduleRef.get(PlaybackController);
    const progress = await playbackCtrl.upsertItemProgress(authUser, itemId, {
      positionSeconds: 420,
    });
    expect(progress.positionSeconds).toBe(420);

    const hlCtrl = moduleRef.get(HighlightsController);
    const exported = await hlCtrl.export(authUser, { format: 'obsidian' });
    expect(exported.format).toBe('obsidian');

    const searchCtrl = moduleRef.get(SearchController);
    const searchRes = await searchCtrl.search(authUser, {
      q: 'KEDA',
      type: 'all',
      limit: 20,
    });
    expect(searchRes.transcripts[0].startSec).toBe(872);

    const syncCtrl = moduleRef.get(SyncController);
    const delta = await syncCtrl.getDelta(authUser, { cursor: 0, limit: 100 });
    expect(delta.nextCursor).toBe(5);

    const dlqCtrl = moduleRef.get(AdminQueueController);
    const replayed = await dlqCtrl.replay({
      limit: 10,
      targetQueue: 'ingest.metadata',
    });
    expect(replayed.replayedCount).toBe(1);
    expect(replayed.targetQueue).toBe('ingest.metadata');
  });
});
