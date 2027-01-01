import { Module } from '@nestjs/common';
import {
  CollectionsController,
  TagsController,
} from './collections-tags.controller';
import { CollectionsTagsService } from './collections-tags.service';

@Module({
  controllers: [CollectionsController, TagsController],
  providers: [CollectionsTagsService],
  exports: [CollectionsTagsService],
})
export class CollectionsTagsModule {}
