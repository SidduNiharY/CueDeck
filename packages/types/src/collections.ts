import { z } from 'zod';

export const CollectionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string().min(1).max(80),
  icon: z.string().max(32).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
  itemsCount: z.number().int().nonnegative().optional(),
  createdAt: z.string().datetime(),
});
export type Collection = z.infer<typeof CollectionSchema>;

export const CreateCollectionDtoSchema = z.object({
  name: z.string().trim().min(1).max(80),
  icon: z.string().max(32).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
});
export type CreateCollectionDto = z.infer<typeof CreateCollectionDtoSchema>;

export const UpdateCollectionDtoSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  icon: z.string().max(32).nullable().optional(),
  color: z.string().max(32).nullable().optional(),
});
export type UpdateCollectionDto = z.infer<typeof UpdateCollectionDtoSchema>;

export const TagSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string().min(1).max(50),
  itemsCount: z.number().int().nonnegative().optional(),
  createdAt: z.string().datetime(),
});
export type Tag = z.infer<typeof TagSchema>;

export const CreateTagDtoSchema = z.object({
  name: z.string().trim().min(1).max(50),
});
export type CreateTagDto = z.infer<typeof CreateTagDtoSchema>;
