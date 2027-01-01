import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';
import { randomUUID } from 'crypto';
import { loadConfig } from '../config/env';
import { SourceType } from '../database/schema';
import { MetricsService } from '../telemetry/metrics.service';

export const INGEST_EXCHANGE = 'cuedeck.ingest';
export const INGEST_DLX = 'cuedeck.dlx';
export const QUEUE_METADATA = 'ingest.metadata';
export const QUEUE_COVER = 'ingest.cover';
export const QUEUE_SEARCH = 'ingest.search';
export const QUEUE_DLQ = 'ingest.dlq';

export interface IngestJobPayload {
  jobId: string;
  itemId: string;
  userId: string;
  url: string;
  sourceType: SourceType;
  coverUrl?: string;
  rawHtml?: string;
  rawText?: string;
  title?: string;
  authorName?: string;
  authorHandle?: string;
  mediaUrls?: string[];
  attempt: number;
}

export interface DlqMessagePreview {
  deliveryTag: number;
  routingKey: string;
  retryCount: number;
  payload: Partial<IngestJobPayload>;
}

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private connection?: amqp.ChannelModel;
  private channel?: amqp.Channel;
  private connecting?: Promise<boolean>;

  constructor(private readonly metrics: MetricsService) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    await this.ensureConnected();
  }

  isConnected(): boolean {
    return Boolean(this.connection && this.channel);
  }

  async ensureConnected(): Promise<boolean> {
    if (this.channel) return true;
    if (this.connecting) return this.connecting;

    this.connecting = (async () => {
      const config = loadConfig();
      try {
        const conn = await amqp.connect(config.rabbitmqUrl, {
          timeout: 3000,
        });
        conn.on('error', (err: Error) => {
          this.logger.warn(`RabbitMQ connection error: ${err.message}`);
          this.connection = undefined;
          this.channel = undefined;
        });
        conn.on('close', () => {
          this.connection = undefined;
          this.channel = undefined;
        });

        const ch = await conn.createChannel();
        await this.assertTopology(ch);

        this.connection = conn;
        this.channel = ch;
        this.logger.log('Connected to RabbitMQ and asserted CueDeck ingest topology');
        return true;
      } catch (err) {
        this.logger.warn(
          `RabbitMQ unavailable (${(err as Error).message}); ingest jobs will retry lazily`,
        );
        return false;
      } finally {
        this.connecting = undefined;
      }
    })();

    return this.connecting;
  }

  private async assertTopology(ch: amqp.Channel): Promise<void> {
    await ch.assertExchange(INGEST_EXCHANGE, 'direct', { durable: true });
    await ch.assertExchange(INGEST_DLX, 'direct', { durable: true });

    await ch.assertQueue(QUEUE_DLQ, { durable: true });
    await ch.bindQueue(QUEUE_DLQ, INGEST_DLX, QUEUE_DLQ);

    const queueArgs = {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': INGEST_DLX,
        'x-dead-letter-routing-key': QUEUE_DLQ,
      },
    };

    for (const q of [QUEUE_METADATA, QUEUE_COVER, QUEUE_SEARCH]) {
      await ch.assertQueue(q, queueArgs);
      await ch.bindQueue(q, INGEST_EXCHANGE, q);
    }
  }

  async publishIngestJob(
    input: Omit<IngestJobPayload, 'jobId' | 'attempt'> & {
      jobId?: string;
      attempt?: number;
    },
    routingKey: typeof QUEUE_METADATA | typeof QUEUE_COVER | typeof QUEUE_SEARCH = QUEUE_METADATA,
  ): Promise<{ enqueued: boolean; jobId: string }> {
    const job: IngestJobPayload = {
      ...input,
      jobId: input.jobId || randomUUID(),
      attempt: input.attempt ?? 0,
    };

    const ok = await this.ensureConnected();
    if (!ok || !this.channel) {
      this.metrics.ingestEnqueuedTotal.inc({
        source_type: job.sourceType,
        status: 'broker_unavailable',
      });
      return { enqueued: false, jobId: job.jobId };
    }

    try {
      const published = this.channel.publish(
        INGEST_EXCHANGE,
        routingKey,
        Buffer.from(JSON.stringify(job)),
        {
          persistent: true,
          contentType: 'application/json',
          messageId: job.jobId,
          timestamp: Date.now(),
          headers: {
            'x-retry-count': job.attempt,
          },
        },
      );
      this.metrics.ingestEnqueuedTotal.inc({
        source_type: job.sourceType,
        status: published ? 'enqueued' : 'backpressure',
      });
      return { enqueued: published, jobId: job.jobId };
    } catch (err) {
      this.logger.error(`Failed to publish ingest job: ${(err as Error).message}`);
      this.metrics.ingestEnqueuedTotal.inc({
        source_type: job.sourceType,
        status: 'error',
      });
      return { enqueued: false, jobId: job.jobId };
    }
  }

  async inspectDlq(limit = 20): Promise<{
    queue: string;
    messageCount: number;
    messages: DlqMessagePreview[];
  }> {
    const ok = await this.ensureConnected();
    if (!ok || !this.channel) {
      return { queue: QUEUE_DLQ, messageCount: 0, messages: [] };
    }

    const check = await this.channel.checkQueue(QUEUE_DLQ);
    const messages: DlqMessagePreview[] = [];
    const pulled: amqp.GetMessage[] = [];

    for (let i = 0; i < Math.min(limit, check.messageCount); i++) {
      const msg = await this.channel.get(QUEUE_DLQ, { noAck: false });
      if (!msg) break;
      pulled.push(msg);
      let payload: Partial<IngestJobPayload> = {};
      try {
        payload = JSON.parse(msg.content.toString('utf8')) as Partial<IngestJobPayload>;
      } catch {
        payload = {};
      }
      const retryHeader = msg.properties.headers?.['x-retry-count'];
      messages.push({
        deliveryTag: msg.fields.deliveryTag,
        routingKey: msg.fields.routingKey,
        retryCount: typeof retryHeader === 'number' ? retryHeader : 0,
        payload,
      });
    }

    // Requeue inspected messages so inspecting is non-destructive
    for (const msg of pulled.reverse()) {
      this.channel.nack(msg, false, true);
    }

    return {
      queue: QUEUE_DLQ,
      messageCount: check.messageCount,
      messages,
    };
  }

  async replayDlq(
    limit = 50,
    targetQueue:
      | typeof QUEUE_METADATA
      | typeof QUEUE_COVER
      | typeof QUEUE_SEARCH = QUEUE_METADATA,
  ): Promise<{
    replayedCount: number;
    failedCount: number;
    targetQueue: string;
    replayedJobIds: string[];
    itemIds: string[];
  }> {
    const ok = await this.ensureConnected();
    if (!ok || !this.channel) {
      return {
        replayedCount: 0,
        failedCount: 0,
        targetQueue,
        replayedJobIds: [],
        itemIds: [],
      };
    }

    let replayedCount = 0;
    let failedCount = 0;
    const replayedJobIds: string[] = [];
    const itemIds: string[] = [];

    for (let i = 0; i < limit; i++) {
      const msg = await this.channel.get(QUEUE_DLQ, { noAck: false });
      if (!msg) break;

      try {
        const parsed = JSON.parse(msg.content.toString('utf8')) as IngestJobPayload;
        const replayedJob: IngestJobPayload = {
          ...parsed,
          jobId: randomUUID(),
          attempt: 0,
        };
        this.channel.publish(
          INGEST_EXCHANGE,
          targetQueue,
          Buffer.from(JSON.stringify(replayedJob)),
          {
            persistent: true,
            contentType: 'application/json',
            messageId: replayedJob.jobId,
            timestamp: Date.now(),
            headers: {
              'x-retry-count': 0,
              'x-replayed-from-dlq': true,
            },
          },
        );
        this.channel.ack(msg);
        replayedCount += 1;
        replayedJobIds.push(replayedJob.jobId);
        this.metrics.dlqReplayedTotal.inc();
        if (replayedJob.itemId) {
          itemIds.push(replayedJob.itemId);
        }
      } catch (err) {
        this.logger.error(`Failed to replay DLQ message: ${(err as Error).message}`);
        this.channel.nack(msg, false, true);
        failedCount += 1;
      }
    }

    return {
      replayedCount,
      failedCount,
      targetQueue,
      replayedJobIds,
      itemIds,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close().catch(() => undefined);
    await this.connection?.close().catch(() => undefined);
  }
}
