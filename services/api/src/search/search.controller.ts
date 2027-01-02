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
  section: z
    .enum(['videos', 'blogs', 'linkedin', 'x', 'other', 'ideas'])
    .optional(),
  sourceType: z
    .enum(['youtube', 'youtube_short', 'blog', 'linkedin', 'x', 'other'])
    .optional(),
  isIdea: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (typeof v === 'string' ? v === 'true' : v))
    .optional(),
  ideaStatus: z
    .enum(['saved', 'planned', 'building', 'implemented'])
    .optional(),
  ideaPriority: z.enum(['low', 'medium', 'high']).optional(),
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
