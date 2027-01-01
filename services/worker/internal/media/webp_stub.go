//go:build !cgo_webp

package media

import "image"

// encodeWebPIfAvailable is a zero-CGO stub allowing clean builds on macOS & Linux.
// When CGO libwebp is unavailable, Processor encodes compact JPEG with matching
// Content-Type image/jpeg.
func encodeWebPIfAvailable(_ image.Image, _ float32) ([]byte, bool) {
	return nil, false
}
