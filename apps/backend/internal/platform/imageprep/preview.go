package imageprep

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/draw"
	"image/jpeg"
	"image/png"

	xdraw "golang.org/x/image/draw"
)

// The box a preview fits into: a message bubble is about 312 px wide, so
// 640 px stays sharp on a high-density screen; a portrait keeps its width.
const (
	PreviewWidth  = 640
	PreviewHeight = 960
)

// previewSmall is the size below which an image already within the box is
// its own preview.
const previewSmall = 64 << 10

// ErrNoPreview means the file is best shown as it is: it is animated,
// small already, or not an image that can be read.
var ErrNoPreview = errors.New("imageprep: no preview")

// Preview makes the small copy of an image the panel shows: upright,
// scaled (never up) into PreviewWidth × PreviewHeight, a JPEG, or a PNG
// when the image has transparent parts. ErrNoPreview tells the caller to
// show the original.
func Preview(ctx context.Context, data []byte) (Result, error) {
	in := Inspect(data)
	if in.Animated || in.Width <= 0 || in.Height <= 0 || in.Width > MaxPixels/in.Height {
		return Result{}, ErrNoPreview
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width != in.Width || cfg.Height != in.Height {
		return Result{}, ErrNoPreview
	}
	if in.BitDepth > 8 && in.Width*in.Height > MaxPixels/2 {
		return Result{}, ErrNoPreview // twice the memory (MaxDecodeBytes)
	}
	boxW, boxH := PreviewWidth, PreviewHeight
	if in.Orientation >= 5 {
		boxW, boxH = boxH, boxW // the box of the image before it is turned
	}
	if in.Width <= boxW && in.Height <= boxH && len(data) <= previewSmall {
		return Result{}, ErrNoPreview
	}
	select {
	case slots <- struct{}{}:
	case <-ctx.Done():
		return Result{}, ctx.Err()
	}
	defer func() { <-slots }()

	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return Result{}, ErrNoPreview
	}
	dst := orient(within(img, boxW, boxH), in.Orientation)
	o, ok := img.(interface{ Opaque() bool })
	transparent := (!ok || !o.Opaque()) && !dst.Opaque()
	var buf bytes.Buffer
	r := Result{MIME: "image/jpeg", Ext: "jpg", Width: dst.Bounds().Dx(), Height: dst.Bounds().Dy()}
	if transparent {
		r.MIME, r.Ext = "image/png", "png"
		err = (&png.Encoder{CompressionLevel: png.BestCompression}).Encode(&buf, dst)
	} else {
		r.Quality = 80
		err = jpeg.Encode(&buf, dst, &jpeg.Options{Quality: r.Quality})
	}
	if err != nil {
		return Result{}, err
	}
	if buf.Len() >= len(data) {
		return Result{}, ErrNoPreview // nothing gained
	}
	r.Data = buf.Bytes()
	return r, nil
}

// within scales img to fit w×h (never up), keeping transparent parts.
func within(img image.Image, w, h int) *image.RGBA {
	b := img.Bounds()
	tw, th := b.Dx(), b.Dy()
	if tw > w {
		tw, th = w, max(1, th*w/tw)
	}
	if th > h {
		tw, th = max(1, tw*h/th), h
	}
	dst := image.NewRGBA(image.Rect(0, 0, tw, th))
	if tw == b.Dx() && th == b.Dy() {
		draw.Draw(dst, dst.Bounds(), img, b.Min, draw.Src)
	} else {
		xdraw.CatmullRom.Scale(dst, dst.Bounds(), img, b, xdraw.Src, nil)
	}
	return dst
}
