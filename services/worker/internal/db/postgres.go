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

// Store defines the persistence operations required by the worker pipeline.
type Store interface {
	Ping(ctx context.Context) error
	GetMediaItem(ctx context.Context, itemID string) (*model.MediaItem, error)
	UpdateMetadata(ctx context.Context, itemID string, upd model.MetadataUpdate) error
	UpdateCover(ctx context.Context, itemID string, upd model.CoverUpdate) error
	MarkFailed(ctx context.Context, itemID string, errMsg string) error
	GetHighlightsByItem(ctx context.Context, itemID string) ([]model.Highlight, error)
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

// GetMediaItem fetches a single media item row by ID.
func (s *PostgresStore) GetMediaItem(ctx context.Context, itemID string) (*model.MediaItem, error) {
	const q = `
		SELECT
			id::text,
			user_id::text,
			source_type,
			COALESCE(canonical_url, ''),
			COALESCE(original_url, ''),
			COALESCE(title, ''),
			COALESCE(author_name, ''),
			COALESCE(author_handle, ''),
			COALESCE(author_avatar_key, ''),
			COALESCE(preview_excerpt, ''),
			COALESCE(cover_image_key, ''),
			COALESCE(cover_blurhash, ''),
			duration_seconds,
			read_time_seconds,
			COALESCE(reader_markdown, ''),
			COALESCE(chapters_json, '[]'::jsonb),
			COALESCE(transcript_json, '[]'::jsonb),
			COALESCE(media_keys_json, '[]'::jsonb),
			COALESCE(status, 'inbox'),
			COALESCE(ingest_status, 'pending'),
			COALESCE(ingest_error, ''),
			created_at,
			updated_at
		FROM media_items
		WHERE id = $1
	`

	var (
		it          model.MediaItem
		sourceStr   string
		ingestStr   string
		chaptersRaw []byte
		transRaw    []byte
		mediaRaw    []byte
	)
	err := s.pool.QueryRow(ctx, q, itemID).Scan(
		&it.ID,
		&it.UserID,
		&sourceStr,
		&it.CanonicalURL,
		&it.OriginalURL,
		&it.Title,
		&it.AuthorName,
		&it.AuthorHandle,
		&it.AuthorAvatarKey,
		&it.PreviewExcerpt,
		&it.CoverImageKey,
		&it.CoverBlurhash,
		&it.DurationSeconds,
		&it.ReadTimeSeconds,
		&it.ReaderMarkdown,
		&chaptersRaw,
		&transRaw,
		&mediaRaw,
		&it.Status,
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
	it.IngestStatus = model.IngestStatus(ingestStr)
	_ = json.Unmarshal(chaptersRaw, &it.Chapters)
	_ = json.Unmarshal(transRaw, &it.Transcript)
	_ = json.Unmarshal(mediaRaw, &it.MediaKeys)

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

// UpdateMetadata writes enriched platform metadata, markdown, chapters, and transcript.
func (s *PostgresStore) UpdateMetadata(ctx context.Context, itemID string, upd model.MetadataUpdate) error {
	chapters := upd.Chapters
	if chapters == nil {
		chapters = []model.Chapter{}
	}
	transcript := upd.Transcript
	if transcript == nil {
		transcript = []model.TranscriptSegment{}
	}

	chaptersJSON, err := json.Marshal(chapters)
	if err != nil {
		return fmt.Errorf("marshal chapters_json: %w", err)
	}
	transcriptJSON, err := json.Marshal(transcript)
	if err != nil {
		return fmt.Errorf("marshal transcript_json: %w", err)
	}

	const q = `
		UPDATE media_items
		SET
			source_type       = COALESCE(NULLIF($2, ''), source_type),
			canonical_url     = COALESCE(NULLIF($3, ''), canonical_url),
			title             = COALESCE(NULLIF($4, ''), title),
			author_name       = COALESCE(NULLIF($5, ''), author_name),
			author_handle     = COALESCE(NULLIF($6, ''), author_handle),
			preview_excerpt   = COALESCE(NULLIF($7, ''), preview_excerpt),
			duration_seconds  = COALESCE($8, duration_seconds),
			read_time_seconds = COALESCE($9, read_time_seconds),
			reader_markdown   = COALESCE(NULLIF($10, ''), reader_markdown),
			chapters_json     = $11::jsonb,
			transcript_json   = $12::jsonb,
			ingest_status     = $13,
			ingest_error      = NULLIF($14, ''),
			updated_at        = NOW()
		WHERE id = $1
	`
	_, err = s.pool.Exec(ctx, q,
		itemID,
		string(upd.SourceType),
		upd.CanonicalURL,
		upd.Title,
		upd.AuthorName,
		upd.AuthorHandle,
		upd.PreviewExcerpt,
		upd.DurationSeconds,
		upd.ReadTimeSeconds,
		upd.ReaderMarkdown,
		string(chaptersJSON),
		string(transcriptJSON),
		string(upd.IngestStatus),
		upd.IngestError,
	)
	if err != nil {
		return fmt.Errorf("update metadata for %s: %w", itemID, err)
	}
	return nil
}

// UpdateCover stores optimized cover key, blurhash, optional avatar, and archived media keys.
func (s *PostgresStore) UpdateCover(ctx context.Context, itemID string, upd model.CoverUpdate) error {
	keys := upd.MediaKeys
	if keys == nil {
		keys = []string{}
	}
	keysJSON, err := json.Marshal(keys)
	if err != nil {
		return fmt.Errorf("marshal media_keys_json: %w", err)
	}

	const q = `
		UPDATE media_items
		SET
			cover_image_key   = COALESCE(NULLIF($2, ''), cover_image_key),
			cover_blurhash    = COALESCE(NULLIF($3, ''), cover_blurhash),
			author_avatar_key = COALESCE(NULLIF($4, ''), author_avatar_key),
			media_keys_json   = CASE WHEN jsonb_array_length($5::jsonb) > 0 THEN $5::jsonb ELSE media_keys_json END,
			updated_at        = NOW()
		WHERE id = $1
	`
	_, err = s.pool.Exec(ctx, q,
		itemID,
		upd.CoverImageKey,
		upd.CoverBlurhash,
		upd.AuthorAvatarKey,
		string(keysJSON),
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

// GetHighlightsByItem fetches all highlights associated with a media item for search indexing.
func (s *PostgresStore) GetHighlightsByItem(ctx context.Context, itemID string) ([]model.Highlight, error) {
	const q = `
		SELECT
			id::text,
			item_id::text,
			user_id::text,
			kind,
			COALESCE(quote_text, ''),
			COALESCE(note, ''),
			COALESCE(color, 'amber'),
			COALESCE(start_offset_or_sec, 0),
			COALESCE(end_offset_or_sec, 0),
			created_at,
			updated_at
		FROM highlights
		WHERE item_id = $1
		ORDER BY created_at ASC
	`
	rows, err := s.pool.Query(ctx, q, itemID)
	if err != nil {
		return nil, fmt.Errorf("query highlights for %s: %w", itemID, err)
	}
	defer rows.Close()

	var out []model.Highlight
	for rows.Next() {
		var h model.Highlight
		if err := rows.Scan(
			&h.ID,
			&h.ItemID,
			&h.UserID,
			&h.Kind,
			&h.QuoteText,
			&h.Note,
			&h.Color,
			&h.StartOffsetOrSec,
			&h.EndOffsetOrSec,
			&h.CreatedAt,
			&h.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("scan highlight: %w", err)
		}
		out = append(out, h)
	}
	return out, rows.Err()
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
