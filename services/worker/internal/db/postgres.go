package db

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/cuedeck/worker/internal/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Store defines the persistence operations required by the CueDeck v2 worker pipeline.
type Store interface {
	Ping(ctx context.Context) error
	GetMediaItem(ctx context.Context, itemID string) (*model.MediaItem, error)
	UpdateMetadata(ctx context.Context, itemID string, upd model.MetadataUpdate) error
	UpdateCover(ctx context.Context, itemID string, upd model.CoverUpdate) error
	MarkFailed(ctx context.Context, itemID string, errMsg string) error
	InsertSyncEvent(ctx context.Context, userID, entityType, entityID, action string, payload map[string]any) error
	Close()
}

// PostgresStore implements Store using pgxpool.
type PostgresStore struct {
	pool *pgxpool.Pool
}

// NewPostgresStore connects to PostgreSQL 16 and verifies connectivity.
func NewPostgresStore(ctx context.Context, databaseURL string) (*PostgresStore, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}
	cfg.MaxConns = 12
	cfg.MinConns = 2
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.MaxConnIdleTime = 5 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("connect postgres: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	return &PostgresStore{pool: pool}, nil
}

// Ping checks PostgreSQL health.
func (s *PostgresStore) Ping(ctx context.Context) error {
	return s.pool.Ping(ctx)
}

// Close releases pooled connections.
func (s *PostgresStore) Close() {
	s.pool.Close()
}

// GetMediaItem fetches a single v2 media_items row by ID along with its tag names.
func (s *PostgresStore) GetMediaItem(ctx context.Context, itemID string) (*model.MediaItem, error) {
	const q = `
		SELECT
			id::text,
			user_id::text,
			source_type,
			COALESCE(canonical_url, ''),
			COALESCE(original_url, ''),
			COALESCE(domain, ''),
			COALESCE(title, ''),
			COALESCE(author_name, ''),
			COALESCE(author_handle, ''),
			COALESCE(author_avatar_key, ''),
			COALESCE(saved_excerpt, ''),
			COALESCE(cover_image_key, ''),
			COALESCE(cover_blurhash, ''),
			duration_seconds,
			read_time_seconds,
			COALESCE(is_idea, false),
			COALESCE(idea_status, 'saved'),
			COALESCE(idea_priority, 'medium'),
			COALESCE(idea_notes, ''),
			COALESCE(idea_checklist_json, '[]'::jsonb),
			COALESCE(repo_url, ''),
			COALESCE(ingest_status, 'pending'),
			COALESCE(ingest_error, ''),
			created_at,
			updated_at
		FROM media_items
		WHERE id = $1
	`

	var (
		it           model.MediaItem
		sourceStr    string
		ideaStatus   string
		ideaPriority string
		ingestStr    string
		checklistRaw []byte
	)
	err := s.pool.QueryRow(ctx, q, itemID).Scan(
		&it.ID,
		&it.UserID,
		&sourceStr,
		&it.CanonicalURL,
		&it.OriginalURL,
		&it.Domain,
		&it.Title,
		&it.AuthorName,
		&it.AuthorHandle,
		&it.AuthorAvatarKey,
		&it.SavedExcerpt,
		&it.CoverImageKey,
		&it.CoverBlurhash,
		&it.DurationSeconds,
		&it.ReadTimeSeconds,
		&it.IsIdea,
		&ideaStatus,
		&ideaPriority,
		&it.IdeaNotes,
		&checklistRaw,
		&it.RepoURL,
		&ingestStr,
		&it.IngestError,
		&it.CreatedAt,
		&it.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("media_item %s not found: %w", itemID, err)
		}
		return nil, fmt.Errorf("select media_item %s: %w", itemID, err)
	}

	it.SourceType = model.SourceType(sourceStr)
	it.IdeaStatus = model.IdeaStatus(ideaStatus)
	it.IdeaPriority = model.IdeaPriority(ideaPriority)
	it.IngestStatus = model.IngestStatus(ingestStr)
	_ = json.Unmarshal(checklistRaw, &it.IdeaChecklist)

	tagRows, tagErr := s.pool.Query(ctx, `
		SELECT t.name
		FROM tags t
		INNER JOIN item_tags it ON it.tag_id = t.id
		WHERE it.item_id = $1
		ORDER BY t.name ASC
	`, itemID)
	if tagErr == nil {
		defer tagRows.Close()
		for tagRows.Next() {
			var name string
			if err := tagRows.Scan(&name); err == nil && name != "" {
				it.Tags = append(it.Tags, name)
			}
		}
	}
	return &it, nil
}

// UpdateMetadata writes enriched lightweight preview metadata and saved excerpt backup.
func (s *PostgresStore) UpdateMetadata(ctx context.Context, itemID string, upd model.MetadataUpdate) error {
	const q = `
		UPDATE media_items
		SET
			source_type       = COALESCE(NULLIF($2, ''), source_type),
			canonical_url     = COALESCE(NULLIF($3, ''), canonical_url),
			domain            = COALESCE(NULLIF($4, ''), domain),
			title             = COALESCE(NULLIF($5, ''), title),
			author_name       = COALESCE(NULLIF($6, ''), author_name),
			author_handle     = COALESCE(NULLIF($7, ''), author_handle),
			saved_excerpt     = COALESCE(NULLIF($8, ''), saved_excerpt),
			duration_seconds  = COALESCE($9, duration_seconds),
			read_time_seconds = COALESCE($10, read_time_seconds),
			ingest_status     = $11,
			ingest_error      = NULLIF($12, ''),
			updated_at        = NOW()
		WHERE id = $1
	`
	_, err := s.pool.Exec(ctx, q,
		itemID,
		string(upd.SourceType),
		upd.CanonicalURL,
		upd.Domain,
		upd.Title,
		upd.AuthorName,
		upd.AuthorHandle,
		upd.SavedExcerpt,
		upd.DurationSeconds,
		upd.ReadTimeSeconds,
		string(upd.IngestStatus),
		upd.IngestError,
	)
	if err != nil {
		return fmt.Errorf("update metadata for %s: %w", itemID, err)
	}
	return nil
}

// UpdateCover stores optimized permanent cover key, blurhash, and optional avatar key.
func (s *PostgresStore) UpdateCover(ctx context.Context, itemID string, upd model.CoverUpdate) error {
	const q = `
		UPDATE media_items
		SET
			cover_image_key   = COALESCE(NULLIF($2, ''), cover_image_key),
			cover_blurhash    = COALESCE(NULLIF($3, ''), cover_blurhash),
			author_avatar_key = COALESCE(NULLIF($4, ''), author_avatar_key),
			updated_at        = NOW()
		WHERE id = $1
	`
	_, err := s.pool.Exec(ctx, q,
		itemID,
		upd.CoverImageKey,
		upd.CoverBlurhash,
		upd.AuthorAvatarKey,
	)
	if err != nil {
		return fmt.Errorf("update cover for %s: %w", itemID, err)
	}
	return nil
}

// MarkFailed marks a media item as permanently failed after retries are exhausted.
func (s *PostgresStore) MarkFailed(ctx context.Context, itemID string, errMsg string) error {
	const q = `
		UPDATE media_items
		SET
			ingest_status = 'failed',
			ingest_error  = $2,
			updated_at    = NOW()
		WHERE id = $1
	`
	_, err := s.pool.Exec(ctx, q, itemID, truncateError(errMsg, 1000))
	if err != nil {
		return fmt.Errorf("mark failed for %s: %w", itemID, err)
	}
	return nil
}

// InsertSyncEvent appends a delta-sync record so offline/polling clients catch worker enrichment.
func (s *PostgresStore) InsertSyncEvent(ctx context.Context, userID, entityType, entityID, action string, payload map[string]any) error {
	if payload == nil {
		payload = map[string]any{}
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal sync_event payload: %w", err)
	}
	const q = `
		INSERT INTO sync_events (user_id, entity_type, entity_id, action, payload, created_at)
		VALUES ($1, $2, $3, $4, $5::jsonb, NOW())
	`
	_, err = s.pool.Exec(ctx, q, userID, entityType, entityID, action, string(raw))
	if err != nil {
		return fmt.Errorf("insert sync_event: %w", err)
	}
	return nil
}

func truncateError(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max])
}
