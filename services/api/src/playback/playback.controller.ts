import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { UpsertPlaybackDto, upsertPlaybackSchema } from './playback.dto';
import { PlaybackService } from './playback.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class PlaybackController {
  constructor(private readonly playbackService: PlaybackService) {}

  @Get('items/:id/progress')
  getItemProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) itemId: string,
  ) {
    return this.playbackService.getForItem(user.userId, itemId);
  }

  @Put('items/:id/progress')
  upsertItemProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) itemId: string,
    @Body(new ZodValidationPipe(upsertPlaybackSchema)) dto: UpsertPlaybackDto,
  ) {
    return this.playbackService.upsert(user.userId, itemId, dto);
  }

  @Get('playback')
  listRecent(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = Math.min(Math.max(parseInt(limitRaw || '20', 10) || 20, 1), 100);
    return this.playbackService.listRecent(user.userId, limit);
  }

  @Get('playback/:itemId')
  getPlayback(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
  ) {
    return this.playbackService.getForItem(user.userId, itemId);
  }

  @Put('playback/:itemId')
  upsertPlayback(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
    @Body(new ZodValidationPipe(upsertPlaybackSchema)) dto: UpsertPlaybackDto,
  ) {
    return this.playbackService.upsert(user.userId, itemId, dto);
  }
}
