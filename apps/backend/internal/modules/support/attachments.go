package support

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"path"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// MaxUpload is the hard limit of one attachment (the spec's raw body
// limit); the platform setting may only lower it.
const MaxUpload = 25 << 20

// StaleUpload is how long an upload may wait to be sent with a ticket, a
// reply or feedback before it is removed.
const StaleUpload = 24 * time.Hour

// upload is a file to store for a company.
type upload struct {
	tenantID *uuid.UUID // nil: an e-mail ticket's file (no company)
	by       uuid.UUID
	kind     string // customer or support
	filename string
	declared string // the Content-Type the client sent
	body     io.Reader
}

// detectType is the file's media type: sniffed from its content, the
// declared type only to refine plain text (CSV, JSON, logs) that sniffing
// cannot tell apart.
func detectType(raw []byte, declared string) string {
	sniffed, _, _ := mime.ParseMediaType(http.DetectContentType(raw))
	d, _, _ := mime.ParseMediaType(declared)
	if sniffed == "text/plain" && (d == "text/csv" || d == "application/json" || d == "text/plain") {
		return d
	}
	return sniffed
}

// allowedType reports whether ct is in the list (image/* covers images).
// SVG and HTML are never allowed: they can carry scripts.
func allowedType(ct string, list []string) bool {
	if ct == "image/svg+xml" || ct == "text/html" || ct == "" {
		return false
	}
	for _, t := range list {
		if t == ct || (strings.HasSuffix(t, "/*") && strings.HasPrefix(ct, strings.TrimSuffix(t, "*"))) {
			return true
		}
	}
	return false
}

// cleanFilename keeps the base name without control characters.
func cleanFilename(name string) string {
	name = path.Base(strings.ReplaceAll(strings.TrimSpace(name), "\\", "/"))
	name = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || r == '"' {
			return -1
		}
		return r
	}, name)
	if name == "" || name == "." || name == "/" {
		name = "file"
	}
	if r := []rune(name); len(r) > 240 {
		name = string(r[len(r)-240:])
	}
	return name
}

// store checks and stores an upload and records it (unlinked) in the
// company's rows; insert runs in the right transaction for the caller.
func (s *Service) store(ctx context.Context, u upload, insert func(p db.InsertSupportAttachmentParams) (db.SupportAttachment, error)) (api.SupportAttachment, error) {
	if s.o.Store == nil {
		return api.SupportAttachment{}, apperr.Unavailable("STORAGE_UNAVAILABLE", "File storage is not available.")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.SupportAttachment{}, err
	}
	limit := st.Attachments.MaxBytes
	raw, err := io.ReadAll(io.LimitReader(u.body, limit+1))
	if err != nil {
		return api.SupportAttachment{}, err
	}
	ct, err := checkFile(raw, u.declared, st.Attachments)
	if err != nil {
		return api.SupportAttachment{}, err
	}
	key, err := storage.Key(owner(u.tenantID), "support", storage.ExtFor(ct))
	if err != nil {
		return api.SupportAttachment{}, err
	}
	sctx := storageCtx(ctx, u.tenantID)
	if err := s.o.Store.Put(sctx, key, bytes.NewReader(raw), int64(len(raw)), ct, storage.PutOptions{}); err != nil {
		return api.SupportAttachment{}, err
	}
	a, err := insert(db.InsertSupportAttachmentParams{StorageKey: key, Filename: cleanFilename(u.filename), ContentType: ct,
		SizeBytes: int64(len(raw)), UploaderKind: u.kind, UploadedBy: &u.by})
	if err != nil {
		_ = s.o.Store.Delete(sctx, key)
		return api.SupportAttachment{}, err
	}
	return attachmentView(a, u.kind == "support"), nil
}

// checkFile applies the attachment rules to a file's content: the size
// limit, not empty, and an allowed type sniffed from the content (never
// HTML or SVG). It returns the media type.
func checkFile(raw []byte, declared string, lim api.SupportAttachmentLimits) (string, error) {
	if int64(len(raw)) > lim.MaxBytes {
		return "", apperr.Validation("", fmt.Sprintf("The file is larger than %d MB.", max(1, lim.MaxBytes>>20)))
	}
	if len(raw) == 0 {
		return "", apperr.Validation("", "The file is empty.")
	}
	ct := detectType(raw, declared)
	if !allowedType(ct, lim.AllowedTypes) {
		return "", apperr.Validation("", "This file type cannot be attached ("+ct+").")
	}
	return ct, nil
}

// link attaches the uploads ids (of by) to a ticket and message or to
// feedback; any id that is not by's unsent upload fails the request.
func link(ctx context.Context, q *db.Queries, ids []uuid.UUID, by uuid.UUID, limit int, p db.LinkSupportAttachmentsParams) error {
	ids = slices.Clone(ids)
	slices.SortFunc(ids, func(a, b uuid.UUID) int { return strings.Compare(a.String(), b.String()) })
	ids = slices.Compact(ids)
	if len(ids) == 0 {
		return nil
	}
	if len(ids) > limit {
		return apperr.Validation("attachment_ids", fmt.Sprintf("At most %d files per message", limit))
	}
	p.Ids, p.UploadedBy = ids, &by
	rows, err := q.LinkSupportAttachments(ctx, p)
	if err != nil {
		return err
	}
	if len(rows) != len(ids) {
		return apperr.Validation("attachment_ids", "An attachment was not found or was sent already; upload it again")
	}
	return nil
}

// serve answers with an attachment of tenant owner.
func (s *Service) serve(w http.ResponseWriter, r *http.Request, a db.SupportAttachment) error {
	if s.o.Store == nil {
		return apperr.Unavailable("STORAGE_UNAVAILABLE", "File storage is not available.")
	}
	if err := storage.CheckTenantKey(owner(a.TenantID), a.StorageKey); err != nil {
		return apperr.NotFound("Attachment not found.")
	}
	disp := "attachment"
	switch a.ContentType {
	case "image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf", "text/plain":
		disp = "inline"
	}
	r = r.WithContext(storageCtx(r.Context(), a.TenantID))
	err := storage.Serve(w, r, s.o.Store, a.StorageKey, storage.ServeOptions{ContentType: a.ContentType,
		ContentDisposition: storage.DispositionHeader(disp, a.Filename), CacheControl: "private, no-store"})
	if errors.Is(err, storage.ErrNotFound) {
		return apperr.NotFound("The file is gone.")
	}
	return err
}

// CleanUploads removes ctx's company's uploads that were never sent.
func (s *Service) CleanUploads(ctx context.Context) (int, error) {
	rows, err := s.q.ListStaleSupportAttachments(ctx, db.ListStaleSupportAttachmentsParams{Before: s.now().Add(-StaleUpload), Lim: 200})
	if err != nil {
		return 0, err
	}
	n := 0
	for _, a := range rows {
		if s.o.Store != nil && storage.CheckTenantKey(owner(a.TenantID), a.StorageKey) == nil {
			if err := s.o.Store.Delete(ctx, a.StorageKey); err != nil && !errors.Is(err, storage.ErrNotFound) {
				s.o.Logger.WarnContext(ctx, "delete unsent support upload", "key", a.StorageKey, "err", err)
				continue
			}
		}
		if err := s.q.DeleteSupportAttachment(ctx, a.ID); err != nil {
			return n, err
		}
		n++
	}
	return n, nil
}

// ── Context ────────────────────────────────────────────────────────────────

// browserOS names the browser and the operating system of a user agent.
func browserOS(ua string) (browser, os string) {
	type rule struct{ token, name string }
	ver := func(token string) string {
		i := strings.Index(ua, token)
		if i < 0 {
			return ""
		}
		v := ua[i+len(token):]
		if j := strings.IndexAny(v, " ;)"); j >= 0 {
			v = v[:j]
		}
		if j := strings.Index(v, "."); j >= 0 {
			v = v[:j]
		}
		return v
	}
	for _, r := range []rule{{"Edg/", "Edge"}, {"OPR/", "Opera"}, {"SamsungBrowser/", "Samsung Internet"}, {"Firefox/", "Firefox"},
		{"FxiOS/", "Firefox"}, {"CriOS/", "Chrome"}, {"Chrome/", "Chrome"}} {
		if v := ver(r.token); v != "" {
			browser = r.name + " " + v
			break
		}
	}
	if browser == "" && strings.Contains(ua, "Safari/") {
		browser = strings.TrimSpace("Safari " + ver("Version/"))
	}
	switch {
	case strings.Contains(ua, "iPhone"), strings.Contains(ua, "iPad"):
		os = "iOS"
	case strings.Contains(ua, "Android"):
		os = "Android"
	case strings.Contains(ua, "Windows"):
		os = "Windows"
	case strings.Contains(ua, "Mac OS X"), strings.Contains(ua, "Macintosh"):
		os = "macOS"
	case strings.Contains(ua, "CrOS"):
		os = "ChromeOS"
	case strings.Contains(ua, "Linux"):
		os = "Linux"
	}
	return browser, os
}

// clip keeps at most n runes of a trimmed value.
func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}
