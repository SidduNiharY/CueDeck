package media

import (
	"errors"
	"image"
	"math"
	"strings"
)

const blurhashAlphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~"

// EncodeBlurhash computes a spec-compliant BlurHash string for img using
// (xComponents, yComponents) cosine basis components (each in [1, 9]).
func EncodeBlurhash(img image.Image, xComponents, yComponents int) (string, error) {
	if img == nil {
		return "", errors.New("blurhash: image is nil")
	}
	if xComponents < 1 || xComponents > 9 || yComponents < 1 || yComponents > 9 {
		return "", errors.New("blurhash: components must be between 1 and 9")
	}

	bounds := img.Bounds()
	w := bounds.Dx()
	h := bounds.Dy()
	if w <= 0 || h <= 0 {
		return "", errors.New("blurhash: empty image")
	}

	// Downsample into a small buffer for fast deterministic DCT computation.
	sampleW, sampleH := w, h
	const maxSample = 64
	if sampleW > maxSample {
		sampleW = maxSample
	}
	if sampleH > maxSample {
		sampleH = maxSample
	}

	rgb := make([][3]float64, sampleW*sampleH)
	for sy := 0; sy < sampleH; sy++ {
		py := bounds.Min.Y + (sy*h)/sampleH
		for sx := 0; sx < sampleW; sx++ {
			px := bounds.Min.X + (sx*w)/sampleW
			r16, g16, b16, _ := img.At(px, py).RGBA()
			rgb[sy*sampleW+sx] = [3]float64{
				srgbToLinear(float64(r16) / 65535.0),
				srgbToLinear(float64(g16) / 65535.0),
				srgbToLinear(float64(b16) / 65535.0),
			}
		}
	}

	factors := make([][3]float64, 0, xComponents*yComponents)
	for j := 0; j < yComponents; j++ {
		for i := 0; i < xComponents; i++ {
			norm := 2.0
			if i == 0 && j == 0 {
				norm = 1.0
			}
			var r, g, b float64
			for y := 0; y < sampleH; y++ {
				cosY := math.Cos(math.Pi * float64(j) * float64(y) / float64(sampleH))
				for x := 0; x < sampleW; x++ {
					basis := norm * math.Cos(math.Pi*float64(i)*float64(x)/float64(sampleW)) * cosY
					p := rgb[y*sampleW+x]
					r += basis * p[0]
					g += basis * p[1]
					b += basis * p[2]
				}
			}
			scale := 1.0 / float64(sampleW*sampleH)
			factors = append(factors, [3]float64{r * scale, g * scale, b * scale})
		}
	}

	dc := factors[0]
	ac := factors[1:]

	var sb strings.Builder
	sizeFlag := (xComponents - 1) + (yComponents-1)*9
	sb.WriteString(encodeBase83(sizeFlag, 1))

	var maxAC float64
	if len(ac) > 0 {
		for _, c := range ac {
			for k := 0; k < 3; k++ {
				if v := math.Abs(c[k]); v > maxAC {
					maxAC = v
				}
			}
		}
		quantizedMax := int(math.Max(0, math.Min(82, math.Floor(maxAC*166-0.5))))
		maxAC = float64(quantizedMax+1) / 166.0
		sb.WriteString(encodeBase83(quantizedMax, 1))
	} else {
		maxAC = 1.0
		sb.WriteString(encodeBase83(0, 1))
	}

	sb.WriteString(encodeBase83(encodeDC(dc), 4))
	for _, c := range ac {
		sb.WriteString(encodeBase83(encodeAC(c, maxAC), 2))
	}

	return sb.String(), nil
}

func srgbToLinear(v float64) float64 {
	if v <= 0.04045 {
		return v / 12.92
	}
	return math.Pow((v+0.055)/1.055, 2.4)
}

func linearToSRGB(v float64) int {
	if v < 0 {
		v = 0
	} else if v > 1 {
		v = 1
	}
	if v <= 0.0031308 {
		return int(v*12.92*255.0 + 0.5)
	}
	return int((1.055*math.Pow(v, 1.0/2.4)-0.055)*255.0 + 0.5)
}

func signPow(val, exp float64) float64 {
	p := math.Pow(math.Abs(val), exp)
	if val < 0 {
		return -p
	}
	return p
}

func encodeDC(c [3]float64) int {
	r := linearToSRGB(c[0])
	g := linearToSRGB(c[1])
	b := linearToSRGB(c[2])
	return (r << 16) + (g << 8) + b
}

func encodeAC(c [3]float64, maxVal float64) int {
	qr := clampInt(int(math.Floor(signPow(c[0]/maxVal, 0.5)*9.0+9.5)), 0, 18)
	qg := clampInt(int(math.Floor(signPow(c[1]/maxVal, 0.5)*9.0+9.5)), 0, 18)
	qb := clampInt(int(math.Floor(signPow(c[2]/maxVal, 0.5)*9.0+9.5)), 0, 18)
	return qr*19*19 + qg*19 + qb
}

func encodeBase83(val, length int) string {
	buf := make([]byte, length)
	for i := 1; i <= length; i++ {
		digit := (val / intPow(83, length-i)) % 83
		if digit < 0 {
			digit = 0
		}
		buf[i-1] = blurhashAlphabet[digit]
	}
	return string(buf)
}

func intPow(base, exp int) int {
	res := 1
	for i := 0; i < exp; i++ {
		res *= base
	}
	return res
}

func clampInt(v, minV, maxV int) int {
	if v < minV {
		return minV
	}
	if v > maxV {
		return maxV
	}
	return v
}
