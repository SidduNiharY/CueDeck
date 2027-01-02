package extractors

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/cuedeck/worker/internal/model"
	"golang.org/x/net/html"
)

const (
	defaultReadWPM  = 220
	maxExcerptChars = 320
	maxHTMLBytes    = 8 * 1024 * 1024 // 8 MB
)

var (
	whitespaceRe = regexp.MustCompile(`\s+`)
	wordRe       = regexp.MustCompile(`[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*`)
	mdHeadingRe  = regexp.MustCompile(`(?m)^#{1,6}\s+`)
	mdLinkRe     = regexp.MustCompile(`\[([^\]]+)\]\([^)]+\)`)
)

// Result is the lightweight preview output produced by CueDeck v2 extractors.
type Result struct {
	SourceType      model.SourceType
	CanonicalURL    string
	Domain          string
	Title           string
	AuthorName      string
	AuthorHandle    string
	AuthorAvatarURL string
	CoverURL        string
	SavedExcerpt    string
	DurationSeconds *int
	ReadTimeSeconds *int
	Partial         bool
	PartialReason   string
}

// Fetcher wraps HTTP fetching with timeouts and a realistic User-Agent.
type Fetcher struct {
	client    *http.Client
	userAgent string
}

// NewFetcher constructs a Fetcher.
func NewFetcher(timeout time.Duration, userAgent string) *Fetcher {
	if timeout <= 0 {
		timeout = 20 * time.Second
	}
	return &Fetcher{
		client:    &http.Client{Timeout: timeout},
		userAgent: userAgent,
	}
}

// GetBytes performs an HTTP GET returning body bytes and the final resolved URL.
func (f *Fetcher) GetBytes(ctx context.Context, rawURL string, accept string) ([]byte, string, error) {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return nil, "", fmt.Errorf("invalid url: %q", rawURL)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return nil, "", err
	}
	if f.userAgent != "" {
		req.Header.Set("User-Agent", f.userAgent)
	}
	if accept != "" {
		req.Header.Set("Accept", accept)
	} else {
		req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
	}
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")

	resp, err := f.client.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, "", fmt.Errorf("HTTP %d from %s", resp.StatusCode, u.Host)
	}

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxHTMLBytes))
	if err != nil {
		return nil, "", err
	}
	return body, resp.Request.URL.String(), nil
}

// PageMeta holds extracted HTML OpenGraph / Twitter / canonical metadata.
type PageMeta struct {
	Title        string
	Description  string
	Author       string
	SiteName     string
	CanonicalURL string
	ImageURL     string
}

// ExtractPageMeta parses OpenGraph, Twitter Card, and standard <head> meta tags.
func ExtractPageMeta(doc *html.Node, baseURL string) PageMeta {
	var m PageMeta
	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.ElementNode {
			switch strings.ToLower(n.Data) {
			case "title":
				if m.Title == "" {
					m.Title = normalizeSpace(nodeText(n))
				}
			case "link":
				rel := strings.ToLower(getAttr(n, "rel"))
				if rel == "canonical" && m.CanonicalURL == "" {
					if href := getAttr(n, "href"); href != "" {
						m.CanonicalURL = resolveURL(baseURL, href)
					}
				}
			case "meta":
				prop := strings.ToLower(getAttr(n, "property"))
				name := strings.ToLower(getAttr(n, "name"))
				content := strings.TrimSpace(getAttr(n, "content"))
				if content == "" {
					break
				}
				switch {
				case prop == "og:title":
					m.Title = content
				case name == "twitter:title" && m.Title == "":
					m.Title = content
				case prop == "og:description":
					m.Description = content
				case (name == "description" || name == "twitter:description") && m.Description == "":
					m.Description = content
				case prop == "og:image" || prop == "og:image:secure_url":
					if m.ImageURL == "" {
						m.ImageURL = resolveURL(baseURL, content)
					}
				case (name == "twitter:image" || name == "twitter:image:src") && m.ImageURL == "":
					m.ImageURL = resolveURL(baseURL, content)
				case name == "author" || prop == "article:author":
					if m.Author == "" {
						m.Author = content
					}
				case prop == "og:site_name" && m.SiteName == "":
					m.SiteName = content
				case prop == "og:url" && m.CanonicalURL == "":
					m.CanonicalURL = resolveURL(baseURL, content)
				}
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(doc)
	return m
}

// ParseHTML parses UTF-8 HTML bytes into an x/net/html tree.
func ParseHTML(raw []byte) (*html.Node, error) {
	return html.Parse(bytes.NewReader(raw))
}

// ExtractBodyText pulls lightweight readable text from HTML (skipping scripts/nav/footer)
// solely to estimate reading time and produce a short plain-text saved_excerpt backup.
func ExtractBodyText(doc *html.Node) string {
	var sb strings.Builder
	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.ElementNode {
			switch strings.ToLower(n.Data) {
			case "script", "style", "noscript", "svg", "nav", "footer", "aside", "form", "iframe", "button", "head":
				return
			}
		} else if n.Type == html.TextNode {
			if t := strings.TrimSpace(n.Data); t != "" {
				sb.WriteString(t)
				sb.WriteByte(' ')
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(doc)
	return normalizeSpace(sb.String())
}

// EstimateReadTimeSeconds computes reading time assuming ~220 words per minute.
func EstimateReadTimeSeconds(text string) int {
	words := len(wordRe.FindAllString(text, -1))
	if words == 0 {
		return 60
	}
	secs := int(float64(words) / float64(defaultReadWPM) * 60.0)
	if secs < 30 {
		return 30
	}
	return secs
}

// BuildSavedExcerpt creates a clean 2-3 sentence (~300 char) plain-text backup excerpt.
func BuildSavedExcerpt(primary, fallback string) string {
	src := strings.TrimSpace(primary)
	if src == "" {
		src = strings.TrimSpace(fallback)
	}
	if src == "" {
		return ""
	}
	src = strings.ReplaceAll(src, "```", " ")
	src = strings.ReplaceAll(src, "**", "")
	src = strings.ReplaceAll(src, "__", "")
	src = strings.ReplaceAll(src, "`", "")
	src = mdHeadingRe.ReplaceAllString(src, "")
	src = mdLinkRe.ReplaceAllString(src, "$1")
	src = normalizeSpace(src)

	r := []rune(src)
	if len(r) <= maxExcerptChars {
		return src
	}
	cut := r[:maxExcerptChars]
	idx := strings.LastIndexAny(string(cut), " .!?,;:")
	if idx > maxExcerptChars/2 {
		return strings.TrimRight(string(cut)[:idx], ".,;: ") + "…"
	}
	return strings.TrimSpace(string(cut)) + "…"
}

// CanonicalizeURL strips noisy tracking query parameters while keeping meaningful ones.
func CanonicalizeURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return strings.TrimSpace(raw)
	}
	q := u.Query()
	for _, key := range []string{
		"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
		"ref", "ref_src", "ref_url", "fbclid", "gclid", "mc_cid", "mc_eid", "s", "t",
	} {
		q.Del(key)
	}
	u.RawQuery = q.Encode()
	u.Fragment = ""
	return u.String()
}

// DomainName returns the normalized hostname without leading "www.".
func DomainName(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" {
		return ""
	}
	return strings.TrimPrefix(strings.ToLower(u.Host), "www.")
}

func resolveURL(base, ref string) string {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return ""
	}
	bu, err := url.Parse(base)
	if err != nil {
		return ref
	}
	ru, err := url.Parse(ref)
	if err != nil {
		return ref
	}
	return bu.ResolveReference(ru).String()
}

func getAttr(n *html.Node, name string) string {
	for _, a := range n.Attr {
		if strings.EqualFold(a.Key, name) {
			return a.Val
		}
	}
	return ""
}

func nodeText(n *html.Node) string {
	var sb strings.Builder
	var walk func(*html.Node)
	walk = func(cur *html.Node) {
		if cur.Type == html.TextNode {
			sb.WriteString(cur.Data)
		}
		for c := cur.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(n)
	return sb.String()
}

func normalizeSpace(s string) string {
	return strings.TrimSpace(whitespaceRe.ReplaceAllString(s, " "))
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}
