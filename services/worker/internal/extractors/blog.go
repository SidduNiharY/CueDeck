package extractors

import (
	"context"
	"fmt"
	"strings"

	"github.com/cuedeck/worker/internal/model"
)

// WebPreviewExtractor handles blogs, articles, and generic "other" links in CueDeck v2:
// OpenGraph/HTML title, domain, author, og:image, estimated read time (~220wpm), and
// lightweight 2-3 sentence saved_excerpt backup.
type WebPreviewExtractor struct {
	fetcher *Fetcher
}

// NewWebPreviewExtractor constructs a WebPreviewExtractor.
func NewWebPreviewExtractor(fetcher *Fetcher) *WebPreviewExtractor {
	return &WebPreviewExtractor{fetcher: fetcher}
}

// Extract enriches a blog or other URL (or pre-captured extension snapshot).
func (e *WebPreviewExtractor) Extract(ctx context.Context, job model.IngestJob) (*Result, error) {
	source := job.SourceType
	if source != model.SourceBlog && source != model.SourceOther {
		source = model.SourceBlog
	}

	finalURL := CanonicalizeURL(job.URL)
	var rawHTML []byte

	if strings.TrimSpace(job.RawHTML) != "" {
		rawHTML = []byte(job.RawHTML)
	} else {
		body, fetchedURL, err := e.fetcher.GetBytes(ctx, job.URL, "")
		if err != nil {
			// Graceful fallback if extension supplied excerpt/text alongside a blocked URL.
			excerpt := BuildSavedExcerpt(job.SavedExcerpt, job.RawText)
			if excerpt != "" || strings.TrimSpace(job.Title) != "" {
				var rt *int
				if source == model.SourceBlog && excerpt != "" {
					sec := EstimateReadTimeSeconds(firstNonEmpty(job.RawText, excerpt))
					rt = &sec
				}
				return &Result{
					SourceType:      source,
					CanonicalURL:    finalURL,
					Domain:          DomainName(finalURL),
					Title:           firstNonEmpty(job.Title, DomainName(finalURL)),
					AuthorName:      firstNonEmpty(job.AuthorName, DomainName(finalURL)),
					CoverURL:        job.CoverURL,
					SavedExcerpt:    excerpt,
					ReadTimeSeconds: rt,
					Partial:         true,
					PartialReason:   err.Error(),
				}, nil
			}
			return nil, fmt.Errorf("fetch preview html: %w", err)
		}
		rawHTML = body
		if fetchedURL != "" {
			finalURL = CanonicalizeURL(fetchedURL)
		}
	}

	doc, err := ParseHTML(rawHTML)
	if err != nil {
		return nil, fmt.Errorf("parse html: %w", err)
	}

	meta := ExtractPageMeta(doc, finalURL)
	if meta.CanonicalURL != "" {
		finalURL = CanonicalizeURL(meta.CanonicalURL)
	}
	domain := DomainName(finalURL)
	bodyText := ExtractBodyText(doc)

	title := firstNonEmpty(job.Title, meta.Title, domain)
	author := firstNonEmpty(job.AuthorName, meta.Author, meta.SiteName, domain)
	cover := firstNonEmpty(job.CoverURL, meta.ImageURL)
	excerpt := BuildSavedExcerpt(firstNonEmpty(job.SavedExcerpt, meta.Description, job.RawText), bodyText)

	var rt *int
	if source == model.SourceBlog {
		textForEstimate := firstNonEmpty(bodyText, job.RawText, job.SavedExcerpt, meta.Description)
		if textForEstimate != "" {
			sec := EstimateReadTimeSeconds(textForEstimate)
			rt = &sec
		}
	}

	res := &Result{
		SourceType:      source,
		CanonicalURL:    finalURL,
		Domain:          domain,
		Title:           title,
		AuthorName:      author,
		CoverURL:        cover,
		SavedExcerpt:    excerpt,
		ReadTimeSeconds: rt,
	}
	if excerpt == "" {
		res.Partial = true
		res.PartialReason = "minimal preview metadata extracted"
	}
	return res, nil
}
