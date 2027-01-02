package extractors

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"

	"github.com/cuedeck/worker/internal/model"
)

// SocialExtractor handles LinkedIn and X links in CueDeck v2.
// Accepts lightweight extension/share snapshots (title, authorName, coverUrl, savedExcerpt)
// with clean OpenGraph / X oEmbed fallback when saved URL-only. Never archives carousels or
// unrolls threads in v2.
type SocialExtractor struct {
	fetcher *Fetcher
}

// NewSocialExtractor constructs a SocialExtractor.
func NewSocialExtractor(fetcher *Fetcher) *SocialExtractor {
	return &SocialExtractor{fetcher: fetcher}
}

// Extract enriches a LinkedIn or X preview card.
func (e *SocialExtractor) Extract(ctx context.Context, job model.IngestJob) (*Result, error) {
	source := job.SourceType
	if source != model.SourceLinkedIn && source != model.SourceX {
		source = DetectSourceType(job.URL)
	}
	canonical := CanonicalizeURL(job.URL)
	domain := DomainName(canonical)
	if domain == "" {
		if source == model.SourceLinkedIn {
			domain = "linkedin.com"
		} else {
			domain = "x.com"
		}
	}

	res := &Result{
		SourceType:      source,
		CanonicalURL:    canonical,
		Domain:          domain,
		Title:           strings.TrimSpace(job.Title),
		AuthorName:      strings.TrimSpace(job.AuthorName),
		AuthorHandle:    strings.TrimSpace(job.AuthorHandle),
		AuthorAvatarURL: strings.TrimSpace(job.AuthorAvatarURL),
		CoverURL:        strings.TrimSpace(job.CoverURL),
		SavedExcerpt:    BuildSavedExcerpt(job.SavedExcerpt, job.RawText),
	}

	// Fast path: extension or share sheet already supplied a lightweight snapshot.
	if res.SavedExcerpt != "" && res.Title != "" {
		if res.AuthorHandle == "" && source == model.SourceX {
			res.AuthorHandle = extractHandleFromURL(canonical)
		}
		return res, nil
	}

	// Fallback for X: public oEmbed (zero key required).
	if source == model.SourceX {
		if oe, err := e.fetchXOEmbed(ctx, canonical); err == nil {
			res.AuthorName = firstNonEmpty(res.AuthorName, oe.AuthorName)
			if res.AuthorHandle == "" && oe.AuthorURL != "" {
				res.AuthorHandle = extractHandleFromURL(oe.AuthorURL)
			}
			if text := stripBasicHTML(oe.HTML); text != "" && res.SavedExcerpt == "" {
				res.SavedExcerpt = BuildSavedExcerpt(text, "")
			}
		}
	}

	// Fallback: OpenGraph metadata from rawHtml or live URL.
	var htmlBytes []byte
	if strings.TrimSpace(job.RawHTML) != "" {
		htmlBytes = []byte(job.RawHTML)
	} else if body, _, err := e.fetcher.GetBytes(ctx, canonical, ""); err == nil {
		htmlBytes = body
	}
	if len(htmlBytes) > 0 {
		if doc, err := ParseHTML(htmlBytes); err == nil {
			meta := ExtractPageMeta(doc, canonical)
			res.Title = firstNonEmpty(res.Title, meta.Title)
			res.AuthorName = firstNonEmpty(res.AuthorName, meta.Author)
			res.CoverURL = firstNonEmpty(res.CoverURL, meta.ImageURL)
			if res.SavedExcerpt == "" {
				res.SavedExcerpt = BuildSavedExcerpt(meta.Description, "")
			}
		}
	}

	if res.AuthorHandle == "" && source == model.SourceX {
		res.AuthorHandle = extractHandleFromURL(canonical)
	}
	if res.Title == "" {
		res.Title = deriveSocialTitle(source, res.AuthorName, res.SavedExcerpt)
	}
	if res.SavedExcerpt == "" {
		res.Partial = true
		res.PartialReason = "saved URL-only without snapshot; login wall limited preview metadata"
	}
	return res, nil
}

type xOEmbedResponse struct {
	AuthorName string `json:"author_name"`
	AuthorURL  string `json:"author_url"`
	HTML       string `json:"html"`
}

func (e *SocialExtractor) fetchXOEmbed(ctx context.Context, tweetURL string) (*xOEmbedResponse, error) {
	endpoint := "https://publish.twitter.com/oembed?omit_script=true&url=" + url.QueryEscape(tweetURL)
	body, _, err := e.fetcher.GetBytes(ctx, endpoint, "application/json")
	if err != nil {
		return nil, err
	}
	var out xOEmbedResponse
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func deriveSocialTitle(source model.SourceType, author, excerpt string) string {
	if snippet := BuildSavedExcerpt(excerpt, ""); snippet != "" {
		r := []rune(snippet)
		if len(r) > 72 {
			return strings.TrimSpace(string(r[:71])) + "…"
		}
		return snippet
	}
	if author != "" {
		if source == model.SourceLinkedIn {
			return "LinkedIn post by " + author
		}
		return "Post on X by " + author
	}
	if source == model.SourceLinkedIn {
		return "Saved LinkedIn Post"
	}
	return "Saved X Post"
}

func extractHandleFromURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	if len(parts) > 0 && parts[0] != "" && parts[0] != "i" {
		return "@" + strings.TrimPrefix(parts[0], "@")
	}
	return ""
}

func stripBasicHTML(raw string) string {
	doc, err := ParseHTML([]byte("<div>" + raw + "</div>"))
	if err != nil {
		return ""
	}
	return normalizeSpace(nodeText(doc))
}
