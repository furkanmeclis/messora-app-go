package library

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func pngBytes(t *testing.T, w, h int) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	img.Set(0, 0, color.Black)
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestDetect(t *testing.T) {
	p := pngBytes(t, 2, 2)
	cases := []struct {
		declared, name string
		head           []byte
		want           string
		ok             bool
	}{
		{"image/png", "a.png", p, "image/png", true},
		{"image/jpeg", "a.jpg", p, "image/png", true}, // the bytes win for images
		{"application/octet-stream", "a.png", p, "image/png", true},
		{"image/png", "a.png", []byte("not an image at all"), "", false},
		{"image/png", "x.png", []byte("<html><body>x</body></html>"), "", false},
		{"image/svg+xml", "x.svg", []byte(`<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>`), "", false},
		{"application/pdf", "c.pdf", []byte("%PDF-1.7\n..."), "application/pdf", true},
		{"", "c.pdf", []byte("%PDF-1.7\n..."), "application/pdf", true},
		{"video/mp4", "v.mp4", []byte("\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom"), "video/mp4", true},
		{"application/x-msdownload", "a.exe", []byte("MZ\x90\x00"), "", false},
		{"application/vnd.openxmlformats-officedocument.wordprocessingml.document", "d.docx", []byte("PK\x03\x04"),
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document", true},
	}
	for _, c := range cases {
		got, err := detect(c.declared, c.name, c.head)
		if (err == nil) != c.ok || got != c.want {
			t.Errorf("detect(%q, %q) = %q, %v; want %q ok=%v", c.declared, c.name, got, err, c.want, c.ok)
		}
	}
}

func TestCheckWhatsApp(t *testing.T) {
	i32 := func(v int32) *int32 { return &v }
	a := func(mime string, size int64) db.MediaAsset {
		return db.MediaAsset{Name: "f", MimeType: mime, SizeBytes: size, Kind: KindOf(mime)}
	}
	sized := func(m db.MediaAsset, w, h int32) db.MediaAsset {
		m.Width, m.Height = i32(w), i32(h)
		return m
	}
	ok := []struct {
		a   db.MediaAsset
		use string
	}{
		{a("image/jpeg", 5<<20), "image"},
		{a("image/png", 100), "image"},
		// Convertible images beyond the limits go as a prepared JPEG.
		{sized(a("image/jpeg", 9<<20), 5120, 3840), "image"},
		{sized(a("image/webp", 100), 800, 600), "image"},
		{sized(a("image/png", 100), 4097, 10), "image"},
		{a("video/mp4", 16<<20), "video"},
		{a("audio/ogg", 1<<20), "audio"},
		{a("application/pdf", 100<<20), "document"},
	}
	for _, c := range ok {
		if err := CheckWhatsApp(c.a, c.use); err != nil {
			t.Errorf("%s as %s: %v", c.a.MimeType, c.use, err)
		}
	}
	bad := []struct {
		a    db.MediaAsset
		use  string
		want string
	}{
		{a("image/jpeg", 5<<20+1), "image", "could not be read"}, // size unknown: not decodable
		{a("image/webp", 100), "image", "could not be read"},
		{a("image/gif", 100), "image", "MP4 video"},
		{sized(a("image/gif", 100), 800, 600), "image", "MP4 video"},
		{sized(a("image/gif", 9<<20), 800, 600), "image", "MP4 video"},
		{sized(a("image/jpeg", 9<<20), 8000, 6000), "image", "40 megapixels"}, // 48M pixels
		{sized(a("image/webp", 100), 800, 600), "sticker", "cannot come"},
		{a("video/quicktime", 100), "video", "MP4"},
		{a("video/mp4", 16<<20+1), "video", "16 MB"},
		{a("audio/wav", 100), "audio", "AAC"},
		{a("text/csv", 100), "document", "PDF"},
		{a("image/png", 100), "sticker", "cannot come"},
	}
	for _, c := range bad {
		if err := CheckWhatsApp(c.a, c.use); err == nil || !strings.Contains(err.Error(), c.want) {
			t.Errorf("%s as %s: %v, want %q", c.a.MimeType, c.use, err, c.want)
		}
	}
	big := a("image/png", 100)
	big.Width, big.Height = i32(9000), i32(5000)
	if err := CheckWhatsApp(big, "image"); err == nil || !strings.Contains(err.Error(), "megapixels") {
		t.Errorf("huge image: %v", err)
	}
	wide := a("image/png", 100)
	wide.Width = i32(4097)
	if err := CheckWhatsApp(wide, "image"); err == nil || !strings.Contains(err.Error(), "could not be read") {
		t.Errorf("wide image of unknown height: %v", err)
	}
}

func TestThumbnail(t *testing.T) {
	for _, c := range []struct{ w, h, tw, th int }{{1200, 600, 480, 240}, {300, 900, 160, 480}, {100, 50, 100, 50}} {
		out, err := Thumbnail(image.NewRGBA(image.Rect(0, 0, c.w, c.h)), 480)
		if err != nil {
			t.Fatal(err)
		}
		cfg, err := jpeg.DecodeConfig(bytes.NewReader(out))
		if err != nil || cfg.Width != c.tw || cfg.Height != c.th {
			t.Errorf("%dx%d → %dx%d (%v), want %dx%d", c.w, c.h, cfg.Width, cfg.Height, err, c.tw, c.th)
		}
	}
}

func TestCleaning(t *testing.T) {
	tags, err := cleanTags([]string{" Kış ", "kış", "", "Sale"})
	if err != nil || len(tags) != 2 || tags[0] != "kış" || tags[1] != "sale" {
		t.Fatalf("tags %v %v", tags, err)
	}
	if _, err := cleanTags([]string{strings.Repeat("x", 41)}); err == nil {
		t.Fatal("long tag accepted")
	}
	if n, err := cleanName("  a/b\\c\x01.png "); err != nil || n != "abc.png" {
		t.Fatalf("name %q %v", n, err)
	}
	if _, err := cleanName("   "); err == nil {
		t.Fatal("empty name accepted")
	}
	if f, err := cleanFolder("/Kampanyalar/"); err != nil || f != "Kampanyalar" {
		t.Fatalf("folder %q %v", f, err)
	}
}
