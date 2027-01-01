package search

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/cuedeck/worker/internal/model"
)

const (
	IndexMediaItems  = "media_items"
	IndexTranscripts = "transcripts"
	IndexHighlights  = "highlights"
)

// MediaItemDoc is the document schema stored in the Meilisearch media_items index.
type MediaItemDoc struct {
	ID              string `json:"id"`
	UserID          string `json:"user_id"`
	SourceType      string `json:"source_type"`
	CanonicalURL    string `json:"canonical_url"`
	Title           string `json:"title"`
	AuthorName      string `json:"author_name"`
	AuthorHandle    string `json:"author_handle,omitempty"`
	PreviewExcerpt  string `json:"preview_excerpt"`
	ReaderMarkdown  string `json:"reader_markdown"`
	CoverImageKey   string `json:"cover_image_key,omitempty"`
	CoverBlurhash   string `json:"cover_blurhash,omitempty"`
	DurationSeconds *int     `json:"duration_seconds,omitempty"`
	ReadTimeSeconds *int     `json:"read_time_seconds,omitempty"`
	Tags            []string `json:"tags,omitempty"`
	Status          string   `json:"status"`
	IngestStatus    string `json:"ingest_status"`
	CreatedAt       int64  `json:"created_at"`
	UpdatedAt       int64  `json:"updated_at"`
}

// TranscriptDoc is the document schema stored in the Meilisearch transcripts index.
// Each document represents a timestamped segment (or grouped short segments) enabling
// instant jump-to-timestamp search hits.
type TranscriptDoc struct {
	ID         string  `json:"id"`
	ItemID     string  `json:"item_id"`
	UserID     string  `json:"user_id"`
	Title      string  `json:"title"`
	SourceType string  `json:"source_type"`
	CoverURL   string  `json:"cover_url,omitempty"`
	StartSec   float64 `json:"start_sec"`
	EndSec     float64 `json:"end_sec"`
	Text       string  `json:"text"`
}

// HighlightDoc is the document schema stored in the Meilisearch highlights index.
type HighlightDoc struct {
	ID               string  `json:"id"`
	ItemID           string  `json:"item_id"`
	UserID           string  `json:"user_id"`
	ItemTitle        string  `json:"item_title"`
	SourceType       string  `json:"source_type"`
	Kind             string  `json:"kind"`
	QuoteText        string  `json:"quote_text"`
	Note             string  `json:"note"`
	Color            string  `json:"color"`
	StartOffsetOrSec float64 `json:"start_offset_or_sec"`
	EndOffsetOrSec   float64 `json:"end_offset_or_sec"`
	CreatedAt        int64   `json:"created_at"`
}

// Indexer abstracts Meilisearch operations for unit testing.
type Indexer interface {
	Ping(ctx context.Context) error
	EnsureIndexes(ctx context.Context) error
	IndexMediaItem(ctx context.Context, item *model.MediaItem) error
	IndexTranscript(ctx context.Context, item *model.MediaItem) error
	IndexHighlights(ctx context.Context, item *model.MediaItem, highlights []model.Highlight) error
}

// Client is a lightweight HTTP client for Meilisearch v1.x.
type Client struct {
	baseURL        string
	apiKey         string
	publicMediaURL string
	http           *http.Client
}

// NewClient constructs a Meilisearch HTTP client.
func NewClient(baseURL, apiKey, publicMediaURL string, timeout time.Duration) *Client {
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	return &Client{
		baseURL:        strings.TrimRight(baseURL, "/"),
		apiKey:         apiKey,
		publicMediaURL: strings.TrimRight(publicMediaURL, "/"),
		http:           &http.Client{Timeout: timeout},
	}
}

// Ping checks Meilisearch /health.
func (c *Client) Ping(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+"/health", nil)
	if err != nil {
		return err
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("meilisearch health returned HTTP %d", resp.StatusCode)
	}
	return nil
}

// EnsureIndexes idempotently creates indexes and configures searchable/filterable attributes.
func (c *Client) EnsureIndexes(ctx context.Context) error {
	defs := []struct {
		uid      string
		settings map[string]any
	}{
		{
			uid: IndexMediaItems,
			settings: map[string]any{
				"searchableAttributes": []string{"title", "preview_excerpt", "reader_markdown", "author_name", "author_handle", "canonical_url", "tags"},
				"filterableAttributes": []string{"user_id", "source_type", "status", "ingest_status", "duration_seconds", "read_time_seconds", "tags"},
				"sortableAttributes":   []string{"created_at", "updated_at", "duration_seconds", "read_time_seconds"},
			},
		},
		{
			uid: IndexTranscripts,
			settings: map[string]any{
				"searchableAttributes": []string{"text", "title"},
				"filterableAttributes": []string{"user_id", "item_id", "source_type"},
				"sortableAttributes":   []string{"start_sec"},
			},
		},
		{
			uid: IndexHighlights,
			settings: map[string]any{
				"searchableAttributes": []string{"quote_text", "note", "item_title"},
				"filterableAttributes": []string{"user_id", "item_id", "kind", "color", "source_type"},
				"sortableAttributes":   []string{"created_at", "start_offset_or_sec"},
			},
		},
	}

	for _, d := range defs {
		if err := c.doJSON(ctx, http.MethodPost, "/indexes", map[string]string{
			"uid":        d.uid,
			"primaryKey": "id",
		}, true); err != nil {
			return fmt.Errorf("create index %s: %w", d.uid, err)
		}
		if err := c.doJSON(ctx, http.MethodPatch, "/indexes/"+d.uid+"/settings", d.settings, false); err != nil {
			return fmt.Errorf("configure index %s: %w", d.uid, err)
		}
	}
	return nil
}

// IndexMediaItem pushes the formatted media_items document to Meilisearch.
func (c *Client) IndexMediaItem(ctx context.Context, item *model.MediaItem) error {
	doc := FormatMediaItemDoc(item)
	return c.addDocuments(ctx, IndexMediaItems, []MediaItemDoc{doc})
}

// IndexTranscript deletes stale segments for itemID and indexes the current transcript segments.
func (c *Client) IndexTranscript(ctx context.Context, item *model.MediaItem) error {
	// Clear previous transcript segments for idempotency when re-enriching.
	_ = c.doJSON(ctx, http.MethodPost, "/indexes/"+IndexTranscripts+"/documents/delete", map[string]any{
		"filter": fmt.Sprintf("item_id = %q", item.ID),
	}, false)

	docs := FormatTranscriptDocs(item, c.publicMediaURL)
	if len(docs) == 0 {
		return nil
	}
	return c.addDocuments(ctx, IndexTranscripts, docs)
}

// IndexHighlights pushes highlight documents belonging to the given media item.
func (c *Client) IndexHighlights(ctx context.Context, item *model.MediaItem, highlights []model.Highlight) error {
	docs := FormatHighlightDocs(item, highlights)
	if len(docs) == 0 {
		return nil
	}
	return c.addDocuments(ctx, IndexHighlights, docs)
}

// FormatMediaItemDoc converts a domain MediaItem to its Meilisearch representation.
func FormatMediaItemDoc(item *model.MediaItem) MediaItemDoc {
	return MediaItemDoc{
		ID:              item.ID,
		UserID:          item.UserID,
		SourceType:      string(item.SourceType),
		CanonicalURL:    item.CanonicalURL,
		Title:           item.Title,
		AuthorName:      item.AuthorName,
		AuthorHandle:    item.AuthorHandle,
		PreviewExcerpt:  item.PreviewExcerpt,
		ReaderMarkdown:  item.ReaderMarkdown,
		CoverImageKey:   item.CoverImageKey,
		CoverBlurhash:   item.CoverBlurhash,
		DurationSeconds: item.DurationSeconds,
		ReadTimeSeconds: item.ReadTimeSeconds,
		Tags:            item.Tags,
		Status:          item.Status,
		IngestStatus:    string(item.IngestStatus),
		CreatedAt:       item.CreatedAt.Unix(),
		UpdatedAt:       item.UpdatedAt.Unix(),
	}
}

// FormatTranscriptDocs converts timestamped transcript segments into searchable Meilisearch docs.
// Very short adjacent segments (< 40 chars) are merged gently while keeping the original start_sec
// so search matches remain readable and timestamp jumps stay accurate.
func FormatTranscriptDocs(item *model.MediaItem, publicMediaURL ...string) []TranscriptDoc {
	if len(item.Transcript) == 0 {
		return nil
	}
	var coverURL string
	if item.CoverImageKey != "" && len(publicMediaURL) > 0 && strings.TrimSpace(publicMediaURL[0]) != "" {
		coverURL = strings.TrimRight(strings.TrimSpace(publicMediaURL[0]), "/") + "/" + strings.TrimLeft(item.CoverImageKey, "/")
	}
	docs := make([]TranscriptDoc, 0, len(item.Transcript))
	var (
		hasPending bool
		curStart   float64
		curEnd     float64
		buf        strings.Builder
	)
	flush := func() {
		if !hasPending {
			return
		}
		txt := strings.TrimSpace(buf.String())
		if txt != "" {
			idx := len(docs)
			docs = append(docs, TranscriptDoc{
				ID:         fmt.Sprintf("%s_%d", item.ID, idx),
				ItemID:     item.ID,
				UserID:     item.UserID,
				Title:      item.Title,
				SourceType: string(item.SourceType),
				CoverURL:   coverURL,
				StartSec:   curStart,
				EndSec:     curEnd,
				Text:       txt,
			})
		}
		buf.Reset()
		hasPending = false
	}

	for _, seg := range item.Transcript {
		txt := strings.TrimSpace(seg.Text)
		if txt == "" {
			continue
		}
		if !hasPending {
			curStart = seg.StartSec
			curEnd = seg.EndSec
			buf.WriteString(txt)
			hasPending = true
		} else if buf.Len() < 120 && seg.EndSec-curStart <= 25 {
			buf.WriteByte(' ')
			buf.WriteString(txt)
			if seg.EndSec > curEnd {
				curEnd = seg.EndSec
			}
		} else {
			flush()
			curStart = seg.StartSec
			curEnd = seg.EndSec
			buf.WriteString(txt)
			hasPending = true
		}
		if buf.Len() >= 220 {
			flush()
		}
	}
	flush()
	return docs
}

// FormatHighlightDocs converts domain highlights into searchable Meilisearch docs.
func FormatHighlightDocs(item *model.MediaItem, highlights []model.Highlight) []HighlightDoc {
	if len(highlights) == 0 {
		return nil
	}
	docs := make([]HighlightDoc, 0, len(highlights))
	for _, h := range highlights {
		docs = append(docs, HighlightDoc{
			ID:               h.ID,
			ItemID:           h.ItemID,
			UserID:           h.UserID,
			ItemTitle:        item.Title,
			SourceType:       string(item.SourceType),
			Kind:             h.Kind,
			QuoteText:        h.QuoteText,
			Note:             h.Note,
			Color:            h.Color,
			StartOffsetOrSec: h.StartOffsetOrSec,
			EndOffsetOrSec:   h.EndOffsetOrSec,
			CreatedAt:        h.CreatedAt.Unix(),
		})
	}
	return docs
}

func (c *Client) addDocuments(ctx context.Context, index string, docs any) error {
	return c.doJSON(ctx, http.MethodPost, "/indexes/"+index+"/documents?primaryKey=id", docs, false)
}

func (c *Client) doJSON(ctx context.Context, method, path string, body any, allowConflict bool) error {
	var r io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return err
		}
		r = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, r)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	if c.apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+c.apiKey)
	}

	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if allowConflict && (resp.StatusCode == http.StatusConflict || resp.StatusCode == http.StatusAccepted) {
		return nil
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		msg, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return fmt.Errorf("meilisearch %s %s returned HTTP %d: %s", method, path, resp.StatusCode, strings.TrimSpace(string(msg)))
	}
	return nil
}
