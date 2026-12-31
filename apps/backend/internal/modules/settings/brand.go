package settings

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/draw"
	_ "image/jpeg" // decoder of logos
	"image/png"
	"io"
	"strings"

	xdraw "golang.org/x/image/draw"
	_ "golang.org/x/image/webp" // decoder of logos

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// Brand is the company's name and its logo as a PNG for the head of a file
// (nil without one, or when it is an SVG, which a file cannot draw: the name
// stands for it).
func Brand(ctx context.Context, q *db.Queries, stores *storage.Stores) (string, []byte) {
	raw, err := q.GetSetting(ctx, "workspace")
	if err != nil {
		return "", nil
	}
	var v struct {
		Name string `json:"organization_name"`
		Logo *struct {
			ContentType string `json:"content_type"`
			Version     string `json:"version"`
		} `json:"logo"`
	}
	if json.Unmarshal(raw, &v) != nil || v.Logo == nil || strings.Contains(v.Logo.ContentType, "svg") || stores == nil {
		return v.Name, nil
	}
	rc, err := OpenLogo(ctx, stores, v.Logo.Version)
	if err != nil {
		return v.Name, nil
	}
	defer func() { _ = rc.Close() }()
	file, err := io.ReadAll(io.LimitReader(rc, 4<<20))
	if err != nil {
		return v.Name, nil
	}
	return v.Name, LogoPNG(file)
}

// LogoPNG redraws a logo on white, small enough for a page header.
func LogoPNG(file []byte) []byte {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(file))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width*cfg.Height > 40_000_000 {
		return nil
	}
	src, _, err := image.Decode(bytes.NewReader(file))
	if err != nil {
		return nil
	}
	w, h := cfg.Width, cfg.Height
	if k := min(900/float64(w), 300/float64(h)); k < 1 {
		w, h = max(1, int(float64(w)*k)), max(1, int(float64(h)*k))
	}
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.Draw(dst, dst.Bounds(), image.NewUniform(color.White), image.Point{}, draw.Src)
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, src.Bounds(), xdraw.Over, nil)
	var out bytes.Buffer
	if png.Encode(&out, dst) != nil {
		return nil
	}
	return out.Bytes()
}
