package imageprep

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"image/png"
	"testing"
)

// noisy is an image that does not compress to nothing.
func noisy(w, h int, alpha uint8) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	n := uint32(1)
	for i := range img.Pix {
		n = n*1664525 + 1013904223
		img.Pix[i] = uint8(n >> 24)
		if i%4 == 3 {
			img.Pix[i] = 255
		}
	}
	for y := range h / 2 {
		img.SetNRGBA(0, y, color.NRGBA{A: alpha})
		img.SetNRGBA(1, y, color.NRGBA{A: alpha})
		for x := range w / 2 {
			img.Pix[img.PixOffset(x, y)+3] = alpha
		}
	}
	return img
}

func TestPreview(t *testing.T) {
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, noisy(800, 600, 255), nil); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		name, mime string
		data       []byte
		w, h       int
	}{
		{"an opaque PNG becomes a JPEG", "image/jpeg", encodePNG(t, noisy(1280, 1280, 255)), 640, 640},
		{"a portrait keeps the width", "image/jpeg", encodePNG(t, noisy(720, 1280, 255)), 540, 960},
		{"a tall strip is held by its height", "image/jpeg", encodePNG(t, noisy(300, 1920, 255)), 150, 960},
		{"transparent parts stay a PNG", "image/png", encodePNG(t, noisy(1280, 640, 0)), 640, 320},
		{"half transparent too", "image/png", encodePNG(t, noisy(1280, 640, 128)), 640, 320},
		{"a JPEG", "image/jpeg", jpg.Bytes(), 640, 480},
		{"never scaled up", "image/jpeg", encodePNG(t, noisy(400, 300, 255)), 400, 300},
	} {
		t.Run(c.name, func(t *testing.T) {
			r, err := Preview(context.Background(), c.data)
			if err != nil {
				t.Fatal(err)
			}
			cfg, format, err := image.DecodeConfig(bytes.NewReader(r.Data))
			if err != nil || "image/"+format != c.mime || r.MIME != c.mime || cfg.Width != c.w || cfg.Height != c.h || r.Width != c.w || r.Height != c.h {
				t.Fatalf("%s %dx%d (%s %dx%d) %v", format, cfg.Width, cfg.Height, r.MIME, r.Width, r.Height, err)
			}
			if c.mime == "image/png" {
				img, _ := png.Decode(bytes.NewReader(r.Data))
				if _, _, _, a := img.At(2, 2).RGBA(); a > 0x9000 {
					t.Fatalf("transparent part is now opaque: %x", a)
				}
			}
		})
	}
}

func TestPreviewTurnsPhotosUpright(t *testing.T) {
	var b bytes.Buffer
	if err := jpeg.Encode(&b, noisy(1600, 800, 255), nil); err != nil {
		t.Fatal(err)
	}
	// An EXIF segment with orientation 6 (turned 90° clockwise).
	exif := append([]byte("Exif\x00\x00MM\x00\x2a\x00\x00\x00\x08\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01\x00\x06\x00\x00"), 0, 0, 0, 0)
	d := append([]byte{0xFF, 0xD8, 0xFF, 0xE1, 0, byte(len(exif) + 2)}, exif...)
	r, err := Preview(context.Background(), append(d, b.Bytes()[2:]...))
	if err != nil || r.Width != 480 || r.Height != 960 {
		t.Fatalf("%dx%d %v", r.Width, r.Height, err)
	}
}

func TestPreviewLeavesTheOriginal(t *testing.T) {
	var anim bytes.Buffer
	f := image.NewPaletted(image.Rect(0, 0, 900, 900), color.Palette{color.Black, color.White})
	if err := gif.EncodeAll(&anim, &gif.GIF{Image: []*image.Paletted{f, f}, Delay: []int{5, 5}}); err != nil {
		t.Fatal(err)
	}
	big := encodePNG(t, noisy(1000, 1000, 255))
	huge := append([]byte(nil), big...)
	copy(huge[16:], []byte{0, 0, 0xFF, 0xFF, 0, 0, 0xFF, 0xFF}) // claims 65535 × 65535
	for name, data := range map[string][]byte{
		"animated":       anim.Bytes(),
		"small":          encodePNG(t, noisy(50, 50, 255)),
		"cut off":        big[:len(big)/2],
		"not an image":   []byte("%PDF-1.7"),
		"empty":          nil,
		"too many dots":  huge,
		"a broken JPEG":  []byte("\xff\xd8\xff fake jpeg"),
		"a broken frame": append([]byte("RIFF\x00\x00\x00\x00WEBPVP8 "), 0, 0, 0, 0),
	} {
		if r, err := Preview(context.Background(), data); !errors.Is(err, ErrNoPreview) {
			t.Errorf("%s: %s %d bytes, %v", name, r.MIME, len(r.Data), err)
		}
	}
}
