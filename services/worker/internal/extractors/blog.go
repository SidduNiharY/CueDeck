package extractors

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/cuedeck/worker/internal/model"
	"golang.org/x/net/html"
)

var (
	blankLinesRe = regexp.MustCompile(`\n{3,}`)
	noisyClassRe = regexp.MustCompile(`(?i)(nav|menu|sidebar|footer|header|comment|advert|promo|cookie|popup|modal|newsletter|share|social|related|breadcrumb)`)
)

// BlogExtractor fetches HTML (or uses rawHtml from the browser extension) and converts
// the main article content into clean offline Reader Markdown.
type BlogExtractor struct {
	fetcher *Fetcher
}

// NewBlogExtractor constructs a BlogExtractor.
func NewBlogExtractor(fetcher *Fetcher) *BlogExtractor {
	return &BlogExtractor{fetcher: fetcher}
}

// Extract processes a blog/article URL or pre-captured rawHtml snapshot.
func (e *BlogExtractor) Extract(ctx context.Context, job model.IngestJob) (*Result, error) {
	finalURL := CanonicalizeURL(job.URL)
	var rawHTML []byte
	if strings.TrimSpace(job.RawHTML) != "" {
		rawHTML = []byte(job.RawHTML)
	} else {
		body, fetchedURL, err := e.fetcher.GetBytes(ctx, job.URL, "")
		if err != nil {
			// Graceful fallback if rawText was provided alongside a blocked URL.
			if strings.TrimSpace(job.RawText) != "" {
				md := strings.TrimSpace(job.RawText)
				rt := EstimateReadTimeSeconds(md)
				return &Result{
					SourceType:      model.SourceBlog,
					CanonicalURL:    finalURL,
					Title:           firstNonEmpty(job.Title, domainName(finalURL)),
					AuthorName:      firstNonEmpty(job.AuthorName, domainName(finalURL)),
					CoverURL:        job.CoverURL,
					PreviewExcerpt:  BuildExcerpt(md, job.Title),
					ReadTimeSeconds: &rt,
					ReaderMarkdown:  md,
					Partial:         true,
					PartialReason:   err.Error(),
				}, nil
			}
			return nil, fmt.Errorf("fetch article: %w", err)
		}
		rawHTML = body
		if fetchedURL != "" {
			finalURL = CanonicalizeURL(fetchedURL)
		}
	}

	doc, err := ParseHTML(rawHTML)
	if err != nil {
		return nil, fmt.Errorf("parse article html: %w", err)
	}

	meta := ExtractPageMeta(doc, finalURL)
	if meta.CanonicalURL != "" {
		finalURL = CanonicalizeURL(meta.CanonicalURL)
	}

	md := ExtractReaderMarkdown(doc, finalURL)
	if md == "" && strings.TrimSpace(job.RawText) != "" {
		md = strings.TrimSpace(job.RawText)
	}
	if md == "" {
		md = meta.Description
	}

	rt := EstimateReadTimeSeconds(md)
	title := firstNonEmpty(job.Title, meta.Title, domainName(finalURL))
	author := firstNonEmpty(job.AuthorName, meta.Author, meta.SiteName, domainName(finalURL))
	cover := firstNonEmpty(job.CoverURL, meta.ImageURL)

	res := &Result{
		SourceType:      model.SourceBlog,
		CanonicalURL:    finalURL,
		Title:           title,
		AuthorName:      author,
		CoverURL:        cover,
		PreviewExcerpt:  BuildExcerpt(meta.Description, md),
		ReadTimeSeconds: &rt,
		ReaderMarkdown:  md,
	}
	if res.PreviewExcerpt == "" {
		res.PreviewExcerpt = BuildExcerpt(md, title)
	}
	if len(md) < 80 {
		res.Partial = true
		res.PartialReason = "minimal article content extracted"
	}
	return res, nil
}

// ExtractReaderMarkdown locates the highest-scoring article node and renders clean Markdown.
func ExtractReaderMarkdown(doc *html.Node, baseURL string) string {
	best := findMainContentNode(doc)
	if best == nil {
		return ""
	}
	var sb strings.Builder
	renderMarkdown(best, baseURL, &sb, 0)
	out := strings.TrimSpace(blankLinesRe.ReplaceAllString(sb.String(), "\n\n"))
	return out
}

func findMainContentNode(doc *html.Node) *html.Node {
	var best *html.Node
	bestScore := -1

	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.ElementNode {
			tag := strings.ToLower(n.Data)
			if isSkippedTag(tag) {
				return
			}
			if tag == "article" || tag == "main" || tag == "section" || tag == "div" {
				score := scoreContentNode(n)
				if score > bestScore {
					bestScore = score
					best = n
				}
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(doc)
	return best
}

func scoreContentNode(n *html.Node) int {
	tag := strings.ToLower(n.Data)
	score := 0
	switch tag {
	case "article":
		score += 40
	case "main":
		score += 30
	case "section":
		score += 10
	}

	ident := getAttr(n, "class") + " " + getAttr(n, "id")
	if noisyClassRe.MatchString(ident) {
		score -= 45
	}
	if strings.Contains(strings.ToLower(ident), "article") ||
		strings.Contains(strings.ToLower(ident), "post-content") ||
		strings.Contains(strings.ToLower(ident), "entry-content") ||
		strings.Contains(strings.ToLower(ident), "prose") {
		score += 25
	}

	var pCount, textLen, linkLen int
	var count func(*html.Node, bool)
	count = func(cur *html.Node, inLink bool) {
		if cur.Type == html.ElementNode {
			t := strings.ToLower(cur.Data)
			if isSkippedTag(t) {
				return
			}
			if t == "p" || t == "pre" || t == "blockquote" || t == "li" {
				pCount++
			}
			if t == "a" {
				inLink = true
			}
		} else if cur.Type == html.TextNode {
			l := len(strings.TrimSpace(cur.Data))
			textLen += l
			if inLink {
				linkLen += l
			}
		}
		for c := cur.FirstChild; c != nil; c = c.NextSibling {
			count(c, inLink)
		}
	}
	count(n, false)

	if textLen < 40 {
		return -100
	}
	// Favor dense prose paragraphs and penalize link-heavy navigation containers.
	linkDensity := float64(linkLen) / float64(textLen)
	score += pCount * 8
	score += textLen / 40
	if linkDensity > 0.5 {
		score -= 60
	}
	return score
}

func isSkippedTag(tag string) bool {
	switch tag {
	case "script", "style", "noscript", "svg", "nav", "footer", "aside", "form", "iframe", "button":
		return true
	}
	return false
}

func renderMarkdown(n *html.Node, baseURL string, sb *strings.Builder, listDepth int) {
	if n.Type == html.TextNode {
		text := whitespaceRe.ReplaceAllString(n.Data, " ")
		sb.WriteString(text)
		return
	}
	if n.Type != html.ElementNode {
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			renderMarkdown(c, baseURL, sb, listDepth)
		}
		return
	}

	tag := strings.ToLower(n.Data)
	if isSkippedTag(tag) {
		return
	}
	ident := getAttr(n, "class") + " " + getAttr(n, "id")
	if tag == "div" && noisyClassRe.MatchString(ident) && len(normalizeSpace(nodeText(n))) < 400 {
		return
	}

	switch tag {
	case "h1", "h2", "h3", "h4", "h5", "h6":
		level := int(tag[1] - '0')
		text := normalizeSpace(nodeText(n))
		if text != "" {
			sb.WriteString("\n\n")
			sb.WriteString(strings.Repeat("#", level))
			sb.WriteString(" ")
			sb.WriteString(text)
			sb.WriteString("\n\n")
		}
	case "p":
		var inner strings.Builder
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			renderMarkdown(c, baseURL, &inner, listDepth)
		}
		if t := strings.TrimSpace(inner.String()); t != "" {
			sb.WriteString("\n\n")
			sb.WriteString(t)
			sb.WriteString("\n\n")
		}
	case "br":
		sb.WriteString("\n")
	case "hr":
		sb.WriteString("\n\n---\n\n")
	case "strong", "b":
		t := normalizeSpace(nodeText(n))
		if t != "" {
			sb.WriteString("**" + t + "**")
		}
	case "em", "i":
		t := normalizeSpace(nodeText(n))
		if t != "" {
			sb.WriteString("*" + t + "*")
		}
	case "code":
		if n.Parent != nil && strings.EqualFold(n.Parent.Data, "pre") {
			sb.WriteString(nodeText(n))
		} else if t := strings.TrimSpace(nodeText(n)); t != "" {
			sb.WriteString("`" + t + "`")
		}
	case "pre":
		code := strings.TrimRight(nodeText(n), "\n")
		if code != "" {
			lang := extractCodeLang(n)
			sb.WriteString("\n\n```" + lang + "\n" + code + "\n```\n\n")
		}
	case "blockquote":
		var inner strings.Builder
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			renderMarkdown(c, baseURL, &inner, listDepth)
		}
		lines := strings.Split(strings.TrimSpace(inner.String()), "\n")
		if len(lines) > 0 && strings.TrimSpace(inner.String()) != "" {
			sb.WriteString("\n\n")
			for _, line := range lines {
				sb.WriteString("> " + strings.TrimSpace(line) + "\n")
			}
			sb.WriteString("\n")
		}
	case "a":
		href := resolveURL(baseURL, getAttr(n, "href"))
		label := normalizeSpace(nodeText(n))
		if label == "" {
			label = href
		}
		if href != "" && (strings.HasPrefix(href, "http://") || strings.HasPrefix(href, "https://")) {
			sb.WriteString(fmt.Sprintf("[%s](%s)", label, href))
		} else {
			sb.WriteString(label)
		}
	case "img":
		src := resolveURL(baseURL, firstNonEmpty(getAttr(n, "src"), getAttr(n, "data-src")))
		alt := normalizeSpace(getAttr(n, "alt"))
		if src != "" {
			sb.WriteString(fmt.Sprintf("\n\n![%s](%s)\n\n", alt, src))
		}
	case "ul", "ol":
		sb.WriteString("\n\n")
		idx := 1
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			if c.Type == html.ElementNode && strings.EqualFold(c.Data, "li") {
				var inner strings.Builder
				for li := c.FirstChild; li != nil; li = li.NextSibling {
					renderMarkdown(li, baseURL, &inner, listDepth+1)
				}
				txt := strings.TrimSpace(inner.String())
				if txt != "" {
					prefix := strings.Repeat("  ", listDepth)
					if tag == "ol" {
						fmt.Fprintf(sb, "%s%d. %s\n", prefix, idx, txt)
						idx++
					} else {
						fmt.Fprintf(sb, "%s- %s\n", prefix, txt)
					}
				}
			}
		}
		sb.WriteString("\n")
	default:
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			renderMarkdown(c, baseURL, sb, listDepth)
		}
	}
}

func extractCodeLang(pre *html.Node) string {
	for c := pre.FirstChild; c != nil; c = c.NextSibling {
		if c.Type == html.ElementNode && strings.EqualFold(c.Data, "code") {
			cls := getAttr(c, "class")
			for _, tok := range strings.Fields(cls) {
				if strings.HasPrefix(tok, "language-") {
					return strings.TrimPrefix(tok, "language-")
				}
				if strings.HasPrefix(tok, "lang-") {
					return strings.TrimPrefix(tok, "lang-")
				}
			}
		}
	}
	return ""
}
