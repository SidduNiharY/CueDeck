# CueDeck

> **Cross-Platform Personal Media Queue, Distraction-Free Reader/Player, Rich Cover Previews & Universal Highlights Engine**
> Built for **Web, macOS & Windows Desktop (Tauri v2), iOS & Android (Expo + Native Share Sheets), and Browser Extension (WXT MV3)**.

Save YouTube videos, Shorts, engineering blogs, LinkedIn posts/carousels, and X threads in one tap — consume them calmly across all your devices with permanent WebP cover archiving, searchable YouTube transcripts, time-budget smart queues (`Quick <3m`, `Break 5–10m`, `Deep Dive 20m+`), universal text + video timestamp highlights, and real-time cross-device playback sync.

---

## Documentation

- **[`PROJECT_PLAN.md`](./PROJECT_PLAN.md)** — Full product vision, architecture, and phased implementation roadmap.
- **[`DESIGN.md`](./DESIGN.md)** — *Quiet Studio* design system ("Warm Paper" Light & "Obsidian Ink" Dark themes, typography, highlight swatches, motion discipline, cross-platform parity).
- **[`docs/CONTRACT.md`](./docs/CONTRACT.md)** — Cross-service technical contract (ports, `/api/v1` REST routes, `/ws` + Redis Pub/Sub live sync, RabbitMQ topology & job payloads, PostgreSQL `snake_case` schema, MinIO keys, Meilisearch indexes, Prometheus metrics).

---

## Monorepo Layout

```text
CueDeck/
├── apps/
│   ├── web/              # Next.js 15 App Router Web UI (+ static export for Tauri v2)
│   ├── desktop/          # Tauri v2 native macOS & Windows app (Cmd/Ctrl+Shift+S, System Tray)
│   ├── mobile/           # React Native Expo SDK 52 (iOS Share Extension & Android Share Intent)
│   └── extension/        # WXT MV3 Browser Extension (LinkedIn/X/YouTube/Blog DOM capture)
├── services/
│   ├── api/              # NestJS Core REST + WebSocket API (Drizzle ORM, Redis, RabbitMQ, Meilisearch)
│   └── worker/           # Go 1.22+ Async Media, Transcript, WebP Cover & Search Indexing Worker
├── packages/
│   ├── types/            # @cuedeck/types — Zod schemas, TS interfaces & domain constants
│   ├── api-client/       # @cuedeck/api-client — Typed REST/WS client & TanStack Query factories
│   ├── sync/             # @cuedeck/sync — Storage-agnostic offline queue & delta-sync cursor engine
│   ├── ui-tokens/        # @cuedeck/ui-tokens — Quiet Studio Light/Dark tokens & CSS variables
│   └── config/           # @cuedeck/config — Shared TypeScript & ESLint presets
├── infra/
│   ├── docker/           # 1-command docker-compose.yml + multi-stage production Dockerfiles
│   ├── k8s/cuedeck/      # Helm chart + KEDA ScaledObject (autoscales Go workers on RabbitMQ depth)
│   ├── observability/    # Prometheus scrape/alerts, Loki, and 21-panel Grafana pipeline dashboard
│   └── scripts/          # Zero-dependency Node 20 burst load test (200 multi-platform saves)
└── .github/workflows/    # CI/CD (lint/test/Docker+Trivy, Tauri Mac/Win releases, Expo EAS builds)
```

---

## Quick Start

### Prerequisites
- **Node.js 20+** and **npm 10+** (or `pnpm`)
- **Docker Desktop** (for backing services & full-stack mode)
- Optional: **Go 1.22+** (to run `services/worker` natively), **Rust + Cargo** (for `apps/desktop`), **Xcode / Android Studio** (for `apps/mobile`)

### 1. Install Dependencies & Build Shared Packages

```bash
cp .env.example .env
npm install
npm run build:packages
```

### 2. Start the Local Infrastructure Stack (1-Command Docker Compose)

Spins up **PostgreSQL 16 (`5432`)**, **Redis 7 (`6379`)**, **RabbitMQ 3.13 (`5672` / UI `15672`)**, **MinIO (`9000` / Console `9001`, bucket `cuedeck-media`)**, **Meilisearch (`7700`)**, **Prometheus (`9090`)**, **Grafana (`3001`, `admin`/`cuedeck_admin`)**, and **Loki (`3100`)**:

```bash
docker compose -f infra/docker/docker-compose.yml up -d
```

To run the entire stack including containerized `api`, `worker`, and `web`:

```bash
docker compose -f infra/docker/docker-compose.yml --profile full up -d --build
```

---

## Running Services & Clients Locally

### Web App (`apps/web` — Demo Mode & Live Mode)

`apps/web` automatically probes `http://localhost:4000/healthz`:
- **Demo Mode (instant, zero backend required):** If the API isn't running, CueDeck seamlessly boots into its curated Demo Studio with 12 realistic items (YouTube talk with chapters + full timestamped transcript, Short, blog with Reader Markdown, 5-slide LinkedIn carousel, unrolled X thread, highlights, and Obsidian export).
- **Live Mode:** When `services/api` is running on `:4000`, it syncs live over REST + WebSockets (`ws://localhost:4000/ws`).

```bash
npm run dev:web
# Opens http://localhost:3000
```

### Core API (`services/api` — NestJS on `:4000`)

```bash
# Run migrations & populate demo user (demo@cuedeck.dev) + sample items
npm --prefix services/api run db:migrate
npm --prefix services/api run db:seed

# Start API in watch mode (REST /api/v1, WS /ws, /healthz, /metrics)
npm run dev:api

# Run unit & integration test suite
npm --prefix services/api test
```

### Async Media & Cover Worker (`services/worker` — Go on `:8081`)

Consumes RabbitMQ queues (`ingest.metadata`, `ingest.cover`, `ingest.search`, `ingest.dlq`), extracts YouTube metadata/chapters/transcripts and blog Reader Markdown, archives optimized covers + `blurhash` (or typographic fallback covers) to MinIO, indexes Meilisearch, and broadcasts `item.enriched` via Redis Pub/Sub:

```bash
cd services/worker
go mod tidy
go run ./cmd/worker
# Exposes :8081/healthz, :8081/readyz, :8081/metrics
```

*(Or run via Docker: `docker compose -f infra/docker/docker-compose.yml --profile full up -d worker`)*

### Browser Extension (`apps/extension` — WXT MV3)

Captures 1-click saves plus logged-in **LinkedIn**, **X**, **YouTube**, and **Blog** DOM snapshots with offline queue support:

```bash
cd apps/extension
npm install --workspaces=false --no-package-lock
npm run build
# Emits Chrome/Edge/Arc/Brave MV3 bundle to apps/extension/.output/chrome-mv3
```

**Load in Chrome / Arc / Brave / Edge:**
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `apps/extension/.output/chrome-mv3`.
3. Click the CueDeck toolbar icon or press `Alt+Shift+S` to save any tab (or right-click → **Save to CueDeck**).

### Desktop App (`apps/desktop` — Tauri v2 for macOS & Windows)

Wraps `apps/web` with a native Menu Bar / System Tray icon, clipboard URL detection, OS notifications, and global quick-save shortcut (`Cmd+Shift+S` on macOS, `Ctrl+Shift+S` on Windows):

```bash
# Development (connects to apps/web dev server on :3000)
npm run dev:web
npm --prefix apps/desktop run dev

# Production static web bundle + native installer
npm --prefix apps/web run build:static
npm --prefix apps/desktop run build
```

### Mobile App (`apps/mobile` — Expo SDK 52 for iOS & Android)

Includes native **iOS Share Extension** and **Android Share Intent** (`expo-share-intent`), Time-Budget Smart Queues, distraction-free player/reader, offline AsyncStorage queue, and Highlights Vault:

```bash
cd apps/mobile
npm start          # Launch Expo Dev Server (QR / simulator)
npm run ios        # Build native iOS dev client (required for Share Extension)
npm run android    # Build native Android dev client (required for Share Intent)
npm test           # Run share-intent, time-budget, search & export unit tests
```

---

## Burst Load Test & Pipeline Telemetry

Fire **200 concurrent multi-platform saves** (50 YouTube, 50 Blog, 50 X, 50 LinkedIn) against `http://localhost:4000/api/v1/items`, measure `p50`/`p95`/`p99` API save latency against the `<150ms` SLO, and poll RabbitMQ & Prometheus ingestion metrics:

```bash
# Dry-run payload validation (no running stack required)
node infra/scripts/burst-load-test.mjs --dry-run

# Live 200-item burst test against local stack
node infra/scripts/burst-load-test.mjs --count=200 --concurrency=20
```

Watch live ingestion throughput, WebP cover latency, queue depth, and DLQ status at:
- **Grafana Pipeline Dashboard:** `http://localhost:3001` (`admin` / `cuedeck_admin`)
- **RabbitMQ Management UI:** `http://localhost:15672` (`cuedeck` / `cuedeck_dev_password`)
- **MinIO Console:** `http://localhost:9001` (`cuedeck` / `cuedeck_dev_password`)
- **Prometheus:** `http://localhost:9090`
