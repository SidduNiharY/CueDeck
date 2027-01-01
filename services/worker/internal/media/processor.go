package media

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

// ProcessedImage is an optimized, resized image ready for object storage.
type ProcessedImage struct {
	Data        []byte
	ContentType string
	Extension   string
	Width       int
	Height      int
	Blurhash    string
}

// Processor downloads, validates, resizes, encodes, and blurhashes cover/media images.
type Processor struct {
	client      *http.Client
	userAgent   string
	maxWidth    int
	maxBytes    int64
	jpegQuality int
	format      string
}

// NewProcessor constructs a media Processor with safe defaults.
func NewProcessor(timeout time.Duration, userAgent string, maxWidth int, maxBytes int64, jpegQuality int, format string) *Processor {
	if timeout <= 0 {
		timeout = 15 * time.Second
	}
	if maxWidth <= 0 {
		maxWidth = 1200
	}
	if maxBytes <= 0 {
		maxBytes = 15 * 1024 * 1024
	}
	if jpegQuality < 10 || jpegQuality > 100 {
		jpegQuality = 82
	}
	return &Processor{
		client:      &http.Client{Timeout: timeout},
		userAgent:   userAgent,
		maxWidth:    maxWidth,
		maxBytes:    maxBytes,
		jpegQuality: jpegQuality,
		format:      strings.ToLower(strings.TrimSpace(format)),
	}
}

// DownloadAndProcess fetches a remote image URL, resizes it to <= maxWidth, encodes it,
// and computes its BlurHash placeholder.
func (p *Processor) DownloadAndProcess(ctx context.Context, rawURL string) (*ProcessedImage, error) {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return nil, fmt.Errorf("invalid image url: %q", rawURL)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u.String(), nil)
	if err != nil {
		return nil, fmt.Errorf("build image request: %w", err)
	}
	if p.userAgent != "" {
		req.Header.Set("User-Agent", p.userAgent)
	}
	req.Header.Set("Accept", "image/webp,image/avif,image/jpeg,image/png,image/*;q=0.8")

	resp, err := p.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch image: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("image host returned HTTP %d", resp.StatusCode)
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, p.maxBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read image body: %w", err)
	}
	if int64(len(data)) > p.maxBytes {
		return nil, fmt.Errorf("image exceeds max size (%d bytes)", p.maxBytes)
	}
	if len(data) == 0 {
		return nil, errors.New("image body is empty")
	}

	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	if strings.Contains(ct, "image/svg+xml") {
		return &ProcessedImage{
			Data:        data,
			ContentType: "image/svg+xml",
			Extension:   ".svg",
			Blurhash:    "",
		}, nil
	}

	return p.ProcessBytes(data)
}

// ProcessBytes decodes raster bytes (JPEG, PNG, GIF, WebP), resizes if wider than maxWidth,
// computes BlurHash, and encodes to the configured output format (pure-Go friendly).
func (p *Processor) ProcessBytes(data []byte) (*ProcessedImage, error) {
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("decode image: %w", err)
	}

	resized := ResizeToMaxWidth(img, p.maxWidth)
	bounds := resized.Bounds()

	bh, err := EncodeBlurhash(resized, 4, 3)
	if err != nil {
		bh = ""
	}

	// Pure-Go build defaults to high-quality compressed JPEG so CGO_ENABLED=0
	// builds succeed identically on macOS arm64 and Linux containers while
	// preserving accurate Content-Type headers. If a CGO WebP encoder is linked
	// via build tag (-tags webp), EncodeOptimizedWebP produces native WebP.
	if encoded, ok := encodeWebPIfAvailable(resized, float32(p.jpegQuality)); ok && p.format != "jpeg" {
		return &ProcessedImage{
			Data:        encoded,
			ContentType: "image/webp",
			Extension:   ".webp",
			Width:       bounds.Dx(),
			Height:      bounds.Dy(),
			Blurhash:    bh,
		}, nil
	}

	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, resized, &jpeg.Options{Quality: p.jpegQuality}); err != nil {
		return nil, fmt.Errorf("encode jpeg: %w", err)
	}
	return &ProcessedImage{
		Data:        buf.Bytes(),
		ContentType: "image/jpeg",
		Extension:   ".jpg",
		Width:       bounds.Dx(),
		Height:      bounds.Dy(),
		Blurhash:    bh,
	}, nil
}

// ResizeToMaxWidth downscales img proportionally if its width exceeds maxWidth.
func ResizeToMaxWidth(img image.Image, maxWidth int) image.Image {
	bounds := img.Bounds()
	w := bounds.Dx()
	h := bounds.Dy()
	if maxWidth <= 0 || w <= maxWidth || w == 0 || h == 0 {
		return img
	}

	newW := maxWidth
	newH := int(float64(h) * float64(maxWidth) / float64(w))
	if newH < 1 {
		newH = 1
	}

	dst := image.NewRGBA(image.Rect(0, 0, newW, newH))
	draw.CatmullRom.Scale(dst, dst.Bounds(), img, bounds, draw.Over, nil)
	return dst
}
