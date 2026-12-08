package imageprep

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
	"math"

	// Decoders of the formats an image is prepared from.
	_ "image/gif"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

// WhatsApp's image limits (Meta's Cloud API "Supported media types").
const (
	// MaxBytes is the largest image WhatsApp accepts (5 MB).
	MaxBytes = 5 << 20
	// MaxEdge is the longest edge WhatsApp accepts.
	MaxEdge = 4096
)

// MaxPixels is the largest image (width × height) that is decoded.
const MaxPixels = 40_000_000

// MaxDecodeBytes bounds the memory one decoded image may take: 40 M
// pixels of 8-bit RGBA; a 16-bit PNG (8 bytes a pixel) is held to 20 M
// pixels.
const MaxDecodeBytes = MaxPixels * 4

// MaxInput is the largest file read for preparing.
const MaxInput = 100 << 20

// slots bounds how many images are decoded at once, so memory stays at a
// few hundred MB however many sends prepare an image together.
var slots = make(chan struct{}, 2)

// Code names why an image cannot be prepared.
type Code string

// The refusals.
const (
	AnimatedGIF  Code = "animated_gif"
	AnimatedWebP Code = "animated_webp"
	StillGIF     Code = "gif"
	Undecodable  Code = "undecodable"
	TooLarge     Code = "too_large"
	Unsupported  Code = "unsupported"
	NoFit        Code = "no_fit"
)

// Error is a refusal with a message for the user.
type Error struct {
	Code Code
	Msg  string
}

// Error returns the message for the user.
func (e *Error) Error() string { return e.Msg }

func refuse(c Code, msg string) error { return &Error{Code: c, Msg: msg} }

// Refusal returns the refusal behind err (nil when it is not one).
func Refusal(err error) *Error {
	var e *Error
	if errors.As(err, &e) {
		return e
	}
	return nil
}

// Result is a prepared copy.
type Result struct {
	Data []byte
	// MIME is image/jpeg or image/png; Ext its extension without the dot.
	MIME, Ext     string
	Width, Height int
	// Quality is the JPEG quality used (0 for PNG).
	Quality int
}

// Ready reports whether an image goes to WhatsApp as it is: a JPEG or
// PNG of at most 5 MB and 4096 px an edge, 8-bit RGB or RGBA (a JPEG in
// YCbCr, a PNG of colour type RGB or RGBA), upright. Anything else is sent
// as a prepared copy (or refused, see Check).
func Ready(in Info, size int64) bool {
	if size <= 0 || size > MaxBytes || in.Width <= 0 || in.Height <= 0 || in.Width > MaxEdge || in.Height > MaxEdge {
		return false
	}
	if in.Orientation > 1 || in.BitDepth != 8 {
		return false
	}
	switch in.Format {
	case "jpeg":
		return in.Color == "rgb"
	case "png":
		return in.Color == "rgb" || in.Color == "rgba"
	}
	return false
}

// Check reports whether Prepare can make a copy of an image with this
// header: the refusal it would give, or nil.
func Check(in Info) error {
	switch in.Format {
	case "gif":
		if in.Animated {
			return refuse(AnimatedGIF, "Animated GIFs cannot be sent as WhatsApp images (WhatsApp would show one still frame). Send it as an MP4 video, or save it as a JPEG or PNG.")
		}
		return refuse(StillGIF, "GIF images cannot be sent as WhatsApp images. Save it as a JPEG or PNG.")
	case "webp":
		if in.Animated {
			return refuse(AnimatedWebP, "Animated WebP images cannot be sent as WhatsApp images. Send it as an MP4 video, or save it as a JPEG or PNG.")
		}
	case "jpeg", "png":
	default:
		return refuse(Unsupported, "This file is not a JPEG, PNG or WebP image.")
	}
	if in.Width <= 0 || in.Height <= 0 {
		return refuse(Undecodable, "The image could not be read.")
	}
	px := int64(in.Width) * int64(in.Height)
	if px > MaxPixels || px*bytesPerPixel(in) > MaxDecodeBytes {
		return refuse(TooLarge, fmt.Sprintf("The image is %d×%d pixels; images of up to %d megapixels are converted for WhatsApp.",
			in.Width, in.Height, MaxDecodeBytes/bytesPerPixel(in)/1_000_000))
	}
	return nil
}

// bytesPerPixel is the memory a decoded pixel takes.
func bytesPerPixel(in Info) int64 {
	if in.BitDepth > 8 {
		return 8
	}
	return 4
}

// Options tune Prepare (tests use small limits).
type Options struct {
	Edge  int
	Limit int64
}

// Prepare makes the copy of an image that WhatsApp accepts: rotated
// upright, flattened on white (transparent pixels turn white), scaled to
// fit 4096×4096 (never up, never cropped) and encoded within 5 MB — a PNG
// when the image needs no scaling and stays within the limit as a PNG,
// otherwise a JPEG, quality stepping down from 90 to 60 before the image
// is made smaller.
func Prepare(ctx context.Context, data []byte) (Result, error) {
	return PrepareWith(ctx, data, Options{Edge: MaxEdge, Limit: MaxBytes})
}

// PrepareWith is Prepare with other limits.
func PrepareWith(ctx context.Context, data []byte, o Options) (Result, error) {
	if len(data) > MaxInput {
		return Result{}, refuse(TooLarge, "The image is larger than 100 MB.")
	}
	in := Inspect(data)
	if err := Check(in); err != nil {
		return Result{}, err
	}
	// The header and what the decoder reads must agree.
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || format != in.Format || cfg.Width != in.Width || cfg.Height != in.Height {
		return Result{}, refuse(Undecodable, "The image could not be read.")
	}
	select {
	case slots <- struct{}{}:
	case <-ctx.Done():
		return Result{}, ctx.Err()
	}
	defer func() { <-slots }()

	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return Result{}, refuse(Undecodable, "The image could not be read.")
	}
	return encode(ctx, img, in, o)
}

// qualities are the JPEG qualities tried at one size.
var qualities = []int{90, 85, 80, 75, 70, 65, 60}

func encode(ctx context.Context, img image.Image, in Info, o Options) (Result, error) {
	b := img.Bounds()
	long := max(b.Dx(), b.Dy())
	edge := min(o.Edge, long)
	// A PNG that needs no scaling first tries to stay a PNG (lossless).
	if in.Format == "png" && long <= o.Edge {
		flat := fit(img, edge)
		up := orient(flat, in.Orientation)
		var buf bytes.Buffer
		enc := png.Encoder{CompressionLevel: png.BestCompression}
		if err := enc.Encode(&buf, opaque{up}); err != nil {
			return Result{}, err
		}
		if int64(buf.Len()) <= o.Limit {
			r := up.Bounds()
			return Result{Data: buf.Bytes(), MIME: "image/png", Ext: "png", Width: r.Dx(), Height: r.Dy()}, nil
		}
	}
	// The first size is always tried; smaller ones down to 64 px.
	for first := true; first || edge >= 64; first = false {
		if err := ctx.Err(); err != nil {
			return Result{}, err
		}
		up := orient(fit(img, edge), in.Orientation)
		var buf bytes.Buffer
		for _, q := range qualities {
			buf.Reset()
			if err := jpeg.Encode(&buf, up, &jpeg.Options{Quality: q}); err != nil {
				return Result{}, err
			}
			if int64(buf.Len()) <= o.Limit {
				r := up.Bounds()
				return Result{Data: buf.Bytes(), MIME: "image/jpeg", Ext: "jpg", Width: r.Dx(), Height: r.Dy(), Quality: q}, nil
			}
		}
		// Smaller: the bytes scale with the area, so the edge with the
		// square root of the overshoot (a little more, at least 10 %, at
		// most half).
		f := math.Sqrt(float64(o.Limit)/float64(buf.Len())) * 0.95
		f = min(max(f, 0.5), 0.9)
		edge = int(float64(edge) * f)
	}
	return Result{}, refuse(NoFit, "The image could not be made small enough for WhatsApp.")
}

// fit scales img to fit edge×edge (never up) on a white background.
func fit(img image.Image, edge int) *image.RGBA {
	b := img.Bounds()
	tw, th := b.Dx(), b.Dy()
	if tw > edge || th > edge {
		if tw >= th {
			th = max(1, th*edge/tw)
			tw = edge
		} else {
			tw = max(1, tw*edge/th)
			th = edge
		}
	}
	dst := image.NewRGBA(image.Rect(0, 0, tw, th))
	draw.Draw(dst, dst.Bounds(), image.White, image.Point{}, draw.Src)
	if tw == b.Dx() && th == b.Dy() {
		draw.Draw(dst, dst.Bounds(), img, b.Min, draw.Over)
	} else {
		draw.CatmullRom.Scale(dst, dst.Bounds(), img, b, draw.Over, nil)
	}
	return dst
}

// orient turns an image upright for its EXIF orientation (2…8 mirror
// and/or rotate; 1 or unknown leaves it).
func orient(src *image.RGBA, o int) *image.RGBA {
	if o <= 1 || o > 8 {
		return src
	}
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	dw, dh := w, h
	if o >= 5 {
		dw, dh = h, w
	}
	dst := image.NewRGBA(image.Rect(0, 0, dw, dh))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			var dx, dy int
			switch o {
			case 2: // mirrored
				dx, dy = w-1-x, y
			case 3: // 180°
				dx, dy = w-1-x, h-1-y
			case 4: // mirrored vertically
				dx, dy = x, h-1-y
			case 5: // transposed
				dx, dy = y, x
			case 6: // 90° clockwise
				dx, dy = h-1-y, x
			case 7: // transversed
				dx, dy = h-1-y, w-1-x
			case 8: // 90° counter-clockwise
				dx, dy = y, w-1-x
			}
			si := src.PixOffset(x, y)
			di := dst.PixOffset(dx, dy)
			copy(dst.Pix[di:di+4], src.Pix[si:si+4])
		}
	}
	return dst
}

// opaque presents a flattened RGBA image as fully opaque, so the PNG
// encoder writes 8-bit RGB (no alpha channel).
type opaque struct{ *image.RGBA }

// Opaque implements the interface image/png checks.
func (opaque) Opaque() bool { return true }

// Upright turns a decoded image upright for its EXIF orientation (a
// library preview of a phone photo).
func Upright(img *image.RGBA, orientation int) *image.RGBA { return orient(img, orientation) }

// MaxDirectInput is the largest image a direct upload (a template example,
// an inbox attachment) reads to prepare: a big phone photo fits.
const MaxDirectInput = 50 << 20

// Readable reports whether a header told the image's format and size:
// only such an image is prepared on a direct upload; other bytes go to
// Meta as they are, within WhatsApp's 5 MB.
func Readable(in Info) bool { return in.Format != "" && in.Width > 0 && in.Height > 0 }

// ForWhatsApp returns an image as WhatsApp gets it: the bytes as they are
// when Ready or not Readable (prepared false; the caller holds those to
// 5 MB), else the copy Prepare makes.
func ForWhatsApp(ctx context.Context, data []byte) (r Result, prepared bool, err error) {
	in := Inspect(data)
	if !Readable(in) {
		return Result{Data: data}, false, nil
	}
	if Ready(in, int64(len(data))) {
		return Result{Data: data, MIME: "image/" + in.Format, Ext: map[string]string{"jpeg": "jpg", "png": "png"}[in.Format],
			Width: in.Width, Height: in.Height}, false, nil
	}
	r, err = Prepare(ctx, data)
	return r, err == nil, err
}
