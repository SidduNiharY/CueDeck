import { z } from 'zod';

export const platformSchema = z.enum([
  'ios',
  'android',
  'macos',
  'windows',
  'web',
  'extension',
]);

export const oauthProviderSchema = z.enum(['google', 'github']);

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

export const oauthStartQuerySchema = z.object({
  redirectUri: z.string().trim().max(1024).optional(),
  platform: platformSchema.optional().default('web'),
  format: z.enum(['redirect', 'json']).optional().default('redirect'),
});
export type OAuthStartQueryDto = z.infer<typeof oauthStartQuerySchema>;

export const oauthExchangeSchema = z.object({
  code: z.string().trim().min(1).max(256),
  platform: platformSchema.optional(),
  deviceName: z.string().trim().min(1).max(120).optional(),
});
export type OAuthExchangeDto = z.infer<typeof oauthExchangeSchema>;
