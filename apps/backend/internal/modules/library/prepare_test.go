package library

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"math/rand/v2"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// The image engine itself is tested in internal/platform/imageprep; these
// cover the library's use of it.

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

func TestPrepareImageOversizedJPEG(t *testing.T) {
	src := encodeJPEG(t, noise(5120, 2880), 95)
	if len(src) <= 5<<20 {
		t.Fatalf("fixture is %d bytes, want more than 5 MB", len(src))
	}
	out, err := PrepareImage(context.Background(), bytes.NewReader(src))
	if err != nil {
		t.Fatal(err)
	}
	if len(out.Data) > 5<<20 || out.MIME != "image/jpeg" {
		t.Fatalf("prepared copy is %s of %d bytes", out.MIME, len(out.Data))
	}
	if max(out.Width, out.Height) > maxImageEdge || out.Width < out.Height {
		t.Fatalf("prepared copy is %dx%d", out.Width, out.Height)
	}
}

func TestPrepareImageRefusesGIF(t *testing.T) {
	var g bytes.Buffer
	if err := gif.Encode(&g, image.NewPaletted(image.Rect(0, 0, 10, 10), color.Palette{color.Black, color.White}), nil); err != nil {
		t.Fatal(err)
	}
	if _, err := PrepareImage(context.Background(), &g); err == nil {
		t.Error("GIF converted")
	}
}

func i32(v int32) *int32 { return &v }

func TestCheckWhatsAppImages(t *testing.T) {
	img := func(mime string, size int64, w, h *int32) db.MediaAsset {
		return db.MediaAsset{Name: "x", Kind: "image", MimeType: mime, SizeBytes: size, Width: w, Height: h}
	}
	for name, c := range map[string]struct {
		a    db.MediaAsset
		ok   bool
		says string
	}{
		"small png":          {img("image/png", 792<<10, i32(1080), i32(1080)), true, ""},
		"9 MB jpeg":          {img("image/jpeg", 9<<20, i32(4000), i32(3000)), true, ""},
		"webp":               {img("image/webp", 1<<20, i32(800), i32(600)), true, ""},
		"5120 px jpeg":       {img("image/jpeg", 3<<20, i32(5120), i32(2880)), true, ""},
		"gif":                {img("image/gif", 1<<20, i32(300), i32(300)), false, "MP4 video"},
		"unmeasured webp":    {img("image/webp", 1<<20, nil, nil), false, "could not be read"},
		"48 megapixels":      {img("image/jpeg", 9<<20, i32(8000), i32(6000)), false, "megapixels"},
		"unmeasured 9MB png": {img("image/png", 9<<20, nil, nil), false, "could not be read"},
	} {
		err := CheckWhatsApp(c.a, "image")
		if (err == nil) != c.ok {
			t.Errorf("%s: %v", name, err)
			continue
		}
		if err != nil && !strings.Contains(err.Error(), c.says) {
			t.Errorf("%s: %q does not say %q", name, err, c.says)
		}
	}
}

func TestPreparedName(t *testing.T) {
	for in, want := range map[string]string{"kış.webp": "kış.jpg", "a.b.png": "a.b.jpg", "photo": "photo.jpg", ".png": "image.jpg"} {
		if got := preparedName(in, "jpg"); got != want {
			t.Errorf("preparedName(%q) = %q, want %q", in, got, want)
		}
	}
	if got := preparedName("logo.png", "png"); got != "logo.png" {
		t.Errorf("a PNG copy is named %q", got)
	}
}
