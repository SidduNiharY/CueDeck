import type {
  AuthResponse,
  AuthTokens,
  BatchTriageDto,
  Collection,
  CreateCollectionDto,
  CreateDeviceTokenDto,
  CreateHighlightDto,
  CreateItemDto,
  CreateTagDto,
  DeltaSyncQuery,
  DeltaSyncResponse,
  Device,
  DeviceTokenResponse,
  DlqMessage,
  DlqReplayRequest,
  DlqReplayResponse,
  Highlight,
  HighlightExportPayload,
  HighlightExportQuery,
  HighlightFilterQuery,
  HighlightWithItem,
  ItemFilterQuery,
  LoginDto,
  MediaItem,
  MediaUploadResponse,
  PaginatedItemsResponse,
  PlaybackProgress,
  RefreshTokenDto,
  RegisterDto,
  SearchQuery,
  SearchResult,
  SnoozeItemDto,
  Tag,
  UpdateCollectionDto,
  UpdateHighlightDto,
  UpdateItemDto,
  UpsertPlaybackProgressDto,
  User,
} from '@cuedeck/types';

export interface ApiErrorPayload {
  statusCode?: number;
  code?: string;
  message?: string | string[];
  details?: unknown;
}

export class CueDeckApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    code = 'API_ERROR',
    details?: unknown,
  ) {
    super(message);
    this.name = 'CueDeckApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface CueDeckClientConfig {
  baseUrl?: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  getRefreshToken?: () => string | null | Promise<string | null>;
  onTokensRefreshed?: (tokens: AuthTokens) => void | Promise<void>;
  onAuthFailure?: () => void | Promise<void>;
  fetchFn?: typeof fetch;
  defaultHeaders?: Record<string, string>;
}

export interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  skipAuth?: boolean;
}

export interface PaginatedHighlightsResponse {
  highlights: HighlightWithItem[];
  nextCursor: string | null;
  totalCount: number;
}

function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

export class CueDeckApiClient {
  private readonly baseUrl: string;
  private readonly config: CueDeckClientConfig;
  private readonly fetchImpl: typeof fetch;
  private refreshPromise: Promise<AuthTokens | null> | null = null;

  constructor(config: CueDeckClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? 'http://localhost:4000/api/v1').replace(
      /\/+$/,
      '',
    );
    this.config = config;
    this.fetchImpl = config.fetchFn ?? globalThis.fetch.bind(globalThis);
  }

  private async refreshTokensOnce(): Promise<AuthTokens | null> {
    if (!this.config.getRefreshToken) return null;
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      try {
        const refreshToken = await this.config.getRefreshToken?.();
        if (!refreshToken) return null;
        const tokens = await this.request<AuthTokens>('POST', '/auth/refresh', {
          body: { refreshToken } satisfies RefreshTokenDto,
          skipAuth: true,
        });
        await this.config.onTokensRefreshed?.(tokens);
        return tokens;
      } catch {
        await this.config.onAuthFailure?.();
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  public async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    opts: RequestOptions & {
      query?: Record<string, unknown>;
      body?: unknown;
      formData?: FormData;
      _retried?: boolean;
    } = {},
  ): Promise<T> {
    const url = `${this.baseUrl}${path}${buildQueryString(opts.query)}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...this.config.defaultHeaders,
      ...opts.headers,
    };

    if (!opts.skipAuth && this.config.getAccessToken) {
      const token = await this.config.getAccessToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    let body: BodyInit | undefined;
    if (opts.formData) {
      body = opts.formData;
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }

    const response = await this.fetchImpl(url, {
      method,
      headers,
      body,
      signal: opts.signal,
    });

    if (
      response.status === 401 &&
      !opts.skipAuth &&
      !opts._retried &&
      this.config.getRefreshToken
    ) {
      const refreshed = await this.refreshTokensOnce();
      if (refreshed) {
        return this.request<T>(method, path, {
          ...opts,
          _retried: true,
          headers: {
            ...opts.headers,
            Authorization: `Bearer ${refreshed.accessToken}`,
          },
        });
      }
    }

    if (!response.ok) {
      let payload: ApiErrorPayload | undefined;
      try {
        payload = (await response.json()) as ApiErrorPayload;
      } catch {
        // Ignore non-JSON error bodies
      }
      const message = Array.isArray(payload?.message)
        ? payload.message.join('; ')
        : payload?.message || response.statusText || 'Request failed';
      throw new CueDeckApiError(
        response.status,
        message,
        payload?.code ?? `HTTP_${response.status}`,
        payload?.details ?? payload,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      return (await response.json()) as T;
    }
    return (await response.text()) as unknown as T;
  }

  public readonly auth = {
    register: (dto: RegisterDto, opts?: RequestOptions) =>
      this.request<AuthResponse>('POST', '/auth/register', {
        ...opts,
        body: dto,
        skipAuth: true,
      }),
    login: (dto: LoginDto, opts?: RequestOptions) =>
      this.request<AuthResponse>('POST', '/auth/login', {
        ...opts,
        body: dto,
        skipAuth: true,
      }),
    refresh: (dto: RefreshTokenDto, opts?: RequestOptions) =>
      this.request<AuthTokens>('POST', '/auth/refresh', {
        ...opts,
        body: dto,
        skipAuth: true,
      }),
    logout: (refreshToken?: string, opts?: RequestOptions) =>
      this.request<void>('POST', '/auth/logout', {
        ...opts,
        body: refreshToken ? { refreshToken } : {},
      }),
    me: (opts?: RequestOptions) => this.request<User>('GET', '/auth/me', opts),
    listDevices: (opts?: RequestOptions) =>
      this.request<Device[]>('GET', '/auth/devices', opts),
    createDeviceToken: (dto: CreateDeviceTokenDto, opts?: RequestOptions) =>
      this.request<DeviceTokenResponse>('POST', '/auth/devices/token', {
        ...opts,
        body: dto,
      }),
    revokeDevice: (deviceId: string, opts?: RequestOptions) =>
      this.request<void>('DELETE', `/auth/devices/${deviceId}`, opts),
  };

  public readonly items = {
    list: (query?: Partial<ItemFilterQuery>, opts?: RequestOptions) =>
      this.request<PaginatedItemsResponse>('GET', '/items', {
        ...opts,
        query: query as Record<string, unknown>,
      }),
    get: (id: string, opts?: RequestOptions) =>
      this.request<MediaItem>('GET', `/items/${id}`, opts),
    create: (dto: CreateItemDto, opts?: RequestOptions) =>
      this.request<MediaItem>('POST', '/items', { ...opts, body: dto }),
    update: (id: string, dto: UpdateItemDto, opts?: RequestOptions) =>
      this.request<MediaItem>('PATCH', `/items/${id}`, { ...opts, body: dto }),
    delete: (id: string, opts?: RequestOptions) =>
      this.request<void>('DELETE', `/items/${id}`, opts),
    snooze: (id: string, dto: SnoozeItemDto, opts?: RequestOptions) =>
      this.request<MediaItem>('POST', `/items/${id}/snooze`, {
        ...opts,
        body: dto,
      }),
    batchTriage: (dto: BatchTriageDto, opts?: RequestOptions) =>
      this.request<{ updatedCount: number }>('POST', '/items/batch-triage', {
        ...opts,
        body: dto,
      }),
    triggerAutoFade: (opts?: RequestOptions) =>
      this.request<{ fadedCount: number }>('POST', '/items/auto-fade', opts),
  };

  public readonly playback = {
    get: (itemId: string, opts?: RequestOptions) =>
      this.request<PlaybackProgress | null>(
        'GET',
        `/items/${itemId}/progress`,
        opts,
      ),
    upsert: (
      itemId: string,
      dto: UpsertPlaybackProgressDto,
      opts?: RequestOptions,
    ) =>
      this.request<PlaybackProgress>('PUT', `/items/${itemId}/progress`, {
        ...opts,
        body: dto,
      }),
  };

  public readonly highlights = {
    list: (query?: Partial<HighlightFilterQuery>, opts?: RequestOptions) =>
      this.request<PaginatedHighlightsResponse>('GET', '/highlights', {
        ...opts,
        query: query as Record<string, unknown>,
      }),
    create: (dto: CreateHighlightDto, opts?: RequestOptions) =>
      this.request<Highlight>('POST', '/highlights', { ...opts, body: dto }),
    update: (id: string, dto: UpdateHighlightDto, opts?: RequestOptions) =>
      this.request<Highlight>('PATCH', `/highlights/${id}`, {
        ...opts,
        body: dto,
      }),
    delete: (id: string, opts?: RequestOptions) =>
      this.request<void>('DELETE', `/highlights/${id}`, opts),
    export: (query?: Partial<HighlightExportQuery>, opts?: RequestOptions) =>
      this.request<HighlightExportPayload>('GET', '/highlights/export', {
        ...opts,
        query: query as Record<string, unknown>,
      }),
  };

  public readonly collections = {
    list: (opts?: RequestOptions) =>
      this.request<Collection[]>('GET', '/collections', opts),
    create: (dto: CreateCollectionDto, opts?: RequestOptions) =>
      this.request<Collection>('POST', '/collections', { ...opts, body: dto }),
    update: (id: string, dto: UpdateCollectionDto, opts?: RequestOptions) =>
      this.request<Collection>('PATCH', `/collections/${id}`, {
        ...opts,
        body: dto,
      }),
    delete: (id: string, opts?: RequestOptions) =>
      this.request<void>('DELETE', `/collections/${id}`, opts),
  };

  public readonly tags = {
    list: (opts?: RequestOptions) => this.request<Tag[]>('GET', '/tags', opts),
    create: (dto: CreateTagDto, opts?: RequestOptions) =>
      this.request<Tag>('POST', '/tags', { ...opts, body: dto }),
    delete: (id: string, opts?: RequestOptions) =>
      this.request<void>('DELETE', `/tags/${id}`, opts),
  };

  public readonly search = {
    query: (query: SearchQuery, opts?: RequestOptions) =>
      this.request<SearchResult>('GET', '/search', {
        ...opts,
        query: query as Record<string, unknown>,
      }),
  };

  public readonly sync = {
    delta: (query?: Partial<DeltaSyncQuery>, opts?: RequestOptions) =>
      this.request<DeltaSyncResponse>('GET', '/sync/delta', {
        ...opts,
        query: query as Record<string, unknown>,
      }),
  };

  public readonly media = {
    upload: (file: Blob, filename?: string, itemId?: string, opts?: RequestOptions) => {
      const formData = new FormData();
      formData.append('file', file, filename ?? 'upload.bin');
      if (itemId) {
        formData.append('itemId', itemId);
      }
      return this.request<MediaUploadResponse>('POST', '/media/upload', {
        ...opts,
        formData,
      });
    },
  };

  public readonly admin = {
    listDlq: (limit = 50, opts?: RequestOptions) =>
      this.request<DlqMessage[]>('GET', '/admin/dlq', {
        ...opts,
        query: { limit },
      }),
    replayDlq: (dto?: Partial<DlqReplayRequest>, opts?: RequestOptions) =>
      this.request<DlqReplayResponse>('POST', '/admin/dlq/replay', {
        ...opts,
        body: dto ?? {},
      }),
  };
}

export function createCueDeckClient(
  config?: CueDeckClientConfig,
): CueDeckApiClient {
  return new CueDeckApiClient(config);
}
