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

// IndexMediaItems is the single unified Meilisearch index in CueDeck v2.
const IndexMediaItems = "media_items"

// MediaItemDoc is the document schema stored in the Meilisearch media_items index.
type MediaItemDoc struct {
	ID                string   `json:"id"`
	UserID            string   `json:"user_id"`
	SourceType        string   `json:"source_type"`
	CanonicalURL      string   `json:"canonical_url,omitempty"`
	Domain            string   `json:"domain"`
	Title             string   `json:"title"`
	AuthorName        string   `json:"author_name"`
	AuthorHandle      string   `json:"author_handle,omitempty"`
	SavedExcerpt      string   `json:"saved_excerpt"`
	IdeaNotes         string   `json:"idea_notes"`
	IdeaChecklistText string   `json:"idea_checklist_text"`
	IsIdea            bool     `json:"is_idea"`
	IdeaStatus        string   `json:"idea_status"`
	IdeaPriority      string   `json:"idea_priority"`
	Tags              []string `json:"tags,omitempty"`
	CoverURL          string   `json:"cover_url,omitempty"`
	CoverBlurhash     string   `json:"cover_blurhash,omitempty"`
	DurationSeconds   *int     `json:"duration_seconds,omitempty"`
	ReadTimeSeconds   *int     `json:"read_time_seconds,omitempty"`
	IngestStatus      string   `json:"ingest_status"`
	CreatedAt         int64    `json:"created_at"`
	UpdatedAt         int64    `json:"updated_at"`
}

// Indexer abstracts Meilisearch operations for unit testing.
type Indexer interface {
	Ping(ctx context.Context) error
	EnsureIndexes(ctx context.Context) error
	IndexMediaItem(ctx context.Context, item *model.MediaItem) error
	DeleteMediaItem(ctx context.Context, itemID string) error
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

// EnsureIndexes idempotently creates and configures the single v2 media_items index.
func (c *Client) EnsureIndexes(ctx context.Context) error {
	settings := map[string]any{
		"searchableAttributes": []string{
			"title",
			"domain",
			"author_name",
			"tags",
			"idea_notes",
			"idea_checklist_text",
			"saved_excerpt",
		},
		"filterableAttributes": []string{
			"user_id",
			"source_type",
			"is_idea",
			"idea_status",
			"idea_priority",
			"tags",
			"duration_seconds",
			"read_time_seconds",
			"ingest_status",
		},
		"sortableAttributes": []string{
			"created_at",
			"updated_at",
			"duration_seconds",
			"read_time_seconds",
		},
	}

	if err := c.doJSON(ctx, http.MethodPost, "/indexes", map[string]string{
		"uid":        IndexMediaItems,
		"primaryKey": "id",
	}, true); err != nil {
		return fmt.Errorf("create index %s: %w", IndexMediaItems, err)
	}
	if err := c.doJSON(ctx, http.MethodPatch, "/indexes/"+IndexMediaItems+"/settings", settings, false); err != nil {
		return fmt.Errorf("configure index %s: %w", IndexMediaItems, err)
	}
	return nil
}

// IndexMediaItem pushes the formatted media_items document to Meilisearch.
func (c *Client) IndexMediaItem(ctx context.Context, item *model.MediaItem) error {
	doc := FormatMediaItemDoc(item, c.publicMediaURL)
	return c.addDocuments(ctx, IndexMediaItems, []MediaItemDoc{doc})
}

// DeleteMediaItem removes a deleted item document from the media_items index.
func (c *Client) DeleteMediaItem(ctx context.Context, itemID string) error {
	return c.doJSON(ctx, http.MethodDelete, "/indexes/"+IndexMediaItems+"/documents/"+itemID, nil, false)
}

// FormatMediaItemDoc converts a domain MediaItem to its v2 Meilisearch representation.
func FormatMediaItemDoc(item *model.MediaItem, publicMediaURL ...string) MediaItemDoc {
	var coverURL string
	if item.CoverImageKey != "" && len(publicMediaURL) > 0 && strings.TrimSpace(publicMediaURL[0]) != "" {
		coverURL = strings.TrimRight(strings.TrimSpace(publicMediaURL[0]), "/") + "/" + strings.TrimLeft(item.CoverImageKey, "/")
	}

	checklistParts := make([]string, 0, len(item.IdeaChecklist))
	for _, step := range item.IdeaChecklist {
		if t := strings.TrimSpace(step.Text); t != "" {
			checklistParts = append(checklistParts, t)
		}
	}

	return MediaItemDoc{
		ID:                item.ID,
		UserID:            item.UserID,
		SourceType:        string(item.SourceType),
		CanonicalURL:      item.CanonicalURL,
		Domain:            item.Domain,
		Title:             item.Title,
		AuthorName:        item.AuthorName,
		AuthorHandle:      item.AuthorHandle,
		SavedExcerpt:      item.SavedExcerpt,
		IdeaNotes:         item.IdeaNotes,
		IdeaChecklistText: strings.Join(checklistParts, "\n"),
		IsIdea:            item.IsIdea,
		IdeaStatus:        string(item.IdeaStatus),
		IdeaPriority:      string(item.IdeaPriority),
		Tags:              item.Tags,
		CoverURL:          coverURL,
		CoverBlurhash:     item.CoverBlurhash,
		DurationSeconds:   item.DurationSeconds,
		ReadTimeSeconds:   item.ReadTimeSeconds,
		IngestStatus:      string(item.IngestStatus),
		CreatedAt:         item.CreatedAt.Unix(),
		UpdatedAt:         item.UpdatedAt.Unix(),
	}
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
