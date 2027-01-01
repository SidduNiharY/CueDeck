package extractors

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"

	"github.com/cuedeck/worker/internal/model"
)

// SocialExtractor handles LinkedIn and X (Twitter) captures, preferring browser extension
// DOM payloads (rawText, authorName, mediaUrls) with OpenGraph/oEmbed fallback.
type SocialExtractor struct {
	fetcher *Fetcher
}

// NewSocialExtractor constructs a SocialExtractor.
func NewSocialExtractor(fetcher *Fetcher) *SocialExtractor {
	return &SocialExtractor{fetcher: fetcher}
}

// Extract enriches a LinkedIn or X item.
func (e *SocialExtractor) Extract(ctx context.Context, job model.IngestJob) (*Result, error) {
	source := job.SourceType
	if source != model.SourceLinkedIn && source != model.SourceX {
		source = DetectSourceType(job.URL)
	}
	canonical := CanonicalizeURL(job.URL)

	res := &Result{
		SourceType:      source,
		CanonicalURL:    canonical,
		Title:           strings.TrimSpace(job.Title),
		AuthorName:      strings.TrimSpace(job.AuthorName),
		AuthorHandle:    strings.TrimSpace(job.AuthorHandle),
		AuthorAvatarURL: strings.TrimSpace(job.AuthorAvatarURL),
		CoverURL:        strings.TrimSpace(job.CoverURL),
		MediaURLs:       uniqueStrings(job.MediaURLs),
	}

	// Primary path: Browser Extension DOM snapshot payload.
	if rawText := strings.TrimSpace(job.RawText); rawText != "" {
		res.ReaderMarkdown = formatSocialMarkdown(source, rawText, res.AuthorName, res.AuthorHandle)
		rt := EstimateReadTimeSeconds(rawText)
		res.ReadTimeSeconds = &rt
		res.PreviewExcerpt = BuildExcerpt(rawText, res.Title)
		if res.Title == "" {
			res.Title = deriveSocialTitle(source, res.AuthorName, rawText)
		}
		if res.CoverURL == "" && len(res.MediaURLs) > 0 {
			res.CoverURL = res.MediaURLs[0]
		}
		return res, nil
	}

	// Fallback path for X: public oEmbed endpoint (no API key required).
	if source == model.SourceX {
		if oe, err := e.fetchXOEmbed(ctx, canonical); err == nil {
			res.AuthorName = firstNonEmpty(res.AuthorName, oe.AuthorName)
			if res.AuthorHandle == "" && oe.AuthorURL != "" {
				res.AuthorHandle = extractHandleFromURL(oe.AuthorURL)
			}
			text := stripBasicHTML(oe.HTML)
			if text != "" {
				res.ReaderMarkdown = formatSocialMarkdown(source, text, res.AuthorName, res.AuthorHandle)
				rt := EstimateReadTimeSeconds(text)
				res.ReadTimeSeconds = &rt
				res.PreviewExcerpt = BuildExcerpt(text, res.Title)
			}
		}
	}

	// Fallback path: OpenGraph meta extraction from rawHtml or live URL.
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
			if res.PreviewExcerpt == "" {
				res.PreviewExcerpt = BuildExcerpt(meta.Description, res.Title)
			}
			if res.ReaderMarkdown == "" && meta.Description != "" {
				res.ReaderMarkdown = formatSocialMarkdown(source, meta.Description, res.AuthorName, res.AuthorHandle)
				rt := EstimateReadTimeSeconds(meta.Description)
				res.ReadTimeSeconds = &rt
			}
		}
	}

	if res.CoverURL == "" && len(res.MediaURLs) > 0 {
		res.CoverURL = res.MediaURLs[0]
	}

	if res.AuthorHandle == "" && source == model.SourceX {
		res.AuthorHandle = extractHandleFromURL(canonical)
	}
	if res.Title == "" {
		res.Title = deriveSocialTitle(source, res.AuthorName, res.PreviewExcerpt)
	}
	if res.ReaderMarkdown == "" {
		// LinkedIn/X login walls often block anonymous HTTP fetches; mark partial
		// cleanly so fallback typographic cover still renders beautifully.
		res.Partial = true
		res.PartialReason = "saved URL-only without DOM snapshot; login wall limited server preview"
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

func formatSocialMarkdown(source model.SourceType, rawText, author, handle string) string {
	text := strings.TrimSpace(rawText)
	if text == "" {
		return ""
	}
	// Preserve multi-tweet threads cleanly separated by horizontal rules when delimited.
	if source == model.SourceX && strings.Contains(text, "\n---\n") {
		parts := strings.Split(text, "\n---\n")
		var clean []string
		for _, p := range parts {
			if t := strings.TrimSpace(p); t != "" {
				clean = append(clean, t)
			}
		}
		return strings.Join(clean, "\n\n---\n\n")
	}
	_ = author
	_ = handle
	return text
}

func deriveSocialTitle(source model.SourceType, author, body string) string {
	snippet := BuildExcerpt(body, "")
	if len([]rune(snippet)) > 72 {
		snippet = strings.TrimSpace(string([]rune(snippet)[:71])) + "…"
	}
	if snippet != "" {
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
	return "Saved X Thread"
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
