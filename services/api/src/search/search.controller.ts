import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { SearchService } from './search.service';

const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(300),
  type: z
    .enum(['all', 'items', 'transcripts', 'highlights'])
    .optional()
    .default('all'),
  sourceType: z
    .enum(['youtube', 'youtube_short', 'linkedin', 'x', 'blog'])
    .optional(),
  status: z
    .enum(['inbox', 'queued', 'archived', 'snoozed', 'cold'])
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

@Controller('search')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(searchQuerySchema))
    query: z.infer<typeof searchQuerySchema>,
  ) {
    return this.searchService.search(user.userId, query);
  }
}
