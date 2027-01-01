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
		AuthorName:   "Maya Chen",
		AuthorHandle: "@mayachen",
		RawText:      "1/ Why we moved media ingestion to Go workers.\n---\n2/ Memory dropped by 80% under burst traffic.",
		MediaURLs:    []string{"https://pbs.twimg.com/media/1.jpg", "https://pbs.twimg.com/media/1.jpg", "https://pbs.twimg.com/media/2.jpg"},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Partial {
		t.Errorf("expected full capture for extension DOM snapshot")
	}
	if res.CanonicalURL != "https://x.com/engineer/status/12345" {
		t.Errorf("expected tracking param stripped, got %q", res.CanonicalURL)
	}
	if len(res.MediaURLs) != 2 {
		t.Errorf("expected deduplicated media URLs (2), got %d", len(res.MediaURLs))
	}
	if res.CoverURL != "https://pbs.twimg.com/media/1.jpg" {
		t.Errorf("expected first media URL promoted as coverUrl, got %q", res.CoverURL)
	}
	if !strings.Contains(res.ReaderMarkdown, "---") {
		t.Errorf("expected thread delimiter preserved in markdown: %q", res.ReaderMarkdown)
	}
}
