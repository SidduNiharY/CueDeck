package extractors

import (
	"context"
	"strings"
	"testing"

	"github.com/cuedeck/worker/internal/model"
)

func TestBlogExtractorReadabilityAndMeta(t *testing.T) {
	sampleHTML := `<!doctype html>
<html>
<head>
  <title>Ignored Fallback Title</title>
  <meta property="og:title" content="Designing Reliable Async Queues" />
  <meta property="og:description" content="How to keep API latency below 150ms using RabbitMQ and Go workers." />
  <meta property="og:image" content="https://engineering.example.com/images/queues.png" />
  <meta name="author" content="Alex Rivera" />
  <link rel="canonical" href="https://engineering.example.com/posts/queues?utm_source=x" />
</head>
<body>
  <nav class="site-nav"><a href="/">Home</a><a href="/about">About</a><a href="/blog">Blog</a></nav>
  <article class="post-content">
    <h1>Designing Reliable Async Queues</h1>
    <p>When building a cross-platform media inbox, keeping capture latency under <strong>150 milliseconds</strong> matters more than synchronous enrichment.</p>
    <h2>Retry Backoff Strategy</h2>
    <p>Use exponential backoff headers combined with a dead letter queue so transient upstream rate limits never drop a saved article.</p>
    <pre><code class="language-go">func retryDelay(attempt int) time.Duration {
  return 2 * time.Second * (1 &lt;&lt; attempt)
}</code></pre>
    <ul>
      <li>Acknowledge only after persistence succeeds.</li>
      <li>Expose queue depth metrics to KEDA.</li>
    </ul>
    <blockquote><p>Fast capture wins user trust.</p></blockquote>
  </article>
  <footer class="site-footer">Copyright 2027 Example Corp</footer>
</body>
</html>`

	ext := NewBlogExtractor(NewFetcher(0, "test"))
	res, err := ext.Extract(context.Background(), model.IngestJob{
		ItemID:     "item-1",
		UserID:     "user-1",
		URL:        "https://engineering.example.com/posts/queues?utm_campaign=launch",
		SourceType: model.SourceBlog,
		RawHTML:    sampleHTML,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Title != "Designing Reliable Async Queues" {
		t.Errorf("got title %q", res.Title)
	}
	if res.AuthorName != "Alex Rivera" {
		t.Errorf("got author %q", res.AuthorName)
	}
	if res.CoverURL != "https://engineering.example.com/images/queues.png" {
		t.Errorf("got cover %q", res.CoverURL)
	}
	if res.CanonicalURL != "https://engineering.example.com/posts/queues" {
		t.Errorf("expected utm stripped, got %q", res.CanonicalURL)
	}
	if !strings.Contains(res.ReaderMarkdown, "## Retry Backoff Strategy") {
		t.Errorf("expected heading in markdown, got:\n%s", res.ReaderMarkdown)
	}
	if !strings.Contains(res.ReaderMarkdown, "```go") {
		t.Errorf("expected fenced Go code block in markdown, got:\n%s", res.ReaderMarkdown)
	}
	if !strings.Contains(res.ReaderMarkdown, "> Fast capture wins user trust.") {
		t.Errorf("expected blockquote in markdown, got:\n%s", res.ReaderMarkdown)
	}
	if strings.Contains(res.ReaderMarkdown, "Copyright 2027") {
		t.Errorf("expected footer stripped from markdown")
	}
	if res.ReadTimeSeconds == nil || *res.ReadTimeSeconds < 30 {
		t.Errorf("unexpected read time: %+v", res.ReadTimeSeconds)
	}
	if res.PreviewExcerpt == "" {
		t.Error("expected non-empty excerpt")
	}
}

func TestEstimateReadTimeSeconds(t *testing.T) {
	// 220 words should estimate ~60 seconds.
	words := strings.Repeat("architecture ", 220)
	got := EstimateReadTimeSeconds(words)
	if got < 58 || got > 62 {
		t.Errorf("expected ~60s for 220 words, got %ds", got)
	}
}

func TestBuildExcerptStripsMarkdown(t *testing.T) {
	md := "# Title\n\nCueDeck saves **YouTube**, `blogs`, and [X threads](https://x.com) cleanly."
	got := BuildExcerpt(md, "")
	if strings.Contains(got, "**") || strings.Contains(got, "`") || strings.Contains(got, "https://x.com") {
		t.Errorf("expected markdown stripped, got %q", got)
	}
	if !strings.Contains(got, "X threads") {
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
	}
	for raw, want := range cases {
		if got := DetectSourceType(raw); got != want {
			t.Errorf("DetectSourceType(%q) = %q, want %q", raw, got, want)
		}
	}
}
