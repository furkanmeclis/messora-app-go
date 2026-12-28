package library

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	// Decoders of the image formats a preview is made from.
	_ "image/gif"
	_ "image/png"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/imageprep"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// MaxUpload is the largest library file (Meta's document limit).
const MaxUpload = 100 << 20

// thumbEdge is the longest edge of an image preview.
const thumbEdge = 480

// maxThumbPixels bounds the images a preview is decoded from.
const maxThumbPixels = imageprep.MaxPixels

// kinds maps every accepted content type to its kind. Markup (HTML, SVG)
// is never accepted: library files are served to browsers.
var kinds = map[string]string{
	"image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/gif": "image",
	"video/mp4": "video", "video/3gpp": "video", "video/quicktime": "video", "video/webm": "video",
	"audio/aac": "audio", "audio/amr": "audio", "audio/mpeg": "audio", "audio/mp4": "audio", "audio/ogg": "audio",
	"audio/wav": "audio", "audio/x-wav": "audio", "audio/webm": "audio",
	"application/pdf": "document", "text/plain": "document", "text/csv": "document",
	"application/msword": "document", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "document",
	"application/vnd.ms-excel": "document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "document",
	"application/vnd.ms-powerpoint": "document", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "document",
}

// KindOf returns the kind of a content type ("" when not accepted).
func KindOf(mime string) string { return kinds[normMime(mime)] }

func normMime(m string) string {
	return strings.ToLower(strings.TrimSpace(strings.SplitN(m, ";", 2)[0]))
}

// detect picks the stored content type from the declared one and the
// first bytes: images must really be images, markup is refused.
func detect(declared, filename string, head []byte) (string, error) {
	declared = normMime(declared)
	if declared == "" || declared == "application/octet-stream" {
		declared = byExt(filename)
	}
	sniffed := normMime(http.DetectContentType(head))
	switch {
	case strings.HasPrefix(sniffed, "text/html"), strings.HasPrefix(sniffed, "text/xml"), sniffed == "image/svg+xml":
		return "", apperr.Validation("file", "Web pages and SVG files cannot be stored in the library.")
	case strings.HasPrefix(sniffed, "image/") && kinds[sniffed] == "image":
		return sniffed, nil // trust the bytes for images
	case strings.HasPrefix(declared, "image/"):
		return "", apperr.Validation("file", "This file is not a JPEG, PNG, WebP or GIF image.")
	}
	if kinds[declared] == "" {
		if kinds[sniffed] != "" && sniffed != "text/plain" {
			return sniffed, nil
		}
		return "", apperr.Validation("content_type", "The library keeps images, videos, audio and documents (PDF, Office, text).")
	}
	return declared, nil
}

func byExt(name string) string {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".png":
		return "image/png"
	case ".webp":
		return "image/webp"
	case ".gif":
		return "image/gif"
	case ".mp4":
		return "video/mp4"
	case ".3gp":
		return "video/3gpp"
	case ".mov":
		return "video/quicktime"
	case ".mp3":
		return "audio/mpeg"
	case ".m4a":
		return "audio/mp4"
	case ".ogg", ".opus":
		return "audio/ogg"
	case ".aac":
		return "audio/aac"
	case ".amr":
		return "audio/amr"
	case ".pdf":
		return "application/pdf"
	case ".txt":
		return "text/plain"
	case ".csv":
		return "text/csv"
	case ".doc":
		return "application/msword"
	case ".docx":
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	case ".xls":
		return "application/vnd.ms-excel"
	case ".xlsx":
		return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	case ".ppt":
		return "application/vnd.ms-powerpoint"
	case ".pptx":
		return "application/vnd.openxmlformats-officedocument.presentationml.presentation"
	}
	return ""
}

// UploadInput is one file to add.
type UploadInput struct {
	Filename, ContentType string
	// Visibility "" takes the library setting.
	Visibility string
	Folder     string
	Tags       []string
	// Width, Height and DurationMS of videos and audio as the browser
	// measured them (images are measured here).
	Width, Height *int32
	DurationMS    *int64
	// Internal: Messora itself keeps the file, maybe in a job or for an API
	// key. It has no owner then, and a refusal for lack of storage is not
	// reported.
	Internal bool
}

// Upload stores a file in the library. The body is spooled to scratch
// space (hashed on the way) so its content can be deduplicated and, for
// images, measured and previewed before anything is stored.
func (s *Service) Upload(ctx context.Context, in UploadInput, body io.Reader) (db.MediaAsset, bool, error) {
	owner := viewer(ctx)
	if owner == uuid.Nil && !in.Internal {
		return db.MediaAsset{}, false, apperr.Forbidden("FORBIDDEN", "Library uploads are made by a signed-in user.")
	}
	name, err := cleanName(filepath.Base(strings.ReplaceAll(in.Filename, "\\", "/")))
	if err != nil {
		return db.MediaAsset{}, false, apperr.Validation("filename", "A file name is required.")
	}
	folder, err := cleanFolder(in.Folder)
	if err != nil {
		return db.MediaAsset{}, false, err
	}
	tags, err := cleanTags(in.Tags)
	if err != nil {
		return db.MediaAsset{}, false, err
	}
	if tags == nil {
		tags = []string{}
	}
	vis := in.Visibility
	if vis == "" {
		st, err := s.GetSettings(ctx)
		if err != nil {
			return db.MediaAsset{}, false, err
		}
		vis = Private
		if st.ShareByDefault {
			vis = Team
		}
	}
	if vis != Private && vis != Team {
		return db.MediaAsset{}, false, apperr.Validation("visibility", "Visibility is private or team.")
	}

	// Spool, hash and sniff.
	if err := os.MkdirAll(s.stores.Scratch, 0o700); err != nil {
		return db.MediaAsset{}, false, err
	}
	tmp, err := os.CreateTemp(s.stores.Scratch, "library-*")
	if err != nil {
		return db.MediaAsset{}, false, err
	}
	defer func() { _ = tmp.Close(); _ = os.Remove(tmp.Name()) }()
	h := sha256.New()
	br := bufio.NewReaderSize(body, 512)
	head, _ := br.Peek(512)
	head = append([]byte(nil), head...)
	n, err := io.Copy(io.MultiWriter(tmp, h), io.LimitReader(br, MaxUpload+1))
	if err != nil {
		return db.MediaAsset{}, false, err
	}
	if n > MaxUpload {
		return db.MediaAsset{}, false, apperr.Validation("file", "Library files are limited to 100 MB.")
	}
	if n == 0 {
		return db.MediaAsset{}, false, apperr.Validation("file", "The file is empty.")
	}
	mime, err := detect(in.ContentType, name, head)
	if err != nil {
		return db.MediaAsset{}, false, err
	}
	kind := kinds[mime]
	sum := hex.EncodeToString(h.Sum(nil))

	// Images: size and preview.
	var thumb []byte
	width, height := in.Width, in.Height
	if kind == "image" {
		width, height, thumb = s.measure(ctx, tmp)
	}
	if kind != "video" && kind != "image" {
		width, height = nil, nil
	}
	dur := in.DurationMS
	if kind != "video" && kind != "audio" {
		dur = nil
	}

	var ownerID *uuid.UUID
	if owner != uuid.Nil {
		ownerID = &owner
	}
	var out db.MediaAsset
	var dedup, created bool
	var newKeys []string
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.LockMediaChecksum(ctx, sum); err != nil {
			return err
		}
		same, err := q.MediaAssetsByChecksum(ctx, sum)
		if err != nil {
			return err
		}
		var shared *db.MediaAsset
		for i, a := range same {
			if a.Visibility == Team || (a.OwnerID != nil && *a.OwnerID == owner) {
				out, dedup = a, true
				return nil
			}
			shared = &same[i]
		}
		p := db.InsertMediaAssetParams{ID: uuid.Must(uuid.NewV7()), OwnerID: ownerID, Visibility: vis, Name: name, Kind: kind, MimeType: mime,
			SizeBytes: n, Width: width, Height: height, DurationMs: dur, Checksum: sum, Folder: folder, Tags: tags}
		if shared != nil {
			// Another user keeps this content privately: share the stored
			// object, store nothing new (and count nothing new).
			p.StorageKey, p.ThumbKey, p.ThumbBytes = shared.StorageKey, shared.ThumbKey, shared.ThumbBytes
		} else {
			if err := s.checkStorage(ctx, tx, q, n+int64(len(thumb))); err != nil {
				return err
			}
			key, err := storage.Key(storage.TenantKey(ctx), "library", storage.ExtFor(mime))
			if err != nil {
				return err
			}
			if _, err := tmp.Seek(0, io.SeekStart); err != nil {
				return err
			}
			if err := s.stores.Private.Put(ctx, key, tmp, n, mime, storage.PutOptions{}); err != nil {
				return err
			}
			newKeys = append(newKeys, key)
			p.StorageKey = key
			if len(thumb) > 0 {
				tk, err := storage.Key(storage.TenantKey(ctx), "library", "jpg")
				if err != nil {
					return err
				}
				if err := s.stores.Private.Put(ctx, tk, bytes.NewReader(thumb), int64(len(thumb)), "image/jpeg", storage.PutOptions{}); err != nil {
					return err
				}
				newKeys = append(newKeys, tk)
				p.ThumbKey, p.ThumbBytes = &tk, int64(len(thumb))
			}
		}
		if out, err = q.InsertMediaAsset(ctx, p); err != nil {
			return err
		}
		created = true
		return audit.Record(ctx, q, audit.Entry{Action: "library.upload", EntityType: "media_asset", EntityID: &out.ID,
			Changes: map[string]any{"name": name, "kind": kind, "size_bytes": n, "visibility": vis}})
	})
	if err != nil {
		// A storage refusal rolled the transaction back: its notification
		// goes out now.
		if !in.Internal {
			s.limits.ReportRefusal(ctx, err)
		}
		bg := context.WithoutCancel(ctx)
		for _, k := range newKeys {
			_ = s.stores.Private.Delete(bg, k)
		}
		return db.MediaAsset{}, false, err
	}
	if created {
		s.emit(ctx, EventCreated, out)
	}
	return out, dedup, nil
}

// checkStorage refuses n more bytes past the plan's storage
// (409 PLAN_LIMIT_REACHED, storage_bytes, an entitlements.Refusal), under
// the tenant's storage lock; an accepted upload reaching 80 % queues
// plan.limit_approaching in tx.
func (s *Service) checkStorage(ctx context.Context, tx pgx.Tx, q *db.Queries, n int64) error {
	plan, err := entitlements.For(ctx, s.plans)
	if err != nil || !plan.Limited(entitlements.Storage) {
		return err
	}
	if err := q.LockTenantPlanCounter(ctx, string(entitlements.Storage)); err != nil {
		return err
	}
	used, err := q.StorageBytesUsed(ctx)
	if err != nil {
		return err
	}
	if err := plan.AllowStorage(used, n, s.now()); err != nil {
		return err
	}
	return notify.PlanLimit(ctx, tx, notify.Usage{Resource: notify.LimitStorage, Used: used + n, Limit: plan.StorageBytes,
		Period: notify.MonthPeriod(s.now())})
}

// measure reads an image's size and makes its JPEG preview. A file that
// does not decode keeps no size and no preview (it is still stored).
func (s *Service) measure(ctx context.Context, f *os.File) (w, h *int32, thumb []byte) {
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return nil, nil, nil
	}
	cfg, _, err := image.DecodeConfig(bufio.NewReader(f))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > 1<<20 || cfg.Height > 1<<20 {
		return nil, nil, nil
	}
	cw, ch := int32(cfg.Width), int32(cfg.Height) //nolint:gosec // G115: at most 1<<20
	w, h = &cw, &ch
	if cfg.Width*cfg.Height > maxThumbPixels {
		return w, h, nil
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return w, h, nil
	}
	head := make([]byte, 64<<10)
	n, _ := io.ReadFull(f, head)
	orientation := imageprep.Inspect(head[:n]).Orientation
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return w, h, nil
	}
	img, _, err := image.Decode(bufio.NewReader(f))
	if err != nil {
		s.log.DebugContext(ctx, "library preview", "err", err)
		return w, h, nil
	}
	thumb, err = thumbnail(img, thumbEdge, orientation)
	if err != nil {
		return w, h, nil
	}
	return w, h, thumb
}

// Thumbnail scales img to fit edge×edge (never up) as a JPEG on white
// (transparent PNGs keep a light background).
func Thumbnail(img image.Image, edge int) ([]byte, error) { return thumbnail(img, edge, 1) }

// thumbnail is Thumbnail turned upright for an EXIF orientation.
func thumbnail(img image.Image, edge, orientation int) ([]byte, error) {
	dst, err := onWhite(img, edge)
	if err != nil {
		return nil, err
	}
	dst = imageprep.Upright(dst, orientation)
	var buf bytes.Buffer
	if err := jpeg.Encode(&buf, dst, &jpeg.Options{Quality: 80}); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// onWhite scales img to fit edge×edge (never up) on a white background.
func onWhite(img image.Image, edge int) (*image.RGBA, error) {
	b := img.Bounds()
	tw, th := b.Dx(), b.Dy()
	if tw <= 0 || th <= 0 {
		return nil, errors.New("empty image")
	}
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
	draw.CatmullRom.Scale(dst, dst.Bounds(), img, b, draw.Over, nil)
	return dst, nil
}

// WhatsApp's limits per use (Meta's Cloud API "Supported media types").
type waLimit struct {
	mimes map[string]bool
	max   int64
	label string
}

var waLimits = map[string]waLimit{
	"image": {mimes: map[string]bool{"image/jpeg": true, "image/png": true}, max: 5 << 20, label: "JPEG or PNG images up to 5 MB"},
	"video": {mimes: map[string]bool{"video/mp4": true, "video/3gpp": true}, max: 16 << 20, label: "MP4 or 3GPP videos up to 16 MB"},
	"audio": {mimes: map[string]bool{"audio/aac": true, "audio/amr": true, "audio/mpeg": true, "audio/mp4": true, "audio/ogg": true},
		max: 16 << 20, label: "AAC, AMR, MP3, M4A or OGG (Opus) audio up to 16 MB"},
	"document": {mimes: map[string]bool{"application/pdf": true, "text/plain": true, "application/msword": true,
		"application/vnd.openxmlformats-officedocument.wordprocessingml.document": true, "application/vnd.ms-excel": true,
		"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": true, "application/vnd.ms-powerpoint": true,
		"application/vnd.openxmlformats-officedocument.presentationml.presentation": true}, max: 100 << 20,
		label: "PDF, Office or text documents up to 100 MB"},
}

// maxImageEdge is Meta's longest image edge.
const maxImageEdge = imageprep.MaxEdge

// gifRefusal is why a GIF is never sent as a WhatsApp image.
const gifRefusal = "%q is a GIF: WhatsApp does not take GIF images (an animated one would show a single still frame). Send it as an MP4 video, or save it as a JPEG or PNG."

// CheckWhatsApp reports whether a can be sent as use (image, video, audio,
// document) on WhatsApp, with a message naming the limit. An image beyond
// WhatsApp's image limits that PrepareImage can convert is accepted: it
// is sent as a prepared copy.
func CheckWhatsApp(a db.MediaAsset, use string) error {
	l, ok := waLimits[use]
	if !ok {
		return apperr.Validation("asset_id", "This kind of media cannot come from the library.")
	}
	if use == "image" && a.MimeType == "image/gif" {
		return apperr.Validation("asset_id", fmt.Sprintf(gifRefusal, a.Name))
	}
	if use == "image" && needsPreparing(a) && convertible(a) {
		return nil
	}
	if use == "image" && needsPreparing(a) && preparable[a.MimeType] && (a.Width == nil || a.Height == nil || *a.Width <= 0 || *a.Height <= 0) {
		return apperr.Validation("asset_id", fmt.Sprintf("%q could not be read as an image when it was uploaded, so it cannot be prepared for WhatsApp.", a.Name))
	}
	if use == "image" && needsPreparing(a) && preparable[a.MimeType] && !convertible(a) {
		return apperr.Validation("asset_id", fmt.Sprintf("%q is %d×%d pixels; images of up to %d megapixels are prepared for WhatsApp.",
			a.Name, *a.Width, *a.Height, imageprep.MaxPixels/1_000_000))
	}
	if !l.mimes[a.MimeType] {
		return apperr.Validation("asset_id", fmt.Sprintf("%q cannot be sent as WhatsApp %s: WhatsApp accepts %s.", a.Name, use, l.label))
	}
	if a.SizeBytes > l.max {
		return apperr.Validation("asset_id", fmt.Sprintf("%q is %.1f MB; WhatsApp accepts %s.", a.Name, float64(a.SizeBytes)/(1<<20), l.label))
	}
	if use == "image" && ((a.Width != nil && *a.Width > maxImageEdge) || (a.Height != nil && *a.Height > maxImageEdge)) {
		return apperr.Validation("asset_id", fmt.Sprintf("%q is larger than %d pixels on an edge, which WhatsApp refuses.", a.Name, maxImageEdge))
	}
	return nil
}

// preparable are the image types PrepareImage converts (GIFs would lose
// their animation; SVG is never stored).
var preparable = map[string]bool{"image/jpeg": true, "image/png": true, "image/webp": true}

// needsPreparing reports whether image a breaks WhatsApp's image limits
// (type, size or edge) as it is stored. Rules the stored fields do not
// tell (8-bit RGB, EXIF orientation) are checked on the file when it is
// sent (whatsAppFile).
func needsPreparing(a db.MediaAsset) bool {
	l := waLimits["image"]
	return !l.mimes[a.MimeType] || a.SizeBytes > l.max ||
		(a.Width != nil && *a.Width > maxImageEdge) || (a.Height != nil && *a.Height > maxImageEdge)
}

// convertible reports whether PrepareImage can make a WhatsApp copy of a:
// a JPEG, PNG or WebP image measured at upload and small enough to decode.
func convertible(a db.MediaAsset) bool {
	return preparable[a.MimeType] && a.Width != nil && a.Height != nil && *a.Width > 0 && *a.Height > 0 &&
		int64(*a.Width)*int64(*a.Height) <= imageprep.MaxPixels
}

// PrepareImage makes the copy of a JPEG, PNG or WebP image that WhatsApp
// accepts (imageprep.Prepare): upright, on white, scaled to fit
// 4096×4096 without cropping, a JPEG or PNG of at most 5 MB. The original
// is not changed.
func PrepareImage(ctx context.Context, r io.Reader) (imageprep.Result, error) {
	data, err := io.ReadAll(io.LimitReader(r, imageprep.MaxInput+1))
	if err != nil {
		return imageprep.Result{}, err
	}
	return imageprep.Prepare(ctx, data)
}

// preparedName names the prepared copy of a file: its name with the
// copy's extension.
func preparedName(name, ext string) string {
	base := strings.TrimSuffix(name, filepath.Ext(name))
	if strings.TrimSpace(base) == "" {
		base = "image"
	}
	return base + "." + ext
}
