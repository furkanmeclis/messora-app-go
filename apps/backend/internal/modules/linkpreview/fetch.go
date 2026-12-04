package linkpreview

import (
	"bytes"
	"context"
	"errors"
	"image"
	_ "image/gif" // decoder of page pictures
	"image/jpeg"
	_ "image/png" // decoder of page pictures
	"mime"
	"net/http"
	"time"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp" // decoder of page pictures

	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// Limits of one preview.
const (
	requestTimeout = 8 * time.Second
	maxRedirects   = 4
	maxPageBytes   = 1 << 20
	maxImageBytes  = 5 << 20
	// maxImagePixels bounds the memory a picture takes when decoded.
	maxImagePixels = 16_000_000
	// minImageEdge drops tracking pixels and icons.
	minImageEdge = 64
	// imageEdge is the longest edge of the stored picture.
	imageEdge = 800
)

// ErrNone means that the page has no usable preview (not a page, no title, refused).
var ErrNone = errors.New("linkpreview: no preview")

// Preview is what a message shows of a page.
type Preview struct {
	Title       string
	Description string
	SiteName    string
	// Image is a JPEG made from the page's picture (nil without one).
	Image       []byte
	ImageWidth  int
	ImageHeight int
}

// Fetcher reads previews.
type Fetcher struct {
	pages  *safehttp.Client
	images *safehttp.Client
	// decoding bounds how many pictures are in memory at once.
	decoding chan struct{}
}

// Options of the HTTP clients that tests replace.
type Options struct {
	// AllowPrivate reaches the tests' local servers (safehttp refuses it
	// outside tests).
	AllowPrivate bool
	// Resolver replaces the system resolver (tests).
	Resolver safehttp.Resolver
}

// New returns a fetcher.
func New(o Options) *Fetcher {
	client := func(limit int64) *safehttp.Client {
		so := safehttp.Options{Timeout: requestTimeout, MaxResponseBytes: limit, MaxRedirects: maxRedirects,
			// Nothing secret is sent: plain http is as good as it gets for
			// pages that have nothing else.
			AllowHTTP: true, AllowPrivate: o.AllowPrivate, Resolver: o.Resolver,
			UserAgent: "Mozilla/5.0 (compatible; MessoraLinkPreview/1.0)"}
		if !o.AllowPrivate {
			so.Allow = allow // the tests' servers have ports of their own
		}
		return safehttp.New(so)
	}
	return &Fetcher{pages: client(maxPageBytes), images: client(maxImageBytes), decoding: make(chan struct{}, 2)}
}

// Fetch reads the preview of a page. ErrNone is the only error: the caller
// cannot do more about a page that does not answer than about one without
// a title, and the details would name the address.
func (f *Fetcher) Fetch(ctx context.Context, raw string) (Preview, error) {
	res, err := get(ctx, f.pages, raw, "text/html,application/xhtml+xml")
	if err != nil {
		return Preview{}, ErrNone
	}
	ctype := res.Header.Get("Content-Type")
	if mt, _, err := mime.ParseMediaType(ctype); err != nil || (mt != "text/html" && mt != "application/xhtml+xml") {
		return Preview{}, ErrNone
	}
	p := parsePage(res.Body, ctype, res.URL)
	if p.title == "" {
		return Preview{}, ErrNone
	}
	out := Preview{Title: p.title, Description: p.description, SiteName: p.site}
	if p.image != "" {
		out.Image, out.ImageWidth, out.ImageHeight = f.image(ctx, p.image)
	}
	return out, nil
}

func get(ctx context.Context, c *safehttp.Client, raw, accept string) (*safehttp.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, raw, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", accept)
	res, err := c.Do(req)
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		return nil, ErrNone
	}
	return res, nil
}

// image reads a page's picture and makes our own JPEG of it; nil when it
// is not a picture we show.
func (f *Fetcher) image(ctx context.Context, raw string) ([]byte, int, int) {
	res, err := get(ctx, f.images, raw, "image/jpeg,image/png,image/webp,image/gif")
	if err != nil || res.Truncated {
		return nil, 0, 0
	}
	select {
	case f.decoding <- struct{}{}:
		defer func() { <-f.decoding }()
	case <-ctx.Done():
		return nil, 0, 0
	}
	data, w, h, err := thumbnail(res.Body)
	if err != nil {
		return nil, 0, 0
	}
	return data, w, h
}

// thumbnail decodes a JPEG, PNG, WebP or GIF (its first frame) and encodes
// it as a JPEG on white that fits imageEdge.
func thumbnail(data []byte) ([]byte, int, int, error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, 0, 0, err
	}
	if cfg.Width < minImageEdge || cfg.Height < minImageEdge || int64(cfg.Width)*int64(cfg.Height) > maxImagePixels {
		return nil, 0, 0, ErrNone
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, 0, 0, err
	}
	w, h := img.Bounds().Dx(), img.Bounds().Dy()
	if m := max(w, h); m > imageEdge {
		w, h = max(1, w*imageEdge/m), max(1, h*imageEdge/m)
	}
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.Draw(dst, dst.Bounds(), image.White, image.Point{}, draw.Src)
	draw.ApproxBiLinear.Scale(dst, dst.Bounds(), img, img.Bounds(), draw.Over, nil)
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, dst, &jpeg.Options{Quality: 80}); err != nil {
		return nil, 0, 0, err
	}
	return buf.Bytes(), w, h, nil
}
