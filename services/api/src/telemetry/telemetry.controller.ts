import { Controller, Get, Header, Res } from '@nestjs/common';
import { Response } from 'express';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';
import { QueueService } from '../queue/queue.service';
import { MetricsService } from './metrics.service';

@Controller()
export class TelemetryController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
  ) {}

  @Get('healthz')
  async healthz() {
    const [pgOk, redisOk] = await Promise.all([
      this.db.ping(),
      this.redis.ping(),
    ]);
    return {
      status: 'ok',
      service: 'cuedeck-api',
      services: {
        postgres: pgOk ? 'up' : 'down',
        redis: redisOk ? 'up' : 'down',
        rabbitmq: this.queue.isConnected() ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    };
  }

  @Get('readyz')
  async readyz(@Res() res: Response) {
    const [pgOk, redisOk] = await Promise.all([
      this.db.ping(),
      this.redis.ping(),
    ]);
    const rabbitOk = this.queue.isConnected();

    const ready = pgOk;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'degraded',
      dependencies: {
        postgres: pgOk ? 'up' : 'down',
        redis: redisOk ? 'up' : 'down',
        rabbitmq: rabbitOk ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    });
  }

  @Get('metrics')
  @Header('Cache-Control', 'no-store')
  async getMetrics(@Res() res: Response) {
    const body = await this.metrics.getMetricsText();
    res.setHeader('Content-Type', this.metrics.getContentType());
    res.send(body);
  }
}
