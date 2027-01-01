# CueDeck — Project Architecture & Implementation Plan

> **Cross-Platform Personal Media Queue, Distraction-Free Reader/Player, Rich Cover Previews & Universal Highlights Engine**
> Built for **iOS, Android, macOS, Windows, Web & Browser Extension**

---

## 1. Vision & Problem Statement

Developers and learners constantly discover high-value technical content across **YouTube (videos & Shorts), LinkedIn, X (Twitter), and Engineering Blogs** — yet native "Saved" folders across four different apps turn into an unusable bookmark graveyard:
- Saved links sit scattered across disconnected platforms behind algorithmic rabbit holes.
- LinkedIn and X image/media URLs expire or posts get deleted, leaving broken cards.
- There is no unified way to highlight both **text passages** and **video timestamps**, search inside saved YouTube transcripts, or pick up watching/reading across **iPhone, Android, iPad, Mac, and Windows**.

**CueDeck** solves this as a **1-tap cross-platform Media Inbox & Knowledge Sync Engine**:
1. **Capture in 1 second** from any phone or computer (native iOS/Android Share Sheet, Mac/Windows global hotkey, Browser Extension).
2. **Enrich asynchronously** with permanent WebP cover images, smart platform previews, clean offline Reader Markdown, and searchable YouTube transcripts.
3. **Consume without distractions** using time-budget queues (`5 min`, `15 min`, `Deep Dive`), synced playback timestamps, and universal text + video highlights.

---

## 2. Core Product Features

### A. Zero-Friction Multi-Platform Capture
- **iOS & Android:** Native Share Extension / Share Intent (`Share → CueDeck`) directly inside YouTube, LinkedIn, X, and mobile browsers. Returns in `<150ms` while ingestion runs asynchronously.
- **macOS & Windows Desktop:** Lightweight native desktop app (**Tauri v2**) with global quick-save shortcut (`Cmd/Ctrl + Shift + S`), Menu Bar / System Tray drop target, and clipboard URL detection.
- **Browser Extension (Chrome / Edge / Arc / Brave):** 1-click toolbar save + right-click context menu. Captures rendered DOM payloads directly on **LinkedIn** and **X** (where you are already signed in), bypassing fragile login-wall scraping.

### B. Bulletproof Cover Images & Platform-Aware Rich Previews
- **Permanent Cover Archiving:** Background workers download cover assets (YouTube HD thumbnails, blog `og:image`, X media, LinkedIn post/carousel slide 1), convert them to compressed **WebP** + `blurhash` placeholders, and store them permanently in **MinIO / S3** so cards never break when third-party CDN URLs expire.
- **Auto-Generated Fallback Covers:** Text-only posts (e.g., X threads or minimalist blogs) receive crisp, deterministic typographic cover cards with author avatar and platform badge.
- **Platform-Smart Previews:**
  - **YouTube / Shorts:** Cover thumbnail, exact duration badge, chapter markers, and distraction-free inline player (no recommended sidebar).
  - **Blogs / Articles:** Cover image, reading time, 3-line summary excerpt, and 1-click offline Reader Mode.
  - **X (Twitter):** Unrolled multi-tweet thread reader with preserved media.
  - **LinkedIn:** Clean post text + swipeable carousel/image strip + original link.

### C. Universal Highlights (Text + Video)
- **Text Highlights:** Select any passage in saved blogs, LinkedIn posts, or X threads → color-coded highlights + personal annotations.
- **Video Timestamp Highlights:** Tap **Highlight Moment** while watching YouTube → captures exact timestamp range (e.g., `06:14 – 06:48`), corresponding transcript excerpt, and your note.
- **Unified Highlights Vault:** Dedicated searchable view across all platforms with tag filtering and 1-click export to **Markdown / Obsidian / Notion**.

### D. Smart Consumption & Cross-Device Sync
- **Time-Budget Smart Queues:** Filter instantly by available time (`Quick < 3m`, `Break 5–10m`, `Deep Dive 20m+`) using auto-calculated watch/read durations.
- **Cross-Device Resume Sync:** Pause a YouTube talk at `14:32` on Mac/Windows → automatically resume at `14:32` on iPhone/Android (same for blog scroll depth).
- **Instant Full-Text & Transcript Search:** Sub-50ms typo-tolerant search across titles, blogs, **YouTube video transcripts**, and highlights — clicking a transcript match jumps straight to that second in the video.
- **Anti-Graveyard Inbox Triage:** `Inbox → Queue / Archive / Snooze` workflow plus optional 60-day auto-fade to Cold Storage so the main feed stays clean.

---

## 3. Tech Stack (Option A — Unified TypeScript Monorepo + Go Media Workers)

### Client Applications (`Turborepo` + `pnpm`)
| Target | Technology | Role |
| :--- | :--- | :--- |
| **Web App** | **Next.js (App Router, TypeScript), Tailwind CSS, shadcn/ui** | Primary responsive web dashboard, Reader Mode, Highlights Vault, distraction-free YouTube player. |
| **macOS & Windows Desktop** | **Tauri v2** (wrapping the Next.js frontend) | ~10MB native desktop app with global hotkeys, Menu Bar / System Tray icon, OS notifications, and local caching. |
| **iOS & Android Mobile** | **React Native (Expo)** + **NativeWind** + `expo-share-intent` | Single mobile codebase with native iOS Share Extension & Android Share Intent. |
| **Browser Extension** | **WXT (TypeScript)** | Chrome/Edge/Arc/Brave extension capturing LinkedIn, X, YouTube, and blog DOM/cover snapshots directly from logged-in tabs. |
| **Shared Workspace Packages** | `packages/types`, `packages/api-client`, `packages/sync`, `packages/ui-tokens` | Shared Zod schemas, typed API SDK, TanStack Query hooks, and cross-device sync logic. |

### Backend, Media Pipeline & Infrastructure
| Layer | Technology | Why It Is Used |
| :--- | :--- | :--- |
| **Core REST & Realtime API** | **NestJS (TypeScript, REST + WebSockets/SSE)** | Auth (JWT + refresh + device tokens), library CRUD, highlights, collections, playback state, and live cross-device sync. |
| **Async Media & Preview Workers** | **Go** | High-concurrency worker service consuming RabbitMQ jobs: YouTube metadata/chapters/transcripts, blog Readability extraction, WebP cover image optimization + `blurhash`, and search indexing. |
| **Message Broker** | **RabbitMQ** | Decouples `<150ms` save API from heavy media enrichment across dedicated queues (`ingest.metadata`, `ingest.cover`, `ingest.search`) with exponential retry backoff and Dead Letter Queues (`ingest.dlq`). |
| **Primary Database** | **PostgreSQL (Prisma or Drizzle ORM)** | Relational source of truth for users, media items, cover metadata, highlights, collections, playback timestamps, and delta-sync cursors. |
| **Full-Text Search** | **Meilisearch** | Sub-50ms typo-tolerant search across titles, Reader Markdown, YouTube timestamped transcripts, and highlights. |
| **Object Storage** | **MinIO (S3-compatible)** *(Cloudflare R2 / S3 in prod)* | Permanent hosting of WebP cover images, thumbnails, and archived post media. |
| **Cache & Live Sync** | **Redis** | Preview metadata cache, API rate limiting, and **Redis Pub/Sub** broadcasting live saves, highlights, and playback progress across devices. |
| **Observability** | **Prometheus + Grafana + Loki + OpenTelemetry** | Pre-built dashboards tracking ingestion success/failure per source (YouTube / LinkedIn / X / Blog), cover-image processing latency, RabbitMQ queue lag, and search p99 latency. |
| **DevOps & CI/CD** | **Docker Compose, Kubernetes (Helm + KEDA), GitHub Actions** | 1-command `docker compose up` for self-hosting; K8s + KEDA autoscales Go media workers by RabbitMQ queue depth; CI runs lint/test/Trivy scans, Docker builds, Tauri Mac/Win installers, and Expo EAS mobile builds. |

---

## 4. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Cross-Platform Clients"]
        Web["Next.js Web App"]
        Desktop["Tauri v2 Desktop\n(macOS + Windows)"]
        Mobile["Expo Mobile App\n(iOS + Android + Share Sheet)"]
        Ext["WXT Browser Extension\n(LinkedIn / X DOM Capture)"]
    end

    Clients -->|HTTPS REST / WebSockets| API["NestJS Core API\n(Auth, Library, Highlights, Sync)"]

    API --> PG[("PostgreSQL\nItems, Highlights,\nProgress, Cursors")]
    API --> Redis[("Redis\nCache, Rate Limits,\nPub/Sub Live Sync")]
    API --> Search[("Meilisearch\nFull-Text & Transcript\nInstant Search")]
    API -->|Publish Ingest Job| RMQ["RabbitMQ\ningest.metadata / ingest.cover /\ningest.search / ingest.dlq"]

    RMQ --> Worker["Go Media & Preview Workers\n(YouTube Transcripts, Readability,\nWebP Cover Optimizer)"]
    Worker --> MinIO[("MinIO / S3\nArchived WebP Covers\n& Media Assets")]
    Worker --> PG
    Worker --> Search
    Worker -->|Notify Ready| Redis

    API --> OTel["OpenTelemetry +\nPrometheus + Loki"]
    Worker --> OTel
    OTel --> Grafana["Grafana Dashboards\n& Pipeline Alerts"]
```

---

## 5. Platform Capture Strategy (Solving LinkedIn & X Reliably)

| Source | Primary Capture Path | Fallback / Enrichment |
| :--- | :--- | :--- |
| **YouTube & Shorts** | URL saved from any client → Go worker fetches YouTube Data API v3 / oEmbed + chapters + timestamped transcript + HD thumbnail (`WebP` archived in MinIO). | Graceful fallback to oEmbed title + thumbnail if transcripts are disabled on a video. |
| **Blogs / Articles** | URL saved → Go worker fetches page, extracts clean Reader Markdown + `og:image` + reading time + excerpt. | Extension DOM capture fallback for JS-heavy or paywalled pages the user can read in their browser. |
| **LinkedIn** | **Browser Extension** (desktop) or **Share Sheet payload** (mobile) captures post text, author, and image/carousel assets while user is logged in → uploaded to NestJS & archived in MinIO. | Server-side OpenGraph preview card + original deep link when saved from URL-only share. |
| **X (Twitter)** | **Browser Extension** captures tweet/thread text + media cleanly; oEmbed / syndication metadata enriches author & preview. | Clean fallback card with author handle, preview snippet, and original link if rate-limited. |

---

## 6. Monorepo Folder Structure

```text
CueDeck/
├── apps/
│   ├── web/                  # Next.js App Router (Web UI + Tauri frontend)
│   ├── desktop/              # Tauri v2 Rust wrapper (macOS + Windows)
│   ├── mobile/               # React Native Expo (iOS + Android + Share Intent)
│   └── extension/            # WXT Browser Extension (Chrome/Edge/Arc/Brave)
├── services/
│   ├── api/                  # NestJS REST + WebSockets Control Plane
│   └── worker/               # Go Async Media, Cover WebP & Transcript Workers
├── packages/
│   ├── types/                # Shared TypeScript interfaces & Zod schemas
│   ├── api-client/           # Typed REST & WebSocket client + TanStack Query hooks
│   ├── sync/                 # Offline queue & delta-sync cursor utilities
│   └── config/               # Shared ESLint, TypeScript, Tailwind configs
├── infra/
│   ├── docker/               # Dockerfiles + docker-compose.yml (1-cmd local/self-host)
│   ├── k8s/                  # Helm chart, KEDA ScaledObject, Ingress manifests
│   └── observability/        # Prometheus scrape configs, Loki, pre-built Grafana JSON dashboards
├── .github/workflows/        # CI/CD: lint/test, Docker + Trivy, Tauri builds, Expo EAS
├── turbo.json
├── pnpm-workspace.yaml
├── PROJECT_PLAN.md
└── README.md
```

---

## 7. Core Data Model (Overview)

- **`users`**: `id`, `email`, `password_hash`, `display_name`, `created_at`
- **`devices`**: `id`, `user_id`, `platform` (`ios | android | macos | windows | web | extension`), `refresh_token_hash`, `last_seen_at`
- **`media_items`**: `id`, `user_id`, `source_type` (`youtube | youtube_short | linkedin | x | blog`), `canonical_url`, `title`, `author_name`, `author_avatar_key`, `preview_excerpt`, `cover_image_key`, `cover_blurhash`, `duration_seconds`, `read_time_seconds`, `reader_markdown`, `transcript_json`, `status` (`inbox | queued | archived | cold`), `ingest_status` (`pending | ready | partial | failed`), `created_at`, `updated_at`
- **`playback_progress`**: `item_id`, `user_id`, `position_seconds`, `scroll_percent`, `completed`, `updated_at`
- **`highlights`**: `id`, `item_id`, `user_id`, `kind` (`text | video_timestamp`), `quote_text`, `note`, `color`, `start_offset_or_sec`, `end_offset_or_sec`, `created_at`
- **`collections` / `tags`**: Many-to-many organization + smart time-budget filters.

---

## 8. Phased Implementation Roadmap

### Phase 0 — Monorepo & Local Infrastructure Foundation
- Initialize `pnpm` + `Turborepo` workspace with shared TypeScript/ESLint/Zod packages.
- Create `infra/docker/docker-compose.yml` spinning up **PostgreSQL, Redis, RabbitMQ (with Management UI), MinIO, Meilisearch, Prometheus, Grafana, and Loki** in one command.
- **Verify:** `docker compose up -d` brings every backing service up healthy with zero manual setup.

### Phase 1 — NestJS Core API & Next.js Web MVP
- Build **NestJS** auth (JWT + refresh tokens + API/device tokens), `POST /items`, library filtering, collections, highlights CRUD, and playback progress endpoints with Prisma/Drizzle migrations.
- Build **Next.js** dashboard with responsive masonry/grid preview cards (cover image, platform badge, duration/read-time pill), Reader Mode view, distraction-free YouTube player, and inline highlight creation.
- **Verify:** End-to-end flow: save URL in Web UI → item persists in Postgres → render card with cover, preview, and highlight.

### Phase 2 — Go Async Media Pipeline, Cover Optimization & Instant Search
- Build **Go worker** consuming RabbitMQ queues (`ingest.metadata`, `ingest.cover`, `ingest.search`) with retry backoff + DLQ replay endpoint.
- Implement YouTube metadata/chapter/transcript fetching, blog Readability extraction, WebP cover resizing + `blurhash` upload to MinIO, and fallback typographic cover generation.
- Index titles, Reader Markdown, transcripts, and highlights into **Meilisearch**; wire `Cmd+K` instant search in Next.js (including jump-to-timestamp for video transcript matches).
- **Verify:** Save a YouTube video + blog URL → API responds `<150ms`, Go worker archives WebP covers in MinIO, extracts transcript, and search returns timestamp hits in `<50ms`.

### Phase 3 — Browser Extension (LinkedIn/X Capture) & macOS/Windows Desktop App
- Build **WXT Browser Extension** with 1-click save + LinkedIn/X DOM & media snapshot capture.
- Wrap Next.js frontend in **Tauri v2** for native **macOS & Windows** desktop builds with global quick-save shortcut (`Cmd/Ctrl+Shift+S`) and Menu Bar / System Tray widget.
- **Verify:** Save a LinkedIn post and X thread from Chrome with cover images & text intact; trigger quick-save from macOS/Windows desktop shortcut.

### Phase 4 — iOS & Android Mobile App (Expo + Native Share Sheets)
- Build **Expo** mobile app reusing `packages/types` & `packages/api-client`: Time-Budget Smart Queues, Cover Card feed, distraction-free video/reader views, and Highlights Vault.
- Configure **`expo-share-intent`** for native **iOS Share Extension** and **Android Share Intent** so saving from YouTube, LinkedIn, and X takes 1 tap.
- **Verify:** Share a YouTube Short, X post, and LinkedIn post from iOS/Android directly into CueDeck and verify instant sync to Web/Desktop.

### Phase 5 — Real-Time Sync, Highlights Vault & Anti-Graveyard Features
- Add **WebSockets + Redis Pub/Sub** for real-time cross-device updates (instant new-item arrival + live YouTube/blog resume position across iOS, Android, Mac, and Windows).
- Ship **Unified Highlights Vault** with Markdown/Obsidian export, **Time-Budget Queues**, and **Inbox Triage / Snooze / Auto-Fade**.
- **Verify:** Pause a YouTube video on Desktop at `04:20` → open Mobile and verify seamless resume at `04:20` + live highlight sync.

### Phase 6 — Observability, Kubernetes (KEDA) & Production CI/CD
- Instrument NestJS & Go workers with **OpenTelemetry + Prometheus + Loki** and commit pre-built **Grafana** dashboards (ingestion latency, per-platform success rates, RabbitMQ queue lag, DLQ alerts).
- Author **Helm chart + KEDA ScaledObject** to autoscale Go ingestion workers based on RabbitMQ queue depth.
- Set up **GitHub Actions CI/CD**: unit/integration tests, Docker multi-stage builds + Trivy scans, automated Tauri macOS/Windows releases, and Expo EAS builds.
- **Verify:** Run a burst load test saving 200 URLs → watch RabbitMQ queue spike, KEDA scale Go workers, covers & transcripts finish processing, and Grafana render live pipeline telemetry.

---

## 9. Killer 2-Minute Portfolio Demo

1. **1-Tap Capture Across Devices:** Tap *Share → CueDeck* on a YouTube video on iPhone/Android and click the browser extension on a LinkedIn post on Mac/Windows — watch both appear live on every screen with crisp archived WebP cover images and previews.
2. **Search Inside Videos & Highlight Everything:** Press `Cmd+K`, search a technical keyword spoken inside a 40-minute YouTube video → jump directly to `14:32`, create a timestamp highlight, then switch to the Highlights Vault and export to Markdown.
3. **Cross-Device Continuity:** Pause the video on Desktop → pick up Mobile and resume at the exact second.
4. **Under-the-Hood Engineering Flex:** Switch to **Grafana** and **RabbitMQ** to show live ingestion throughput, WebP cover processing latency, per-platform success rates, and KEDA autoscaling in action.
