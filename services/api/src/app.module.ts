import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { CollectionsTagsModule } from './collections-tags/collections-tags.module';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { DatabaseModule } from './database/database.module';
import { HighlightsModule } from './highlights/highlights.module';
import { ItemsModule } from './items/items.module';
import { PlaybackModule } from './playback/playback.module';
import { QueueModule } from './queue/queue.module';
import { RedisModule } from './redis/redis.module';
import { SearchModule } from './search/search.module';
import { StorageModule } from './storage/storage.module';
import { SyncModule } from './sync/sync.module';
import { HttpMetricsInterceptor } from './telemetry/http-metrics.interceptor';
import { TelemetryModule } from './telemetry/telemetry.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    DatabaseModule,
    TelemetryModule,
    RedisModule,
    QueueModule,
    StorageModule,
    SyncModule,
    SearchModule,
    AuthModule,
    ItemsModule,
    HighlightsModule,
    PlaybackModule,
    CollectionsTagsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpMetricsInterceptor,
    },
  ],
})
export class AppModule {}
