export const CUEDECK_PORTS = {
  WEB: 3000,
  API: 4000,
  WORKER: 8081,
  POSTGRES: 5432,
  REDIS: 6379,
  RABBITMQ: 5672,
  RABBITMQ_MGMT: 15672,
  MINIO: 9000,
  MINIO_CONSOLE: 9001,
  MEILISEARCH: 7700,
  PROMETHEUS: 9090,
  GRAFANA: 3001,
  LOKI: 3100,
} as const;

export const API_PATHS = {
  REST_PREFIX: '/api/v1',
  WS_PATH: '/ws',
  HEALTHZ: '/healthz',
  READYZ: '/readyz',
  METRICS: '/metrics',
} as const;

export const RABBITMQ_TOPOLOGY = {
  EXCHANGE: 'cuedeck.ingest',
  EXCHANGE_TYPE: 'direct',
  DLX: 'cuedeck.dlx',
  QUEUES: {
    METADATA: 'ingest.metadata',
    COVER: 'ingest.cover',
    SEARCH: 'ingest.search',
    DLQ: 'ingest.dlq',
  },
  ROUTING_KEYS: {
    METADATA: 'ingest.metadata',
    COVER: 'ingest.cover',
    SEARCH: 'ingest.search',
    DLQ: 'ingest.dlq',
  },
  MAX_RETRIES: 3,
} as const;

export const REDIS_CHANNELS = {
  USER_EVENTS_PREFIX: 'cuedeck:events:',
  USER_EVENTS_PATTERN: 'cuedeck:events:*',
  userEvents: (userId: string): string => `cuedeck:events:${userId}`,
} as const;

export const MEILISEARCH_INDEXES = {
  MEDIA_ITEMS: 'media_items',
  TRANSCRIPTS: 'transcripts',
  HIGHLIGHTS: 'highlights',
} as const;

export const MINIO_CONFIG = {
  BUCKET: 'cuedeck-media',
  COVER_PREFIX: 'covers',
  MEDIA_PREFIX: 'media',
  AVATAR_PREFIX: 'avatars',
} as const;

export const SOURCE_TYPES = [
  'youtube',
  'youtube_short',
  'linkedin',
  'x',
  'blog',
] as const;

export const ITEM_STATUSES = [
  'inbox',
  'queued',
  'archived',
  'snoozed',
  'cold',
] as const;

export const INGEST_STATUSES = [
  'pending',
  'ready',
  'partial',
  'failed',
] as const;

export const HIGHLIGHT_KINDS = ['text', 'video_timestamp'] as const;

export const HIGHLIGHT_COLORS = [
  'amber',
  'emerald',
  'sky',
  'rose',
  'violet',
] as const;

export const DEVICE_PLATFORMS = [
  'ios',
  'android',
  'macos',
  'windows',
  'web',
  'extension',
] as const;

export const TIME_BUDGET_FILTERS = ['quick', 'break', 'deep'] as const;

/**
 * Duration thresholds in seconds for Time-Budget Smart Queues.
 * - quick: < 3 min (<= 180s)
 * - break: 3–15 min (181s..900s, UI label "Break 5–10m")
 * - deep: > 15 min (>= 901s, UI label "Deep Dive 20m+")
 */
export const TIME_BUDGET_RANGES = {
  quick: { minSeconds: 0, maxSeconds: 180, label: 'Quick <3m' },
  break: { minSeconds: 181, maxSeconds: 900, label: 'Break 5–10m' },
  deep: { minSeconds: 901, maxSeconds: null, label: 'Deep Dive 20m+' },
} as const;

export const AUTO_FADE_DAYS = 60;
