package campaigns

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	"image/draw"
	_ "image/jpeg" // decoder of logos
	"image/png"
	"io"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	xdraw "golang.org/x/image/draw"
	_ "golang.org/x/image/webp" // decoder of logos

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

// Files of a comparison (docs/CAMPAIGN_ANALYTICS.md "Comparison files").
// What the member sees is computed when they ask and kept with the request;
// the bulk queue's job only writes it down, so the file says what the screen
// said. A member sees only their own files.

// TypeComparisonExport writes the file of a comparison.
const TypeComparisonExport = "campaign:comparison_export"

// CompareLocales are the languages of the files.
var CompareLocales = []string{"tr", "en", "de", "fr", "it", "es"}

// ComparisonExportInput asks for a file. Without a locale or time zone the
// member's own are used.
type ComparisonExportInput struct {
	Selection        CompareSelection
	Format           string
	Locale, Timezone string
}

// CompareZone is the time zone name, else the member's, else the workspace's.
func (s *Service) CompareZone(ctx context.Context, name string, actor *uuid.UUID) (*time.Location, error) {
	if name != "" {
		z, err := time.LoadLocation(name)
		if err != nil || name == "Local" {
			return nil, apperr.Validation("timezone", "Unknown time zone.")
		}
		return z, nil
	}
	if actor != nil {
		if u, err := s.q.GetUserByID(ctx, *actor); err == nil && u.Timezone != "" {
			if z, err := time.LoadLocation(u.Timezone); err == nil {
				return z, nil
			}
		}
	}
	return s.pdfMeta(ctx).Zone, nil
}

// RequestComparisonExport computes the comparison and queues its file.
func (s *Service) RequestComparisonExport(ctx context.Context, in ComparisonExportInput, actor *uuid.UUID) (db.CampaignComparisonExport, error) {
	var e db.CampaignComparisonExport
	if s.exports == nil {
		return e, apperr.Conflict("EXPORTS_UNAVAILABLE", "Exports are not configured.")
	}
	if in.Format != FormatCSV && in.Format != FormatXLSX && in.Format != FormatPDF {
		return e, apperr.Validation("format", "A comparison exports as csv, xlsx or pdf.")
	}
	if in.Locale == "" && actor != nil {
		if u, err := s.q.GetUserByID(ctx, *actor); err == nil {
			in.Locale = u.Locale
		}
	}
	if !slices.Contains(CompareLocales, in.Locale) {
		in.Locale = "en"
	}
	zone, err := s.CompareZone(ctx, in.Timezone, actor)
	if err != nil {
		return e, err
	}
	cmp, err := s.Compare(ctx, in.Selection, zone)
	if err != nil {
		return e, err
	}
	if len(cmp.Campaigns) == 0 {
		return e, apperr.Conflict("COMPARE_EMPTY", "None of the chosen campaigns has started yet.")
	}
	content, err := json.Marshal(cmp)
	if err != nil {
		return e, err
	}
	selection, _ := json.Marshal(in.Selection)
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var err error
		if e, err = q.InsertComparisonExport(ctx, db.InsertComparisonExportParams{Format: in.Format, Selection: selection, Content: content,
			Locale: in.Locale, Timezone: zone.String(), RequestedBy: actor}); err != nil {
			return err
		}
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeComparisonExport), map[string]string{"export_id": e.ID.String()}, 0); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign.comparison_export", EntityType: "campaign", Changes: map[string]any{
			"export_id": e.ID, "format": in.Format, "selection": in.Selection}})
	})
	return e, err
}

// RunComparisonExport writes a queued file (the bulk queue's job).
func (s *Service) RunComparisonExport(ctx context.Context, id uuid.UUID) error {
	e, err := s.q.ClaimComparisonExport(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // done or failed
	}
	if err != nil {
		return err
	}
	fail := func(cause error) error {
		if ctx.Err() != nil {
			return ctx.Err() // shutting down: the job is retried
		}
		s.log.ErrorContext(ctx, "comparison export", "export_id", id, "error", cause)
		msg := cause.Error()
		msg = msg[:min(len(msg), 500)]
		return s.q.FailComparisonExport(ctx, db.FailComparisonExportParams{ID: id, Error: &msg})
	}
	if s.exports == nil {
		return fail(errors.New("exports are not configured"))
	}
	d := &compareDoc{l: s.compareLang(ctx, e.Locale, e.Timezone)}
	if err := json.Unmarshal(e.Content, &d.CampaignComparison); err != nil {
		return fail(err)
	}
	d.company, d.logo = s.brand(ctx)
	key, err := storage.Key(storage.TenantKey(ctx), "exports", e.Format)
	if err != nil {
		return fail(err)
	}
	size, err := storage.PutFunc(ctx, s.exports.st, key, ContentType(e.Format), storage.PutOptions{}, func(w io.Writer) error {
		switch e.Format {
		case FormatXLSX:
			return d.writeXLSX(w, s.exports.tmpDir())
		case FormatPDF:
			return d.writePDF(w)
		}
		return d.writeCSV(w)
	})
	if err != nil {
		return fail(err)
	}
	name, exp := d.filename(e.Format), time.Now().Add(ExportRetention)
	return s.q.FinishComparisonExport(ctx, db.FinishComparisonExportParams{ID: id, FileKey: &key, Filename: &name, SizeBytes: &size, ExpiresAt: &exp})
}

func (s *Service) compareLang(ctx context.Context, locale, zone string) compareLang {
	l := compareLang{code: locale, zone: time.UTC}
	if z, err := time.LoadLocation(zone); err == nil {
		l.zone = z
	}
	raw, err := s.q.GetSetting(ctx, "workspace")
	if err != nil {
		return l
	}
	var v struct {
		DateFormat string `json:"date_format"`
		TimeFormat string `json:"time_format"`
	}
	_ = json.Unmarshal(raw, &v)
	l.dateFormat, l.timeFormat = v.DateFormat, v.TimeFormat
	return l
}

// brand is the company's name and its logo as a PNG (nil without one, or
// when it is an SVG, which the PDF cannot draw: the name stands for it).
func (s *Service) brand(ctx context.Context) (string, []byte) {
	raw, err := s.q.GetSetting(ctx, "workspace")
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
	if json.Unmarshal(raw, &v) != nil || v.Logo == nil || strings.Contains(v.Logo.ContentType, "svg") || s.exports.stores == nil {
		return v.Name, nil
	}
	rc, err := settings.OpenLogo(ctx, s.exports.stores, v.Logo.Version)
	if err != nil {
		return v.Name, nil
	}
	defer func() { _ = rc.Close() }()
	file, err := io.ReadAll(io.LimitReader(rc, 4<<20))
	if err != nil {
		return v.Name, nil
	}
	return v.Name, logoPNG(file)
}

// logoPNG redraws a logo on white, small enough for a page header.
func logoPNG(file []byte) []byte {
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

// filename is a safe download name: the title and the day.
func (d *compareDoc) filename(format string) string {
	base := d.title()
	if d.single() {
		base = d.Columns[0].Name + " " + base
	}
	var b strings.Builder
	for _, r := range fold.Text(base) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		} else if s := b.String(); s != "" && !strings.HasSuffix(s, "-") {
			b.WriteByte('-')
		}
	}
	s := strings.Trim(b.String()[:min(b.Len(), 80)], "-")
	return s + "-" + d.GeneratedAt.In(d.l.zone).Format(time.DateOnly) + "." + format
}

// ComparisonExports lists the member's recent files.
func (s *Service) ComparisonExports(ctx context.Context, actor *uuid.UUID) ([]db.CampaignComparisonExport, error) {
	if actor == nil {
		return nil, nil
	}
	return s.q.ListComparisonExports(ctx, actor)
}

// OpenComparisonExport checks that the member's file can be downloaded,
// records the download and returns the file's key.
func (s *Service) OpenComparisonExport(ctx context.Context, id uuid.UUID, actor *uuid.UUID) (string, db.CampaignComparisonExport, error) {
	e, err := s.q.GetComparisonExport(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (actor == nil || e.RequestedBy == nil || *e.RequestedBy != *actor)) {
		return "", e, apperr.NotFound("Export not found.")
	}
	if err != nil {
		return "", e, err
	}
	if e.Status != "done" || e.FileKey == nil || s.exports == nil || (e.ExpiresAt != nil && e.ExpiresAt.Before(time.Now())) ||
		storage.CheckTenantKey(storage.TenantKey(ctx), *e.FileKey) != nil {
		return "", e, apperr.Conflict("EXPORT_NOT_READY", "The export is not ready or has expired.")
	}
	if _, err := s.exports.st.Stat(ctx, *e.FileKey); errors.Is(err, storage.ErrNotFound) {
		return "", e, apperr.Conflict("EXPORT_NOT_READY", "The export file is gone.")
	} else if err != nil {
		return "", e, err
	}
	return *e.FileKey, e, audit.Record(ctx, s.q, audit.Entry{Action: "campaign.export_download", EntityType: "campaign",
		Changes: map[string]any{"export_id": id, "kind": "comparison", "format": e.Format}})
}

// expireComparisonExports deletes files past their time and gives up on
// requests whose job was lost.
func (s *Service) expireComparisonExports(ctx context.Context) error {
	gone, err := s.q.ExpiredComparisonExports(ctx)
	if err != nil {
		return err
	}
	for _, g := range gone {
		if s.exports != nil && g.FileKey != nil {
			s.exports.remove(ctx, *g.FileKey)
		}
	}
	msg := "The export job did not finish; request it again."
	return s.q.FailStaleComparisonExports(ctx, &msg)
}
