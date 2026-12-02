package library

import (
	"bytes"
	"encoding/binary"
	"hash/crc32"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"image/png"
	"math/rand/v2"
	"os"
	"testing"
)

func encodeJPEG(t *testing.T, img image.Image, q int) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, &jpeg.Options{Quality: q}); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// noise is an image JPEG compresses badly.
func noise(w, h int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	r := rand.New(rand.NewPCG(1, 2))
	for i := range img.Pix {
		img.Pix[i] = byte(r.IntN(256))
	}
	return img
}

func decodeJPEG(t *testing.T, b []byte) image.Image {
	t.Helper()
	img, format, err := image.Decode(bytes.NewReader(b))
	if err != nil || format != "jpeg" {
		t.Fatalf("prepared copy is %q: %v", format, err)
	}
	return img
}

func TestPrepareImageOversizedJPEG(t *testing.T) {
	// A 5120-pixel photo of more than 5 MB.
	src := encodeJPEG(t, noise(5120, 2880), 95)
	if len(src) <= 5<<20 {
		t.Fatalf("fixture is %d bytes, want more than 5 MB", len(src))
	}
	out, err := PrepareImage(bytes.NewReader(src))
	if err != nil {
		t.Fatal(err)
	}
	if len(out) > 5<<20 {
		t.Fatalf("prepared copy is %d bytes", len(out))
	}
	b := decodeJPEG(t, out).Bounds()
	if max(b.Dx(), b.Dy()) > maxImageEdge || b.Dx() < b.Dy() {
		t.Fatalf("prepared copy is %dx%d", b.Dx(), b.Dy())
	}
}

func TestPrepareImageStepsDown(t *testing.T) {
	// A tight limit lowers the quality, then the size.
	src := encodeJPEG(t, noise(600, 400), 95)
	out, err := prepareImage(bytes.NewReader(src), 512, 20<<10)
	if err != nil {
		t.Fatal(err)
	}
	if len(out) > 20<<10 {
		t.Fatalf("prepared copy is %d bytes", len(out))
	}
	if b := decodeJPEG(t, out).Bounds(); b.Dx() >= 512 {
		t.Fatalf("not scaled further: %dx%d", b.Dx(), b.Dy())
	}
	if _, err := prepareImage(bytes.NewReader(src), 512, 100); err == nil {
		t.Fatal("an impossible limit was met")
	}
}

func TestPrepareImageTransparentPNG(t *testing.T) {
	img := image.NewNRGBA(image.Rect(0, 0, 5000, 100))
	img.Set(0, 0, color.NRGBA{R: 255, A: 255})
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	out, err := PrepareImage(&b)
	if err != nil {
		t.Fatal(err)
	}
	got := decodeJPEG(t, out)
	if got.Bounds().Dx() != maxImageEdge || got.Bounds().Dy() != 81 {
		t.Fatalf("prepared copy is %v", got.Bounds())
	}
	// Transparent pixels come out white.
	if r, g, bl, _ := got.At(2000, 40).RGBA(); r>>8 < 240 || g>>8 < 240 || bl>>8 < 240 {
		t.Fatalf("background is %d,%d,%d", r>>8, g>>8, bl>>8)
	}
}

func TestPrepareImageWebP(t *testing.T) {
	src, err := os.ReadFile("testdata/blue-purple-pink.lossy.webp")
	if err != nil {
		t.Fatal(err)
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(src))
	if err != nil {
		t.Fatal(err)
	}
	out, err := PrepareImage(bytes.NewReader(src))
	if err != nil {
		t.Fatal(err)
	}
	if b := decodeJPEG(t, out).Bounds(); b.Dx() != cfg.Width || b.Dy() != cfg.Height {
		t.Fatalf("prepared copy is %v, want %dx%d", b, cfg.Width, cfg.Height)
	}
}

func TestPrepareImageRefuses(t *testing.T) {
	var g bytes.Buffer
	if err := gif.Encode(&g, image.NewPaletted(image.Rect(0, 0, 10, 10), color.Palette{color.Black, color.White}), nil); err != nil {
		t.Fatal(err)
	}
	if _, err := PrepareImage(&g); err == nil {
		t.Error("GIF converted")
	}
	if _, err := PrepareImage(bytes.NewReader(pngHeader(8000, 6000))); err == nil {
		t.Error("48M-pixel image converted")
	}
	if _, err := PrepareImage(bytes.NewReader([]byte("not an image"))); err == nil {
		t.Error("garbage converted")
	}
}

// pngHeader is the start of a PNG of w×h pixels: enough for DecodeConfig.
func pngHeader(w, h uint32) []byte {
	var b bytes.Buffer
	b.WriteString("\x89PNG\r\n\x1a\n")
	ihdr := make([]byte, 13)
	binary.BigEndian.PutUint32(ihdr[0:], w)
	binary.BigEndian.PutUint32(ihdr[4:], h)
	ihdr[8], ihdr[9] = 8, 6 // 8-bit RGBA
	chunk := append([]byte("IHDR"), ihdr...)
	_ = binary.Write(&b, binary.BigEndian, uint32(len(ihdr)))
	b.Write(chunk)
	_ = binary.Write(&b, binary.BigEndian, crc32.ChecksumIEEE(chunk))
	return b.Bytes()
}

func TestJPEGName(t *testing.T) {
	for in, want := range map[string]string{"kış.webp": "kış.jpg", "a.b.png": "a.b.jpg", "photo": "photo.jpg", ".png": "image.jpg"} {
		if got := jpegName(in); got != want {
			t.Errorf("jpegName(%q) = %q, want %q", in, got, want)
		}
	}
}
