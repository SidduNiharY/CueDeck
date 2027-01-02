import {
  pgTable,
  uuid,
  text,
  integer,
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
  | 'blog'
  | 'linkedin'
  | 'x'
  | 'other';

export type ContentSection =
  | 'videos'
  | 'blogs'
  | 'linkedin'
  | 'x'
  | 'other'
  | 'ideas';

export type IdeaStatus = 'saved' | 'planned' | 'building' | 'implemented';

export type IdeaPriority = 'low' | 'medium' | 'high';

export type IngestStatus = 'pending' | 'ready' | 'partial' | 'failed';

export type OAuthProvider = 'google' | 'github';

export interface IdeaChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const oauthAccounts = pgTable(
  'oauth_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').$type<OAuthProvider>().notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    email: text('email'),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('oauth_accounts_provider_account_uidx').on(
      table.provider,
      table.providerAccountId,
    ),
    index('oauth_accounts_user_id_idx').on(table.userId),
  ],
);

export const devices = pgTable(
  'devices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    platform: text('platform').$type<Platform>().notNull(),
    refreshTokenHash: text('refresh_token_hash'),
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
    domain: text('domain').default('').notNull(),
    title: text('title').default('').notNull(),
    authorName: text('author_name'),
    authorHandle: text('author_handle'),
    authorAvatarKey: text('author_avatar_key'),
    savedExcerpt: text('saved_excerpt'),
    coverImageKey: text('cover_image_key'),
    coverBlurhash: text('cover_blurhash'),
    durationSeconds: integer('duration_seconds'),
    readTimeSeconds: integer('read_time_seconds'),
    isIdea: boolean('is_idea').default(false).notNull(),
    ideaStatus: text('idea_status')
      .$type<IdeaStatus>()
      .default('saved')
      .notNull(),
    ideaPriority: text('idea_priority')
      .$type<IdeaPriority>()
      .default('medium')
      .notNull(),
    ideaNotes: text('idea_notes').default('').notNull(),
    ideaChecklistJson: jsonb('idea_checklist_json')
      .$type<IdeaChecklistItem[]>()
      .default([])
      .notNull(),
    repoUrl: text('repo_url'),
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
    index('media_items_user_source_idx').on(table.userId, table.sourceType),
    index('media_items_user_idea_idx').on(
      table.userId,
      table.isIdea,
      table.ideaStatus,
    ),
    index('media_items_user_created_idx').on(table.userId, table.createdAt),
    index('media_items_ingest_status_idx').on(table.ingestStatus),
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
    payload: jsonb('payload')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index('sync_events_user_seq_idx').on(table.userId, table.seq)],
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  oauthAccounts: many(oauthAccounts),
  devices: many(devices),
  mediaItems: many(mediaItems),
  collections: many(collections),
  tags: many(tags),
  syncEvents: many(syncEvents),
}));

export const oauthAccountsRelations = relations(oauthAccounts, ({ one }) => ({
  user: one(users, {
    fields: [oauthAccounts.userId],
    references: [users.id],
  }),
}));

export const mediaItemsRelations = relations(mediaItems, ({ one, many }) => ({
  user: one(users, {
    fields: [mediaItems.userId],
    references: [users.id],
  }),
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

export type UserRow = typeof users.$inferSelect;
export type OAuthAccountRow = typeof oauthAccounts.$inferSelect;
export type DeviceRow = typeof devices.$inferSelect;
export type MediaItemRow = typeof mediaItems.$inferSelect;
export type CollectionRow = typeof collections.$inferSelect;
export type TagRow = typeof tags.$inferSelect;
export type SyncEventRow = typeof syncEvents.$inferSelect;
