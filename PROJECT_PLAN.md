# CueDeck v2 — Project Architecture & Implementation Plan

> **Cross-Platform Visual Link Deck & Idea Implementation Hub**
> Built for **Web, macOS & Windows Desktop (Tauri v2), iOS & Android (Expo + Native Share Sheets), and Browser Extension (WXT MV3)**

---

## 1. Vision & Product Philosophy

Developers, builders, and learners constantly save links across **YouTube (videos & Shorts), Engineering Blogs, LinkedIn, X, and the open web** — yet native "Saved" folders across five disconnected apps quickly rot into an unusable bookmark graveyard where thumbnails expire and great build ideas disappear.

**CueDeck v2** is a calm, visual-first **Cross-Platform Link Deck & Idea Implementation Hub** designed around three ruthless principles:

1. **Zero Platform Mimicking — Direct Redirect to Native Apps:**
   CueDeck never tries to clone YouTube's player, LinkedIn's carousel UI, X's thread layout, or a browser reader. Clicking any card's preview thumbnail opens the original URL straight in YouTube, LinkedIn, X, or your browser.
2. **Two Clear Intents (Consume & Discard vs. Promote to Idea):**
   - **Watch / Read Once:** Open the link, consume it on its native platform, then hit **Done & Delete** (1-click hard delete with a 5-second Undo toast) so your deck stays effortlessly clean.
   - **Store as Idea to Implement Later:** Toggle **Save as Idea** to open CueDeck's lightweight slide-over **Idea Panel** with Markdown implementation notes, an actionable checklist, workflow status (`Saved → Planned → Building → Implemented`), priority (`Low / Medium / High`), Project folder & tags, an optional **My Repo / Build URL**, and a collapsed plain-text **Saved Excerpt Backup** in case the original post is ever deleted.
3. **Dedicated Content Sections (No Mixed Inbox Soup):**
   Saved links auto-sort into dedicated sections — **Videos** (YouTube + Shorts with Time-Budget filters), **Blogs** (with Time-Budget filters), **LinkedIn**, **X**, **Other Links**, and **Ideas to Build** — with permanent archived cover thumbnails stored in MinIO/S3 so cards never break when CDN URLs expire.

---

## 2. Core Product Features

### A. Zero-Friction Multi-Platform Capture
- **iOS & Android (`apps/mobile`):** Native iOS Share Extension & Android Share Intent (`expo-share-intent`) directly inside YouTube, LinkedIn, X, and mobile browsers. Captures in `<150ms` with offline AsyncStorage queue fallback.
- **macOS & Windows Desktop (`apps/desktop`):** Native **Tauri v2** desktop shell wrapping the static web build with global quick-save shortcut (`Cmd/Ctrl + Shift + S`), clipboard URL detection, OS notifications, and Menu Bar / System Tray actions.
- **Browser Extension (`apps/extension`):** **WXT MV3** extension for Chrome/Edge/Arc/Brave with 1-click toolbar save, `Alt+Shift+S` hotkey, right-click context menu, and lightweight cover + plain-text excerpt backup capture on logged-in LinkedIn and X tabs.

### B. Permanent Preview Covers & Visual Deck Cards
- **Permanent Cover Archiving:** Go background workers download cover assets (YouTube HD thumbnails, blog `og:image`, LinkedIn/X preview images), resize and compress them with `blurhash` placeholders, and host them permanently in **MinIO / S3**.
- **Clean Minimal Typographic Fallbacks:** Image-less links receive a crisp, minimal typographic cover card (title + domain + subtle platform accent — never mimicking a tweet or LinkedIn post).
- **Split Card Actions:**
  - Click thumbnail / `Open ↗` → redirects straight to external URL.
  - Click card footer / Notes icon → opens the right-hand slide-over **Idea Panel**.
  - 1-click **Save as Idea** toggle & 1-click **Done & Delete** (with 5-second Undo).

### C. Ideas to Build Workspace & Export
- Dedicated **Ideas to Build** section filtering all `isIdea = true` links by status (`Saved`, `Planned`, `Building`, `Implemented`), priority (`High`, `Medium`, `Low`), source platform, Project folder, and tags.
- 1-click **Export Ideas** to **Markdown**, **Obsidian** (YAML frontmatter + checkboxes), **Notion**, or **JSON**.

### D. Instant Cross-Device Search & Real-Time Sync
- **Single-Index Instant Search (`Cmd+K`):** Sub-50ms typo-tolerant Meilisearch (`media_items`) search (with PostgreSQL `ILIKE` fallback) across titles, domains, authors, tags, personal Idea notes, checklist items, and saved excerpt backups.
- **Real-Time Live Sync:** WebSockets (`/ws`) backed by Redis Pub/Sub (`cuedeck:events:{userId}`) + delta-sync cursor (`sync_events`) keep every saved link, enriched cover, Idea checklist edit, and deletion synchronized across devices.

---

## 3. Tech Stack

### Client Applications (`Turborepo` + `npm`/`pnpm` Workspaces)
| Target | Technology | Role |
| :--- | :--- | :--- |
| **Web App** | **Next.js 15 (App Router, TypeScript), Tailwind CSS, Framer Motion** | Quiet Studio Visual Deck, dedicated sections, Idea Panel, Ideas to Build workspace & Export, `Cmd+K` search, `localStorage` Demo Studio + Live API sync. |
| **macOS & Windows Desktop** | **Tauri v2** (wrapping static `apps/web/out`) | Native desktop shell with global `Cmd/Ctrl+Shift+S` clipboard capture, Menu Bar / System Tray, and OS notifications. |
| **iOS & Android Mobile** | **React Native (Expo SDK 52)** + **NativeWind** + `expo-share-intent` | Dedicated section tabs, Idea sheet, direct external URL launch, offline AsyncStorage queue, native Share Sheet capture. |
| **Browser Extension** | **WXT (MV3, React, TypeScript)** | 1-click save, right-click menu, lightweight LinkedIn/X/YouTube/Blog preview & excerpt backup capture, offline `chrome.storage` queue. |
| **Shared Packages** | `@cuedeck/types`, `@cuedeck/api-client`, `@cuedeck/sync`, `@cuedeck/ui-tokens`, `@cuedeck/config` | Shared Zod schemas, typed REST/WS client + TanStack Query factories, offline queue + delta-sync cursor engine, Quiet Studio Light/Dark tokens. |

### Backend, Media Pipeline & Infrastructure
| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Core REST & Realtime API** | **NestJS (TypeScript, REST + WebSockets)** | Auth (JWT + refresh + device tokens), section/idea CRUD, 1-click delete + 5s Undo restore, Ideas export, search, delta sync, RabbitMQ enqueueing (`<150ms`). |
| **Async Preview & Cover Worker** | **Go 1.22+** | High-concurrency RabbitMQ worker: YouTube/Blog/LinkedIn/X/Other metadata + lightweight plain-text excerpt backup, permanent cover optimization + `blurhash` + minimal typographic fallback SVG to MinIO, Meilisearch `media_items` indexing. |
| **Message Broker** | **RabbitMQ 3.13** | Decouples `<150ms` save API from async enrichment (`ingest.metadata`, `ingest.cover`, `ingest.search`, `ingest.dlq` with exponential retry backoff). |
| **Primary Database** | **PostgreSQL 16 (Drizzle ORM + Go `pgx/v5`)** | Canonical `snake_case` tables: `users`, `devices`, `media_items`, `collections`, `tags`, `item_collections`, `item_tags`, `sync_events`. |
| **Full-Text Search** | **Meilisearch** | Single `media_items` index across `title`, `domain`, `author_name`, `tags`, `idea_notes`, `idea_checklist_text`, and `saved_excerpt`. |
| **Object Storage** | **MinIO (S3-compatible)** | Permanent hosting of optimized cover images, fallback SVGs, and avatars in bucket `cuedeck-media`. |
| **Cache & Live Sync** | **Redis 7** | Caching, rate limiting, and Pub/Sub (`cuedeck:events:{userId}`) fanning out live mutations & enrichments over WebSockets. |
| **Observability & DevOps** | **Prometheus, Grafana, Loki, OpenTelemetry, Docker Compose, Helm + KEDA, GitHub Actions** | 1-command local stack, 21-panel Grafana pipeline dashboard, KEDA RabbitMQ autoscaling (1→20 Go worker replicas), CI/CD with Trivy scans, Tauri & EAS builds. |

---

## 4. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Cross-Platform Clients (Direct Redirect + Idea Panel)"]
        Web["Next.js Web App"]
        Desktop["Tauri v2 Desktop\n(macOS + Windows)"]
        Mobile["Expo Mobile App\n(iOS + Android + Share Sheet)"]
        Ext["WXT Browser Extension\n(Preview & Excerpt Capture)"]
    end

    Clients -->|REST /api/v1 & WS /ws| API["NestJS Core API\n(Auth, Sections, Ideas, Sync)"]

    API --> PG[("PostgreSQL 16\nmedia_items, projects,\ntags, sync_events")]
    API --> Redis[("Redis 7\nCache & Pub/Sub\ncuedeck:events:{userId}")]
    API --> Search[("Meilisearch\nmedia_items index")]
    API -->|Publish Ingest Job| RMQ["RabbitMQ\ningest.metadata / ingest.cover /\ningest.search / ingest.dlq"]

    RMQ --> Worker["Go Media & Cover Worker\n(Metadata, Excerpt Backup,\nCover Optimizer + BlurHash)"]
    Worker --> MinIO[("MinIO / S3\nPermanent Covers\n& Fallback SVGs")]
    Worker --> PG
    Worker --> Search
    Worker -->|Publish item.enriched| Redis

    API --> OTel["OpenTelemetry +\nPrometheus + Loki"]
    Worker --> OTel
    OTel --> Grafana["Grafana Dashboards\n& Pipeline Alerts"]
```

---

## 5. Core Data Model (v2)

- **`users`**: `id`, `email`, `password_hash`, `display_name`, `avatar_url`, `created_at`, `updated_at`
- **`devices`**: `id`, `user_id`, `name`, `platform` (`ios|android|macos|windows|web|extension`), `refresh_token_hash`, `last_seen_at`, `created_at`
- **`media_items`**: `id`, `user_id`, `source_type` (`youtube|youtube_short|blog|linkedin|x|other`), `canonical_url`, `original_url`, `domain`, `title`, `author_name`, `author_handle`, `author_avatar_key`, `cover_image_key`, `cover_blurhash`, `duration_seconds`, `read_time_seconds`, `saved_excerpt`, `is_idea`, `idea_status` (`saved|planned|building|implemented`), `idea_priority` (`low|medium|high`), `idea_notes`, `idea_checklist_json`, `repo_url`, `ingest_status` (`pending|ready|partial|failed`), `ingest_error`, `created_at`, `updated_at`
- **`collections`** *(Projects / Folders)* & **`tags`**: Many-to-many via `item_collections` & `item_tags`.
- **`sync_events`**: `seq`, `user_id`, `entity_type` (`media_item|collection|tag`), `entity_id`, `action` (`created|updated|enriched|deleted`), `payload`, `created_at`.

See [`docs/CONTRACT.md`](./docs/CONTRACT.md) for the full REST, WebSocket, RabbitMQ, SQL, MinIO, and Meilisearch specifications, and [`DESIGN.md`](./DESIGN.md) for the Quiet Studio UI/UX system.
