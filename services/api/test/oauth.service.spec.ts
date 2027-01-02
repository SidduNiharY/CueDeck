import {
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/auth/auth.service';
import { OAuthService } from '../src/auth/oauth.service';
import { AppConfig, loadConfig } from '../src/config/env';
import { DatabaseService } from '../src/database/database.service';
import { RedisService } from '../src/redis/redis.service';

function makeChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const methods = [
    'from',
    'where',
    'limit',
    'orderBy',
    'values',
    'set',
    'returning',
    'onConflictDoNothing',
  ];
  for (const m of methods) {
    chain[m] = jest.fn(() => chain);
  }
  chain.then = (resolve: (v: unknown) => void) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('OAuthService — Google & GitHub OAuth 2.0, CSRF, Open Redirect Protection & Account Linking', () => {
  const now = new Date('2027-01-02T23:00:00.000Z');
  const existingUserId = '550e8400-e29b-41d4-a716-446655440000';
  const newUserId = '550e8400-e29b-41d4-a716-446655440099';
  const deviceId = '660e8400-e29b-41d4-a716-446655440001';

  const configuredConfig: AppConfig = {
    ...loadConfig(),
    apiPublicUrl: 'https://api.cuedeck.dev',
    webAppUrl: 'https://app.cuedeck.dev',
    googleClientId: 'google-client-id-123',
    googleClientSecret: 'google-client-secret-456',
    githubClientId: 'github-client-id-789',
    githubClientSecret: 'github-client-secret-abc',
    oauthAllowedExtensions: ['abcdefghijklmnop'],
  };

  let dbMock: {
    select: jest.Mock;
    insert: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  let redisMock: {
    getJson: jest.Mock;
    setJson: jest.Mock;
    del: jest.Mock;
  };
  let jwtService: JwtService;
  let authService: AuthService;
  let oauthService: OAuthService;

  beforeEach(() => {
    dbMock = {
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };
    redisMock = {
      getJson: jest.fn().mockResolvedValue(null),
      setJson: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };
    jwtService = new JwtService({
      secret: 'cuedeck-dev-jwt-secret-change-in-production',
    });
    authService = new AuthService(
      { db: dbMock } as unknown as DatabaseService,
      jwtService,
    );
    oauthService = new OAuthService(
      { db: dbMock } as unknown as DatabaseService,
      redisMock as unknown as RedisService,
      authService,
    );
    oauthService.setConfigLoaderForTesting(() => configuredConfig);
  });

  it('reports configured provider status accurately via /auth/oauth/providers', () => {
    expect(oauthService.getProvidersStatus()).toEqual({
      providers: { google: true, github: true },
    });

    oauthService.setConfigLoaderForTesting(() => ({
      ...configuredConfig,
      googleClientId: '',
      githubClientSecret: '',
    }));
    expect(oauthService.getProvidersStatus()).toEqual({
      providers: { google: false, github: false },
    });
  });

  it('blocks open redirects while allowing WEB_APP_URL, localhost:3000, cuedeck://auth/callback, and allowlisted extensions', () => {
    expect(
      oauthService.resolveSafeRedirectUri(
        'https://app.cuedeck.dev/auth/callback',
      ),
    ).toBe('https://app.cuedeck.dev/auth/callback');
    expect(
      oauthService.resolveSafeRedirectUri('http://localhost:3000/auth/callback'),
    ).toBe('http://localhost:3000/auth/callback');
    expect(
      oauthService.resolveSafeRedirectUri('cuedeck://auth/callback'),
    ).toBe('cuedeck://auth/callback');
    expect(
      oauthService.resolveSafeRedirectUri(
        'chrome-extension://abcdefghijklmnop/callback.html',
      ),
    ).toBe('chrome-extension://abcdefghijklmnop/callback.html');

    expect(() =>
      oauthService.resolveSafeRedirectUri('https://evil.example.com/steal'),
    ).toThrow(BadRequestException);
    expect(() =>
      oauthService.resolveSafeRedirectUri('//evil.example.com/steal'),
    ).toThrow(BadRequestException);
    expect(() =>
      oauthService.resolveSafeRedirectUri('javascript:alert(1)'),
    ).toThrow(BadRequestException);
    expect(() =>
      oauthService.resolveSafeRedirectUri(
        'chrome-extension://untrustedext/callback.html',
      ),
    ).toThrow(BadRequestException);
  });

  it('redirects cleanly with error=oauth_not_configured (or throws 503 when format=json) when credentials are unset', async () => {
    oauthService.setConfigLoaderForTesting(() => ({
      ...configuredConfig,
      googleClientId: '',
      googleClientSecret: '',
    }));

    const { redirectUrl } = await oauthService.buildAuthorizationRedirect(
      'google',
      {
        redirectUri: 'http://localhost:3000/auth/callback',
        platform: 'web',
        format: 'redirect',
      },
    );
    expect(redirectUrl).toBe(
      'http://localhost:3000/auth/callback?error=oauth_not_configured&provider=google',
    );

    await expect(
      oauthService.buildAuthorizationRedirect('google', {
        redirectUri: 'http://localhost:3000/auth/callback',
        platform: 'web',
        format: 'json',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('rejects callback with missing, invalid, or replayed CSRF state', async () => {
    const missing = await oauthService.handleCallback('google', {
      code: 'abc',
    });
    expect(missing.redirectUrl).toContain('error=missing_state');

    const bogus = await oauthService.handleCallback('google', {
      code: 'abc',
      state: 'non-existent-state',
    });
    expect(bogus.redirectUrl).toContain('error=invalid_state');

    // Start Google flow, then try replaying its state on GitHub (cross-provider CSRF)
    const start = await oauthService.buildAuthorizationRedirect('google', {
      redirectUri: 'http://localhost:3000/auth/callback',
      platform: 'web',
      format: 'redirect',
    });
    const state = new URL(start.redirectUrl).searchParams.get('state')!;
    const crossProvider = await oauthService.handleCallback('github', {
      code: 'abc',
      state,
    });
    expect(crossProvider.redirectUrl).toContain('error=invalid_state');
  });

  it('handles provider denial/error cleanly by redirecting back with error query param', async () => {
    const start = await oauthService.buildAuthorizationRedirect('github', {
      redirectUri: 'cuedeck://auth/callback',
      platform: 'ios',
      format: 'redirect',
    });
    const state = new URL(start.redirectUrl).searchParams.get('state')!;

    const res = await oauthService.handleCallback('github', {
      state,
      error: 'access_denied',
    });
    expect(res.redirectUrl).toBe(
      'cuedeck://auth/callback?error=access_denied&provider=github',
    );
  });

  it('completes Google OAuth callback, links existing verified email user, mints one-time oauth_code, exchanges for AuthResponse, and rejects code replay', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: 'google-access-tok' }))
      .mockResolvedValueOnce(
        jsonResponse({
          sub: 'google-sub-42',
          email: 'Alex@CueDeck.dev',
          email_verified: true,
          name: 'Alex Rivera',
          picture: 'https://lh3.googleusercontent.com/alex.png',
        }),
      );
    oauthService.setFetchForTesting(fetchMock as unknown as typeof fetch);

    const start = await oauthService.buildAuthorizationRedirect('google', {
      redirectUri: 'http://localhost:3000/auth/callback',
      platform: 'web',
      format: 'redirect',
    });
    const authUrl = new URL(start.redirectUrl);
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.searchParams.get('scope')).toBe('openid email profile');
    const state = authUrl.searchParams.get('state')!;

    const existingUser = {
      id: existingUserId,
      email: 'alex@cuedeck.dev',
      passwordHash: '$2a$10$existinghash',
      displayName: 'Alex Rivera',
      avatarUrl: null,
      createdAt: now,
      updatedAt: now,
    };
    const updatedUser = {
      ...existingUser,
      avatarUrl: 'https://lh3.googleusercontent.com/alex.png',
    };

    // upsertOAuthUser: 1) lookup oauth_accounts -> none, 2) lookup user by verified email -> existingUser, 3) insert oauth_accounts, 4) update avatarUrl
    dbMock.select
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([existingUser]));
    dbMock.insert.mockReturnValueOnce(makeChain([]));
    dbMock.update.mockReturnValueOnce(makeChain([updatedUser]));

    const cb = await oauthService.handleCallback('google', {
      code: 'google-auth-code',
      state,
    });
    const cbUrl = new URL(cb.redirectUrl);
    expect(cbUrl.origin).toBe('http://localhost:3000');
    expect(cbUrl.pathname).toBe('/auth/callback');
    expect(cbUrl.searchParams.get('provider')).toBe('google');
    expect(cbUrl.searchParams.get('accessToken')).toBeNull(); // JWT never in URL
    const oauthCode = cbUrl.searchParams.get('oauth_code')!;
    expect(oauthCode).toBeTruthy();

    // Exchange one-time code for AuthResponse
    dbMock.select
      .mockReturnValueOnce(makeChain([updatedUser])) // lookup user
      .mockReturnValueOnce(makeChain([{ provider: 'google' }])); // getLinkedProviders
    dbMock.insert.mockReturnValueOnce(
      makeChain([
        {
          id: deviceId,
          userId: existingUserId,
          name: 'web (google OAuth)',
          platform: 'web',
          refreshTokenHash: 'hash',
          lastSeenAt: now,
          createdAt: now,
        },
      ]),
    );

    const authRes = await oauthService.exchangeCode({ code: oauthCode });
    expect(authRes.user.id).toBe(existingUserId);
    expect(authRes.user.linkedProviders).toEqual(['google']);
    expect(authRes.user.hasPassword).toBe(true);
    expect(authRes.deviceId).toBe(deviceId);
    expect(authRes.tokens.accessToken).toBeTruthy();
    expect(authRes.tokens.refreshToken).toBeTruthy();

    // Replay of the same one-time code MUST fail with 401
    await expect(
      oauthService.exchangeCode({ code: oauthCode }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('completes GitHub OAuth with private email (/user/emails fallback) and creates new OAuth-only user (passwordHash=null)', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: 'gh-access-tok' }))
      .mockResolvedValueOnce(
        jsonResponse({
          id: 987654,
          login: 'octodev',
          name: 'Octo Dev',
          email: null, // private GitHub email
          avatar_url: 'https://avatars.githubusercontent.com/u/987654',
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse([
          { email: 'unverified@example.com', primary: false, verified: false },
          { email: 'octo@cuedeck.dev', primary: true, verified: true },
        ]),
      );
    oauthService.setFetchForTesting(fetchMock as unknown as typeof fetch);

    const start = await oauthService.buildAuthorizationRedirect('github', {
      redirectUri: 'cuedeck://auth/callback',
      platform: 'android',
      format: 'redirect',
    });
    const authUrl = new URL(start.redirectUrl);
    expect(authUrl.origin).toBe('https://github.com');
    expect(authUrl.searchParams.get('scope')).toBe('read:user user:email');
    const state = authUrl.searchParams.get('state')!;

    const createdOAuthUser = {
      id: newUserId,
      email: 'octo@cuedeck.dev',
      passwordHash: null,
      displayName: 'Octo Dev',
      avatarUrl: 'https://avatars.githubusercontent.com/u/987654',
      createdAt: now,
      updatedAt: now,
    };

    // upsertOAuthUser: 1) lookup oauth_accounts -> none, 2) lookup user by email -> none, 3) insert users, 4) insert oauth_accounts
    dbMock.select
      .mockReturnValueOnce(makeChain([]))
      .mockReturnValueOnce(makeChain([]));
    dbMock.insert
      .mockReturnValueOnce(makeChain([createdOAuthUser]))
      .mockReturnValueOnce(makeChain([]));

    const cb = await oauthService.handleCallback('github', {
      code: 'gh-auth-code',
      state,
    });
    expect(cb.redirectUrl.startsWith('cuedeck://auth/callback?')).toBe(true);
    const oauthCode = new URL(cb.redirectUrl).searchParams.get('oauth_code')!;

    // Exchange for mobile AuthResponse
    dbMock.select
      .mockReturnValueOnce(makeChain([createdOAuthUser]))
      .mockReturnValueOnce(makeChain([{ provider: 'github' }]));
    dbMock.insert.mockReturnValueOnce(
      makeChain([
        {
          id: deviceId,
          userId: newUserId,
          name: 'Pixel 9',
          platform: 'android',
          refreshTokenHash: 'hash',
          lastSeenAt: now,
          createdAt: now,
        },
      ]),
    );

    const authRes = await oauthService.exchangeCode({
      code: oauthCode,
      platform: 'android',
      deviceName: 'Pixel 9',
    });

    expect(authRes.user.email).toBe('octo@cuedeck.dev');
    expect(authRes.user.hasPassword).toBe(false);
    expect(authRes.user.linkedProviders).toEqual(['github']);
    expect(authRes.device.platform).toBe('android');
  });
});
