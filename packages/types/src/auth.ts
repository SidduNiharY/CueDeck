import { z } from 'zod';
import { DEVICE_PLATFORMS, OAUTH_PROVIDERS } from './constants.js';

export const DevicePlatformSchema = z.enum(DEVICE_PLATFORMS);
export type DevicePlatform = z.infer<typeof DevicePlatformSchema>;

export const OAuthProviderSchema = z.enum(OAUTH_PROVIDERS);
export type OAuthProvider = z.infer<typeof OAuthProviderSchema>;

export const OAuthProvidersStatusSchema = z.object({
  providers: z.object({
    google: z.boolean(),
    github: z.boolean(),
  }),
});
export type OAuthProvidersStatus = z.infer<typeof OAuthProvidersStatusSchema>;

export const OAuthExchangeDtoSchema = z.object({
  code: z.string().min(1),
  platform: DevicePlatformSchema.optional(),
  deviceName: z.string().min(1).max(120).optional(),
});
export type OAuthExchangeDto = z.infer<typeof OAuthExchangeDtoSchema>;

export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().min(1).max(120),
  avatarUrl: z.string().url().nullable().optional(),
  linkedProviders: z.array(OAuthProviderSchema).optional(),
  hasPassword: z.boolean().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type User = z.infer<typeof UserSchema>;

export const DeviceSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string().min(1).max(120),
  platform: DevicePlatformSchema,
  lastSeenAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export type Device = z.infer<typeof DeviceSchema>;

export const RegisterDtoSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(120),
  deviceName: z.string().min(1).max(120).optional(),
  platform: DevicePlatformSchema.optional().default('web'),
});
export type RegisterDto = z.infer<typeof RegisterDtoSchema>;

export const LoginDtoSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
  deviceName: z.string().min(1).max(120).optional(),
  platform: DevicePlatformSchema.optional().default('web'),
});
export type LoginDto = z.infer<typeof LoginDtoSchema>;

export const RefreshTokenDtoSchema = z.object({
  refreshToken: z.string().min(1),
  deviceId: z.string().uuid().optional(),
});
export type RefreshTokenDto = z.infer<typeof RefreshTokenDtoSchema>;

export const CreateDeviceTokenDtoSchema = z.object({
  name: z.string().min(1).max(120),
  platform: DevicePlatformSchema,
});
export type CreateDeviceTokenDto = z.infer<typeof CreateDeviceTokenDtoSchema>;

export const AuthTokensSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
  tokenType: z.literal('Bearer').default('Bearer'),
});
export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const AuthResponseSchema = z.object({
  user: UserSchema,
  device: DeviceSchema,
  tokens: AuthTokensSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const DeviceTokenResponseSchema = z.object({
  device: DeviceSchema,
  token: z.string().min(1),
  expiresAt: z.string().datetime().nullable(),
});
export type DeviceTokenResponse = z.infer<typeof DeviceTokenResponseSchema>;
