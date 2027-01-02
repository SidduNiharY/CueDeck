import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { z } from 'zod';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { DatabaseService } from '../database/database.service';
import { mediaItems } from '../database/schema';
import {
  QUEUE_COVER,
  QUEUE_METADATA,
  QUEUE_SEARCH,
  QueueService,
} from './queue.service';

const replaySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(50),
  targetQueue: z
    .enum([QUEUE_METADATA, QUEUE_COVER, QUEUE_SEARCH])
    .default(QUEUE_METADATA),
});

@Controller('admin/dlq')
@UseGuards(JwtAuthGuard)
export class AdminQueueController {
  constructor(
    private readonly queue: QueueService,
    private readonly database: DatabaseService,
  ) {}

  @Get()
  async inspect(@Query('limit') limitRaw?: string) {
    const limit = Math.min(Math.max(parseInt(limitRaw || '50', 10) || 50, 1), 100);
    const res = await this.queue.inspectDlq(limit);
    return res.messages.map((m) => ({
      jobId: m.payload.jobId || '',
      itemId: m.payload.itemId || '',
      userId: m.payload.userId || '',
      sourceType: m.payload.sourceType || 'other',
      url: m.payload.url || '',
      attempt: m.retryCount || m.payload.attempt || 0,
      payload: m.payload,
    }));
  }

  @Post('replay')
  @HttpCode(HttpStatus.OK)
  async replay(
    @Body(new ZodValidationPipe(replaySchema.optional()))
    body?: z.infer<typeof replaySchema>,
  ) {
    const limit = body?.limit ?? 50;
    const targetQueue = body?.targetQueue ?? QUEUE_METADATA;
    const result = await this.queue.replayDlq(limit, targetQueue);

    if (result.itemIds.length > 0) {
      await this.database.db
        .update(mediaItems)
        .set({
          ingestStatus: 'pending',
          ingestError: null,
          updatedAt: new Date(),
        })
        .where(inArray(mediaItems.id, result.itemIds));
    }

    return {
      replayedCount: result.replayedCount,
      failedCount: result.failedCount,
      targetQueue: result.targetQueue,
      replayedJobIds: result.replayedJobIds,
    };
  }
}
