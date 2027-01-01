import type { Collection, Highlight, MediaItem, UserProfile } from "./types";

const now = Date.now();
const minAgo = (m: number) => new Date(now - m * 60_000).toISOString();
const hrAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
const dayAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
const tomorrowMorning = (() => {
  const d = new Date(now + 86_400_000);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
})();

export const DEMO_USER: UserProfile = {
  id: "user_demo_studio",
  email: "sid@cuedeck.dev",
  displayName: "Sid",
  mode: "demo",
};

export const DEMO_COLLECTIONS: Collection[] = [
  { id: "col_systems", name: "Systems Architecture", icon: "cpu", color: "#C2410C" },
  { id: "col_craft", name: "Frontend Craft", icon: "sparkles", color: "#7C3AED" },
  { id: "col_pipelines", name: "Go & Pipelines", icon: "workflow", color: "#2D7A5E" },
  { id: "col_weekend", name: "Weekend Reading", icon: "book-open", color: "#1D67A8" },
];

export const DEMO_ITEMS: MediaItem[] = [
  {
    id: "item_yt_durable",
    sourceType: "youtube",
    canonicalUrl: "https://www.youtube.com/watch?v=durable-exec-keynote",
    originalUrl: "https://www.youtube.com/watch?v=durable-exec-keynote",
    domain: "youtube.com",
    title: "Designing Durable Execution Engines from Scratch",
    authorName: "Martin Halvorsen",
    authorHandle: "@systemsconf",
    authorRole: "Keynote · Systems Conf",
    previewExcerpt:
      "A deep walkthrough of write-ahead logs, deterministic replay, idempotency keys, and why RabbitMQ DLQs alone aren't enough for multi-step media pipelines.",
    coverUrl: "/covers/yt-durable-exec.svg",
    youtubeVideoId: "aqz-KE-bpKQ",
    durationSeconds: 2322, // 38:42
    chapters: [
      { title: "Why naive queues fail mid-workflow", startSec: 0, summary: "Half-finished jobs, expired CDN links, and duplicate side effects." },
      { title: "The write-ahead log model", startSec: 342, summary: "Persisting every transition sequentially before external calls." },
      { title: "Idempotency keys & retries", startSec: 690, summary: "Making every network step safe across crashes and worker restarts." },
      { title: "Deterministic replay at 14:32", startSec: 840, summary: "Rebuilding worker state cleanly after process termination." },
      { title: "Backpressure with RabbitMQ", startSec: 1380, summary: "Prefetch tuning, retry headers, and dead-letter replay." },
      { title: "Live demo & Q&A", startSec: 1860, summary: "Killing workers mid-transcode and watching seamless recovery." },
    ],
    transcript: [
      { startSec: 0, endSec: 28, text: "Welcome everyone. Today we are going to build a durable execution engine from first principles using nothing more than Postgres and a message broker." },
      { startSec: 28, endSec: 62, text: "Most teams start with a simple background queue. You push a job to RabbitMQ, a Go worker pops it, fetches metadata, optimizes an image, and updates search." },
      { startSec: 62, endSec: 105, text: "That feels effortless until step three fails halfway through. Maybe MinIO blipped for two seconds, or the YouTube CDN timed out under load." },
      { startSec: 190, endSec: 245, text: "Without durability boundaries, retrying the whole job wastes bandwidth, double-charges third-party APIs, and leaves your database out of sync with your search index." },
      { startSec: 342, endSec: 398, text: "Enter the write-ahead log. Before your worker makes any external side effect, it appends an intent record with a monotonic sequence number." },
      { startSec: 398, endSec: 455, text: "Notice the crucial distinction: the database row is not just the latest snapshot of state. It is an immutable history of every step that has already completed." },
      { startSec: 512, endSec: 570, text: "When you design CueDeck-style ingestion pipelines, separating metadata extraction, WebP cover optimization, and Meilisearch indexing creates natural checkpoint boundaries." },
      { startSec: 690, endSec: 742, text: "Every step needs an idempotency key derived deterministically from the item ID, the step name, and the payload version." },
      { startSec: 742, endSec: 795, text: "If a worker crashes right after uploading a WebP cover to MinIO but before acknowledging RabbitMQ, the retry computes the exact same object key and overwrites harmlessly." },
      { startSec: 840, endSec: 872, text: "Now look closely at what happens during deterministic replay. This is the single insight that simplifies failure handling by an order of magnitude." },
      { startSec: 872, endSec: 908, text: "At 14:32 in our architecture trace, the worker boots cold, reads the write-ahead log up to sequence two, and immediately skips metadata fetching because the result is already committed." },
      { startSec: 908, endSec: 960, text: "You never write special rollback code for step one. Replay converges forward toward completion instead of scrambling backward." },
      { startSec: 1050, endSec: 1110, text: "Remember to freeze nondeterministic inputs—wall-clock timestamps, random UUIDs, and raw HTTP headers—inside the checkpoint record." },
      { startSec: 1210, endSec: 1265, text: "We tested this across 40 million media enrichment jobs. Mean recovery time after a pod eviction dropped from 18 seconds to under 900 milliseconds." },
      { startSec: 1380, endSec: 1445, text: "Let's talk about backpressure. Unbounded consumer prefetch is the fastest way to OOM-kill image resizing workers during a viral link dump." },
      { startSec: 1445, endSec: 1515, text: "Set QoS prefetch to match CPU cores for cover encoding, and let RabbitMQ buffer spikes while KEDA scales your Go deployment from 1 to 20 replicas." },
      { startSec: 1590, endSec: 1650, text: "Exponential backoff belongs in dedicated retry headers—never sleep inside a goroutine while holding an active AMQP channel open." },
      { startSec: 1720, endSec: 1790, text: "Once retries exhaust after three attempts, route the payload straight to ingest.dlq and surface a calm partial-status state in the UI so the user still has their saved link." },
      { startSec: 1860, endSec: 1930, text: "Let's run the live chaos demo. I am going to kill worker-3 mid-upload and watch the next healthy worker resume right from sequence three." },
      { startSec: 2100, endSec: 2180, text: "Notice zero dropped items, zero duplicate search documents, and Prometheus stays completely green on the ingestion SLA panel." },
    ],
    status: "inbox",
    ingestStatus: "ready",
    collectionIds: ["col_systems", "col_pipelines"],
    tags: ["distributed-systems", "queues", "go"],
    playbackProgress: {
      itemId: "item_yt_durable",
      positionSeconds: 872, // 14:32!
      scrollPercent: 0,
      completed: false,
      updatedAt: minAgo(18),
    },
    savedFrom: "macos",
    createdAt: minAgo(45),
    updatedAt: minAgo(18),
  },
  {
    id: "item_blog_sync",
    sourceType: "blog",
    canonicalUrl: "https://engineering.cuedeck.dev/delta-cursors-local-first",
    originalUrl: "https://engineering.cuedeck.dev/delta-cursors-local-first",
    domain: "engineering.cuedeck.dev",
    title: "Building a Local-First Sync Engine with Delta Cursors",
    authorName: "Nadia Okafor",
    authorRole: "Principal Systems Engineer",
    previewExcerpt:
      "How monotonic sequence cursors, idempotent offline mutation queues, and Redis Pub/Sub combine to keep iPhone, Mac, and Web perfectly in step in under 20ms.",
    coverUrl: "/covers/blog-local-sync.svg",
    readTimeSeconds: 480, // 8 min read
    readerMarkdown: `## Why Polling Breaks Down at Four Devices

When someone saves an article on their iPhone, highlights a paragraph on their laptop, and jumps back to a video on their tablet, traditional request-response polling produces two quiet failures: stale state and jittery merges.

A **local-first sync engine** flips the default. Every client reads instantly from its local store, applies mutations optimistically, and reconciles with the server using a monotonic cursor stream.

> Good sync feels invisible. You should never think about whether your phone has finished talking to your laptop before locking the screen.

## The Monotonic Sync Log

Instead of scanning \`updated_at\` timestamps (which suffer from clock skew and concurrent tie collisions), store every mutation in an append-only \`sync_events\` table indexed by a Postgres \`BIGSERIAL\` sequence number:

\`\`\`sql
CREATE TABLE sync_events (
  seq         BIGSERIAL PRIMARY KEY,
  user_id     UUID NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   UUID NOT NULL,
  action      TEXT NOT NULL,
  payload     JSONB NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT now()
);
\`\`\`

Each device persists only one integer: its last acknowledged \`cursor\`. On reconnect, it calls \`GET /api/v1/sync/delta?cursor=48192\` and replays only the missed deltas in exact server order.

## Optimistic Mutations & Idempotency

Every write from Web, Desktop, or Mobile includes a client-generated mutation ID. If a subway tunnel drops the HTTP response after Postgres has already committed, replaying the queued mutation is completely safe.

- **Text highlights** merge cleanly by unique UUID without overwriting neighbor annotations.
- **Playback progress** uses *last-write-wins with monotonic high-water guard* when devices jump seconds apart.
- **Inbox triage** transitions (` + "`inbox → queued → archived`" + `) converge cleanly with event timestamps.

## Live Fanout with Redis Pub/Sub

Delta sync handles catch-up after offline periods. For instant cross-device feel while online, NestJS publishes every committed event to Redis channel \`cuedeck:events:{userId}\`. Connected WebSocket clients receive the frame in under 18ms and advance their cursor immediately.

### Operational Simplicity Wins

You do not need a heavy CRDT database to deliver Linear-grade responsiveness for personal media queues. A monotonic event log, a tiny offline queue adapter, and disciplined cursor handling stay readable, debuggable, and rock-solid in production.`,
    status: "inbox",
    ingestStatus: "ready",
    collectionIds: ["col_systems", "col_weekend"],
    tags: ["sync", "distributed-systems", "postgres"],
    playbackProgress: {
      itemId: "item_blog_sync",
      positionSeconds: 0,
      scrollPercent: 36,
      completed: false,
      updatedAt: hrAgo(2),
    },
    savedFrom: "extension",
    createdAt: hrAgo(3),
    updatedAt: hrAgo(2),
  },
  {
    id: "item_x_craft",
    sourceType: "x",
    canonicalUrl: "https://x.com/priyanair_ui/status/1892041182904",
    originalUrl: "https://x.com/priyanair_ui/status/1892041182904",
    domain: "x.com",
    title: "8 unseen interaction details that separate Linear-grade UI from generic SaaS",
    authorName: "Priya Nair",
    authorHandle: "@priyanair_ui",
    previewExcerpt:
      "Most UI polish is never noticed consciously. It's the absence of tiny friction: origin-aware popovers, zero animation on Cmd+K, scale(0.97) press states, and tabular numerals.",
    // Intentionally NO coverUrl to showcase deterministic typographic fallback cover!
    readTimeSeconds: 180, // 3 min (Quick!)
    threadPosts: [
      {
        id: "tw_1",
        index: 1,
        timestamp: "10:14 AM",
        text: "Most UI polish is never noticed consciously. It is the cumulative absence of micro-friction.\n\nHere are 8 tiny interaction details we enforce before shipping any surface (thread):",
      },
      {
        id: "tw_2",
        index: 2,
        timestamp: "10:14 AM",
        text: "1/ Never animate keyboard-initiated actions.\n\nYour Cmd+K palette, J/K list cursor, and escape hatches are triggered 100+ times a day. Animation there feels like lag, not delight. Snap open at 0ms.",
      },
      {
        id: "tw_3",
        index: 3,
        timestamp: "10:15 AM",
        text: "2/ Every pressable button deserves `transform: scale(0.97)` on `:active` with a 140ms ease-out.\n\nIt whispers \"I heard your click\" without stealing visual attention.",
      },
      {
        id: "tw_4",
        index: 4,
        timestamp: "10:15 AM",
        text: "3/ Stop scaling popovers from `center` and stop starting from `scale(0)`.\n\nNothing in the physical world appears out of zero volume. Start at `scale(0.95)` anchored to the trigger button.",
        mediaUrl: "/covers/x-ui-diagram.svg",
        mediaCaption: "Transform origin comparison: physical anchor vs. center pop",
      },
      {
        id: "tw_5",
        index: 5,
        timestamp: "10:16 AM",
        text: "4/ Lock `font-variant-numeric: tabular-nums` on every duration, timestamp, queue count, and price. Shifting columns break visual calm faster than almost anything else.",
      },
      {
        id: "tw_6",
        index: 6,
        timestamp: "10:16 AM",
        text: "5/ Gate hover lifts behind `@media (hover: hover) and (pointer: fine)` so touch devices never get sticky phantom hover cards after a scroll tap.",
      },
      {
        id: "tw_7",
        index: 7,
        timestamp: "10:17 AM",
        text: "6/ Avoid pure #FFFFFF and pure #000000. Warm paper (#FAF8F4) and obsidian charcoal (#101113) dramatically reduce eye fatigue during long reading sessions.",
      },
      {
        id: "tw_8",
        index: 8,
        timestamp: "10:17 AM",
        text: "7/ Never write `transition: all`.\n8/ Always respect `prefers-reduced-motion`.\n\nTaste compounds when every invisible voice sings in tune.",
      },
    ],
    status: "inbox",
    ingestStatus: "ready",
    collectionIds: ["col_craft"],
    tags: ["ui-craft", "performance"],
    savedFrom: "extension",
    createdAt: hrAgo(5),
    updatedAt: hrAgo(5),
  },
  {
    id: "item_li_search",
    sourceType: "linkedin",
    canonicalUrl: "https://www.linkedin.com/posts/arjunmehta_search-meilisearch-architecture",
    originalUrl: "https://www.linkedin.com/posts/arjunmehta_search-meilisearch-architecture",
    domain: "linkedin.com",
    title: "The Quiet Anatomy of Sub-50ms Search Across 1.2M Transcript Segments",
    authorName: "Arjun Mehta",
    authorRole: "Staff Search Engineer",
    previewExcerpt:
      "We moved transcript search from slow ILIKE scans to windowed Meilisearch documents—cutting p99 latency from 412ms to 19ms and enabling exact jump-to-timestamp hits.",
    coverUrl: "/covers/li-search-slide-1.svg",
    readTimeSeconds: 300, // 5 min (Break)
    carouselSlides: [
      { imageUrl: "/covers/li-search-slide-1.svg", caption: "Overview: Sub-50ms hybrid library search" },
      { imageUrl: "/covers/li-search-slide-2.svg", caption: "Windowing transcripts into 12-second searchable chunks" },
      { imageUrl: "/covers/li-search-slide-3.svg", caption: "Ranking order: Titles > Highlights > Spoken transcripts" },
      { imageUrl: "/covers/li-search-slide-4.svg", caption: "Measured p99 query latency across 1.2M segments" },
      { imageUrl: "/covers/li-search-slide-5.svg", caption: "4-point production checklist for search reliability" },
    ],
    readerMarkdown: `We spent two weeks chasing why search inside saved YouTube talks felt sluggish.

The culprit wasn't the UI or network — it was **indexing entire 40-minute transcripts as a single document**. When someone searched \`idempotency\`, the database had to scan huge text blobs and couldn't pinpoint *which second* the speaker mentioned it.

Swipe through the 5 slides above for the exact architecture that brought our p99 down from **412ms → 19ms**:

- Split transcripts into tight **12-second windowed documents** with \`start_sec\`, \`end_sec\`, and \`user_id\`.
- Prioritize **Titles → Personal Highlights → Spoken Segments** in ranking weights.
- Index asynchronously through RabbitMQ \`ingest.search\` so saving a link always responds in under 150ms.
- Keep a clean Postgres \`ILIKE\` fallback so search never shows a dead error screen during maintenance.

What's your favorite trick for keeping personal search tools feeling instantaneous?`,
    status: "inbox",
    ingestStatus: "ready",
    collectionIds: ["col_systems"],
    tags: ["search", "performance"],
    savedFrom: "extension",
    createdAt: hrAgo(9),
    updatedAt: hrAgo(9),
  },
  {
    id: "item_short_blurhash",
    sourceType: "youtube_short",
    canonicalUrl: "https://www.youtube.com/shorts/blurhash-perceived-perf",
    originalUrl: "https://www.youtube.com/shorts/blurhash-perceived-perf",
    domain: "youtube.com",
    title: "Why BlurHash Makes Image Feeds Feel 3× Faster",
    authorName: "Emilie Chen",
    authorHandle: "@emilie_ui",
    authorRole: "Design Engineer",
    previewExcerpt:
      "A 28-byte string rendered synchronously inside your API JSON eliminates gray loading boxes and layout shift on every card in your feed.",
    coverUrl: "/covers/yt-short-blurhash.svg",
    youtubeVideoId: "aqz-KE-bpKQ",
    durationSeconds: 108, // 01:48 (Quick!)
    chapters: [
      { title: "The gray box problem", startSec: 0 },
      { title: "Encoding 4×3 DCT hashes in Go", startSec: 36 },
      { title: "Blur-to-WebP crossfade", startSec: 74 },
    ],
    transcript: [
      { startSec: 0, endSec: 26, text: "If your feed flashes blank gray rectangles while cover images download, your app feels slower than it actually is." },
      { startSec: 26, endSec: 54, text: "BlurHash compresses an entire thumbnail down to a 28-character string stored right next to the row in Postgres." },
      { startSec: 54, endSec: 84, text: "The client paints a calm ambient wash at zero milliseconds, then crossfades smoothly into the archived MinIO WebP cover." },
      { startSec: 84, endSec: 108, text: "Combine that with a reserved 16:10 aspect ratio slot and your cumulative layout shift drops straight to zero." },
    ],
    status: "inbox",
    ingestStatus: "ready",
    collectionIds: ["col_craft"],
    tags: ["ui-craft", "performance"],
    savedFrom: "ios",
    createdAt: hrAgo(12),
    updatedAt: hrAgo(12),
  },
  {
    id: "item_yt_postgres",
    sourceType: "youtube",
    canonicalUrl: "https://www.youtube.com/watch?v=postgres-mvcc-100k",
    originalUrl: "https://www.youtube.com/watch?v=postgres-mvcc-100k",
    domain: "youtube.com",
    title: "How Postgres MVCC Actually Scales Under 100k Writes/sec",
    authorName: "Laurenz Becker",
    authorHandle: "@pgday_eu",
    authorRole: "PostgreSQL Core Contributor",
    previewExcerpt:
      "Demystifying xmin/xmax tuple headers, HOT updates, visibility maps, and why autovacuum scale factors make or break high-churn progress tables.",
    coverUrl: "/covers/yt-postgres-mvcc.svg",
    youtubeVideoId: "aqz-KE-bpKQ",
    durationSeconds: 1635, // 27:15 (Deep Dive)
    chapters: [
      { title: "Tuple headers & snapshot isolation", startSec: 0 },
      { title: "HOT updates & fillfactor=80", startSec: 360 },
      { title: "Reading the visibility map", startSec: 780 },
      { title: "Autovacuum tuning recipes", startSec: 1120 },
      { title: "Real-world bloat recovery", startSec: 1410 },
    ],
    transcript: [
      { startSec: 0, endSec: 60, text: "Whenever a reader updates playback progress every five seconds, Postgres does not overwrite the row in place—it writes a brand new tuple version." },
      { startSec: 180, endSec: 250, text: "Old readers still holding an earlier transaction snapshot continue seeing the previous tuple via xmin and xmax checks without taking table locks." },
      { startSec: 360, endSec: 440, text: "Heap-Only Tuples, or HOT updates, are your superpower for playback_progress tables. Lower fillfactor to 80 and skip indexing frequently mutated columns." },
      { startSec: 780, endSec: 860, text: "The visibility map tells index-only scans which pages are all-visible, avoiding costly heap fetches on hot read paths." },
      { startSec: 1120, endSec: 1200, text: "Default autovacuum_vacuum_scale_factor of 0.2 waits way too long on 50-million-row tables. Override it per-table to 0.02 for churn-heavy tables." },
    ],
    status: "queued",
    ingestStatus: "ready",
    collectionIds: ["col_systems"],
    tags: ["postgres", "performance"],
    playbackProgress: {
      itemId: "item_yt_postgres",
      positionSeconds: 378, // 06:18
      scrollPercent: 0,
      completed: false,
      updatedAt: dayAgo(1),
    },
    savedFrom: "web",
    createdAt: dayAgo(1),
    updatedAt: dayAgo(1),
  },
  {
    id: "item_blog_webp",
    sourceType: "blog",
    canonicalUrl: "https://blog.cloudflare.dev/zero-copy-go-webp-pipelines",
    originalUrl: "https://blog.cloudflare.dev/zero-copy-go-webp-pipelines",
    domain: "blog.cloudflare.dev",
    title: "Zero-Copy Image Pipelines in Go: Resizing 10,000 WebP Covers/Min",
    authorName: "Tomasz Kowalski",
    authorRole: "Staff Infrastructure Engineer",
    previewExcerpt:
      "Using bounded worker pools, sync.Pool buffers, and deterministic BlurHash encoding to archive permanent media thumbnails with 11ms p95 overhead.",
    coverUrl: "/covers/blog-go-webp.svg",
    readTimeSeconds: 1320, // 22 min (Deep Dive)
    readerMarkdown: `## Why Third-Party CDN Links Always Rot

Every bookmarking app learns the same painful lesson six months after launch: LinkedIn image tokens expire in weeks, X changes CDN signing parameters, and blogs silently swap hero images.

Archiving every cover image permanently into **MinIO or S3** as compressed WebP is the single highest-leverage reliability upgrade you can build.

## Bounding Memory with sync.Pool

Decoding 4K thumbnails concurrently inside Go goroutines quickly balloons heap allocations if every request allocates its own scratch buffers.

\`\`\`go
var bufPool = sync.Pool{
  New: func() any {
    b := make([]byte, 0, 64*1024)
    return &b
  },
}
\`\`\`

Combined with a fixed semaphore matching container CPU limits, tail latency stays remarkably flat even during a 200-URL burst import.

## Deterministic Fallback Covers

Not every great post comes with an \`og:image\`. Minimalist engineering essays and text-only X threads deserve thoughtful editorial cover cards rather than blank placeholders. Generate deterministic vector covers keyed off author initials, platform accent, and title hash so the grid always breathes evenly.`,
    status: "queued",
    ingestStatus: "ready",
    collectionIds: ["col_pipelines"],
    tags: ["go", "performance", "queues"],
    savedFrom: "web",
    createdAt: dayAgo(2),
    updatedAt: dayAgo(2),
  },
  {
    id: "item_blog_transition",
    sourceType: "blog",
    canonicalUrl: "https://rauno.craft.dev/no-transition-all",
    originalUrl: "https://rauno.craft.dev/no-transition-all",
    domain: "rauno.craft.dev",
    title: "Why We Stopped Using transition: all in Our Design System",
    authorName: "Lukas Lindqvist",
    authorRole: "Design Engineer",
    previewExcerpt:
      "A two-minute note on explicit GPU-composited properties, custom ease-out curves, and why accidental width/height transitions subtly break perceived speed.",
    coverUrl: "/covers/blog-transition-all.svg",
    readTimeSeconds: 135, // ~2 min (Quick!)
    readerMarkdown: `## Explicit Properties Win Every Time

Writing \`transition: all 300ms ease\` feels convenient until a parent container changes font-size, theme tokens flip, or a scrollbar appears — suddenly unrelated layout properties animate sluggishly in lockstep.

Replace blanket transitions with exact composited targets:

\`\`\`css
.button {
  transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1),
              background-color 140ms ease;
}
.button:active {
  transform: scale(0.97);
}
\`\`\`

Your UI instantly feels lighter, crisper, and physically grounded — especially under heavy page loads.`,
    status: "queued",
    ingestStatus: "ready",
    collectionIds: ["col_craft"],
    tags: ["ui-craft", "performance"],
    savedFrom: "macos",
    createdAt: dayAgo(2),
    updatedAt: dayAgo(2),
  },
  {
    id: "item_x_sidekiq",
    sourceType: "x",
    canonicalUrl: "https://x.com/davidk_infra/status/1891009382711",
    originalUrl: "https://x.com/davidk_infra/status/1891009382711",
    domain: "x.com",
    title: "Lessons from moving 40M media jobs from Sidekiq to Go + RabbitMQ",
    authorName: "David Kim",
    authorHandle: "@davidk_infra",
    previewExcerpt:
      "Six operational truths we learned after shrinking our ingestion fleet from 28 memory-heavy Ruby pods to 4 tiny Go containers consuming RabbitMQ.",
    // Text-only X thread -> deterministic typographic cover!
    readTimeSeconds: 360, // 6 min (Break)
    threadPosts: [
      {
        id: "tw_d1",
        index: 1,
        timestamp: "4:02 PM",
        text: "We just finished migrating 40M monthly link enrichment jobs from Sidekiq to Go workers + RabbitMQ. Memory dropped 84%. Here are 6 lessons worth keeping:",
      },
      {
        id: "tw_d2",
        index: 2,
        timestamp: "4:02 PM",
        text: "1/ Split queues by bottleneck. I/O-bound metadata scraping, CPU-bound WebP resizing, and Meilisearch batch indexing should never starve each other.",
      },
      {
        id: "tw_d3",
        index: 3,
        timestamp: "4:03 PM",
        text: "2/ Always publish to a Dead Letter Queue with original failure reason headers so replaying after an upstream outage is one single API call.",
      },
      {
        id: "tw_d4",
        index: 4,
        timestamp: "4:03 PM",
        text: "3/ Instrument per-platform success rates in Prometheus. When X changes an oEmbed endpoint, you want an alert in 2 minutes — not a bug report next Tuesday.",
      },
      {
        id: "tw_d5",
        index: 5,
        timestamp: "4:04 PM",
        text: "4/ Graceful partial enrichment beats all-or-nothing retries. If a YouTube video disables transcripts, mark status `partial` and keep the title + thumbnail live.",
      },
      {
        id: "tw_d6",
        index: 6,
        timestamp: "4:04 PM",
        text: "5/ Keep worker images distroless & pure-Go where possible. Cross-compiling for Mac dev and Linux prod with zero CGO surprises saves days.",
      },
    ],
    status: "inbox",
    ingestStatus: "ready",
    collectionIds: ["col_pipelines"],
    tags: ["go", "queues"],
    savedFrom: "android",
    createdAt: dayAgo(3),
    updatedAt: dayAgo(3),
  },
  {
    id: "item_li_rn",
    sourceType: "linkedin",
    canonicalUrl: "https://www.linkedin.com/posts/elenarostova_react-native-hermes",
    originalUrl: "https://www.linkedin.com/posts/elenarostova_react-native-hermes",
    domain: "linkedin.com",
    title: "How We Cut Mobile Cold Start Time by 61% on React Native + Hermes",
    authorName: "Elena Rostova",
    authorRole: "Staff Mobile Engineer",
    previewExcerpt:
      "Bytecode precompilation, deferred non-critical tab mounts, and synchronous disk cache hydration brought cold start from 1,840ms down to 718ms.",
    coverUrl: "/covers/li-rn-startup.svg",
    readTimeSeconds: 240, // 4 min
    readerMarkdown: `We shaved **1.12 seconds** off cold start in our Expo app without rewriting a single screen in native Swift or Kotlin:

- Enabled Hermes static bytecode and trimmed unused icon barrel imports.
- Hydrated the last 20 Media Cards from local storage before firing network delta sync.
- Deferred Search index warming until after the first painted frame (\`InteractionManager\`).

Users immediately feel whether an app respects their morning thumb-tap.`,
    status: "snoozed",
    snoozedUntil: tomorrowMorning,
    ingestStatus: "ready",
    collectionIds: ["col_craft"],
    tags: ["performance", "sync"],
    savedFrom: "ios",
    createdAt: dayAgo(4),
    updatedAt: dayAgo(1),
  },
  {
    id: "item_yt_keda",
    sourceType: "youtube",
    canonicalUrl: "https://www.youtube.com/watch?v=keda-rmq-go-autoscaling",
    originalUrl: "https://www.youtube.com/watch?v=keda-rmq-go-autoscaling",
    domain: "youtube.com",
    title: "KEDA Autoscaling RabbitMQ Workers in Production",
    authorName: "Maya Patel",
    authorHandle: "@kubecon",
    authorRole: "KubeCon Lightning Talk",
    previewExcerpt:
      "A crisp 9-minute walkthrough of configuring KEDA ScaledObjects against RabbitMQ queue lag to burst Go media workers from 1 to 20 replicas smoothly.",
    coverUrl: "/covers/yt-keda-rmq.svg",
    youtubeVideoId: "aqz-KE-bpKQ",
    durationSeconds: 554, // 09:14
    chapters: [
      { title: "Why CPU HPA fails on queues", startSec: 0 },
      { title: "ScaledObject YAML walkthrough", startSec: 180 },
      { title: "200-URL burst demo", startSec: 360 },
    ],
    transcript: [
      { startSec: 0, endSec: 60, text: "Scaling queue workers on CPU utilization reacts way too late during I/O-heavy bursts. Scale directly on RabbitMQ ready message count instead." },
      { startSec: 180, endSec: 260, text: "With KEDA, a single ScaledObject polls ingest.metadata and ingest.cover every five seconds and scales smoothly from 1 to 20 replicas." },
      { startSec: 360, endSec: 440, text: "Watch our burst load test: 200 links hit the NestJS API in under 300ms, RabbitMQ spikes cleanly, and all 20 Go workers drain the queue in seconds." },
    ],
    status: "archived",
    ingestStatus: "ready",
    collectionIds: ["col_pipelines"],
    tags: ["queues", "go"],
    playbackProgress: {
      itemId: "item_yt_keda",
      positionSeconds: 554,
      scrollPercent: 0,
      completed: true,
      updatedAt: dayAgo(5),
    },
    savedFrom: "web",
    createdAt: dayAgo(10),
    updatedAt: dayAgo(5),
  },
  {
    id: "item_blog_hashing",
    sourceType: "blog",
    canonicalUrl: "https://systems.archive.io/consistent-hashing-guide",
    originalUrl: "https://systems.archive.io/consistent-hashing-guide",
    domain: "systems.archive.io",
    title: "A Field Guide to Consistent Hashing & Virtual Nodes",
    authorName: "Henrik Solberg",
    authorRole: "Distributed Systems Archive",
    previewExcerpt:
      "Auto-faded to Cold Storage after 60 days untouched. Classic mental model for K/N key redistribution, shard rings, and virtual node weighting.",
    coverUrl: "/covers/blog-consistent-hash.svg",
    readTimeSeconds: 1440, // 24 min
    readerMarkdown: `## Remapping Only K/N Keys

With naive modulo hashing (\`hash(key) % N\`), adding a single cache node remaps nearly every key in the cluster. Consistent hashing maps both nodes and keys onto the same 32-bit ring so scaling changes affect only \`K / N\` keys on average.

## Why Virtual Nodes Matter

With only a handful of physical servers, random ring placement creates hot shards. Assigning 100–200 virtual nodes per server balances key distribution smoothly and handles heterogeneous machine sizes cleanly.`,
    status: "cold",
    ingestStatus: "ready",
    collectionIds: ["col_systems", "col_weekend"],
    tags: ["distributed-systems"],
    savedFrom: "web",
    createdAt: dayAgo(68),
    updatedAt: dayAgo(68),
  },
];

export const DEMO_HIGHLIGHTS: Highlight[] = [
  {
    id: "hl_1",
    itemId: "item_yt_durable",
    kind: "video_timestamp",
    quoteText:
      "At 14:32 in our architecture trace, the worker boots cold, reads the write-ahead log up to sequence two, and immediately skips metadata fetching because the result is already committed.",
    note: "Core pattern to adopt in Go media workers — avoids duplicate YouTube fetches on retry.",
    color: "amber",
    startOffsetOrSec: 872,
    endOffsetOrSec: 908,
    createdAt: minAgo(17),
    updatedAt: minAgo(17),
  },
  {
    id: "hl_2",
    itemId: "item_yt_durable",
    kind: "video_timestamp",
    quoteText:
      "Set QoS prefetch to match CPU cores for cover encoding, and let RabbitMQ buffer spikes while KEDA scales your Go deployment from 1 to 20 replicas.",
    note: "Check worker prefetch config before running the 200-URL burst test.",
    color: "emerald",
    startOffsetOrSec: 1445,
    endOffsetOrSec: 1515,
    createdAt: minAgo(12),
    updatedAt: minAgo(12),
  },
  {
    id: "hl_3",
    itemId: "item_blog_sync",
    kind: "text",
    quoteText:
      "Instead of scanning updated_at timestamps (which suffer from clock skew and concurrent tie collisions), store every mutation in an append-only sync_events table indexed by a Postgres BIGSERIAL sequence number",
    note: "Exact reason our delta cursor endpoint uses seq instead of timestamps.",
    color: "sky",
    startOffsetOrSec: 0,
    endOffsetOrSec: 198,
    createdAt: hrAgo(2),
    updatedAt: hrAgo(2),
  },
  {
    id: "hl_4",
    itemId: "item_blog_sync",
    kind: "text",
    quoteText:
      "Good sync feels invisible. You should never think about whether your phone has finished talking to your laptop before locking the screen.",
    note: "Great north star line for CueDeck README & onboarding.",
    color: "violet",
    startOffsetOrSec: 0,
    endOffsetOrSec: 132,
    createdAt: hrAgo(2),
    updatedAt: hrAgo(2),
  },
  {
    id: "hl_5",
    itemId: "item_x_craft",
    kind: "text",
    quoteText:
      "Never animate keyboard-initiated actions. Your Cmd+K palette, J/K list cursor, and escape hatches are triggered 100+ times a day. Animation there feels like lag, not delight.",
    color: "rose",
    startOffsetOrSec: 0,
    endOffsetOrSec: 170,
    createdAt: hrAgo(4),
    updatedAt: hrAgo(4),
  },
  {
    id: "hl_6",
    itemId: "item_li_search",
    kind: "text",
    quoteText:
      "Split transcripts into tight 12-second windowed documents with start_sec, end_sec, and user_id.",
    note: "Matches our Meilisearch transcripts index schema.",
    color: "emerald",
    startOffsetOrSec: 0,
    endOffsetOrSec: 94,
    createdAt: hrAgo(8),
    updatedAt: hrAgo(8),
  },
  {
    id: "hl_7",
    itemId: "item_yt_postgres",
    kind: "video_timestamp",
    quoteText:
      "Default autovacuum_vacuum_scale_factor of 0.2 waits way too long on 50-million-row tables. Override it per-table to 0.02 for churn-heavy tables.",
    note: "Apply this to playback_progress.",
    color: "sky",
    startOffsetOrSec: 1120,
    endOffsetOrSec: 1200,
    createdAt: dayAgo(1),
    updatedAt: dayAgo(1),
  },
  {
    id: "hl_8",
    itemId: "item_yt_keda",
    kind: "video_timestamp",
    quoteText:
      "Scaling queue workers on CPU utilization reacts way too late during I/O-heavy bursts. Scale directly on RabbitMQ ready message count instead.",
    color: "amber",
    startOffsetOrSec: 0,
    endOffsetOrSec: 60,
    createdAt: dayAgo(5),
    updatedAt: dayAgo(5),
  },
];
