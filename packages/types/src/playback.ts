import { z } from 'zod';

export const PlaybackProgressSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
  userId: z.string().uuid(),
  positionSeconds: z.number().min(0),
  scrollPercent: z.number().min(0).max(100),
  completed: z.boolean(),
  updatedAt: z.string().datetime(),
});
export type PlaybackProgress = z.infer<typeof PlaybackProgressSchema>;

export const UpsertPlaybackProgressDtoSchema = z.object({
  positionSeconds: z.number().min(0).optional(),
  scrollPercent: z.number().min(0).max(100).optional(),
  completed: z.boolean().optional(),
});
export type UpsertPlaybackProgressDto = z.infer<
  typeof UpsertPlaybackProgressDtoSchema
>;
