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

    const [colPortfolio, colBackend, colUiCraft, colStartup] = await db
      .insert(schema.collections)
      .values([
        { userId, name: 'Portfolio Projects', icon: 'folder', color: '#C2410C' },
        { userId, name: 'Backend Tricks', icon: 'cpu', color: '#6366F1' },
        { userId, name: 'UI Craft', icon: 'sparkles', color: '#EC4899' },
        { userId, name: 'Startup Ideas', icon: 'rocket', color: '#059669' },
      ])
      .returning();

    const [tagKeda, tagPostgres, tagPerf, tagDesign, tagAi] = await db
      .insert(schema.tags)
      .values([
        { userId, name: 'keda' },
        { userId, name: 'postgres' },
        { userId, name: 'performance' },
        { userId, name: 'design-systems' },
        { userId, name: 'ai-agents' },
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
          domain: 'youtube.com',
          title: 'Designing Event-Driven Pipelines with RabbitMQ, Go & KEDA',
          authorName: 'Systems Engineering Weekly',
          authorHandle: '@sysengweekly',
          savedExcerpt:
            'Decouple <150ms HTTP ingest APIs from heavy async cover pipelines using RabbitMQ direct exchanges, exponential retry DLQs, and KEDA autoscaling.',
          coverImageKey:
            'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200&q=80',
          coverBlurhash: 'L45#;oM{00xu~qofM{ay00Rj%MRj',
          durationSeconds: 1842,
          isIdea: true,
          ideaStatus: 'building',
          ideaPriority: 'high',
          ideaNotes:
            'Adopt this exact 3-queue RabbitMQ topology (`ingest.metadata`, `ingest.cover`, `ingest.search`) with KEDA ScaledObject scaling workers 1->20 on queue depth.',
          ideaChecklistJson: [
            { id: 'c1', text: 'Configure cuedeck.dlx dead-letter exchange + 3x backoff', done: true },
            { id: 'c2', text: 'Add Grafana panel for RabbitMQ ready queue lag', done: true },
            { id: 'c3', text: 'Run 200-URL burst test and capture KEDA scale-up screenshot', done: false },
          ],
          repoUrl: 'https://github.com/SidduNiharY/CueDeck',
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'youtube_short',
          canonicalUrl: 'https://www.youtube.com/shorts/9bZkp7q19f0',
          originalUrl: 'https://www.youtube.com/shorts/9bZkp7q19f0',
          domain: 'youtube.com',
          title: 'PostgreSQL Partial Indexes Explained in 55 Seconds',
          authorName: 'Postgres Tips',
          authorHandle: '@pgtips',
          savedExcerpt:
            'Shrink index size by 80% when querying promoted ideas by indexing WHERE is_idea = true.',
          coverImageKey:
            'https://images.unsplash.com/photo-1544383835-bda2bc66a55d?w=800&q=80',
          coverBlurhash: 'L6Pj0^jE.AyE_3t7t7R**0o#DgR4',
          durationSeconds: 55,
          isIdea: false,
          ideaStatus: 'saved',
          ideaPriority: 'low',
          ideaNotes: '',
          ideaChecklistJson: [],
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'blog',
          canonicalUrl: 'https://engineering.example.dev/local-first-delta-sync',
          originalUrl:
            'https://engineering.example.dev/local-first-delta-sync?utm_source=hn',
          domain: 'engineering.example.dev',
          title:
            'Building Sub-50ms Cross-Device Delta Sync with Postgres Cursors & Redis Pub/Sub',
          authorName: 'Maya Lin',
          authorHandle: '@mayalin_dev',
          savedExcerpt:
            'Combine monotonic BIGSERIAL sync_events cursors for offline catch-up with Redis Pub/Sub WebSocket fanout for instant live updates across devices.',
          coverImageKey:
            'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&q=80',
          coverBlurhash: 'L34-}T~q00M{00Rj?bIU00t7-;ay',
          readTimeSeconds: 480,
          isIdea: true,
          ideaStatus: 'implemented',
          ideaPriority: 'high',
          ideaNotes:
            'Implemented in CueDeck SyncModule: `GET /api/v1/sync/delta?cursor=...` + `/ws` native WebSocket fanout from `cuedeck:events:{userId}`.',
          ideaChecklistJson: [
            { id: 'c4', text: 'Create sync_events table with BIGSERIAL seq cursor', done: true },
            { id: 'c5', text: 'Wire Redis PSUBSCRIBE cuedeck:events:* to WsAdapter', done: true },
          ],
          repoUrl: 'https://github.com/SidduNiharY/CueDeck/tree/main/services/api/src/sync',
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'linkedin',
          canonicalUrl:
            'https://www.linkedin.com/posts/staffeng-golden-signals-pipelines',
          originalUrl:
            'https://www.linkedin.com/posts/staffeng-golden-signals-pipelines',
          domain: 'linkedin.com',
          title: 'The 5 Golden Signals for Async Media Ingestion Pipelines',
          authorName: 'Devon Brooks',
          authorHandle: 'devon-brooks-staff',
          savedExcerpt:
            '1. Queue depth & lag, 2. DLQ depth (>0 alert + 1-click replay), 3. Per-source extraction success rate, 4. Cover p95/p99 latency, 5. Search index freshness.',
          coverImageKey:
            'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&q=80',
          coverBlurhash: 'L25#;oM{00xu~qofM{ay00Rj%MRj',
          readTimeSeconds: 180,
          isIdea: true,
          ideaStatus: 'planned',
          ideaPriority: 'medium',
          ideaNotes:
            'Use these 5 golden signals as the top row of our Grafana pipeline dashboard and Prometheus alerting rules.',
          ideaChecklistJson: [
            { id: 'c6', text: 'Add DLQ > 0 critical alert', done: true },
            { id: 'c7', text: 'Add per-source_type breakdown panel', done: false },
          ],
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'x',
          canonicalUrl: 'https://x.com/ui_craft/status/1884201948102',
          originalUrl: 'https://twitter.com/ui_craft/status/1884201948102',
          domain: 'x.com',
          title: 'Why BlurHash + Permanent WebP Covers Keep Visual Decks Crisp',
          authorName: 'Kira Sato',
          authorHandle: '@ui_craft',
          savedExcerpt:
            'Social CDNs sign thumbnail URLs with short TTLs. Downloading covers asynchronously, resizing to 1200px, computing BlurHash, and storing in MinIO prevents broken cards forever.',
          coverImageKey: null,
          coverBlurhash: 'L02rs+~q00?b00M{00Rj00t700ay',
          readTimeSeconds: 140,
          isIdea: false,
          ideaStatus: 'saved',
          ideaPriority: 'medium',
          ideaNotes: '',
          ideaChecklistJson: [],
          ingestStatus: 'ready',
        },
        {
          userId,
          sourceType: 'other',
          canonicalUrl: 'https://github.com/tauri-apps/tauri',
          originalUrl: 'https://github.com/tauri-apps/tauri',
          domain: 'github.com',
          title: 'Tauri v2 — Lightweight Rust Desktop Shell with Global Hotkeys & Tray',
          authorName: 'Tauri Contributors',
          authorHandle: 'tauri-apps',
          savedExcerpt:
            'Build ~10MB macOS & Windows native desktop wrappers around static web bundles with global quick-save shortcuts and native OS notifications.',
          coverImageKey:
            'https://images.unsplash.com/photo-1618401471353-b98afee0b2eb?w=1200&q=80',
          coverBlurhash: 'L13I~q?b00Rj~qof00M{00ay00t7',
          isIdea: true,
          ideaStatus: 'planned',
          ideaPriority: 'high',
          ideaNotes:
            'Add a Menu Bar quick-capture shortcut (`Cmd+Shift+S`) that reads clipboard URL and pushes straight to CueDeck Ideas.',
          ideaChecklistJson: [
            { id: 'c8', text: 'Wire tauri-plugin-global-shortcut', done: true },
            { id: 'c9', text: 'Test macOS arm64 & Windows MSI bundle in GitHub Actions', done: false },
          ],
          repoUrl: 'https://github.com/SidduNiharY/CueDeck/tree/main/apps/desktop',
          ingestStatus: 'ready',
        },
      ])
      .returning();

    const [ytItem, shortItem, blogItem, linkedinItem, xItem, otherItem] =
      insertedItems;

    if (colPortfolio && colBackend && colUiCraft && colStartup) {
      await db
        .insert(schema.itemCollections)
        .values([
          { itemId: ytItem.id, collectionId: colBackend.id },
          { itemId: shortItem.id, collectionId: colBackend.id },
          { itemId: blogItem.id, collectionId: colBackend.id },
          { itemId: linkedinItem.id, collectionId: colStartup.id },
          { itemId: xItem.id, collectionId: colUiCraft.id },
          { itemId: otherItem.id, collectionId: colPortfolio.id },
        ])
        .onConflictDoNothing();
    }

    if (tagKeda && tagPostgres && tagPerf && tagDesign) {
      await db
        .insert(schema.itemTags)
        .values([
          { itemId: ytItem.id, tagId: tagKeda.id },
          { itemId: shortItem.id, tagId: tagPostgres.id },
          { itemId: blogItem.id, tagId: tagPostgres.id },
          { itemId: blogItem.id, tagId: tagPerf.id },
          { itemId: xItem.id, tagId: tagDesign.id },
          { itemId: otherItem.id, tagId: tagPerf.id },
        ])
        .onConflictDoNothing();
    }

    console.log(
      `[db:seed] Seeded ${insertedItems.length} v2 media items (Videos, Blogs, LinkedIn, X, Other + Ideas), collections, and tags!`,
    );
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('[db:seed] Failed:', err);
  process.exit(1);
});
