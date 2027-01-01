import { z } from 'zod';

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  icon: z.string().max(32).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
});
export type CreateCollectionDto = z.infer<typeof createCollectionSchema>;

export const updateCollectionSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  icon: z.string().max(32).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
});
export type UpdateCollectionDto = z.infer<typeof updateCollectionSchema>;

export const createTagSchema = z.object({
  name: z.string().trim().min(1).max(50),
});
export type CreateTagDto = z.infer<typeof createTagSchema>;
