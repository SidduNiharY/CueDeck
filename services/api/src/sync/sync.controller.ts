import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { SyncService } from './sync.service';

const deltaQuerySchema = z.object({
  cursor: z.coerce.number().int().nonnegative().optional().default(0),
  limit: z.coerce.number().int().min(1).max(500).optional().default(100),
});

@Controller('sync')
@UseGuards(JwtAuthGuard)
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Get('delta')
  getDelta(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(deltaQuerySchema))
    query: z.infer<typeof deltaQuerySchema>,
  ) {
    return this.syncService.getDelta(user.userId, query.cursor, query.limit);
  }
}
