package imageprep

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"hash/crc32"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"math/rand/v2"
	"os"
	"testing"
)

func read(t *testing.T, name string) []byte {
	t.Helper()
	b, err := os.ReadFile("testdata/" + name)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func encodeJPEG(t *testing.T, img image.Image, q int) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, &jpeg.Options{Quality: q}); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func encodePNG(t *testing.T, img image.Image) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// noise is an image JPEG and PNG compress badly.
func noise(w, h int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	r := rand.New(rand.NewPCG(1, 2))
	for i := range img.Pix {
		img.Pix[i] = byte(r.IntN(256))
	}
	for i := 3; i < len(img.Pix); i += 4 {
		img.Pix[i] = 255
	}
	return img
}

func decoded(t *testing.T, r Result) image.Image {
	t.Helper()
	img, format, err := image.Decode(bytes.NewReader(r.Data))
	if err != nil {
		t.Fatalf("prepared copy does not decode: %v", err)
	}
	if "image/"+format != r.MIME {
		t.Fatalf("prepared copy is %s, labelled %s", format, r.MIME)
	}
	if b := img.Bounds(); b.Dx() != r.Width || b.Dy() != r.Height {
		t.Fatalf("prepared copy is %v, labelled %dx%d", b, r.Width, r.Height)
	}
	// What Prepare makes must itself be ready to send.
	if !Ready(Inspect(r.Data), int64(len(r.Data))) {
		t.Fatalf("prepared copy is not ready for WhatsApp: %+v", Inspect(r.Data))
	}
	return img
}

func near(t *testing.T, img image.Image, x, y int, want color.RGBA) {
	t.Helper()
	r, g, b, _ := img.At(x, y).RGBA()
	d := func(a uint32, w uint8) int { return int(a>>8) - int(w) }
	if abs(d(r, want.R)) > 40 || abs(d(g, want.G)) > 40 || abs(d(b, want.B)) > 40 {
		t.Fatalf("pixel %d,%d is %d,%d,%d, want about %v", x, y, r>>8, g>>8, b>>8, want)
	}
}

func abs(v int) int {
	if v < 0 {
		return -v
	}
	return v
}

var ctx = context.Background()

func TestOversizedJPEGIsScaledWithoutCropping(t *testing.T) {
	src := encodeJPEG(t, noise(5120, 2880), 95)
	if len(src) <= MaxBytes {
		t.Fatalf("fixture is %d bytes, want more than 5 MB", len(src))
	}
	r, err := Prepare(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Data) > MaxBytes {
		t.Fatalf("prepared copy is %d bytes", len(r.Data))
	}
	decoded(t, r)
	// The aspect ratio stays (16:9): nothing is cut off.
	if r.Width > MaxEdge || r.Width*9 < r.Height*16-16 || r.Width*9 > r.Height*16+16 {
		t.Fatalf("prepared copy is %dx%d", r.Width, r.Height)
	}
}

func TestQualityStepsBeforeScaling(t *testing.T) {
	src := encodeJPEG(t, noise(600, 400), 95)
	full, err := PrepareWith(ctx, src, Options{Edge: 4096, Limit: 1 << 30})
	if err != nil || full.Quality != 90 || full.Width != 600 {
		t.Fatalf("unlimited: %dx%d q%d %v", full.Width, full.Height, full.Quality, err)
	}
	// A limit between the sizes at q90 and q60 lowers the quality only.
	q60 := encodeJPEG(t, noise(600, 400), 60)
	mid := int64(len(q60)+len(full.Data)) / 2
	r, err := PrepareWith(ctx, src, Options{Edge: 4096, Limit: mid})
	if err != nil {
		t.Fatal(err)
	}
	if r.Width != 600 || r.Quality >= 90 || r.Quality < 60 || int64(len(r.Data)) > mid {
		t.Fatalf("got %dx%d q%d (%d bytes, limit %d)", r.Width, r.Height, r.Quality, len(r.Data), mid)
	}
	// A tighter one also makes it smaller.
	r, err = PrepareWith(ctx, src, Options{Edge: 4096, Limit: 20 << 10})
	if err != nil {
		t.Fatal(err)
	}
	if r.Width >= 600 || len(r.Data) > 20<<10 {
		t.Fatalf("not scaled: %dx%d, %d bytes", r.Width, r.Height, len(r.Data))
	}
	if _, err := PrepareWith(ctx, src, Options{Edge: 4096, Limit: 100}); Refusal(err) == nil || Refusal(err).Code != NoFit {
		t.Fatalf("an impossible limit: %v", err)
	}
}

func TestTransparentPNGOnWhite(t *testing.T) {
	img := image.NewNRGBA(image.Rect(0, 0, 5000, 100))
	for x := 0; x < 100; x++ {
		img.Set(x, 50, color.NRGBA{R: 255, A: 255})
	}
	r, err := Prepare(ctx, encodePNG(t, img))
	if err != nil {
		t.Fatal(err)
	}
	got := decoded(t, r)
	if r.Width != MaxEdge || r.Height != 81 {
		t.Fatalf("prepared copy is %dx%d", r.Width, r.Height)
	}
	near(t, got, 2000, 40, color.RGBA{255, 255, 255, 255})
}

func TestPNGOverSizeOnlyStaysWithinLimit(t *testing.T) {
	// A noisy PNG within 4096 px but over the limit: it cannot stay a
	// PNG, so it becomes a JPEG of the same size (not scaled first).
	src := encodePNG(t, noise(1200, 1000))
	r, err := PrepareWith(ctx, src, Options{Edge: MaxEdge, Limit: int64(len(src)) / 3})
	if err != nil {
		t.Fatal(err)
	}
	decoded(t, r)
	if r.MIME != "image/jpeg" || r.Width != 1200 || r.Height != 1000 {
		t.Fatalf("got %s %dx%d", r.MIME, r.Width, r.Height)
	}
	// A flat PNG that only breaks a rule other than size (16-bit) stays a
	// lossless PNG.
	deep := image.NewNRGBA64(image.Rect(0, 0, 300, 200))
	for i := range deep.Pix {
		deep.Pix[i] = 0xFF
	}
	src = encodePNG(t, deep)
	if in := Inspect(src); in.BitDepth != 16 || Ready(in, int64(len(src))) {
		t.Fatalf("16-bit PNG read as %+v", in)
	}
	r, err = Prepare(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	decoded(t, r)
	if r.MIME != "image/png" || r.Width != 300 {
		t.Fatalf("got %s %dx%d", r.MIME, r.Width, r.Height)
	}
}

func TestCMYKJPEG(t *testing.T) {
	src := read(t, "cmyk.jpg")
	in := Inspect(src)
	if in.Color != "cmyk" && in.Color != "ycck" {
		t.Fatalf("CMYK read as %+v", in)
	}
	if Ready(in, int64(len(src))) {
		t.Fatal("a CMYK JPEG is not 8-bit RGB")
	}
	r, err := Prepare(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	got := decoded(t, r)
	near(t, got, 8, 24, color.RGBA{200, 30, 30, 255})
	near(t, got, 56, 24, color.RGBA{30, 30, 200, 255})
}

func TestProgressiveJPEGIsReadyAsIs(t *testing.T) {
	src := read(t, "progressive.jpg")
	in := Inspect(src)
	if !in.Progressive || in.Width != 64 || in.Height != 48 || !Ready(in, int64(len(src))) {
		t.Fatalf("progressive JPEG read as %+v", in)
	}
	// Prepared anyway (e.g. after a limit change), it decodes.
	r, err := Prepare(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	near(t, decoded(t, r), 8, 24, color.RGBA{200, 30, 30, 255})
}

func TestGrayJPEGBecomesRGB(t *testing.T) {
	g := image.NewGray(image.Rect(0, 0, 40, 30))
	src := encodeJPEG(t, g, 90)
	in := Inspect(src)
	if in.Color != "gray" || Ready(in, int64(len(src))) {
		t.Fatalf("gray JPEG read as %+v", in)
	}
	r, err := Prepare(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	decoded(t, r)
}

func TestEXIFOrientation(t *testing.T) {
	// Stored 60×40 (left red, right blue) with orientation 6 (rotate 90°
	// clockwise to view): upright it is 40×60, red on top.
	src := read(t, "exif6.jpg")
	in := Inspect(src)
	if in.Orientation != 6 || Ready(in, int64(len(src))) {
		t.Fatalf("orientation read as %+v", in)
	}
	r, err := Prepare(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	got := decoded(t, r)
	if r.Width != 40 || r.Height != 60 {
		t.Fatalf("prepared copy is %dx%d, want 40x60", r.Width, r.Height)
	}
	near(t, got, 20, 10, color.RGBA{220, 20, 20, 255})
	near(t, got, 20, 50, color.RGBA{20, 20, 220, 255})
	if Inspect(r.Data).Orientation != 1 {
		t.Fatal("the copy keeps an orientation tag")
	}
}

func TestOrientAllEight(t *testing.T) {
	// A 3×2 image with distinct pixels: each orientation's upright view.
	src := image.NewRGBA(image.Rect(0, 0, 3, 2))
	for i := 0; i < 6; i++ {
		src.Pix[i*4] = byte(i + 1)
	}
	at := func(m *image.RGBA, x, y int) byte { return m.Pix[m.PixOffset(x, y)] }
	// Upright pixel at (0,0) for orientations 1…8, per the EXIF spec.
	want := map[int]byte{1: 1, 2: 3, 3: 6, 4: 4, 5: 1, 6: 4, 7: 6, 8: 3}
	for o, w := range want {
		got := orient(src, o)
		if o >= 5 && (got.Bounds().Dx() != 2 || got.Bounds().Dy() != 3) {
			t.Fatalf("orientation %d: %v", o, got.Bounds())
		}
		if at(got, 0, 0) != w {
			t.Errorf("orientation %d: top-left is %d, want %d", o, at(got, 0, 0), w)
		}
	}
}

func TestWebP(t *testing.T) {
	src := read(t, "blue-purple-pink.lossy.webp")
	in := Inspect(src)
	if in.Format != "webp" || in.Animated || Ready(in, int64(len(src))) {
		t.Fatalf("WebP read as %+v", in)
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(src))
	if err != nil {
		t.Fatal(err)
	}
	r, err := Prepare(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	decoded(t, r)
	if r.Width != cfg.Width || r.Height != cfg.Height {
		t.Fatalf("prepared copy is %dx%d, want %dx%d", r.Width, r.Height, cfg.Width, cfg.Height)
	}
}

func TestRefusals(t *testing.T) {
	for name, want := range map[string]Code{
		"anim.gif":  AnimatedGIF,
		"still.gif": StillGIF,
		"anim.webp": AnimatedWebP,
	} {
		_, err := Prepare(ctx, read(t, name))
		if e := Refusal(err); e == nil || e.Code != want || e.Msg == "" {
			t.Errorf("%s: %v, want %s", name, err, want)
		}
	}
	if in := Inspect(read(t, "anim.gif")); in.Frames != 2 || !in.Animated {
		t.Errorf("animated GIF read as %+v", in)
	}
	if in := Inspect(read(t, "still.gif")); in.Frames != 1 || in.Animated {
		t.Errorf("still GIF read as %+v", in)
	}
	if _, err := Prepare(ctx, []byte("not an image")); Refusal(err) == nil || Refusal(err).Code != Unsupported {
		t.Errorf("garbage: %v", err)
	}
}

func TestHugePixelCountsAreRefusedBeforeDecoding(t *testing.T) {
	// Headers alone: nothing of these is decoded (it would take GBs).
	for _, c := range []struct {
		w, h  uint32
		depth byte
	}{{8000, 6000, 8}, {60000, 60000, 8}, {5000, 5000, 16}} {
		_, err := Prepare(ctx, pngHeader(c.w, c.h, c.depth))
		if e := Refusal(err); e == nil || e.Code != TooLarge {
			t.Errorf("%dx%d@%d: %v", c.w, c.h, c.depth, err)
		}
	}
	// A 16-bit PNG is held to half the pixels of an 8-bit one.
	if Check(Info{Format: "png", Width: 5000, Height: 5000, BitDepth: 8}) != nil {
		t.Error("25 M pixels of 8-bit refused")
	}
}

func TestPrepareWaitsForASlot(t *testing.T) {
	for range cap(slots) {
		slots <- struct{}{}
	}
	defer func() {
		for range cap(slots) {
			<-slots
		}
	}()
	c, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := Prepare(c, read(t, "progressive.jpg")); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want the context's error", err)
	}
}

func TestReady(t *testing.T) {
	ok := Info{Format: "jpeg", Width: 4096, Height: 100, BitDepth: 8, Color: "rgb", Orientation: 1}
	if !Ready(ok, MaxBytes) {
		t.Fatal("a fitting JPEG is not ready")
	}
	for name, mod := range map[string]func(*Info, *int64){
		"over 5 MB":   func(_ *Info, n *int64) { *n = MaxBytes + 1 },
		"wide":        func(i *Info, _ *int64) { i.Width = 4097 },
		"rotated":     func(i *Info, _ *int64) { i.Orientation = 6 },
		"cmyk":        func(i *Info, _ *int64) { i.Color = "cmyk" },
		"12-bit":      func(i *Info, _ *int64) { i.BitDepth = 12 },
		"webp":        func(i *Info, _ *int64) { i.Format = "webp" },
		"palette png": func(i *Info, _ *int64) { i.Format, i.Color = "png", "palette" },
	} {
		in, n := ok, int64(MaxBytes)
		mod(&in, &n)
		if Ready(in, n) {
			t.Errorf("%s: ready", name)
		}
	}
}

// pngHeader is the start of a PNG of w×h pixels: enough for Inspect and
// DecodeConfig.
func pngHeader(w, h uint32, depth byte) []byte {
	var b bytes.Buffer
	b.WriteString("\x89PNG\r\n\x1a\n")
	ihdr := make([]byte, 13)
	binary.BigEndian.PutUint32(ihdr[0:], w)
	binary.BigEndian.PutUint32(ihdr[4:], h)
	ihdr[8], ihdr[9] = depth, 6 // RGBA
	chunk := append([]byte("IHDR"), ihdr...)
	_ = binary.Write(&b, binary.BigEndian, uint32(len(ihdr)))
	b.Write(chunk)
	_ = binary.Write(&b, binary.BigEndian, crc32.ChecksumIEEE(chunk))
	return b.Bytes()
}

func TestForWhatsApp(t *testing.T) {
	src := read(t, "progressive.jpg")
	r, prepared, err := ForWhatsApp(ctx, src)
	if err != nil || prepared || !bytes.Equal(r.Data, src) || r.MIME != "image/jpeg" {
		t.Fatalf("a ready JPEG: prepared=%v %s %v", prepared, r.MIME, err)
	}
	r, prepared, err = ForWhatsApp(ctx, read(t, "exif6.jpg"))
	if err != nil || !prepared || r.Width != 40 {
		t.Fatalf("a rotated JPEG: prepared=%v %dx%d %v", prepared, r.Width, r.Height, err)
	}
	if _, _, err := ForWhatsApp(ctx, read(t, "anim.gif")); Refusal(err) == nil {
		t.Fatalf("an animated GIF: %v", err)
	}
	// Bytes whose header tells nothing go on as they are.
	junk := []byte("\x89PNG\r\n\x1a\nfake image bytes")
	r, prepared, err = ForWhatsApp(ctx, junk)
	if err != nil || prepared || !bytes.Equal(r.Data, junk) || r.MIME != "" {
		t.Fatalf("unreadable bytes: prepared=%v %q %v", prepared, r.MIME, err)
	}
}
