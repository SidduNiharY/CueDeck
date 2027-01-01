import { Global, Module } from '@nestjs/common';
import { QueueService } from './queue.service';
import { AdminQueueController } from './admin-queue.controller';

@Global()
@Module({
  controllers: [AdminQueueController],
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
