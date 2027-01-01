-- CueDeck Initial Schema Migration (PostgreSQL 16)
-- Matches Drizzle ORM schema (services/api/src/database/schema.ts) and Go Worker pgx queries

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" text NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "display_name" text NOT NULL,
  "avatar_url" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "devices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "platform" text NOT NULL CHECK ("platform" IN ('ios', 'android', 'macos', 'windows', 'web', 'extension')),
  "refresh_token_hash" text NOT NULL,
  "last_seen_at" timestamptz DEFAULT now() NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "devices_user_id_idx" ON "devices" ("user_id");

CREATE TABLE IF NOT EXISTS "media_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "source_type" text NOT NULL CHECK ("source_type" IN ('youtube', 'youtube_short', 'linkedin', 'x', 'blog')),
  "canonical_url" text NOT NULL,
  "original_url" text NOT NULL,
  "title" text DEFAULT '' NOT NULL,
  "author_name" text,
  "author_handle" text,
  "author_avatar_key" text,
  "preview_excerpt" text,
  "cover_image_key" text,
  "cover_blurhash" text,
  "duration_seconds" integer,
  "read_time_seconds" integer,
  "reader_markdown" text,
  "chapters_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "transcript_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "media_keys_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text DEFAULT 'inbox' NOT NULL CHECK ("status" IN ('inbox', 'queued', 'archived', 'snoozed', 'cold')),
  "snoozed_until" timestamptz,
  "ingest_status" text DEFAULT 'pending' NOT NULL CHECK ("ingest_status" IN ('pending', 'ready', 'partial', 'failed')),
  "ingest_error" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "media_items_user_status_idx" ON "media_items" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "media_items_user_source_idx" ON "media_items" ("user_id", "source_type");
CREATE INDEX IF NOT EXISTS "media_items_user_created_idx" ON "media_items" ("user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "media_items_ingest_status_idx" ON "media_items" ("ingest_status");

CREATE TABLE IF NOT EXISTS "playback_progress" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "item_id" uuid NOT NULL REFERENCES "media_items"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "position_seconds" double precision DEFAULT 0 NOT NULL,
  "scroll_percent" double precision DEFAULT 0 NOT NULL,
  "completed" boolean DEFAULT false NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "playback_progress_user_item_uidx" ON "playback_progress" ("user_id", "item_id");

CREATE TABLE IF NOT EXISTS "highlights" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "item_id" uuid NOT NULL REFERENCES "media_items"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "kind" text NOT NULL CHECK ("kind" IN ('text', 'video_timestamp')),
  "quote_text" text NOT NULL,
  "note" text,
  "color" text DEFAULT 'amber' NOT NULL CHECK ("color" IN ('amber', 'emerald', 'sky', 'rose', 'violet')),
  "start_offset_or_sec" double precision DEFAULT 0 NOT NULL,
  "end_offset_or_sec" double precision DEFAULT 0 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "highlights_user_item_idx" ON "highlights" ("user_id", "item_id");
CREATE INDEX IF NOT EXISTS "highlights_user_created_idx" ON "highlights" ("user_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "collections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "icon" text,
  "color" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "collections_user_id_idx" ON "collections" ("user_id");

CREATE TABLE IF NOT EXISTS "tags" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "tags_user_name_uidx" ON "tags" ("user_id", "name");

CREATE TABLE IF NOT EXISTS "item_collections" (
  "item_id" uuid NOT NULL REFERENCES "media_items"("id") ON DELETE CASCADE,
  "collection_id" uuid NOT NULL REFERENCES "collections"("id") ON DELETE CASCADE,
  PRIMARY KEY ("item_id", "collection_id")
);

CREATE TABLE IF NOT EXISTS "item_tags" (
  "item_id" uuid NOT NULL REFERENCES "media_items"("id") ON DELETE CASCADE,
  "tag_id" uuid NOT NULL REFERENCES "tags"("id") ON DELETE CASCADE,
  PRIMARY KEY ("item_id", "tag_id")
);

CREATE TABLE IF NOT EXISTS "sync_events" (
  "seq" bigserial PRIMARY KEY NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "entity_type" text NOT NULL,
  "entity_id" uuid NOT NULL,
  "action" text NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "sync_events_user_seq_idx" ON "sync_events" ("user_id", "seq");
