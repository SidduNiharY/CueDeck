import { z } from 'zod';

export const upsertPlaybackSchema = z.object({
  positionSeconds: z.number().min(0).optional(),
  scrollPercent: z.number().min(0).max(100).optional(),
  completed: z.boolean().optional(),
});
export type UpsertPlaybackDto = z.infer<typeof upsertPlaybackSchema>;
