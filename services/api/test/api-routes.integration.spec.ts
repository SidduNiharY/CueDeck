import {
  BadRequestException,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { OAuthService } from '../src/auth/oauth.service';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import { DatabaseService } from '../src/database/database.service';
import { IdeasController } from '../src/items/ideas.controller';
import { createItemSchema } from '../src/items/items.dto';
import { ItemsController } from '../src/items/items.controller';
import { ItemsService } from '../src/items/items.service';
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

describe('CueDeck v2 API Module Integration (DI, Guards, Validation, Controllers, Telemetry)', () => {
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
      domain: 'youtube.com',
      title: 'Test Video',
      isIdea: false,
      ideaStatus: 'saved',
      ideaPriority: 'medium',
      ideaNotes: '',
      ideaChecklist: [],
      repoUrl: null,
      ingestStatus: 'pending',
    }),
    findAll: jest.fn().mockResolvedValue({
      items: [],
      nextCursor: null,
      totalCount: 0,
    }),
    restore: jest.fn().mockResolvedValue({
      id: itemId,
      title: 'Restored Video',
      isIdea: true,
    }),
    exportIdeas: jest.fn().mockResolvedValue({
      format: 'obsidian',
      filename: 'cuedeck-ideas-obsidian-2027-01-02.md',
      mimeType: 'text/markdown; charset=utf-8',
      generatedAt: '2027-01-02T16:00:00.000Z',
      itemCount: 1,
      content: '---\nsource: CueDeck\n---\n',
    }),
  };

  const searchServiceMock = {
    search: jest.fn().mockResolvedValue({
      query: 'KEDA',
      engine: 'meilisearch',
      processingTimeMs: 9,
      items: [
        {
          id: itemId,
          title: 'KEDA Deep Dive',
          domain: 'youtube.com',
          sourceType: 'youtube',
          authorName: 'Systems Weekly',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          isIdea: true,
          ideaStatus: 'building',
          ideaPriority: 'high',
          tags: ['keda'],
          snippet: 'KEDA autoscales Go workers from RabbitMQ depth.',
          matchedField: 'idea_notes',
        },
      ],
      totalHits: 1,
    }),
  };

  const syncServiceMock = {
    getDelta: jest.fn().mockResolvedValue({
      cursor: 0,
      nextCursor: 5,
      hasMore: false,
      serverTime: '2027-01-02T16:00:00.000Z',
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
        IdeasController,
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
        {
          provide: OAuthService,
          useValue: {
            getProvidersStatus: jest.fn().mockReturnValue({
              providers: { google: true, github: false },
            }),
            exchangeCode: jest.fn().mockResolvedValue({
              user: {
                id: userId,
                email: 'alex@cuedeck.dev',
                displayName: 'Alex',
                linkedProviders: ['google'],
                hasPassword: false,
              },
              device: { id: 'dev-1', platform: 'web' },
              deviceId: 'dev-1',
              tokens: {
                accessToken: 'jwt-abc',
                refreshToken: 'ref-xyz',
                expiresInSeconds: 900,
                tokenType: 'Bearer',
              },
            }),
          },
        },
        { provide: ItemsService, useValue: itemsServiceMock },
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

  it('validates DTOs via ZodValidationPipe and delegates across Items, Restore, Ideas Export, Search, Sync & Admin DLQ controllers', async () => {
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

    const restored = await itemsCtrl.restore(authUser, { id: itemId });
    expect(restored.id).toBe(itemId);

    const ideasCtrl = moduleRef.get(IdeasController);
    const exported = await ideasCtrl.exportIdeas(authUser, {
      format: 'obsidian',
    });
    expect(exported.format).toBe('obsidian');
    expect(exported.itemCount).toBe(1);

    const searchCtrl = moduleRef.get(SearchController);
    const searchRes = await searchCtrl.search(authUser, {
      q: 'KEDA',
      section: 'ideas',
      limit: 20,
    });
    expect(searchRes.items[0].matchedField).toBe('idea_notes');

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

    const authCtrl = moduleRef.get(AuthController);
    expect(authCtrl.getOAuthProviders()).toEqual({
      providers: { google: true, github: false },
    });
    const exchanged = await authCtrl.exchangeOAuthCode({ code: 'one-time-code' });
    expect(exchanged.user.linkedProviders).toEqual(['google']);
    expect(exchanged.deviceId).toBe('dev-1');
  });
});
