package media

import (
	"fmt"
	"hash/fnv"
	"html"
	"image"
	"image/color"
	"net/url"
	"strings"
	"unicode"

	"github.com/cuedeck/worker/internal/model"
)

// FallbackCoverInput configures a deterministic typographic cover card.
type FallbackCoverInput struct {
	ItemID          string
	SourceType      model.SourceType
	Title           string
	AuthorName      string
	AuthorHandle    string
	CanonicalURL    string
	DurationSeconds *int
	ReadTimeSeconds *int
}

type platformPalette struct {
	Label   string
	Accent  string
	Accent2 string
	BgStart string
	BgEnd   string
	Ink     string
	Muted   string
	Border  string
}

func paletteFor(source model.SourceType, seed uint64) platformPalette {
	// CueDeck "Quiet Studio" palettes with subtle deterministic tint variations.
	variants := []struct {
		bgStart, bgEnd string
	}{
		{"#121316", "#1B1E26"},
		{"#141217", "#1F1A24"},
		{"#101518", "#162229"},
		{"#151412", "#221F1A"},
	}
	v := variants[seed%uint64(len(variants))]

	switch source {
	case model.SourceYouTube, model.SourceYouTubeShort:
		label := "YOUTUBE"
		if source == model.SourceYouTubeShort {
			label = "SHORTS"
		}
		return platformPalette{
			Label:   label,
			Accent:  "#FF453A",
			Accent2: "#FF8A65",
			BgStart: v.bgStart,
			BgEnd:   v.bgEnd,
			Ink:     "#F5F5F7",
			Muted:   "#A1A1AA",
			Border:  "#2C2D33",
		}
	case model.SourceLinkedIn:
		return platformPalette{
			Label:   "LINKEDIN",
			Accent:  "#3898FF",
			Accent2: "#0A66C2",
			BgStart: v.bgStart,
			BgEnd:   v.bgEnd,
			Ink:     "#F5F5F7",
			Muted:   "#A1A1AA",
			Border:  "#27303D",
		}
	case model.SourceX:
		return platformPalette{
			Label:   "X THREAD",
			Accent:  "#E4E4E7",
			Accent2: "#71717A",
			BgStart: "#0D0D0F",
			BgEnd:   "#1A1A1E",
			Ink:     "#FAFAFA",
			Muted:   "#A1A1AA",
			Border:  "#2B2B30",
		}
	default:
		return platformPalette{
			Label:   "ARTICLE",
			Accent:  "#F59E0B",
			Accent2: "#D97706",
			BgStart: v.bgStart,
			BgEnd:   v.bgEnd,
			Ink:     "#F5F5F2",
			Muted:   "#A8A29E",
			Border:  "#2E2B26",
		}
	}
}

// GenerateFallbackCoverSVG creates a deterministic, crisp 1200x630 editorial SVG card
// and a companion blurhash string matching its palette.
func GenerateFallbackCoverSVG(in FallbackCoverInput) ([]byte, string) {
	seed := hashSeed(in.ItemID + "|" + in.Title + "|" + string(in.SourceType))
	p := paletteFor(in.SourceType, seed)

	title := strings.TrimSpace(in.Title)
	if title == "" {
		title = "Saved from " + domainFromURL(in.CanonicalURL)
	}
	lines := wrapText(title, 34, 3)

	author := strings.TrimSpace(in.AuthorName)
	if author == "" {
		author = strings.TrimSpace(in.AuthorHandle)
	}
	if author == "" {
		author = domainFromURL(in.CanonicalURL)
	}
	if author == "" {
		author = "CueDeck Library"
	}
	initials := authorInitials(author)
	domain := domainFromURL(in.CanonicalURL)
	metaPill := formatMetaPill(in.DurationSeconds, in.ReadTimeSeconds)

	// Deterministic subtle decorative ring placement.
	cx := 920 + int(seed%180)
	cy := 120 + int((seed>>8)%220)
	r1 := 240 + int((seed>>16)%90)
	r2 := 140 + int((seed>>24)%70)

	var titleSVG strings.Builder
	startY := 250
	if len(lines) == 1 {
		startY = 305
	} else if len(lines) == 2 {
		startY = 278
	}
	for i, line := range lines {
		y := startY + i*68
		fmt.Fprintf(&titleSVG,
			`    <text x="80" y="%d" fill="%s" font-family="Georgia, 'Instrument Serif', serif" font-size="56" font-weight="500" letter-spacing="-0.02em">%s</text>`+"\n",
			y, p.Ink, html.EscapeString(line),
		)
	}

	var pillSVG string
	if metaPill != "" {
		pillW := 36 + len(metaPill)*11
		pillX := 1120 - pillW
		pillSVG = fmt.Sprintf(
			`  <rect x="%d" y="64" width="%d" height="40" rx="20" fill="#FFFFFF" fill-opacity="0.06" stroke="%s" stroke-width="1"/>
  <text x="%d" y="90" text-anchor="middle" fill="%s" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="500" letter-spacing="0.04em">%s</text>`,
			pillX, pillW, p.Border, pillX+pillW/2, p.Ink, html.EscapeString(metaPill),
		)
	}

	subtitle := author
	if in.AuthorHandle != "" && !strings.EqualFold(in.AuthorHandle, author) {
		handle := in.AuthorHandle
		if !strings.HasPrefix(handle, "@") {
			handle = "@" + handle
		}
		subtitle = author + " · " + handle
	} else if domain != "" && !strings.EqualFold(domain, author) {
		subtitle = author + " · " + domain
	}

	badgeW := 48 + len(p.Label)*11
	svg := fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="%s">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%%" stop-color="%s"/>
      <stop offset="100%%" stop-color="%s"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%%" cy="50%%" r="50%%">
      <stop offset="0%%" stop-color="%s" stop-opacity="0.24"/>
      <stop offset="100%%" stop-color="%s" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#FFFFFF" stroke-opacity="0.035" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <circle cx="%d" cy="%d" r="%d" fill="url(#glow)"/>
  <circle cx="%d" cy="%d" r="%d" fill="none" stroke="%s" stroke-opacity="0.14" stroke-width="1.5"/>
  <rect x="24" y="24" width="1152" height="582" rx="24" fill="none" stroke="%s" stroke-width="1.5"/>
  <rect x="80" y="64" width="%d" height="40" rx="20" fill="%s" fill-opacity="0.14" stroke="%s" stroke-opacity="0.45" stroke-width="1"/>
  <circle cx="104" cy="84" r="5" fill="%s"/>
  <text x="120" y="90" fill="%s" font-family="ui-sans-serif, -apple-system, Inter, sans-serif" font-size="14" font-weight="600" letter-spacing="0.12em">%s</text>
%s
  <g>
%s  </g>
  <line x1="80" y1="486" x2="1120" y2="486" stroke="%s" stroke-width="1"/>
  <circle cx="108" cy="538" r="28" fill="%s" fill-opacity="0.18" stroke="%s" stroke-opacity="0.55" stroke-width="1.5"/>
  <text x="108" y="545" text-anchor="middle" fill="%s" font-family="ui-sans-serif, -apple-system, Inter, sans-serif" font-size="18" font-weight="600">%s</text>
  <text x="154" y="534" fill="%s" font-family="ui-sans-serif, -apple-system, Inter, sans-serif" font-size="21" font-weight="500">%s</text>
  <text x="154" y="560" fill="%s" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15">%s</text>
  <text x="1120" y="545" text-anchor="end" fill="%s" fill-opacity="0.65" font-family="ui-sans-serif, -apple-system, Inter, sans-serif" font-size="15" font-weight="600" letter-spacing="0.1em">CUEDECK</text>
</svg>
`,
		html.EscapeString(title),
		p.BgStart, p.BgEnd,
		p.Accent, p.Accent2,
		cx, cy, r1,
		cx, cy, r2, p.Accent,
		p.Border,
		badgeW, p.Accent, p.Accent,
		p.Accent, p.Ink, html.EscapeString(p.Label),
		pillSVG,
		titleSVG.String(),
		p.Border,
		p.Accent, p.Accent,
		p.Ink, html.EscapeString(initials),
		p.Ink, html.EscapeString(truncateRunes(subtitle, 46)),
		p.Muted, html.EscapeString(domain),
		p.Muted,
	)

	bh, _ := EncodeBlurhash(synthesizeSwatch(p.BgStart, p.BgEnd, p.Accent), 4, 3)
	return []byte(svg), bh
}

func synthesizeSwatch(bgStartHex, bgEndHex, accentHex string) image.Image {
	c1 := parseHexColor(bgStartHex)
	c2 := parseHexColor(bgEndHex)
	acc := parseHexColor(accentHex)

	const w, h = 16, 10
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			t := float64(x+y) / float64(w+h-2)
			r := lerpU8(c1.R, c2.R, t)
			g := lerpU8(c1.G, c2.G, t)
			b := lerpU8(c1.B, c2.B, t)
			// Blend a subtle glow in the upper-right quadrant.
			dx := float64(x) - float64(w)*0.8
			dy := float64(y) - float64(h)*0.25
			dist := (dx*dx + dy*dy) / 32.0
			glow := 0.28 / (1.0 + dist)
			img.SetRGBA(x, y, color.RGBA{
				R: lerpU8(r, acc.R, glow),
				G: lerpU8(g, acc.G, glow),
				B: lerpU8(b, acc.B, glow),
				A: 255,
			})
		}
	}
	return img
}

func parseHexColor(h string) color.RGBA {
	h = strings.TrimPrefix(strings.TrimSpace(h), "#")
	if len(h) != 6 {
		return color.RGBA{R: 20, G: 20, B: 24, A: 255}
	}
	var r, g, b uint8
	_, _ = fmt.Sscanf(h, "%02x%02x%02x", &r, &g, &b)
	return color.RGBA{R: r, G: g, B: b, A: 255}
}

func lerpU8(a, b uint8, t float64) uint8 {
	v := float64(a)*(1-t) + float64(b)*t
	if v < 0 {
		return 0
	}
	if v > 255 {
		return 255
	}
	return uint8(v + 0.5)
}

func hashSeed(s string) uint64 {
	h := fnv.New64a()
	_, _ = h.Write([]byte(s))
	return h.Sum64()
}

func wrapText(s string, maxChars, maxLines int) []string {
	words := strings.Fields(s)
	if len(words) == 0 {
		return []string{"Untitled"}
	}
	var lines []string
	var cur strings.Builder
	for i, w := range words {
		candidate := w
		if cur.Len() > 0 {
			candidate = cur.String() + " " + w
		}
		if len([]rune(candidate)) <= maxChars {
			cur.Reset()
			cur.WriteString(candidate)
			continue
		}
		if cur.Len() > 0 {
			lines = append(lines, cur.String())
			cur.Reset()
		}
		if len(lines) == maxLines-1 {
			remaining := strings.Join(words[i:], " ")
			lines = append(lines, truncateRunes(remaining, maxChars-1))
			return lines
		}
		cur.WriteString(truncateRunes(w, maxChars))
	}
	if cur.Len() > 0 && len(lines) < maxLines {
		lines = append(lines, cur.String())
	}
	return lines
}

func truncateRunes(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	if max <= 1 {
		return "…"
	}
	return strings.TrimSpace(string(r[:max-1])) + "…"
}

func authorInitials(name string) string {
	parts := strings.FieldsFunc(name, func(r rune) bool {
		return unicode.IsSpace(r) || r == '-' || r == '_' || r == '.'
	})
	if len(parts) == 0 {
		return "CD"
	}
	first := []rune(parts[0])
	if len(parts) == 1 {
		if len(first) >= 2 {
			return strings.ToUpper(string(first[:2]))
		}
		return strings.ToUpper(string(first[:1]))
	}
	last := []rune(parts[len(parts)-1])
	return strings.ToUpper(string([]rune{first[0], last[0]}))
}

func domainFromURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return "cuedeck.app"
	}
	return strings.TrimPrefix(strings.ToLower(u.Host), "www.")
}

func formatMetaPill(durationSec, readTimeSec *int) string {
	if durationSec != nil && *durationSec > 0 {
		d := *durationSec
		h := d / 3600
		m := (d % 3600) / 60
		s := d % 60
		if h > 0 {
			return fmt.Sprintf("%d:%02d:%02d", h, m, s)
		}
		return fmt.Sprintf("%d:%02d", m, s)
	}
	if readTimeSec != nil && *readTimeSec > 0 {
		mins := (*readTimeSec + 59) / 60
		if mins < 1 {
			mins = 1
		}
		return fmt.Sprintf("%d min read", mins)
	}
	return ""
}
