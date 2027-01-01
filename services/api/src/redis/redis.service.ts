import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import Redis from 'ioredis';
import { loadConfig } from '../config/env';

export interface RealtimeEvent {
  type:
    | 'item.created'
    | 'item.updated'
    | 'item.deleted'
    | 'item.enriched'
    | 'item.ingest_failed'
    | 'highlight.created'
    | 'highlight.updated'
    | 'highlight.deleted'
    | 'playback.updated'
    | 'collection.updated'
    | 'tag.updated';
  userId: string;
  itemId?: string;
  seq?: number;
  payload: Record<string, unknown>;
  timestamp: string;
}

export type RealtimeEventHandler = (event: RealtimeEvent) => void;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client?: Redis;
  private subscriber?: Redis;
  private readonly listeners = new Set<RealtimeEventHandler>();
  private connected = false;

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    const config = loadConfig();
    const commonOpts = {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => Math.min(times * 500, 10_000),
    };

    this.client = new Redis(config.redisUrl, commonOpts);
    this.subscriber = new Redis(config.redisUrl, commonOpts);

    this.client.on('ready', () => {
      this.connected = true;
      this.logger.log('Connected to Redis');
    });
    this.client.on('error', (err) => {
      this.connected = false;
      this.logger.warn(`Redis client error: ${err.message}`);
    });

    this.subscriber.on('error', (err) => {
      this.logger.warn(`Redis subscriber error: ${err.message}`);
    });

    this.subscriber.on('pmessage', (_pattern, _channel, message) => {
      try {
        const parsed = JSON.parse(message) as RealtimeEvent;
        for (const handler of this.listeners) {
          handler(parsed);
        }
      } catch (err) {
        this.logger.warn(
          `Malformed Redis Pub/Sub payload: ${(err as Error).message}`,
        );
      }
    });

    this.client.connect().catch(() => undefined);
    this.subscriber
      .connect()
      .then(() => this.subscriber?.psubscribe('cuedeck:events:*'))
      .then(() => {
        this.logger.log('Subscribed to Redis channel pattern cuedeck:events:*');
      })
      .catch(() => undefined);
  }

  onEvent(handler: RealtimeEventHandler): () => void {
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  async publishUserEvent(
    event: Omit<RealtimeEvent, 'timestamp'> & { timestamp?: string },
  ): Promise<void> {
    const fullEvent: RealtimeEvent = {
      ...event,
      timestamp: event.timestamp || new Date().toISOString(),
    };
    const channel = `cuedeck:events:${event.userId}`;

    if (this.client && this.connected) {
      try {
        await this.client.publish(channel, JSON.stringify(fullEvent));
        return;
      } catch (err) {
        this.logger.warn(
          `Redis publish failed, falling back to local dispatch: ${(err as Error).message}`,
        );
      }
    }

    // Fallback: dispatch directly to in-process listeners (useful in dev/test without Redis)
    for (const handler of this.listeners) {
      handler(fullEvent);
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.client || !this.connected) return null;
    try {
      const val = await this.client.get(key);
      return val ? (JSON.parse(val) as T) : null;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSec = 60): Promise<void> {
    if (!this.client || !this.connected) return;
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSec);
    } catch {
      return;
    }
  }

  async del(key: string): Promise<void> {
    if (!this.client || !this.connected) return;
    try {
      await this.client.del(key);
    } catch {
      return;
    }
  }

  async checkRateLimit(
    key: string,
    limit: number,
    windowSec: number,
  ): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
    const nowSec = Math.floor(Date.now() / 1000);
    const resetAt = nowSec + windowSec;

    if (!this.client || !this.connected) {
      return { allowed: true, remaining: limit, resetAt };
    }

    try {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, windowSec);
      }
      const remaining = Math.max(0, limit - count);
      return {
        allowed: count <= limit,
        remaining,
        resetAt,
      };
    } catch {
      return { allowed: true, remaining: limit, resetAt };
    }
  }

  async ping(): Promise<boolean> {
    if (!this.client || !this.connected) return false;
    try {
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.client?.quit(),
      this.subscriber?.quit(),
    ]);
  }
}
