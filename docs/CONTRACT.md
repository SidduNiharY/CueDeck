# CueDeck v2 — Cross-Service Technical Contract

> Single source of truth for REST endpoints, WebSocket & Redis Pub/Sub events, RabbitMQ topologies, PostgreSQL schema, MinIO object keys, Meilisearch `media_items` index, and observability metrics.
> Shared Zod schemas and TypeScript types live in `@cuedeck/types` (`packages/types`).
>
> **Core v2 Principle — Zero Platform Mimicking**: CueDeck is a visual link deck and idea implementation hub. Clicking a thumbnail redirects directly to the native platform/URL; clicking the card footer or Notes icon opens a lightweight CueDeck Idea Panel (notes, checklist, status, priority, repo URL, collapsed plain-text excerpt backup). There is no built-in YouTube player, Blog Reader Mode, LinkedIn carousel viewer, X thread unroller, transcript engine, playback sync, or Highlights Vault.

---

## 1. Ports, Endpoints & Dev Credentials

| Service | Port(s) | Key Paths / Resources | Local Dev Credentials |
| :--- | :--- | :--- | :--- |
| **Web App (Next.js)** | `3000` | `/` | — |
| **Core API (NestJS)** | `4000` | `/api/v1`, `/ws`, `/healthz`, `/readyz`, `/metrics` | JWT Bearer |
| **Go Media Worker** | `8081` | `/healthz`, `/readyz`, `/metrics` | — |
| **PostgreSQL 16** | `5432` | DB: `cuedeck` | `cuedeck` / `cuedeck_dev_password` |
| **Redis 7** | `6379` | Pub/Sub `cuedeck:events:{userId}` | no password (local) |
| **RabbitMQ 3.13** | `5672` / `15672` / `15692` | AMQP / Mgmt UI / Prometheus | `cuedeck` / `cuedeck_dev_password` |
| **MinIO (S3)** | `9000` / `9001` | Bucket: `cuedeck-media` | `cuedeck` / `cuedeck_dev_password` |
| **Meilisearch** | `7700` | Single index: `media_items` | Key: `cuedeck_meili_master_key` |
| **Prometheus** | `9090` | Scrapes API, Worker, RabbitMQ | — |
| **Grafana** | `3001` | Pre-provisioned CueDeck dashboards | `admin` / `cuedeck_admin` |
| **Loki** | `3100` | Log aggregation | — |

---

## 2. Shared Enums & Domain Constants

- **`source_type` / `SourceType`**: `'youtube' | 'youtube_short' | 'blog' | 'linkedin' | 'x' | 'other'`
- **`section` / `ContentSection`**: `'videos' | 'blogs' | 'linkedin' | 'x' | 'other' | 'ideas'`
  - `'videos'` = `source_type IN ('youtube', 'youtube_short')`
  - `'blogs'` = `source_type = 'blog'`
  - `'linkedin'` = `source_type = 'linkedin'`
  - `'x'` = `source_type = 'x'`
  - `'other'` = `source_type = 'other'`
  - `'ideas'` = `is_idea = true`
- **`idea_status` / `IdeaStatus`**: `'saved' | 'planned' | 'building' | 'implemented'`
- **`idea_priority` / `IdeaPriority`**: `'low' | 'medium' | 'high'`
- **`ingest_status` / `IngestStatus`**: `'pending' | 'ready' | 'partial' | 'failed'`
- **`platform` / `DevicePlatform`**: `'ios' | 'android' | 'macos' | 'windows' | 'web' | 'extension'`
- **`provider` / `OAuthProvider`**: `'google' | 'github'`
- **`timeBudget` / `TimeBudgetFilter`** (for `videos` and `blogs` sections):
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
| `GET` | `/api/v1/auth/me` | — | `200 User` (includes `linkedProviders?: OAuthProvider[]`, `hasPassword?: boolean`) |
| `GET` | `/api/v1/auth/devices` | — | `200 Device[]` |
| `POST` | `/api/v1/auth/devices/token` | `CreateDeviceTokenDto` | `201 DeviceTokenResponse` |
| `DELETE` | `/api/v1/auth/devices/:deviceId` | — | `204 No Content` |
| `GET` | `/api/v1/auth/oauth/providers` | — | `200 OAuthProvidersStatus` (`{ providers: { google: boolean, github: boolean } }`) |
| `GET` | `/api/v1/auth/oauth/:provider` | Query: `redirectUri?`, `platform?` (`provider` = `google` \| `github`) | `302 Redirect` to Google/GitHub authorize URL with CSRF `state` (10m TTL); blocks open redirects via allowlist |
| `GET` | `/api/v1/auth/oauth/:provider/callback` | Query: `code`, `state`, `error?` | `302 Redirect` to `${redirectUri}?oauth_code=<one-time-60s-code>&provider=<provider>` (JWTs never appear in URL params) |
| `POST` | `/api/v1/auth/oauth/exchange` | `OAuthExchangeDto` (`{ code, platform?, deviceName? }`) | `200 AuthResponse` (consumes one-time `oauth_code`, links/creates device session) |

### 3.2 Media Items, Sections & Ideas
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/items` | `CreateItemDto` (URL + optional `isIdea`, `ideaStatus`, `ideaPriority`, `ideaNotes`, `ideaChecklist`, `repoUrl`, `savedExcerpt`, `coverUrl`, `snapshot`, `collectionIds`, `tagNames`/`tags`) | `201 MediaItem` (**<150ms**, enqueues `ingest.metadata`) |
| `GET` | `/api/v1/items` | `ItemFilterQuery` (`section`, `sourceType`, `isIdea`, `ideaStatus`, `ideaPriority`, `timeBudget`, `collectionId`, `tagId`, `tag`, `ingestStatus`, `q`, `sortBy`, `sortDir`, `cursor`, `limit`) | `200 PaginatedItemsResponse` (`{ items, nextCursor, totalCount }`) |
| `GET` | `/api/v1/items/:id` | — | `200 MediaItem` |
| `PATCH` | `/api/v1/items/:id` | `UpdateItemDto` (`title`, `savedExcerpt`, `isIdea`, `ideaStatus`, `ideaPriority`, `ideaNotes`, `ideaChecklist`, `repoUrl`, `collectionIds`, `tagNames`/`tags`) | `200 MediaItem` |
| `DELETE` | `/api/v1/items/:id` | — (1-click **Done & Delete**, hard delete + removes from Meilisearch + emits `item.deleted`) | `204 No Content` |
| `POST` | `/api/v1/items/restore` | `RestoreItemDto` (`{ id, item? }`) — restores a recently deleted item for 5-second Undo | `201 MediaItem` |
| `GET` | `/api/v1/ideas/export` | `IdeaExportQuery` (`format=markdown\|obsidian\|notion\|json`, `ideaStatus?`, `ideaPriority?`, `sourceType?`, `collectionId?`, `tag?`) | `200 IdeaExportPayload` |

### 3.3 Projects / Folders (`collections`) & Tags
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/collections` | — | `200 Collection[]` |
| `POST` | `/api/v1/collections` | `CreateCollectionDto` | `201 Collection` |
| `PATCH` | `/api/v1/collections/:id` | `UpdateCollectionDto` | `200 Collection` |
| `DELETE` | `/api/v1/collections/:id` | — | `204 No Content` |
| `GET` | `/api/v1/tags` | — | `200 Tag[]` |
| `POST` | `/api/v1/tags` | `CreateTagDto` | `201 Tag` |
| `DELETE` | `/api/v1/tags/:id` | — | `204 No Content` |

### 3.4 Search, Sync, Media Upload & Admin DLQ
| Method | Path | Request Body / Query | Response (`2xx`) |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/search` | `SearchQuery` (`q`, `section?`, `sourceType?`, `isIdea?`, `ideaStatus?`, `ideaPriority?`, `limit?`) | `200 SearchResult` (Meilisearch `media_items` + Postgres `ILIKE` fallback) |
| `GET` | `/api/v1/sync/delta` | `DeltaSyncQuery` (`cursor=0`, `limit=100`) | `200 DeltaSyncResponse` |
| `POST` | `/api/v1/media/upload` | `multipart/form-data` (`file`, optional `itemId`) | `201 MediaUploadResponse` (`{ key, url, contentType, sizeBytes, blurhash? }`) |
| `GET` | `/api/v1/admin/dlq` | `limit=50` | `200 DlqMessage[]` |
| `POST` | `/api/v1/admin/dlq/replay` | `DlqReplayRequest` (`{ limit?, targetQueue? }`) | `200 DlqReplayResponse` |
| `GET` | `/healthz` | — | `200 { status: "ok", services: {...} }` |
| `GET` | `/readyz` | — | `200 { status: "ready" }` |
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
    "domain": "youtube.com",
    "coverImageKey": "covers/550e8400.../7c9e6679....webp",
    "coverBlurhash": "L6PZfSi_.AyE_3t7t7R**0o#DgR4",
    "durationSeconds": 2418,
    "readTimeSeconds": null,
    "savedExcerpt": "Deep dive into durable log compaction and stream processing backpressure..."
  },
  "timestamp": "2027-01-02T19:00:00.000Z"
}
```

### Event Types (`LiveEventType`)
`item.created`, `item.updated`, `item.deleted`, `item.enriched`, `item.ingest_failed`, `collection.updated`, `tag.updated`.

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
  - `ingest.metadata` — extracts clean title, domain, author, duration/reading time, cover URL, and lightweight plain-text `saved_excerpt` backup (or preserves extension snapshot).
  - `ingest.cover` — downloads cover image, resizes max 1200px, encodes compressed cover + real `blurhash` (or generates a minimal typographic fallback SVG card — never mimicking a source platform), uploads to MinIO `cuedeck-media`.
  - `ingest.search` — indexes the enriched `media_items` document into Meilisearch.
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
  "savedExcerpt": null,
  "rawText": null,
  "title": null,
  "authorName": null,
  "authorHandle": null,
  "attempt": 0
}
```

### Worker Completion Contract
When enrichment finishes, the Go worker MUST:
1. `UPDATE media_items SET ... , ingest_status = 'ready' | 'partial', updated_at = NOW() WHERE id = $1`.
2. `INSERT INTO sync_events (user_id, entity_type, entity_id, action, payload)` with `entity_type = 'media_item'`, `entity_id = itemId`, `action = 'enriched'`.
3. Index the document into Meilisearch `media_items`.
4. Publish `item.enriched` to Redis channel `cuedeck:events:{userId}`.

---

## 6. PostgreSQL 16 Schema (Canonical `snake_case`)

Shared between **NestJS (Drizzle ORM)** and **Go Worker (`pgx/v5`)**.

- **`users`**:
  `id uuid PK`, `email text UNIQUE NOT NULL`, `password_hash text` *(nullable for OAuth-only accounts)*, `display_name text NOT NULL`, `avatar_url text`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
- **`oauth_accounts`**:
  `id uuid PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `provider text NOT NULL` (`'google' | 'github'`), `provider_account_id text NOT NULL`, `email text`, `avatar_url text`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()` — `UNIQUE (provider, provider_account_id)`
- **`devices`**:
  `id uuid PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `name text NOT NULL`, `platform text NOT NULL`, `refresh_token_hash text`, `last_seen_at timestamptz NOT NULL DEFAULT now()`, `created_at timestamptz NOT NULL DEFAULT now()`
- **`media_items`**:
  `id uuid PK`, `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `source_type text NOT NULL`, `canonical_url text NOT NULL`, `original_url text NOT NULL`, `domain text NOT NULL DEFAULT ''`, `title text NOT NULL`, `author_name text`, `author_handle text`, `author_avatar_key text`, `cover_image_key text`, `cover_blurhash text`, `duration_seconds integer`, `read_time_seconds integer`, `saved_excerpt text`, `is_idea boolean NOT NULL DEFAULT false`, `idea_status text NOT NULL DEFAULT 'saved'`, `idea_priority text NOT NULL DEFAULT 'medium'`, `idea_notes text NOT NULL DEFAULT ''`, `idea_checklist_json jsonb NOT NULL DEFAULT '[]'::jsonb`, `repo_url text`, `ingest_status text NOT NULL DEFAULT 'pending'`, `ingest_error text`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
  - **`idea_checklist_json` shape**: `[{ "id": string, "text": string, "done": boolean }]`
- **`collections`** *(Projects / Folders)*:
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

- Optimized Cover Image: `covers/{userId}/{itemId}.webp` (or `.jpg` when `!cgo_webp`)
- Fallback Minimal Typographic Cover: `covers/{userId}/{itemId}_fallback.svg`
- Author Avatars: `avatars/{userId}/{itemId}.webp`
- Direct Client Uploads: `media/{userId}/uploads/{uuid}.{ext}`

Public URL resolution: `${MINIO_PUBLIC_URL}/${key}` (where `MINIO_PUBLIC_URL` normalizes to `http://localhost:9000/cuedeck-media` — if configured as base host `http://localhost:9000`, services append `/${MINIO_BUCKET}` once without duplication).

---

## 8. Meilisearch Index (`media_items`)

CueDeck v2 maintains a **single** Meilisearch index: `media_items` (PK: `id`).

- **Fields**: `id`, `user_id`, `source_type`, `title`, `domain`, `author_name`, `saved_excerpt`, `idea_notes`, `idea_checklist_text`, `is_idea`, `idea_status`, `idea_priority`, `tags`, `cover_url`, `duration_seconds`, `read_time_seconds`, `created_at`, `updated_at`
- **Searchable attributes**: `title`, `domain`, `author_name`, `tags`, `idea_notes`, `idea_checklist_text`, `saved_excerpt`
- **Filterable attributes**: `user_id`, `source_type`, `is_idea`, `idea_status`, `idea_priority`, `tags`, `duration_seconds`, `read_time_seconds`
- **Sortable attributes**: `created_at`, `updated_at`, `duration_seconds`, `read_time_seconds`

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
