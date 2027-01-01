import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { IncomingMessage } from 'http';
import type WebSocket from 'ws';
import { JwtPayload } from '../common/guards/jwt-auth.guard';
import { loadConfig } from '../config/env';
import { RealtimeEvent, RedisService } from '../redis/redis.service';
import { MetricsService } from '../telemetry/metrics.service';
import { SyncService } from './sync.service';

interface AuthedSocket extends WebSocket {
  userId?: string;
}

const WS_OPEN = 1;

@WebSocketGateway({ path: '/ws' })
export class SyncGateway
  implements
    OnModuleInit,
    OnModuleDestroy,
    OnGatewayConnection,
    OnGatewayDisconnect
{
  private readonly logger = new Logger(SyncGateway.name);
  private readonly jwtSecret = loadConfig().jwtSecret;
  private readonly clientsByUser = new Map<string, Set<AuthedSocket>>();
  private unsubscribeRedis?: () => void;

  constructor(
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
    private readonly syncService: SyncService,
    private readonly metrics: MetricsService,
  ) {}

  onModuleInit(): void {
    this.unsubscribeRedis = this.redis.onEvent((event) => {
      this.broadcastToUser(event);
    });
  }

  onModuleDestroy(): void {
    this.unsubscribeRedis?.();
    this.clientsByUser.clear();
  }

  async handleConnection(
    client: AuthedSocket,
    req?: IncomingMessage,
  ): Promise<void> {
    client.on('message', (raw) => {
      void this.handleRawMessage(client, raw);
    });

    const token = this.extractTokenFromRequest(req);
    if (token) {
      await this.authenticateSocket(client, token);
    }
  }

  handleDisconnect(client: AuthedSocket): void {
    const userId = client.userId;
    if (!userId) return;

    const set = this.clientsByUser.get(userId);
    if (set) {
      set.delete(client);
      if (set.size === 0) {
        this.clientsByUser.delete(userId);
      }
    }
    this.metrics.wsConnectedClients.dec();
    this.metrics.cuedeckWsConnectedClients.dec();
    this.logger.debug(`WS client disconnected for user ${userId}`);
  }

  async handleRawMessage(
    client: AuthedSocket,
    raw: WebSocket.RawData | string,
  ): Promise<void> {
    let parsed: Record<string, unknown>;
    try {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      this.sendJson(client, {
        type: 'error',
        code: 'INVALID_JSON',
        message: 'WebSocket frame must be valid JSON',
      });
      return;
    }

    const msgType = parsed.type;
    if (msgType === 'ping') {
      this.sendJson(client, {
        type: 'pong',
        ts: typeof parsed.ts === 'number' ? parsed.ts : Date.now(),
      });
      return;
    }

    if (msgType === 'auth') {
      const token = typeof parsed.token === 'string' ? parsed.token : '';
      if (!token) {
        this.sendJson(client, {
          type: 'error',
          code: 'INVALID_AUTH',
          message: 'Missing token',
        });
        return;
      }
      await this.authenticateSocket(client, token);
      return;
    }

    if (msgType === 'sync.resume') {
      if (!client.userId) {
        this.sendJson(client, {
          type: 'error',
          code: 'UNAUTHORIZED',
          message: 'Authenticate before resuming sync',
        });
        return;
      }
      const cursor = typeof parsed.cursor === 'number' ? parsed.cursor : 0;
      const delta = await this.syncService.getDelta(client.userId, cursor, 100);
      for (const evt of delta.events) {
        this.sendJson(client, {
          type: 'event',
          event: {
            type: this.mapSyncEventToLiveType(evt.entityType, evt.action),
            userId: evt.userId,
            itemId:
              evt.entityType === 'media_item' ? evt.entityId : undefined,
            seq: evt.seq,
            payload: evt.payload,
            timestamp: evt.createdAt,
          },
        });
      }
      return;
    }
  }

  broadcastToUser(event: RealtimeEvent): void {
    const sockets = this.clientsByUser.get(event.userId);
    if (!sockets || sockets.size === 0) return;

    const frame = JSON.stringify({
      type: 'event',
      event,
    });

    for (const sock of sockets) {
      if (sock.readyState === WS_OPEN) {
        sock.send(frame);
      }
    }
  }

  private async authenticateSocket(
    client: AuthedSocket,
    token: string,
  ): Promise<boolean> {
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.jwtSecret,
      });

      const wasAuthed = Boolean(client.userId);
      if (wasAuthed && client.userId !== payload.sub) {
        this.handleDisconnect(client);
      }

      client.userId = payload.sub;
      let set = this.clientsByUser.get(payload.sub);
      if (!set) {
        set = new Set<AuthedSocket>();
        this.clientsByUser.set(payload.sub, set);
      }

      if (!set.has(client)) {
        set.add(client);
        this.metrics.wsConnectedClients.inc();
        this.metrics.cuedeckWsConnectedClients.inc();
      }

      this.sendJson(client, {
        type: 'connected',
        userId: payload.sub,
        serverTime: new Date().toISOString(),
      });
      return true;
    } catch {
      this.sendJson(client, {
        type: 'error',
        code: 'UNAUTHORIZED',
        message: 'Invalid or expired JWT token',
      });
      try {
        client.close(4001, 'unauthorized');
      } catch {
        // Ignore close errors
      }
      return false;
    }
  }

  private extractTokenFromRequest(req?: IncomingMessage): string | undefined {
    if (!req) return undefined;

    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }

    if (req.url) {
      try {
        const parsed = new URL(req.url, 'http://localhost');
        const token = parsed.searchParams.get('token');
        if (token) return token.replace(/^Bearer\s+/i, '');
      } catch {
        return undefined;
      }
    }

    return undefined;
  }

  private mapSyncEventToLiveType(entityType: string, action: string): string {
    if (entityType === 'media_item') return `item.${action}`;
    if (entityType === 'highlight') return `highlight.${action}`;
    if (entityType === 'playback_progress') return 'playback.updated';
    if (entityType === 'collection') return 'collection.updated';
    if (entityType === 'tag') return 'tag.updated';
    return `${entityType}.${action}`;
  }

  private sendJson(client: AuthedSocket, payload: Record<string, unknown>): void {
    if (client.readyState === WS_OPEN) {
      client.send(JSON.stringify(payload));
    }
  }
}
