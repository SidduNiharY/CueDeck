import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { and, eq } from 'drizzle-orm';
import { AppConfig, loadConfig } from '../config/env';
import { DatabaseService } from '../database/database.service';
import {
  oauthAccounts,
  OAuthProvider,
  Platform,
  UserRow,
  users,
} from '../database/schema';
import { RedisService } from '../redis/redis.service';
import { OAuthExchangeDto, OAuthStartQueryDto } from './auth.dto';
import { AuthResponseView, AuthService } from './auth.service';

export interface OAuthProvidersStatus {
  providers: {
    google: boolean;
    github: boolean;
  };
}

interface StoredStateRecord {
  provider: OAuthProvider;
  redirectUri: string;
  platform: Platform;
  expiresAt: number;
}

interface StoredOAuthCodeRecord {
  userId: string;
  platform: Platform;
  provider: OAuthProvider;
  expiresAt: number;
}

export interface OAuthProfile {
  provider: OAuthProvider;
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  avatarUrl: string | null;
}

const STATE_TTL_SEC = 600; // 10 minutes
const CODE_TTL_SEC = 60; // 60 seconds

@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);
  private readonly localStates = new Map<string, StoredStateRecord>();
  private readonly localCodes = new Map<string, StoredOAuthCodeRecord>();
  private fetchImpl: typeof fetch;
  private configLoader: () => AppConfig;

  constructor(
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
    private readonly authService: AuthService,
  ) {
    this.fetchImpl = globalThis.fetch.bind(globalThis);
    this.configLoader = loadConfig;
  }

  /**
   * Test hooks for injecting mocked fetch/config without touching real OAuth endpoints.
   */
  setFetchForTesting(fn: typeof fetch): void {
    this.fetchImpl = fn;
  }

  setConfigLoaderForTesting(loader: () => AppConfig): void {
    this.configLoader = loader;
  }

  getProvidersStatus(): OAuthProvidersStatus {
    const cfg = this.configLoader();
    return {
      providers: {
        google: Boolean(cfg.googleClientId && cfg.googleClientSecret),
        github: Boolean(cfg.githubClientId && cfg.githubClientSecret),
      },
    };
  }

  isProviderConfigured(provider: OAuthProvider): boolean {
    const status = this.getProvidersStatus().providers;
    return status[provider];
  }

  getDefaultRedirectUri(): string {
    const cfg = this.configLoader();
    return `${cfg.webAppUrl}/auth/callback`;
  }

  /**
   * Strictly validates redirectUri against safe origins/schemes to prevent open redirects.
   */
  resolveSafeRedirectUri(rawRedirectUri?: string): string {
    const cfg = this.configLoader();
    const defaultUri = this.getDefaultRedirectUri();

    if (!rawRedirectUri || !rawRedirectUri.trim()) {
      return defaultUri;
    }

    const trimmed = rawRedirectUri.trim();
    if (trimmed.startsWith('//') || trimmed.includes('\\')) {
      throw new BadRequestException('Untrusted redirectUri');
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new BadRequestException('Invalid redirectUri');
    }

    // 1. Mobile & Desktop deep-link callback
    if (
      parsed.protocol === 'cuedeck:' &&
      parsed.hostname === 'auth' &&
      parsed.pathname === '/callback'
    ) {
      return 'cuedeck://auth/callback';
    }

    // 2. Web origins allowlist (configured WEB_APP_URL + local dev localhost:3000)
    const allowedWebOrigins = new Set<string>([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]);
    try {
      allowedWebOrigins.add(new URL(cfg.webAppUrl).origin);
    } catch {
      // Ignore malformed WEB_APP_URL
    }

    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      allowedWebOrigins.has(parsed.origin)
    ) {
      return `${parsed.origin}${parsed.pathname}`;
    }

    // 3. Configured chrome-extension:// allowlist
    if (parsed.protocol === 'chrome-extension:' && parsed.host) {
      const extOrigin = `chrome-extension://${parsed.host}`;
      const allowedExt = new Set(
        [
          ...cfg.oauthAllowedExtensions,
          ...cfg.corsOrigins.filter((o) => o.startsWith('chrome-extension://')),
        ].map((entry) =>
          entry.startsWith('chrome-extension://')
            ? entry.replace(/\/+$/, '')
            : `chrome-extension://${entry}`,
        ),
      );
      if (allowedExt.has(extOrigin)) {
        return `${extOrigin}${parsed.pathname}`;
      }
    }

    throw new BadRequestException('Untrusted redirectUri');
  }

  async buildAuthorizationRedirect(
    provider: OAuthProvider,
    query: OAuthStartQueryDto,
  ): Promise<{ redirectUrl: string }> {
    const safeRedirectUri = this.resolveSafeRedirectUri(query.redirectUri);
    const cfg = this.configLoader();

    if (!this.isProviderConfigured(provider)) {
      if (query.format === 'json') {
        throw new ServiceUnavailableException(
          `OAuth provider "${provider}" is not configured on this server`,
        );
      }
      return {
        redirectUrl: this.appendQueryParams(safeRedirectUri, {
          error: 'oauth_not_configured',
          provider,
        }),
      };
    }

    const state = randomBytes(32).toString('base64url');
    const stateRecord: StoredStateRecord = {
      provider,
      redirectUri: safeRedirectUri,
      platform: query.platform || 'web',
      expiresAt: Date.now() + STATE_TTL_SEC * 1000,
    };

    await this.storeState(state, stateRecord);

    const callbackUrl = `${cfg.apiPublicUrl}/api/v1/auth/oauth/${provider}/callback`;

    if (provider === 'google') {
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', cfg.googleClientId);
      authUrl.searchParams.set('redirect_uri', callbackUrl);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'select_account');
      return { redirectUrl: authUrl.toString() };
    }

    const authUrl = new URL('https://github.com/login/oauth/authorize');
    authUrl.searchParams.set('client_id', cfg.githubClientId);
    authUrl.searchParams.set('redirect_uri', callbackUrl);
    authUrl.searchParams.set('scope', 'read:user user:email');
    authUrl.searchParams.set('state', state);
    return { redirectUrl: authUrl.toString() };
  }

  async handleCallback(
    provider: OAuthProvider,
    params: { code?: string; state?: string; error?: string },
  ): Promise<{ redirectUrl: string }> {
    const defaultRedirect = this.getDefaultRedirectUri();

    if (!params.state) {
      return {
        redirectUrl: this.appendQueryParams(defaultRedirect, {
          error: params.error || 'missing_state',
          provider,
        }),
      };
    }

    const storedState = await this.consumeState(params.state);
    if (!storedState || storedState.provider !== provider) {
      return {
        redirectUrl: this.appendQueryParams(defaultRedirect, {
          error: params.error || 'invalid_state',
          provider,
        }),
      };
    }

    const safeRedirectUri = storedState.redirectUri;

    if (params.error) {
      return {
        redirectUrl: this.appendQueryParams(safeRedirectUri, {
          error: params.error,
          provider,
        }),
      };
    }

    if (!params.code) {
      return {
        redirectUrl: this.appendQueryParams(safeRedirectUri, {
          error: 'missing_code',
          provider,
        }),
      };
    }

    if (!this.isProviderConfigured(provider)) {
      return {
        redirectUrl: this.appendQueryParams(safeRedirectUri, {
          error: 'oauth_not_configured',
          provider,
        }),
      };
    }

    try {
      const profile =
        provider === 'google'
          ? await this.exchangeGoogleCode(params.code)
          : await this.exchangeGitHubCode(params.code);

      const user = await this.upsertOAuthUser(profile);

      const oauthCode = randomBytes(32).toString('base64url');
      await this.storeOAuthCode(oauthCode, {
        userId: user.id,
        platform: storedState.platform,
        provider,
        expiresAt: Date.now() + CODE_TTL_SEC * 1000,
      });

      return {
        redirectUrl: this.appendQueryParams(safeRedirectUri, {
          oauth_code: oauthCode,
          provider,
        }),
      };
    } catch (err) {
      this.logger.warn(
        `OAuth ${provider} callback failed: ${(err as Error).message}`,
      );
      return {
        redirectUrl: this.appendQueryParams(safeRedirectUri, {
          error: 'oauth_exchange_failed',
          provider,
        }),
      };
    }
  }

  async exchangeCode(dto: OAuthExchangeDto): Promise<AuthResponseView> {
    const record = await this.consumeOAuthCode(dto.code);
    if (!record) {
      throw new UnauthorizedException(
        'Invalid, expired, or already used OAuth exchange code',
      );
    }

    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.id, record.userId))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException('User account no longer exists');
    }

    const platform = dto.platform || record.platform || 'web';
    const deviceName =
      dto.deviceName || `${platform} (${record.provider} OAuth)`;
    const linkedProviders = await this.authService.getLinkedProviders(user.id);

    return this.authService.issueSessionForUser(
      user,
      deviceName,
      platform,
      linkedProviders,
    );
  }

  private async exchangeGoogleCode(code: string): Promise<OAuthProfile> {
    const cfg = this.configLoader();
    const callbackUrl = `${cfg.apiPublicUrl}/api/v1/auth/oauth/google/callback`;

    const tokenBody = new URLSearchParams({
      code,
      client_id: cfg.googleClientId,
      client_secret: cfg.googleClientSecret,
      redirect_uri: callbackUrl,
      grant_type: 'authorization_code',
    });

    const tokenRes = await this.fetchImpl(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      },
    );
    if (!tokenRes.ok) {
      throw new Error(`Google token exchange returned HTTP ${tokenRes.status}`);
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new Error('Google token response missing access_token');
    }

    const profileRes = await this.fetchImpl(
      'https://openidconnect.googleapis.com/v1/userinfo',
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      },
    );
    if (!profileRes.ok) {
      throw new Error(`Google userinfo returned HTTP ${profileRes.status}`);
    }
    const info = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!info.sub) {
      throw new Error('Google userinfo missing sub');
    }

    return {
      provider: 'google',
      providerAccountId: String(info.sub),
      email: info.email ? info.email.toLowerCase() : null,
      emailVerified: Boolean(info.email_verified),
      displayName: info.name || info.email?.split('@')[0] || 'CueDeck User',
      avatarUrl: info.picture || null,
    };
  }

  private async exchangeGitHubCode(code: string): Promise<OAuthProfile> {
    const cfg = this.configLoader();
    const callbackUrl = `${cfg.apiPublicUrl}/api/v1/auth/oauth/github/callback`;

    const tokenRes = await this.fetchImpl(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: cfg.githubClientId,
          client_secret: cfg.githubClientSecret,
          code,
          redirect_uri: callbackUrl,
        }),
      },
    );
    if (!tokenRes.ok) {
      throw new Error(`GitHub token exchange returned HTTP ${tokenRes.status}`);
    }
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
    };
    if (!tokenJson.access_token) {
      throw new Error(
        `GitHub token response missing access_token (${tokenJson.error || 'unknown'})`,
      );
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenJson.access_token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'CueDeck-API',
    };

    const userRes = await this.fetchImpl('https://api.github.com/user', {
      headers: ghHeaders,
    });
    if (!userRes.ok) {
      throw new Error(`GitHub /user returned HTTP ${userRes.status}`);
    }
    const ghUser = (await userRes.json()) as {
      id?: number | string;
      login?: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string | null;
    };

    if (!ghUser.id) {
      throw new Error('GitHub user response missing id');
    }

    let resolvedEmail: string | null = ghUser.email
      ? ghUser.email.toLowerCase()
      : null;
    let emailVerified = false;

    // Fetch /user/emails to verify email or find primary verified email when profile email is private
    try {
      const emailsRes = await this.fetchImpl(
        'https://api.github.com/user/emails',
        { headers: ghHeaders },
      );
      if (emailsRes.ok) {
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primaryVerified = emails.find((e) => e.primary && e.verified);
        const anyVerified = emails.find((e) => e.verified);
        const chosen = primaryVerified || anyVerified;
        if (chosen) {
          resolvedEmail = chosen.email.toLowerCase();
          emailVerified = true;
        }
      }
    } catch {
      // Fall back to public profile email if /user/emails fails
    }

    return {
      provider: 'github',
      providerAccountId: String(ghUser.id),
      email: resolvedEmail,
      emailVerified,
      displayName:
        ghUser.name || ghUser.login || resolvedEmail?.split('@')[0] || 'GitHub User',
      avatarUrl: ghUser.avatar_url || null,
    };
  }

  private async upsertOAuthUser(profile: OAuthProfile): Promise<UserRow> {
    const now = new Date();

    // 1. Existing linked OAuth account
    const [existingAccount] = await this.database.db
      .select()
      .from(oauthAccounts)
      .where(
        and(
          eq(oauthAccounts.provider, profile.provider),
          eq(oauthAccounts.providerAccountId, profile.providerAccountId),
        ),
      )
      .limit(1);

    if (existingAccount) {
      await this.database.db
        .update(oauthAccounts)
        .set({
          email: profile.email,
          avatarUrl: profile.avatarUrl,
          updatedAt: now,
        })
        .where(eq(oauthAccounts.id, existingAccount.id));

      const [existingUser] = await this.database.db
        .select()
        .from(users)
        .where(eq(users.id, existingAccount.userId))
        .limit(1);

      if (existingUser) {
        if (!existingUser.avatarUrl && profile.avatarUrl) {
          const [updatedUser] = await this.database.db
            .update(users)
            .set({ avatarUrl: profile.avatarUrl, updatedAt: now })
            .where(eq(users.id, existingUser.id))
            .returning();
          return updatedUser || existingUser;
        }
        return existingUser;
      }
    }

    // 2. Match existing user by verified email -> link OAuth provider
    if (profile.email && profile.emailVerified) {
      const [userByEmail] = await this.database.db
        .select()
        .from(users)
        .where(eq(users.email, profile.email))
        .limit(1);

      if (userByEmail) {
        await this.database.db
          .insert(oauthAccounts)
          .values({
            userId: userByEmail.id,
            provider: profile.provider,
            providerAccountId: profile.providerAccountId,
            email: profile.email,
            avatarUrl: profile.avatarUrl,
          })
          .onConflictDoNothing();

        if (!userByEmail.avatarUrl && profile.avatarUrl) {
          const [updatedUser] = await this.database.db
            .update(users)
            .set({ avatarUrl: profile.avatarUrl, updatedAt: now })
            .where(eq(users.id, userByEmail.id))
            .returning();
          return updatedUser || userByEmail;
        }
        return userByEmail;
      }
    }

    // 3. Create brand new OAuth-only user (password_hash = null)
    const finalEmail =
      profile.email ||
      `${profile.provider}_${profile.providerAccountId}@oauth.cuedeck.local`;

    const [createdUser] = await this.database.db
      .insert(users)
      .values({
        email: finalEmail,
        passwordHash: null,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
      })
      .returning();

    await this.database.db.insert(oauthAccounts).values({
      userId: createdUser.id,
      provider: profile.provider,
      providerAccountId: profile.providerAccountId,
      email: profile.email,
      avatarUrl: profile.avatarUrl,
    });

    return createdUser;
  }

  private async storeState(
    state: string,
    record: StoredStateRecord,
  ): Promise<void> {
    this.localStates.set(state, record);
    await this.redis.setJson(
      `cuedeck:oauth:state:${state}`,
      record,
      STATE_TTL_SEC,
    );
  }

  private async consumeState(state: string): Promise<StoredStateRecord | null> {
    const key = `cuedeck:oauth:state:${state}`;
    const fromRedis = await this.redis.getJson<StoredStateRecord>(key);
    const fromLocal = this.localStates.get(state);

    this.localStates.delete(state);
    await this.redis.del(key);

    const found = fromRedis || fromLocal || null;
    if (!found || found.expiresAt < Date.now()) {
      return null;
    }
    return found;
  }

  private async storeOAuthCode(
    code: string,
    record: StoredOAuthCodeRecord,
  ): Promise<void> {
    this.localCodes.set(code, record);
    await this.redis.setJson(
      `cuedeck:oauth:code:${code}`,
      record,
      CODE_TTL_SEC,
    );
  }

  private async consumeOAuthCode(
    code: string,
  ): Promise<StoredOAuthCodeRecord | null> {
    const key = `cuedeck:oauth:code:${code}`;
    const fromRedis = await this.redis.getJson<StoredOAuthCodeRecord>(key);
    const fromLocal = this.localCodes.get(code);

    this.localCodes.delete(code);
    await this.redis.del(key);

    const found = fromRedis || fromLocal || null;
    if (!found || found.expiresAt < Date.now()) {
      return null;
    }
    return found;
  }

  private appendQueryParams(
    baseUri: string,
    params: Record<string, string>,
  ): string {
    const url = new URL(baseUri);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
    return url.toString();
  }
}
