package media

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"strings"
	"testing"

	"github.com/cuedeck/worker/internal/model"
)

func makeTestImage(w, h int) image.Image {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.SetRGBA(x, y, color.RGBA{
				R: uint8((x * 255) / w),
				G: uint8((y * 255) / h),
				B: 160,
				A: 255,
			})
		}
	}
	return img
}

func TestEncodeBlurhashDeterministicAndValid(t *testing.T) {
	img := makeTestImage(128, 72)
	h1, err := EncodeBlurhash(img, 4, 3)
	if err != nil {
		t.Fatalf("EncodeBlurhash failed: %v", err)
	}
	h2, err := EncodeBlurhash(img, 4, 3)
	if err != nil {
		t.Fatalf("EncodeBlurhash second call failed: %v", err)
	}
	if h1 != h2 {
		t.Fatalf("blurhash not deterministic: %q vs %q", h1, h2)
	}
	wantLen := 4 + 2*4*3
	if len(h1) != wantLen {
		t.Fatalf("expected blurhash length %d, got %d (%q)", wantLen, len(h1), h1)
	}
	for i := 0; i < len(h1); i++ {
		if !strings.ContainsRune(blurhashAlphabet, rune(h1[i])) {
			t.Fatalf("invalid base83 char %q in blurhash %q", h1[i], h1)
		}
	}
}

func TestGenerateFallbackCoverSVGMinimalV2(t *testing.T) {
	readSec := 480
	in := FallbackCoverInput{
		ItemID:          "item-42",
		SourceType:      model.SourceOther,
		Title:           "Scaling PostgreSQL & RabbitMQ <Without Pain>",
		Domain:          "docs.cuedeck.app",
		AuthorName:      "Jordan Patel",
		CanonicalURL:    "https://docs.cuedeck.app/scaling",
		ReadTimeSeconds: &readSec,
	}

	svg1, bh1 := GenerateFallbackCoverSVG(in)
	svg2, bh2 := GenerateFallbackCoverSVG(in)

	if !bytes.Equal(svg1, svg2) || bh1 != bh2 {
		t.Fatal("fallback cover generation must be deterministic")
	}
	s := string(svg1)
	if !strings.HasPrefix(s, "<svg ") || !strings.Contains(s, "LINK") {
		t.Fatalf("unexpected SVG header/badge for other source")
	}
	if !strings.Contains(s, "docs.cuedeck.app") {
		t.Errorf("expected domain rendered in minimal fallback card")
	}
	if !strings.Contains(s, "8 min read") {
		t.Errorf("expected read-time pill in SVG")
	}
	if !strings.Contains(s, "&lt;Without Pain&gt;") || !strings.Contains(s, "&amp;") {
		t.Errorf("expected XML escaping of special characters in title")
	}
	if len(bh1) != 28 {
		t.Errorf("expected valid 28-char blurhash, got %q", bh1)
	}
}

func TestProcessorResizeAndEncode(t *testing.T) {
	var buf bytes.Buffer
	if err := png.Encode(&buf, makeTestImage(2400, 1200)); err != nil {
		t.Fatalf("encode png fixture: %v", err)
	}

	proc := NewProcessor(0, "test", 1200, 5*1024*1024, 82, "auto")
	out, err := proc.ProcessBytes(buf.Bytes())
	if err != nil {
		t.Fatalf("ProcessBytes failed: %v", err)
	}
	if out.Width != 1200 || out.Height != 600 {
		t.Errorf("expected resized 1200x600, got %dx%d", out.Width, out.Height)
	}
	if len(out.Data) == 0 {
		t.Error("expected non-empty encoded image bytes")
	}
	if out.Extension == "" || out.ContentType == "" {
		t.Errorf("expected extension and contentType set, got %q / %q", out.Extension, out.ContentType)
	}
	if len(out.Blurhash) != 28 {
		t.Errorf("expected valid blurhash, got %q", out.Blurhash)
	}
}
