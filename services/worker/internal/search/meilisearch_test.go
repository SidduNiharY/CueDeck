package search

import (
	"strings"
	"testing"
	"time"

	"github.com/cuedeck/worker/internal/model"
)

func TestFormatMediaItemDocV2(t *testing.T) {
	now := time.Unix(1700000000, 0).UTC()
	dur := 645
	item := &model.MediaItem{
		ID:              "item-99",
		UserID:          "user-7",
		SourceType:      model.SourceYouTube,
		CanonicalURL:    "https://www.youtube.com/watch?v=abcdefghijk",
		Domain:          "youtube.com",
		Title:           "Build a Rate Limiter in Go",
		AuthorName:      "CueDeck Eng",
		SavedExcerpt:    "Token bucket vs sliding window algorithms.",
		CoverImageKey:   "covers/user-7/item-99.jpg",
		CoverBlurhash:   "LEHV6nWB2yk8pyo0adR*.7kCMdnj",
		DurationSeconds: &dur,
		IsIdea:          true,
		IdeaStatus:      model.IdeaBuilding,
		IdeaPriority:    model.IdeaPriorityHigh,
		IdeaNotes:       "Port this into our API gateway middleware.",
		IdeaChecklist: []model.IdeaChecklistItem{
			{ID: "c1", Text: "Benchmark Redis Lua script", Done: true},
			{ID: "c2", Text: "Add Prometheus counter", Done: false},
		},
		Tags:         []string{"go", "redis"},
		IngestStatus: model.IngestReady,
		CreatedAt:    now,
		UpdatedAt:    now,
	}

	doc := FormatMediaItemDoc(item, "http://localhost:9000/cuedeck-media")
	if doc.ID != "item-99" || doc.UserID != "user-7" || doc.SourceType != "youtube" {
		t.Errorf("unexpected identity/source: %+v", doc)
	}
	if doc.Domain != "youtube.com" || doc.CoverURL != "http://localhost:9000/cuedeck-media/covers/user-7/item-99.jpg" {
		t.Errorf("unexpected domain/cover_url: %q / %q", doc.Domain, doc.CoverURL)
	}
	if !doc.IsIdea || doc.IdeaStatus != "building" || doc.IdeaPriority != "high" {
		t.Errorf("unexpected idea metadata: %+v", doc)
	}
	if !strings.Contains(doc.IdeaChecklistText, "Benchmark Redis Lua script") ||
		!strings.Contains(doc.IdeaChecklistText, "Add Prometheus counter") {
		t.Errorf("expected checklist flattened into idea_checklist_text, got %q", doc.IdeaChecklistText)
	}
	if doc.DurationSeconds == nil || *doc.DurationSeconds != 645 {
		t.Errorf("expected duration 645, got %+v", doc.DurationSeconds)
	}
	if len(doc.Tags) != 2 || doc.Tags[0] != "go" {
		t.Errorf("expected tags preserved, got %+v", doc.Tags)
	}
}
