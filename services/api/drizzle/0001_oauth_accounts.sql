-- CueDeck v2.1 Additive Migration: Google & GitHub OAuth 2.0 Accounts
-- Allows OAuth-only users (nullable users.password_hash) and stores linked external provider identities.

ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;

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

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_accounts_provider_account_uidx"
  ON "oauth_accounts" ("provider", "provider_account_id");

CREATE INDEX IF NOT EXISTS "oauth_accounts_user_id_idx"
  ON "oauth_accounts" ("user_id");
