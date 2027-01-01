package search

import (
	"testing"
	"time"

	"github.com/cuedeck/worker/internal/model"
)

func TestFormatMediaItemAndTranscriptAndHighlightDocs(t *testing.T) {
	now := time.Unix(1700000000, 0).UTC()
	dur := 645
	item := &model.MediaItem{
		ID:              "item-99",
		UserID:          "user-7",
		SourceType:      model.SourceYouTube,
		CanonicalURL:    "https://www.youtube.com/watch?v=abcdefghijk",
		Title:           "Meilisearch Inside CueDeck",
		AuthorName:      "CueDeck Eng",
		PreviewExcerpt:  "Fast typo-tolerant transcript search.",
		CoverImageKey:   "covers/user-7/item-99.jpg",
		CoverBlurhash:   "LEHV6nWB2yk8pyo0adR*.7kCMdnj",
		DurationSeconds: &dur,
		Status:          "inbox",
		IngestStatus:    model.IngestReady,
		Tags:            []string{"distributed-systems", "search"},
		Transcript: []model.TranscriptSegment{
			{StartSec: 12.0, EndSec: 15.0, Text: "We index every spoken word"},
			{StartSec: 15.0, EndSec: 19.0, Text: "with exact timestamps for instant jumps."},
			{StartSec: 95.0, EndSec: 99.0, Text: "Later we discuss RabbitMQ dead letter queues and exponential backoff retries for resilience."},
		},
		CreatedAt: now,
		UpdatedAt: now,
	}

	mDoc := FormatMediaItemDoc(item)
	if mDoc.ID != "item-99" || mDoc.UserID != "user-7" || mDoc.SourceType != "youtube" {
		t.Errorf("unexpected media doc: %+v", mDoc)
	}
	if mDoc.DurationSeconds == nil || *mDoc.DurationSeconds != 645 {
		t.Errorf("expected duration 645, got %+v", mDoc.DurationSeconds)
	}
	if len(mDoc.Tags) != 2 || mDoc.Tags[0] != "distributed-systems" {
		t.Errorf("expected tags preserved, got %+v", mDoc.Tags)
	}

	tDocs := FormatTranscriptDocs(item, "http://localhost:9000/cuedeck-media")
	if len(tDocs) != 2 {
		t.Fatalf("expected 2 merged transcript docs, got %d: %+v", len(tDocs), tDocs)
	}
	if tDocs[0].CoverURL != "http://localhost:9000/cuedeck-media/covers/user-7/item-99.jpg" {
		t.Errorf("expected cover_url resolved on transcript doc, got %q", tDocs[0].CoverURL)
	}
	if tDocs[0].StartSec != 12.0 || tDocs[0].EndSec != 19.0 || tDocs[0].ID != "item-99_0" {
		t.Errorf("unexpected transcript doc[0]: %+v", tDocs[0])
	}
	if tDocs[1].StartSec != 95.0 || tDocs[1].ID != "item-99_1" {
		t.Errorf("unexpected transcript doc[1]: %+v", tDocs[1])
	}

	hDocs := FormatHighlightDocs(item, []model.Highlight{
		{
			ID:               "hl-1",
			ItemID:           "item-99",
			UserID:           "user-7",
			Kind:             "video_timestamp",
			QuoteText:        "exact timestamps for instant jumps",
			Note:             "Key UX detail",
			Color:            "amber",
			StartOffsetOrSec: 15.0,
			EndOffsetOrSec:   19.0,
			CreatedAt:        now,
		},
	})
	if len(hDocs) != 1 || hDocs[0].ItemTitle != "Meilisearch Inside CueDeck" || hDocs[0].Color != "amber" {
		t.Errorf("unexpected highlight docs: %+v", hDocs)
	}
}
