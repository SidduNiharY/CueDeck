import {
  pgTable,
  uuid,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
  bigserial,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export type Platform =
  | 'ios'
  | 'android'
  | 'macos'
  | 'windows'
  | 'web'
  | 'extension';

export type SourceType =
  | 'youtube'
  | 'youtube_short'
  | 'linkedin'
  | 'x'
  | 'blog';

export type ItemStatus = 'inbox' | 'queued' | 'archived' | 'snoozed' | 'cold';

export type IngestStatus = 'pending' | 'ready' | 'partial' | 'failed';

export type HighlightKind = 'text' | 'video_timestamp';

export type HighlightColor = 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';

export interface VideoChapter {
  title: string;
  startSec: number;
  endSec?: number;
}

export interface TranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const devices = pgTable(
  'devices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    platform: text('platform').$type<Platform>().notNull(),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('devices_user_id_idx').on(table.userId)],
);

export const mediaItems = pgTable(
  'media_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sourceType: text('source_type').$type<SourceType>().notNull(),
    canonicalUrl: text('canonical_url').notNull(),
    originalUrl: text('original_url').notNull(),
    title: text('title').default('').notNull(),
    authorName: text('author_name'),
    authorHandle: text('author_handle'),
    authorAvatarKey: text('author_avatar_key'),
    previewExcerpt: text('preview_excerpt'),
    coverImageKey: text('cover_image_key'),
    coverBlurhash: text('cover_blurhash'),
    durationSeconds: integer('duration_seconds'),
    readTimeSeconds: integer('read_time_seconds'),
    readerMarkdown: text('reader_markdown'),
    chaptersJson: jsonb('chapters_json').$type<VideoChapter[]>().default([]).notNull(),
    transcriptJson: jsonb('transcript_json').$type<TranscriptSegment[]>().default([]).notNull(),
    mediaKeysJson: jsonb('media_keys_json').$type<string[]>().default([]).notNull(),
    status: text('status').$type<ItemStatus>().default('inbox').notNull(),
    snoozedUntil: timestamp('snoozed_until', { withTimezone: true }),
    ingestStatus: text('ingest_status')
      .$type<IngestStatus>()
      .default('pending')
      .notNull(),
    ingestError: text('ingest_error'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('media_items_user_status_idx').on(table.userId, table.status),
    index('media_items_user_source_idx').on(table.userId, table.sourceType),
    index('media_items_user_created_idx').on(table.userId, table.createdAt),
    index('media_items_ingest_status_idx').on(table.ingestStatus),
  ],
);

export const playbackProgress = pgTable(
  'playback_progress',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => mediaItems.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    positionSeconds: doublePrecision('position_seconds').default(0).notNull(),
    scrollPercent: doublePrecision('scroll_percent').default(0).notNull(),
    completed: boolean('completed').default(false).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('playback_progress_user_item_uidx').on(
      table.userId,
      table.itemId,
    ),
  ],
);

export const highlights = pgTable(
  'highlights',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => mediaItems.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<HighlightKind>().notNull(),
    quoteText: text('quote_text').notNull(),
    note: text('note'),
    color: text('color').$type<HighlightColor>().default('amber').notNull(),
    startOffsetOrSec: doublePrecision('start_offset_or_sec')
      .default(0)
      .notNull(),
    endOffsetOrSec: doublePrecision('end_offset_or_sec').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('highlights_user_item_idx').on(table.userId, table.itemId),
    index('highlights_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export const collections = pgTable(
  'collections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    icon: text('icon'),
    color: text('color'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('collections_user_id_idx').on(table.userId)],
);

export const tags = pgTable(
  'tags',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex('tags_user_name_uidx').on(table.userId, table.name)],
);

export const itemCollections = pgTable(
  'item_collections',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => mediaItems.id, { onDelete: 'cascade' }),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.collectionId] })],
);

export const itemTags = pgTable(
  'item_tags',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => mediaItems.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.itemId, table.tagId] })],
);

export const syncEvents = pgTable(
  'sync_events',
  {
    seq: bigserial('seq', { mode: 'number' }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    action: text('action').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('sync_events_user_seq_idx').on(table.userId, table.seq)],
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  devices: many(devices),
  mediaItems: many(mediaItems),
  highlights: many(highlights),
  collections: many(collections),
  tags: many(tags),
  playbackProgress: many(playbackProgress),
  syncEvents: many(syncEvents),
}));

export const mediaItemsRelations = relations(mediaItems, ({ one, many }) => ({
  user: one(users, {
    fields: [mediaItems.userId],
    references: [users.id],
  }),
  highlights: many(highlights),
  playbackProgress: many(playbackProgress),
  itemCollections: many(itemCollections),
  itemTags: many(itemTags),
}));

export const collectionsRelations = relations(collections, ({ one, many }) => ({
  user: one(users, {
    fields: [collections.userId],
    references: [users.id],
  }),
  itemCollections: many(itemCollections),
}));

export const tagsRelations = relations(tags, ({ one, many }) => ({
  user: one(users, {
    fields: [tags.userId],
    references: [users.id],
  }),
  itemTags: many(itemTags),
}));

export const itemCollectionsRelations = relations(
  itemCollections,
  ({ one }) => ({
    item: one(mediaItems, {
      fields: [itemCollections.itemId],
      references: [mediaItems.id],
    }),
    collection: one(collections, {
      fields: [itemCollections.collectionId],
      references: [collections.id],
    }),
  }),
);

export const itemTagsRelations = relations(itemTags, ({ one }) => ({
  item: one(mediaItems, {
    fields: [itemTags.itemId],
    references: [mediaItems.id],
  }),
  tag: one(tags, {
    fields: [itemTags.tagId],
    references: [tags.id],
  }),
}));

export const highlightsRelations = relations(highlights, ({ one }) => ({
  item: one(mediaItems, {
    fields: [highlights.itemId],
    references: [mediaItems.id],
  }),
  user: one(users, {
    fields: [highlights.userId],
    references: [users.id],
  }),
}));

export const playbackProgressRelations = relations(
  playbackProgress,
  ({ one }) => ({
    item: one(mediaItems, {
      fields: [playbackProgress.itemId],
      references: [mediaItems.id],
    }),
    user: one(users, {
      fields: [playbackProgress.userId],
      references: [users.id],
    }),
  }),
);

export type UserRow = typeof users.$inferSelect;
export type DeviceRow = typeof devices.$inferSelect;
export type MediaItemRow = typeof mediaItems.$inferSelect;
export type PlaybackProgressRow = typeof playbackProgress.$inferSelect;
export type HighlightRow = typeof highlights.$inferSelect;
export type CollectionRow = typeof collections.$inferSelect;
export type TagRow = typeof tags.$inferSelect;
export type SyncEventRow = typeof syncEvents.$inferSelect;
