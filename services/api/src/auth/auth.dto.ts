import { z } from 'zod';

export const platformSchema = z.enum([
  'ios',
  'android',
  'macos',
  'windows',
  'web',
  'extension',
]);

export const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(120),
  deviceName: z.string().trim().min(1).max(120).optional(),
  platform: platformSchema.optional().default('web'),
});
export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
  deviceName: z.string().trim().min(1).max(120).optional(),
  platform: platformSchema.optional().default('web'),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
  deviceId: z.string().uuid().optional(),
});
export type RefreshDto = z.infer<typeof refreshSchema>;

export const createDeviceTokenSchema = z.object({
  name: z.string().trim().min(1).max(120),
  platform: platformSchema,
});
export type CreateDeviceTokenDto = z.infer<typeof createDeviceTokenSchema>;
