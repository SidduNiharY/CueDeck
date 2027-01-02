package extractors

import (
	"context"
	"strings"
	"testing"

	"github.com/cuedeck/worker/internal/model"
)

func TestSocialExtractorExtensionSnapshot(t *testing.T) {
	ext := NewSocialExtractor(NewFetcher(0, "test"))
	res, err := ext.Extract(context.Background(), model.IngestJob{
		ItemID:       "x-1",
		UserID:       "u-1",
		URL:          "https://x.com/engineer/status/12345?s=20",
		SourceType:   model.SourceX,
		Title:        "Moving media ingestion to Go workers",
		AuthorName:   "Maya Chen",
		AuthorHandle: "@mayachen",
		CoverURL:     "https://pbs.twimg.com/media/1.jpg",
		SavedExcerpt: "Why we moved media ingestion to Go workers — memory dropped by 80% under burst traffic.",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Partial {
		t.Errorf("expected full capture for snapshot payload")
	}
	if res.Domain != "x.com" {
		t.Errorf("expected domain x.com, got %q", res.Domain)
	}
	if res.CanonicalURL != "https://x.com/engineer/status/12345" {
		t.Errorf("expected tracking param stripped, got %q", res.CanonicalURL)
	}
	if res.CoverURL != "https://pbs.twimg.com/media/1.jpg" {
		t.Errorf("unexpected cover URL: %q", res.CoverURL)
	}
	if !strings.Contains(res.SavedExcerpt, "80%") {
		t.Errorf("expected saved_excerpt backup preserved: %q", res.SavedExcerpt)
	}
}
