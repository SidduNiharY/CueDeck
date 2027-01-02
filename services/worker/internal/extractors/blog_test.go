package extractors

import (
	"context"
	"strings"
	"testing"

	"github.com/cuedeck/worker/internal/model"
)

func TestWebPreviewExtractorBlog(t *testing.T) {
	sampleHTML := `<!doctype html>
<html>
<head>
  <title>Ignored Fallback Title</title>
  <meta property="og:title" content="Designing Reliable Async Queues" />
  <meta property="og:description" content="How to keep API latency below 150ms using RabbitMQ and Go workers." />
  <meta property="og:image" content="https://engineering.example.com/images/queues.png" />
  <meta name="author" content="Alex Rivera" />
  <link rel="canonical" href="https://engineering.example.com/blog/queues?utm_source=x" />
</head>
<body>
  <nav><a href="/">Home</a></nav>
  <article>
    <p>When building a visual link deck, keeping capture latency under 150 milliseconds matters more than synchronous enrichment.</p>
    <p>Use exponential backoff headers combined with a dead letter queue so transient rate limits never drop a saved link.</p>
  </article>
</body>
</html>`

	ext := NewWebPreviewExtractor(NewFetcher(0, "test"))
	res, err := ext.Extract(context.Background(), model.IngestJob{
		ItemID:     "item-1",
		UserID:     "user-1",
		URL:        "https://engineering.example.com/blog/queues?utm_campaign=launch",
		SourceType: model.SourceBlog,
		RawHTML:    sampleHTML,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Title != "Designing Reliable Async Queues" {
		t.Errorf("got title %q", res.Title)
	}
	if res.Domain != "engineering.example.com" {
		t.Errorf("got domain %q", res.Domain)
	}
	if res.AuthorName != "Alex Rivera" {
		t.Errorf("got author %q", res.AuthorName)
	}
	if res.CoverURL != "https://engineering.example.com/images/queues.png" {
		t.Errorf("got cover %q", res.CoverURL)
	}
	if res.CanonicalURL != "https://engineering.example.com/blog/queues" {
		t.Errorf("expected utm stripped, got %q", res.CanonicalURL)
	}
	if res.ReadTimeSeconds == nil || *res.ReadTimeSeconds < 30 {
		t.Errorf("unexpected read time: %+v", res.ReadTimeSeconds)
	}
	if !strings.Contains(res.SavedExcerpt, "150ms") {
		t.Errorf("expected short saved_excerpt backup, got %q", res.SavedExcerpt)
	}
}

func TestWebPreviewExtractorOtherSkipsReadTime(t *testing.T) {
	htmlDoc := `<html><head><meta property="og:title" content="Go Tooling Repo"/><meta property="og:description" content="A curated list of Go CLI libraries."/><meta property="og:image" content="https://github.com/og.png"/></head><body></body></html>`
	ext := NewWebPreviewExtractor(NewFetcher(0, "test"))
	res, err := ext.Extract(context.Background(), model.IngestJob{
		ItemID:     "other-1",
		UserID:     "user-1",
		URL:        "https://github.com/example/awesome-go",
		SourceType: model.SourceOther,
		RawHTML:    htmlDoc,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.SourceType != model.SourceOther || res.Domain != "github.com" {
		t.Errorf("unexpected source/domain: %+v", res)
	}
	if res.ReadTimeSeconds != nil {
		t.Errorf("expected nil read time for other link, got %v", *res.ReadTimeSeconds)
	}
}

func TestEstimateReadTimeSeconds(t *testing.T) {
	words := strings.Repeat("architecture ", 220)
	got := EstimateReadTimeSeconds(words)
	if got < 58 || got > 62 {
		t.Errorf("expected ~60s for 220 words, got %ds", got)
	}
}

func TestBuildSavedExcerptStripsMarkdown(t *testing.T) {
	md := "# Title\n\nCueDeck saves **YouTube**, `blogs`, and [X links](https://x.com) cleanly."
	got := BuildSavedExcerpt(md, "")
	if strings.Contains(got, "**") || strings.Contains(got, "`") || strings.Contains(got, "https://x.com") {
		t.Errorf("expected markdown stripped, got %q", got)
	}
	if !strings.Contains(got, "X links") {
		t.Errorf("expected link label preserved, got %q", got)
	}
}

func TestDetectSourceType(t *testing.T) {
	cases := map[string]model.SourceType{
		"https://youtube.com/watch?v=dQw4w9WgXcQ": model.SourceYouTube,
		"https://youtube.com/shorts/dQw4w9WgXcQ":  model.SourceYouTubeShort,
		"https://www.linkedin.com/posts/foo-bar":  model.SourceLinkedIn,
		"https://x.com/dan_abramov/status/123":    model.SourceX,
		"https://twitter.com/golang/status/456":   model.SourceX,
		"https://go.dev/blog/slog":                model.SourceBlog,
		"https://github.com/rabbitmq/amqp091-go":  model.SourceOther,
		"https://example.com/docs/intro":          model.SourceOther,
	}
	for raw, want := range cases {
		if got := DetectSourceType(raw); got != want {
			t.Errorf("DetectSourceType(%q) = %q, want %q", raw, got, want)
		}
	}
}
