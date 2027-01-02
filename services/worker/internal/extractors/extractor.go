package extractors

import (
	"context"
	"net/url"
	"strings"
	"time"

	"github.com/cuedeck/worker/internal/model"
)

// Router dispatches lightweight preview extraction across all 6 CueDeck v2 source types.
type Router struct {
	youtube *YouTubeExtractor
	web     *WebPreviewExtractor
	social  *SocialExtractor
}

// NewRouter creates a platform preview router.
func NewRouter(timeout time.Duration, userAgent, youtubeAPIKey string) *Router {
	fetcher := NewFetcher(timeout, userAgent)
	return &Router{
		youtube: NewYouTubeExtractor(fetcher, youtubeAPIKey),
		web:     NewWebPreviewExtractor(fetcher),
		social:  NewSocialExtractor(fetcher),
	}
}

// Extract routes the job based on sourceType (auto-detecting from URL if unset/invalid).
func (r *Router) Extract(ctx context.Context, job model.IngestJob) (*Result, error) {
	source := job.SourceType
	if !source.IsValid() {
		source = DetectSourceType(job.URL)
	}
	job.SourceType = source

	switch source {
	case model.SourceYouTube, model.SourceYouTubeShort:
		return r.youtube.Extract(ctx, job)
	case model.SourceLinkedIn, model.SourceX:
		return r.social.Extract(ctx, job)
	default:
		return r.web.Extract(ctx, job)
	}
}

// DetectSourceType infers CueDeck v2 SourceType from a URL.
func DetectSourceType(rawURL string) model.SourceType {
	if _, isShort, ok := ParseYouTubeURL(rawURL); ok {
		if isShort {
			return model.SourceYouTubeShort
		}
		return model.SourceYouTube
	}
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return model.SourceOther
	}
	host := strings.TrimPrefix(strings.ToLower(u.Host), "www.")
	host = strings.TrimPrefix(host, "m.")
	switch {
	case host == "linkedin.com" || strings.HasSuffix(host, ".linkedin.com") || host == "lnkd.in":
		return model.SourceLinkedIn
	case host == "x.com" || host == "twitter.com" || strings.HasSuffix(host, ".twitter.com") || host == "mobile.twitter.com":
		return model.SourceX
	case strings.Contains(strings.ToLower(u.Path), "/blog") ||
		strings.Contains(strings.ToLower(u.Path), "/posts/") ||
		strings.Contains(strings.ToLower(u.Path), "/article") ||
		strings.HasPrefix(host, "blog.") ||
		strings.HasSuffix(host, ".substack.com") ||
		host == "medium.com" ||
		host == "dev.to" ||
		host == "hashnode.dev":
		return model.SourceBlog
	default:
		return model.SourceOther
	}
}
