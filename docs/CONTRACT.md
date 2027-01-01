# CueDeck — Cross-Service Technical Contract

> Single source of truth for REST endpoints, WebSocket & Redis Pub/Sub events, RabbitMQ topologies, PostgreSQL schema, MinIO object keys, Meilisearch indexes, and observability endpoints.
> Shared Zod schemas and TypeScript types live in `@cuedeck/types` (`packages/types`).

---

## 1. Ports, Endpoints & Dev Credentials

| Service | Port(s) | Key Paths / Resources | Local Dev Credentials |
| :--- | :--- | :--- | :--- |
| **Web App (Next.js)** | `3000` | `/` | — |
| **Core API (NestJS)** | `4000` | `/api/v1`, `/ws`, `/healthz`, `/metrics` | JWT Bearer |
| **Go Media Worker** | `8081` | `/healthz`, `/readyz`, `/metrics` | — |
| **PostgreSQL 16** | `5432` | DB: `cuedeck` | `cuedeck` / `cuedeck_dev_password` |
| **Redis 7** | `6379` | Pub/Sub `cuedeck:events:{userId}` | no password (local) |
| **RabbitMQ 3.13** | `5672` / `15672` / `15692` | AMQP / Mgmt UI / Prometheus | `cuedeck` / `cuedeck_dev_password` |
| **MinIO (S3)** | `9000` / `9001` | Bucket: `cuedeck-media` | `cuedeck` / `cuedeck_dev_password` |
| **Meilisearch** | `7700` | `media_items`, `transcripts`, `highlights` | Key: `cuedeck_meili_master_key` |
| **Prometheus** | `9090` | Scrapes API, Worker, RabbitMQ | — |
| **Grafana** | `3001` | Pre-provisioned CueDeck dashboards | `admin` / `cuedeck_admin` |
| **Loki** | `3100` | Log aggregation | — |

---

## 2. Shared Enums & Domain Constants

- **`source_type` / `SourceType`**: `'youtube' | 'youtube_short' | 'linkedin' | 'x' | 'blog'`
- **`status` / `ItemStatus`**: `'inbox' | 'queued' | 'archived' | 'snoozed' | 'cold'`
- **`ingest_status` / `IngestStatus`**: `'pending' | 'ready' | 'partial' | 'failed'`
- **`kind` / `HighlightKind`**: `'text' | 'video_timestamp'`
- **`color` / `HighlightColor`**: `'amber' | 'emerald' | 'sky' | 'rose' | 'violet'`
- **`platform` / `DevicePlatform`**: `'ios' | 'android' | 'macos' | 'windows' | 'web' | 'extension'`
- **`timeBudget` / `TimeBudgetFilter`**:
  - `'quick'`: effective duration `<= 180` seconds (`< 3m`)
  - `'break'`: effective duration `181..900` seconds (`Break 5–10m`)
  - `'deep'`: effective duration `>= 901` seconds (`Deep Dive 20m+`)
  - *Effective duration* = `COALESCE(duration_seconds, read_time_seconds, 0)`.

---

## 3. REST API Contract (`/api/v1`)

All authenticated routes accept `Authorization: Bearer <accessToken | deviceToken>`.
JSON bodies use `camelCase`; all timestamps are ISO-8601 UTC strings.

### 3.1 Auth & Devices
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | `RegisterDto` | `201 AuthResponse` (`{ user, device, tokens }`) |
| `POST` | `/api/v1/auth/login` | `LoginDto` | `200 AuthResponse` (`{ user, device, tokens }`) |
| `POST` | `/api/v1/auth/refresh` | `RefreshTokenDto` | `200 AuthTokens` |
| `POST` | `/api/v1/auth/logout` | `{ refreshToken?: string }` | `204 No Content` |
| `GET` | `/api/v1/auth/me` | — | `200 User` |
| `GET` | `/api/v1/auth/devices` | — | `200 Device[]` |
| `POST` | `/api/v1/auth/devices/token` | `CreateDeviceTokenDto` | `201 DeviceTokenResponse` |
| `DELETE` | `/api/v1/auth/devices/:deviceId` | — | `204 No Content` |

### 3.2 Media Items & Inbox Triage
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/items` | `CreateItemDto` (URL + optional extension DOM snapshot) | `201 MediaItem` (**<150ms**, enqueues `ingest.metadata`) |
| `GET` | `/api/v1/items` | `ItemFilterQuery` (`status`, `sourceType`, `timeBudget`, `collectionId`, `tagId`, `tag`, `ingestStatus`, `q`, `sortBy`, `sortDir`, `cursor`, `limit`) | `200 PaginatedItemsResponse` (`{ items, nextCursor, totalCount }`) |
| `GET` | `/api/v1/items/:id` | — | `200 MediaItem` (includes chapters, transcript, playbackProgress, tags, collections) |
| `PATCH` | `/api/v1/items/:id` | `UpdateItemDto` | `200 MediaItem` |
| `DELETE` | `/api/v1/items/:id` | — | `204 No Content` |
| `POST` | `/api/v1/items/:id/snooze` | `SnoozeItemDto` (`{ snoozedUntil }`) | `200 MediaItem` |
| `POST` | `/api/v1/items/batch-triage` | `BatchTriageDto` (`{ itemIds, status, snoozedUntil? }`) | `200 { updatedCount: number }` |
| `POST` | `/api/v1/items/auto-fade` | — (triggers 60-day cold storage archival) | `200 { fadedCount: number }` |

### 3.3 Playback & Reading Progress
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/items/:id/progress` | — | `200 PlaybackProgress \| null` |
| `PUT` | `/api/v1/items/:id/progress` | `UpsertPlaybackProgressDto` (`{ positionSeconds?, scrollPercent?, completed? }`) | `200 PlaybackProgress` (broadcasts `playback.updated`) |

### 3.4 Universal Highlights & Export
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/highlights` | `HighlightFilterQuery` (`itemId`, `kind`, `color`, `sourceType`, `tag`, `q`, `cursor`, `limit`) | `200 { highlights: HighlightWithItem[], nextCursor: string \| null, totalCount: number }` |
| `POST` | `/api/v1/highlights` | `CreateHighlightDto` | `201 Highlight` |
| `PATCH` | `/api/v1/highlights/:id` | `UpdateHighlightDto` | `200 Highlight` |
| `DELETE` | `/api/v1/highlights/:id` | — | `204 No Content` |
| `GET` | `/api/v1/highlights/export` | `HighlightExportQuery` (`format=markdown\|obsidian\|notion\|json`, optional filters) | `200 HighlightExportPayload` |

### 3.5 Collections & Tags
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/collections` | — | `200 Collection[]` |
| `POST` | `/api/v1/collections` | `CreateCollectionDto` | `201 Collection` |
| `PATCH` | `/api/v1/collections/:id` | `UpdateCollectionDto` | `200 Collection` |
| `DELETE` | `/api/v1/collections/:id` | — | `204 No Content` |
| `GET` | `/api/v1/tags` | — | `200 Tag[]` |
| `POST` | `/api/v1/tags` | `CreateTagDto` | `201 Tag` |
| `DELETE` | `/api/v1/tags/:id` | — | `204 No Content` |

### 3.6 Search, Sync, Media Upload & Admin DLQ
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/search` | `SearchQuery` (`q`, `type=all\|items\|transcripts\|highlights`, `sourceType?`, `status?`, `limit?`) | `200 SearchResult` (Meilisearch + Postgres `ILIKE` fallback) |
| `GET` | `/api/v1/sync/delta` | `DeltaSyncQuery` (`cursor=0`, `limit=100`) | `200 DeltaSyncResponse` |
| `POST` | `/api/v1/media/upload` | `multipart/form-data` (`file`, optional `itemId`) | `201 MediaUploadResponse` (`{ key, url, contentType, sizeBytes, blurhash? }`) |
| `GET` | `/api/v1/admin/dlq` | `limit=50` | `200 DlqMessage[]` |
| `POST` | `/api/v1/admin/dlq/replay` | `DlqReplayRequest` (`{ limit?, targetQueue? }`) | `200 DlqReplayResponse` |
| `GET` | `/healthz` | — | `200 { status: "ok", services: {...} }` |
| `GET` | `/metrics` | — | `200 text/plain` (Prometheus exposition format) |

---

## 4. Real-Time Live Sync (WebSocket `/ws` + Redis Pub/Sub)

### Redis Pub/Sub Channel
- Pattern: `cuedeck:events:{userId}`
- NestJS subscribes via `PSUBSCRIBE cuedeck:events:*` and forwards events to all connected WebSocket clients for `userId`.
- Both NestJS API (on mutations) and Go Worker (on `item.enriched` / `item.ingest_failed`) publish to this channel.

```json
{
  "type": "item.enriched",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "itemId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "seq": 42,
  "payload": {
    "ingestStatus": "ready",
    "title": "Designing Data-Intensive Streaming Pipelines",
    "coverImageKey": "covers/550e8400.../7c9e6679....webp",
    "coverBlurhash": "L6PZfSi_.AyE_3t7t7R**0o#DgR4",
    "durationSeconds": 2418,
    "readTimeSeconds": null
  },
  "timestamp": "2027-01-01T16:30:00.000Z"
}
```

### Event Types (`LiveEventType`)
`item.created`, `item.updated`, `item.deleted`, `item.enriched`, `item.ingest_failed`, `highlight.created`, `highlight.updated`, `highlight.deleted`, `playback.updated`, `collection.updated`, `tag.updated`.

### WebSocket Protocol (`/ws`)
- Connect: `ws://localhost:4000/ws?token=<accessToken>` (or send `{ "type": "auth", "token": "<accessToken>" }` immediately on open).
- Server greeting: `{ "type": "connected", "userId": "...", "serverTime": "..." }`.
- Heartbeat: client `{ "type": "ping", "ts": 1735749000000 }` → server `{ "type": "pong", "ts": 1735749000000 }`.
- Live event push: `{ "type": "event", "event": LiveEvent }`.

---

## 5. RabbitMQ Async Ingestion Topology

- **Primary Exchange**: `cuedeck.ingest` (`direct`, durable)
- **Dead Letter Exchange**: `cuedeck.dlx` (`direct`, durable)
- **Queues & Routing Keys**:
  - `ingest.metadata` — extracts metadata, chapters, transcripts, Readability Markdown; chains into `ingest.cover` and `ingest.search` (or handles end-to-end with stage routing).
  - `ingest.cover` — downloads cover/media assets, resizes max 1200px, encodes WebP, generates `blurhash` (or deterministic typographic fallback card), uploads to MinIO `cuedeck-media`.
  - `ingest.search` — indexes `media_items`, `transcripts`, and `highlights` in Meilisearch.
  - `ingest.dlq` — dead-letter queue after `MAX_RETRIES = 3` exponential backoff attempts (`x-retry-count` header).

### Canonical Job Payload (`IngestJobPayload`)
```json
{
  "jobId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "itemId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "sourceType": "youtube",
  "coverUrl": "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
  "rawHtml": null,
  "rawText": null,
  "title": null,
  "authorName": null,
  "authorHandle": null,
  "mediaUrls": [],
  "attempt": 0
}
```

### Worker Completion Contract
When enrichment finishes, the Go worker MUST:
1. `UPDATE media_items SET ... , ingest_status = 'ready' | 'partial', updated_at = NOW() WHERE id = $1`.
2. `INSERT INTO sync_events (user_id, entity_type, entity_id, action, payload)` with `entity_type = 'media_item'`, `entity_id = itemId`, `action = 'enriched'`.
3. Index documents into Meilisearch (`media_items` and `transcripts`).
4. Publish `item.enriched` to Redis channel `cuedeck:events:{userId}`.

---

## 6. PostgreSQL 16 Schema (Canonical `snake_case`)

Shared between **NestJS (Drizzle ORM)** and **Go Worker (`pgx/v5`)**.

- **`users`**:
  `id uuid PK`, `email text UNIQUE NOT NULL`, `password_hash text NOT NULL`, `display_name text NOT NULL`, `avatar_url text`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
- **`devices`**:
  `id uuid PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `name text NOT NULL`, `platform text NOT NULL`, `refresh_token_hash text`, `last_seen_at timestamptz NOT NULL DEFAULT now()`, `created_at timestamptz NOT NULL DEFAULT now()`
- **`media_items`**:
  `id uuid PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `source_type text NOT NULL`, `canonical_url text NOT NULL`, `original_url text NOT NULL`, `title text NOT NULL`, `author_name text`, `author_handle text`, `author_avatar_key text`, `preview_excerpt text`, `cover_image_key text`, `cover_blurhash text`, `duration_seconds integer`, `read_time_seconds integer`, `reader_markdown text`, `chapters_json jsonb NOT NULL DEFAULT '[]'::jsonb`, `transcript_json jsonb NOT NULL DEFAULT '[]'::jsonb`, `media_keys_json jsonb NOT NULL DEFAULT '[]'::jsonb`, `status text NOT NULL DEFAULT 'inbox'`, `snoozed_until timestamptz`, `ingest_status text NOT NULL DEFAULT 'pending'`, `ingest_error text`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
  - **`chapters_json` shape**: `[{ "title": string, "startSec": number, "endSec"?: number }]`
  - **`transcript_json` shape**: `[{ "startSec": number, "endSec": number, "text": string }]`
  - **`media_keys_json` shape**: `string[]` (MinIO object keys)
- **`playback_progress`**:
  `id uuid PK`, `item_id uuid NOT NULL REFERENCES media_items(id) ON DELETE CASCADE`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `position_seconds double precision NOT NULL DEFAULT 0`, `scroll_percent double precision NOT NULL DEFAULT 0`, `completed boolean NOT NULL DEFAULT false`, `updated_at timestamptz NOT NULL DEFAULT now()`
  - Unique constraint on `(user_id, item_id)`
- **`highlights`**:
  `id uuid PK`, `item_id uuid NOT NULL REFERENCES media_items(id) ON DELETE CASCADE`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `kind text NOT NULL`, `quote_text text NOT NULL`, `note text`, `color text NOT NULL DEFAULT 'amber'`, `start_offset_or_sec double precision NOT NULL DEFAULT 0`, `end_offset_or_sec double precision NOT NULL DEFAULT 0`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
- **`collections`**:
  `id uuid PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `name text NOT NULL`, `icon text`, `color text`, `created_at timestamptz NOT NULL DEFAULT now()`
- **`tags`**:
  `id uuid PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `name text NOT NULL`, `created_at timestamptz NOT NULL DEFAULT now()` (unique on `user_id, name`)
- **`item_collections`**:
  `item_id uuid NOT NULL REFERENCES media_items(id) ON DELETE CASCADE`, `collection_id uuid NOT NULL REFERENCES collections(id) ON DELETE CASCADE`, `PRIMARY KEY (item_id, collection_id)`
- **`item_tags`**:
  `item_id uuid NOT NULL REFERENCES media_items(id) ON DELETE CASCADE`, `tag_id uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE`, `PRIMARY KEY (item_id, tag_id)`
- **`sync_events`**:
  `seq bigserial PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `entity_type text NOT NULL`, `entity_id uuid NOT NULL`, `action text NOT NULL`, `payload jsonb NOT NULL DEFAULT '{}'::jsonb`, `created_at timestamptz NOT NULL DEFAULT now()`

---

## 7. MinIO Object Storage Key Conventions

Bucket: `cuedeck-media` (public-read policy on `covers/*` and `media/*` in local dev; CDN/presigned URL in prod).

- Optimized Cover Image: `covers/{userId}/{itemId}.webp`
- Fallback Typographic Cover: `covers/{userId}/{itemId}_fallback.svg` (or `.webp`)
- Archived Post/Carousel Media: `media/{userId}/{itemId}/{index}.webp`
- Author Avatars: `avatars/{userId}/{itemId}.webp`
- Direct Client Uploads: `media/{userId}/uploads/{uuid}.{ext}`

Public URL resolution: `${MINIO_PUBLIC_URL}/${key}` (where `MINIO_PUBLIC_URL` normalizes to `http://localhost:9000/cuedeck-media` — if configured as base host `http://localhost:9000`, services append `/${MINIO_BUCKET}` once without duplication).

---

## 8. Meilisearch Indexes & Document Shapes

### Index `media_items` (PK: `id`)
- Searchable: `title`, `author_name`, `author_handle`, `preview_excerpt`, `reader_markdown`, `tags`
- Filterable: `user_id`, `source_type`, `status`, `ingest_status`, `duration_seconds`, `read_time_seconds`, `tags`
- Sortable: `created_at`, `updated_at`, `duration_seconds`, `read_time_seconds`

### Index `transcripts` (PK: `id`, format `{item_id}_{seg_index}`)
- Fields: `id`, `item_id`, `user_id`, `title`, `source_type`, `cover_url`, `start_sec`, `end_sec`, `text`
- Searchable: `text`, `title`
- Filterable: `user_id`, `item_id`, `source_type`

### Index `highlights` (PK: `id`)
- Fields: `id`, `item_id`, `user_id`, `item_title`, `source_type`, `kind`, `color`, `quote_text`, `note`, `start_offset_or_sec`, `end_offset_or_sec`, `created_at`
- Searchable: `quote_text`, `note`, `item_title`
- Filterable: `user_id`, `item_id`, `kind`, `color`, `source_type`

---

## 9. Observability Metrics

- **NestJS API (`:4000/metrics`)**:
  - `cuedeck_http_requests_total{method,route,status}`
  - `cuedeck_http_request_duration_seconds{method,route}`
  - `cuedeck_search_duration_seconds{engine}`
  - `cuedeck_ws_connected_clients`
- **Go Media Worker (`:8081/metrics`)**:
  - `cuedeck_ingest_jobs_total{source_type,queue,status}`
  - `cuedeck_ingest_job_duration_seconds{source_type,queue}`
  - `cuedeck_cover_processing_duration_seconds{source_type,fallback}`
  - `cuedeck_ingest_retries_total{source_type,queue}`
  - `cuedeck_ingest_dlq_total{source_type}`
