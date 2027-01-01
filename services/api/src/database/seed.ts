import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { loadConfig } from '../config/env';
import * as schema from './schema';

async function seed(): Promise<void> {
  const config = loadConfig();
  const pool = new Pool({ connectionString: config.databaseUrl });
  const db = drizzle(pool, { schema });

  try {
    const demoEmail = 'demo@cuedeck.dev';
    const existing = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, demoEmail))
      .limit(1);

    let userId: string;
    if (existing.length > 0) {
      userId = existing[0].id;
      console.log(`[db:seed] Reusing existing demo user ${demoEmail} (${userId})`);
    } else {
      const passwordHash = await bcrypt.hash('cuedeck1234', 10);
      const [created] = await db
        .insert(schema.users)
        .values({
          email: demoEmail,
          passwordHash,
          displayName: 'Alex Rivera',
          avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=AlexRivera',
        })
        .returning();
      userId = created.id;
      console.log(`[db:seed] Created demo user ${demoEmail} (${userId})`);
    }

    const [colSystems, colFrontend, colAi] = await db
      .insert(schema.collections)
      .values([
        { userId, name: 'Distributed Systems', icon: 'cpu', color: '#6366f1' },
        { userId, name: 'UI Craft & Design', icon: 'sparkles', color: '#ec4899' },
        { userId, name: 'AI Engineering', icon: 'brain', color: '#10b981' },
      ])
      .returning();

    const [tagPerf, tagArch, tagDb, tagRust, tagReact] = await db
      .insert(schema.tags)
      .values([
        { userId, name: 'performance' },
        { userId, name: 'architecture' },
        { userId, name: 'postgres' },
        { userId, name: 'rust' },
        { userId, name: 'react' },
      ])
      .onConflictDoNothing()
      .returning();

    const insertedItems = await db
      .insert(schema.mediaItems)
      .values([
        {
          userId,
          sourceType: 'youtube',
          canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          originalUrl: 'https://youtu.be/dQw4w9WgXcQ?t=42',
          title: 'Designing Event-Driven Pipelines with RabbitMQ, Go & KEDA',
          authorName: 'Systems Engineering Weekly',
          authorHandle: '@sysengweekly',
          previewExcerpt:
            'Deep dive into decoupling <150ms HTTP ingest APIs from heavy asynchronous media pipelines using RabbitMQ dead-letter queues and Kubernetes KEDA autoscaling.',
          coverImageKey: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200&q=80',
          coverBlurhash: 'L45#;oM{00xu~qofM{ay00Rj%MRj',
          durationSeconds: 1842,
          chaptersJson: [
            { title: 'Why synchronous media processing fails at scale', startSec: 0, endSec: 285 },
            { title: 'RabbitMQ topology: direct exchanges & DLQ backoff', startSec: 285, endSec: 840 },
            { title: 'Go worker concurrency & WebP cover pipelines', startSec: 840, endSec: 1380 },
            { title: 'KEDA ScaledObject & Grafana p99 telemetry', startSec: 1380, endSec: 1842 },
          ],
          transcriptJson: [
            {
              startSec: 12,
              endSec: 24,
              text: 'Every time your REST endpoint blocks on scraping an external site or resizing an image, your p99 latency spikes unpredictably.',
            },
            {
              startSec: 310,
              endSec: 328,
              text: 'With RabbitMQ direct exchanges and a dedicated dead-letter exchange, failed media jobs automatically retry with exponential backoff before landing in ingest.dlq.',
            },
            {
              startSec: 872,
              endSec: 894,
              text: 'Archiving third-party cover images as WebP with BlurHash placeholders in MinIO means your feed cards never break when LinkedIn or X CDN tokens expire.',
            },
            {
              startSec: 1410,
              endSec: 1435,
              text: 'Finally, KEDA watches the RabbitMQ queue length and scales our Go media workers from 1 to 20 replicas automatically during burst imports.',
            },
          ],
          status: 'queued',
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'youtube_short',
          canonicalUrl: 'https://www.youtube.com/shorts/9bZkp7q19f0',
          originalUrl: 'https://www.youtube.com/shorts/9bZkp7q19f0',
          title: 'PostgreSQL Partial Indexes Explained in 55 Seconds',
          authorName: 'Postgres Tips',
          authorHandle: '@pgtips',
          previewExcerpt:
            'Shrink index size by 80% when querying active inbox items by adding a WHERE status = inbox partial index.',
          coverImageKey: 'https://images.unsplash.com/photo-1544383835-bda2bc66a55d?w=800&q=80',
          coverBlurhash: 'L6Pj0^jE.AyE_3t7t7R**0o#DgR4',
          durationSeconds: 55,
          transcriptJson: [
            {
              startSec: 0,
              endSec: 18,
              text: 'Stop indexing archived rows nobody queries. A PostgreSQL partial index keeps hot queue lookups lightning fast.',
            },
            {
              startSec: 19,
              endSec: 52,
              text: 'Add WHERE status IN (inbox, queued) to cut index memory footprint and speed up vacuum cycles.',
            },
          ],
          status: 'inbox',
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'blog',
          canonicalUrl: 'https://engineering.example.dev/local-first-delta-sync',
          originalUrl: 'https://engineering.example.dev/local-first-delta-sync?utm_source=hn',
          title: 'Building Sub-50ms Cross-Device Delta Sync with Postgres Cursors & Redis Pub/Sub',
          authorName: 'Maya Lin',
          authorHandle: '@mayalin_dev',
          previewExcerpt:
            'How monotonic bigserial sync cursors paired with Redis Pub/Sub WebSocket fanout give mobile and desktop apps instant resume continuity without CRDT complexity.',
          coverImageKey: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&q=80',
          coverBlurhash: 'L34-}T~q00M{00Rj?bIU00t7-;ay',
          readTimeSeconds: 480,
          readerMarkdown: `# Building Sub-50ms Cross-Device Delta Sync

Modern users expect to pause a technical talk at \`14:32\` on macOS and pick it up seamlessly on iOS ten seconds later.

## 1. Monotonic Sync Cursors

Instead of comparing timestamps across devices with clock skew, every state mutation appends a lightweight row to \`sync_events\` with a PostgreSQL \`BIGSERIAL\` sequence number.

\`\`\`sql
SELECT * FROM sync_events
WHERE user_id = $1 AND seq > $2
ORDER BY seq ASC
LIMIT 100;
\`\`\`

## 2. Live Push with Redis Pub/Sub

Whenever the API writes a highlight or updates playback progress, it publishes an event to \`cuedeck:events:{userId}\`. Every connected WebSocket gateway instance fans out the frame immediately to the user's other devices.

> **Key Takeaway:** Combine durable PostgreSQL cursors for offline catch-up with Redis Pub/Sub for instant live updates.`,
          status: 'queued',
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'linkedin',
          canonicalUrl: 'https://www.linkedin.com/posts/staffeng-carousel-observability',
          originalUrl: 'https://www.linkedin.com/posts/staffeng-carousel-observability',
          title: 'The 5 Golden Signals for Async Ingestion Pipelines (Carousel)',
          authorName: 'Devon Brooks',
          authorHandle: 'devon-brooks-staff',
          previewExcerpt:
            'Captured via CueDeck Browser Extension: 1. Queue depth & consumer lag, 2. DLQ rate, 3. Per-source extraction success, 4. Cover WebP p95 latency, 5. Search index freshness.',
          coverImageKey: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&q=80',
          coverBlurhash: 'L25#;oM{00xu~qofM{ay00Rj%MRj',
          readTimeSeconds: 180,
          readerMarkdown: `## The 5 Golden Signals for Async Ingestion Pipelines

Most teams only alert when HTTP 500s spike. In an async worker architecture, silent failures hide inside retries and dead-letter queues.

1. **Queue Depth & Consumer Lag** — alert before workers fall behind burst saves.
2. **Dead-Letter Queue (DLQ) Depth** — any message in \`ingest.dlq\` should trigger an alert with 1-click replay.
3. **Per-Platform Success Rate** — track YouTube, LinkedIn, X, and Blog extraction separately.
4. **Media Processing Latency (p95/p99)** — catch runaway image resizes early.
5. **Search Index Freshness** — time from save to searchable transcript.`,
          mediaKeysJson: [
            'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&q=80',
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&q=80',
          ],
          status: 'inbox',
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'x',
          canonicalUrl: 'https://x.com/ui_craft/status/1884201948102',
          originalUrl: 'https://twitter.com/ui_craft/status/1884201948102',
          title: 'Thread: Why BlurHash + Permanent WebP Covers Transform Media Feeds',
          authorName: 'Kira Sato',
          authorHandle: '@ui_craft',
          previewExcerpt:
            '1/ Nothing ruins a knowledge app faster than broken thumbnail images 48 hours after saving a link. Here is our 4-step cover architecture...',
          coverImageKey: null,
          coverBlurhash: 'L02rs+~q00?b00M{00Rj00t700ay',
          readTimeSeconds: 140,
          readerMarkdown: `**1/** Nothing ruins a knowledge app faster than broken thumbnail images 48 hours after saving a link.

**2/** Social CDNs sign image URLs with short TTLs. Downloading covers asynchronously in Go, resizing to max 1200px WebP, and storing in S3/MinIO eliminates broken cards forever.

**3/** Computing a 28-byte BlurHash string at ingest lets Next.js and React Native paint an instant ambient gradient before the WebP bytes arrive.

**4/** For text-only threads, generate a crisp deterministic typographic cover card so every card in the masonry grid feels intentional.`,
          status: 'inbox',
          ingestStatus: 'ready',
        },
      ])
      .returning();

    const [ytItem, shortItem, blogItem, linkedinItem, xItem] = insertedItems;

    // Link collections & tags
    if (colSystems && colFrontend && colAi) {
      await db
        .insert(schema.itemCollections)
        .values([
          { itemId: ytItem.id, collectionId: colSystems.id },
          { itemId: blogItem.id, collectionId: colSystems.id },
          { itemId: linkedinItem.id, collectionId: colSystems.id },
          { itemId: xItem.id, collectionId: colFrontend.id },
          { itemId: shortItem.id, collectionId: colSystems.id },
        ])
        .onConflictDoNothing();
    }

    if (tagArch && tagDb && tagPerf) {
      await db
        .insert(schema.itemTags)
        .values([
          { itemId: ytItem.id, tagId: tagArch.id },
          { itemId: shortItem.id, tagId: tagDb.id },
          { itemId: blogItem.id, tagId: tagPerf.id },
          { itemId: blogItem.id, tagId: tagDb.id },
          { itemId: xItem.id, tagId: tagPerf.id },
        ])
        .onConflictDoNothing();
    }

    // Seed playback progress
    await db
      .insert(schema.playbackProgress)
      .values([
        {
          itemId: ytItem.id,
          userId,
          positionSeconds: 872,
          scrollPercent: 0,
          completed: false,
        },
        {
          itemId: blogItem.id,
          userId,
          positionSeconds: 0,
          scrollPercent: 62.5,
          completed: false,
        },
      ])
      .onConflictDoNothing();

    // Seed universal highlights (text + video_timestamp)
    await db.insert(schema.highlights).values([
      {
        itemId: ytItem.id,
        userId,
        kind: 'video_timestamp',
        quoteText:
          'Archiving third-party cover images as WebP with BlurHash placeholders in MinIO means your feed cards never break when LinkedIn or X CDN tokens expire.',
        note: 'Core architectural differentiator for CueDeck cover reliability.',
        color: 'sky',
        startOffsetOrSec: 872,
        endOffsetOrSec: 894,
      },
      {
        itemId: ytItem.id,
        userId,
        kind: 'video_timestamp',
        quoteText:
          'KEDA watches the RabbitMQ queue length and scales our Go media workers from 1 to 20 replicas automatically during burst imports.',
        note: 'Great talking point for the Grafana + KEDA demo.',
        color: 'violet',
        startOffsetOrSec: 1410,
        endOffsetOrSec: 1435,
      },
      {
        itemId: blogItem.id,
        userId,
        kind: 'text',
        quoteText:
          'Combine durable PostgreSQL cursors for offline catch-up with Redis Pub/Sub for instant live updates.',
        note: 'Matches our SyncModule delta cursor + WebSocket design.',
        color: 'amber',
        startOffsetOrSec: 612,
        endOffsetOrSec: 718,
      },
      {
        itemId: xItem.id,
        userId,
        kind: 'text',
        quoteText:
          'Computing a 28-byte BlurHash string at ingest lets Next.js and React Native paint an instant ambient gradient before the WebP bytes arrive.',
        note: 'Use this for smooth card loading on both web and mobile.',
        color: 'emerald',
        startOffsetOrSec: 210,
        endOffsetOrSec: 342,
      },
    ]);

    console.log(
      `[db:seed] Seeded ${insertedItems.length} media items, highlights, playback progress, collections, and tags!`,
    );
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('[db:seed] Failed:', err);
  process.exit(1);
});
