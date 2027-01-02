package extractors

import (
	"context"
	"strings"
	"testing"

	"github.com/cuedeck/worker/internal/model"
)

func TestParseYouTubeURL(t *testing.T) {
	cases := []struct {
		raw    string
		wantID string
		wantSh bool
		wantOK bool
	}{
		{"https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ", false, true},
		{"https://youtu.be/dQw4w9WgXcQ?t=42", "dQw4w9WgXcQ", false, true},
		{"https://www.youtube.com/shorts/abc123DEF45", "abc123DEF45", true, true},
		{"https://m.youtube.com/watch?v=abc123DEF45&feature=share", "abc123DEF45", false, true},
		{"https://www.youtube.com/embed/abc123DEF45", "abc123DEF45", false, true},
		{"https://example.com/article", "", false, false},
		{"https://www.youtube.com/watch?v=short", "", false, false},
	}

	for _, tc := range cases {
		id, isShort, ok := ParseYouTubeURL(tc.raw)
		if id != tc.wantID || isShort != tc.wantSh || ok != tc.wantOK {
			t.Errorf("ParseYouTubeURL(%q) = (%q, %v, %v), want (%q, %v, %v)",
				tc.raw, id, isShort, ok, tc.wantID, tc.wantSh, tc.wantOK)
		}
	}
}

func TestParseISODuration(t *testing.T) {
	cases := map[string]int{
		"PT45S":    45,
		"PT14M32S": 872,
		"PT1H2M3S": 3723,
		"PT2H":     7200,
		"INVALID":  0,
	}
	for raw, want := range cases {
		if got := ParseISODuration(raw); got != want {
			t.Errorf("ParseISODuration(%q) = %d, want %d", raw, got, want)
		}
	}
}

func TestYouTubeExtractFromWatchHTML(t *testing.T) {
	htmlDoc := `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"title":"Systems Design Talk","author":"ByteByteGo","lengthSeconds":"900","shortDescription":"A practical guide to designing reliable async job pipelines with RabbitMQ and Go workers."}};</script></html>`
	ext := NewYouTubeExtractor(NewFetcher(0, "test"), "")
	res, err := ext.Extract(context.Background(), model.IngestJob{
		ItemID:     "yt-1",
		UserID:     "u-1",
		URL:        "https://www.youtube.com/watch?v=abc123DEF45",
		SourceType: model.SourceYouTube,
		RawHTML:    htmlDoc,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.SourceType != model.SourceYouTube || res.Domain != "youtube.com" {
		t.Errorf("unexpected source/domain: %+v", res)
	}
	if res.Title != "Systems Design Talk" || res.AuthorName != "ByteByteGo" {
		t.Errorf("unexpected title/author: %q / %q", res.Title, res.AuthorName)
	}
	if res.DurationSeconds == nil || *res.DurationSeconds != 900 {
		t.Errorf("expected 900s duration, got %+v", res.DurationSeconds)
	}
	if !strings.Contains(res.SavedExcerpt, "RabbitMQ") {
		t.Errorf("expected saved_excerpt backup from description, got %q", res.SavedExcerpt)
	}
	if !strings.Contains(res.CoverURL, "abc123DEF45") {
		t.Errorf("expected YouTube thumbnail cover URL, got %q", res.CoverURL)
	}
}

func TestParsePlayerResponse(t *testing.T) {
	htmlDoc := `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"title":"Short Clip","author":"Jane","lengthSeconds":"52","shortDescription":"Quick architecture tip."}};</script></html>`
	pr := parsePlayerResponse(htmlDoc)
	if pr == nil {
		t.Fatal("expected parsed player response")
	}
	if pr.VideoDetails.Title != "Short Clip" || pr.VideoDetails.LengthSeconds != "52" {
		t.Errorf("unexpected video details: %+v", pr.VideoDetails)
	}
}
