import type { DevicePlatform, OAuthProvider } from '@cuedeck/types';

export const MOBILE_OAUTH_CALLBACK_URI = 'cuedeck://auth/callback';

export interface OAuthCallbackParams {
  oauthCode: string | null;
  provider: OAuthProvider | null;
  error: string | null;
}

/**
 * Builds the CueDeck API OAuth 2.0 start URL for native iOS/Android deep-link login.
 */
export function buildMobileOAuthStartUrl(
  apiBaseUrl: string,
  provider: OAuthProvider,
  platform: DevicePlatform = 'ios',
  redirectUri: string = MOBILE_OAUTH_CALLBACK_URI,
): string {
  const normalizedBase = apiBaseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    redirectUri,
    platform,
  });
  return `${normalizedBase}/auth/oauth/${provider}?${params.toString()}`;
}

/**
 * Parses query parameters received on `cuedeck://auth/callback?oauth_code=...&provider=...`.
 */
export function parseOAuthCallbackParams(raw: {
  oauth_code?: string | string[];
  code?: string | string[];
  provider?: string | string[];
  error?: string | string[];
}): OAuthCallbackParams {
  const first = (val?: string | string[]): string | null => {
    if (Array.isArray(val)) return val[0]?.trim() || null;
    return typeof val === 'string' && val.trim() ? val.trim() : null;
  };

  const oauthCode = first(raw.oauth_code) ?? first(raw.code);
  const rawProvider = first(raw.provider)?.toLowerCase();
  const provider: OAuthProvider | null =
    rawProvider === 'google' || rawProvider === 'github' ? rawProvider : null;
  const error = first(raw.error);

  return { oauthCode, provider, error };
}

/**
 * Maps backend OAuth error codes into calm, human-friendly messages.
 */
export function formatOAuthErrorMessage(
  error: string | null,
  provider?: OAuthProvider | null,
): string {
  const name =
    provider === 'google'
      ? 'Google'
      : provider === 'github'
        ? 'GitHub'
        : 'OAuth';

  switch (error) {
    case 'oauth_not_configured':
      return `${name} OAuth isn't configured on this API server yet. Set ${
        provider === 'github' ? 'GITHUB_CLIENT_ID' : 'GOOGLE_CLIENT_ID'
      } or continue with Demo Sign-In.`;
    case 'access_denied':
      return `${name} sign-in was cancelled.`;
    case 'invalid_state':
      return 'Security state expired. Please try signing in again.';
    case 'invalid_code':
      return 'The sign-in code expired or was already used. Please try again.';
    default:
      return error
        ? `${name} sign-in failed (${error}).`
        : 'Unable to complete sign-in. Please try again.';
  }
}
