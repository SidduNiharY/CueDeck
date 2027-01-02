import { Module } from '@nestjs/common';
import { IdeasController } from './ideas.controller';
import { ItemsController } from './items.controller';
import { ItemsService } from './items.service';

@Module({
  controllers: [ItemsController, IdeasController],
  providers: [ItemsService],
  exports: [ItemsService],
})
export class ItemsModule {}
