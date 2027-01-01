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
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  CreateHighlightDto,
  createHighlightSchema,
  ExportHighlightsQueryDto,
  exportHighlightsQuerySchema,
  ListHighlightsQueryDto,
  listHighlightsQuerySchema,
  UpdateHighlightDto,
  updateHighlightSchema,
} from './highlights.dto';
import { HighlightsService } from './highlights.service';

@Controller('highlights')
@UseGuards(JwtAuthGuard)
export class HighlightsController {
  constructor(private readonly highlightsService: HighlightsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createHighlightSchema)) dto: CreateHighlightDto,
  ) {
    return this.highlightsService.create(user.userId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listHighlightsQuerySchema))
    query: ListHighlightsQueryDto,
  ) {
    return this.highlightsService.findAll(user.userId, query);
  }

  @Get('export')
  export(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(exportHighlightsQuerySchema))
    query: ExportHighlightsQueryDto,
  ) {
    return this.highlightsService.exportHighlights(user.userId, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.highlightsService.findOne(user.userId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateHighlightSchema)) dto: UpdateHighlightDto,
  ) {
    return this.highlightsService.update(user.userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.highlightsService.remove(user.userId, id);
  }
}
