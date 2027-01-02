import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { IdeaExportQueryDto, ideaExportQuerySchema } from './items.dto';
import { ItemsService } from './items.service';

@Controller('ideas')
@UseGuards(JwtAuthGuard)
export class IdeasController {
  constructor(private readonly itemsService: ItemsService) {}

  @Get('export')
  exportIdeas(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ideaExportQuerySchema))
    query: IdeaExportQueryDto,
  ) {
    return this.itemsService.exportIdeas(user.userId, query);
  }
}
