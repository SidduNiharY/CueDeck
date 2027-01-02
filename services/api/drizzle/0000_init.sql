-- CueDeck v2 Initial Schema Migration (PostgreSQL 16)
-- Matches Drizzle ORM schema (services/api/src/database/schema.ts) and Go Worker pgx queries

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" text NOT NULL UNIQUE,
  "password_hash" text,
  "display_name" text NOT NULL,
  "avatar_url" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "oauth_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider" text NOT NULL CHECK ("provider" IN ('google', 'github')),
  "provider_account_id" text NOT NULL,
  "email" text,
  "avatar_url" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_accounts_provider_account_uidx" ON "oauth_accounts" ("provider", "provider_account_id");
CREATE INDEX IF NOT EXISTS "oauth_accounts_user_id_idx" ON "oauth_accounts" ("user_id");

CREATE TABLE IF NOT EXISTS "devices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "platform" text NOT NULL CHECK ("platform" IN ('ios', 'android', 'macos', 'windows', 'web', 'extension')),
  "refresh_token_hash" text,
  "last_seen_at" timestamptz DEFAULT now() NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "devices_user_id_idx" ON "devices" ("user_id");

CREATE TABLE IF NOT EXISTS "media_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "source_type" text NOT NULL CHECK ("source_type" IN ('youtube', 'youtube_short', 'blog', 'linkedin', 'x', 'other')),
  "canonical_url" text NOT NULL,
  "original_url" text NOT NULL,
  "domain" text DEFAULT '' NOT NULL,
  "title" text DEFAULT '' NOT NULL,
  "author_name" text,
  "author_handle" text,
  "author_avatar_key" text,
  "saved_excerpt" text,
  "cover_image_key" text,
  "cover_blurhash" text,
  "duration_seconds" integer,
  "read_time_seconds" integer,
  "is_idea" boolean DEFAULT false NOT NULL,
  "idea_status" text DEFAULT 'saved' NOT NULL CHECK ("idea_status" IN ('saved', 'planned', 'building', 'implemented')),
  "idea_priority" text DEFAULT 'medium' NOT NULL CHECK ("idea_priority" IN ('low', 'medium', 'high')),
  "idea_notes" text DEFAULT '' NOT NULL,
  "idea_checklist_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "repo_url" text,
  "ingest_status" text DEFAULT 'pending' NOT NULL CHECK ("ingest_status" IN ('pending', 'ready', 'partial', 'failed')),
  "ingest_error" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "media_items_user_source_idx" ON "media_items" ("user_id", "source_type");
CREATE INDEX IF NOT EXISTS "media_items_user_idea_idx" ON "media_items" ("user_id", "is_idea", "idea_status");
CREATE INDEX IF NOT EXISTS "media_items_user_created_idx" ON "media_items" ("user_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "media_items_ingest_status_idx" ON "media_items" ("ingest_status");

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
