import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  BatchTriageDto,
  batchTriageSchema,
  CreateItemDto,
  createItemSchema,
  ListItemsQueryDto,
  listItemsQuerySchema,
  SnoozeItemDto,
  snoozeItemSchema,
  TriageItemDto,
  triageItemSchema,
  UpdateItemDto,
  updateItemSchema,
} from './items.dto';
import { ItemsService } from './items.service';

const autoFadeSchema = z.object({
  days: z.coerce.number().int().min(1).max(365).optional(),
});

@Controller('items')
@UseGuards(JwtAuthGuard)
export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createItemSchema)) dto: CreateItemDto,
  ) {
    return this.itemsService.create(user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listItemsQuerySchema))
    query: ListItemsQueryDto,
  ) {
    return this.itemsService.findAll(user.userId, query);
  }

  @Post('auto-fade')
  @HttpCode(HttpStatus.OK)
  autoFade(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(autoFadeSchema.optional()))
    body?: z.infer<typeof autoFadeSchema>,
  ) {
    return this.itemsService.runAutoFade(user.userId, body?.days);
  }

  @Post('batch-triage')
  @HttpCode(HttpStatus.OK)
  batchTriageCanonical(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(batchTriageSchema)) dto: BatchTriageDto,
  ) {
    return this.itemsService.batchTriage(user.userId, dto);
  }

  @Post('triage/batch')
  @HttpCode(HttpStatus.OK)
  batchTriage(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(batchTriageSchema)) dto: BatchTriageDto,
  ) {
    return this.itemsService.batchTriage(user.userId, dto);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.itemsService.findOne(user.userId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateItemSchema)) dto: UpdateItemDto,
  ) {
    return this.itemsService.update(user.userId, id, dto);
  }

  @Post(':id/triage')
  @HttpCode(HttpStatus.OK)
  triage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(triageItemSchema)) dto: TriageItemDto,
  ) {
    return this.itemsService.triage(user.userId, id, dto);
  }

  @Post(':id/snooze')
  @HttpCode(HttpStatus.OK)
  snooze(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(snoozeItemSchema)) dto: SnoozeItemDto,
  ) {
    return this.itemsService.triage(user.userId, id, {
      status: 'snoozed',
      snoozedUntil: dto.snoozedUntil,
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.itemsService.remove(user.userId, id);
  }
}
