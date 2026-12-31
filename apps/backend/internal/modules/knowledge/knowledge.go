// Package knowledge is the AI knowledge base (docs/KNOWLEDGE.md), the
// built-in extension ai-knowledge: a company's websites, files and
// questions with answers, read into text its AI answers from.
//
// extract turns pages and files into text, site reads websites; this
// package keeps the sources, runs the reads in the background and serves
// the API.
package knowledge

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/site"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Key is the extension's key.
const Key = "ai-knowledge"

// Kinds of a source.
const (
	Website = "website"
	File    = "file"
	FAQ     = "faq"
)

// States of a source; a document is waiting, ready or failed.
const (
	Waiting = "waiting"
	Reading = "reading"
	Ready   = "ready"
	Failed  = "failed"
)

// Problems beside those of a website (site.Problem) and of a file.
const (
	problemPlanPages = "plan_pages"
	problemPlanText  = "plan_text"
	problemTruncated = "truncated"
	problemSitemap   = "sitemap"
)

// Limits that hold on every plan.
const (
	maxSources       = 500
	defaultPages     = 50
	maxPages         = 1000
	previewPages     = 100
	previewsPerMin   = 10
	refreshesPerHour = 30
)

// CodeReading is the 409 of a refresh while a read is going on.
const CodeReading = "KNOWLEDGE_READING"

// Options are the service's dependencies.
type Options struct {
	// Plans answers the tenant's plan: the limits and the extension's state.
	Plans  func() entitlements.Provider
	Stores *storage.Stores
	// Sites reads websites (site.New in production).
	Sites   *site.Reader
	Limiter *ratelimit.Limiter
	Logger  *slog.Logger
	Now     func() time.Time
	// Viewer says which conversations a member sees (the inbox's rule);
	// nil: all of them.
	Viewer func(ctx context.Context, p *principal.Principal) (Viewer, error)
}

// Service is the knowledge base.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	ai   Asker
	// budget is how long one task reads before it hands over to the next.
	budget time.Duration
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Sites == nil {
		o.Sites = site.New()
	}
	return &Service{pool: pool, q: db.New(pool), o: o, budget: 3 * time.Minute}
}

// UseSites replaces the website reader (tests); call it before use.
func (s *Service) UseSites(r *site.Reader) { s.o.Sites = r }

func (s *Service) tx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	return database.InTx(ctx, s.pool, func(tx pgx.Tx) error { return fn(tx, s.q.WithTx(tx)) })
}

func (s *Service) plan(ctx context.Context) (entitlements.Plan, error) {
	if s.o.Plans == nil {
		return entitlements.Default(), nil
	}
	return entitlements.For(ctx, s.o.Plans())
}

// Active reports whether the extension runs in the tenant. A plan without
// the extension system has every built-in.
func (s *Service) Active(ctx context.Context) (bool, error) {
	p, err := s.plan(ctx)
	if err != nil {
		return false, err
	}
	return p.Extensions == nil || p.Extension(Key) == entitlements.ExtActive, nil
}

// ensureActive refuses with 403 EXTENSION_NOT_ACTIVE.
func (s *Service) ensureActive(ctx context.Context) error {
	p, err := s.plan(ctx)
	if err != nil {
		return err
	}
	if p.Extensions != nil && p.Extension(Key) != entitlements.ExtActive {
		return entitlements.ErrExtension(Key, p.Extension(Key))
	}
	return nil
}

func notFound(err error, what string) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound(what + " not found")
	}
	return err
}

func actor(ctx context.Context) *uuid.UUID {
	if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser {
		return &p.ID
	}
	return nil
}

func (s *Service) allow(ctx context.Context, what string, l ratelimit.Limit) error {
	if s.o.Limiter == nil {
		return nil
	}
	res, err := s.o.Limiter.Allow(ctx, "knowledge:"+what+":"+tenant.ID(ctx).String(), l)
	if err != nil {
		return err
	}
	if !res.Allowed {
		return apperr.RateLimited("RATE_LIMITED", "Too many tries; wait a moment.", res.RetryAfter)
	}
	return nil
}

// Usage is what the tenant uses of its plan.
func (s *Service) Usage(ctx context.Context) (db.KnowledgeUsageRow, entitlements.Plan, error) {
	p, err := s.plan(ctx)
	if err != nil {
		return db.KnowledgeUsageRow{}, p, err
	}
	u, err := s.q.KnowledgeUsage(ctx)
	return u, p, err
}

// List returns every source.
func (s *Service) List(ctx context.Context) ([]db.ListKnowledgeSourcesRow, error) {
	return s.q.ListKnowledgeSources(ctx, nil)
}

// Get returns one source.
func (s *Service) Get(ctx context.Context, id uuid.UUID) (db.ListKnowledgeSourcesRow, error) {
	rows, err := s.q.ListKnowledgeSources(ctx, &id)
	if err == nil && len(rows) == 0 {
		err = pgx.ErrNoRows
	}
	if err != nil {
		return db.ListKnowledgeSourcesRow{}, notFound(err, "Source")
	}
	return rows[0], nil
}

// room checks the plan's number of sources, under its lock.
func (s *Service) room(ctx context.Context, q *db.Queries, p entitlements.Plan) (db.KnowledgeUsageRow, error) {
	if err := q.LockTenantPlanCounter(ctx, string(entitlements.KnowledgeSources)); err != nil {
		return db.KnowledgeUsageRow{}, err
	}
	u, err := q.KnowledgeUsage(ctx)
	if err != nil {
		return u, err
	}
	if u.Sources >= maxSources {
		return u, entitlements.ErrLimitAt(entitlements.KnowledgeSources, maxSources, u.Sources)
	}
	return u, p.Allow(entitlements.KnowledgeSources, u.Sources)
}

// CreateInput is a new website or list of questions.
type CreateInput struct {
	Kind, Name, URL, Scope, RefreshEvery string
	PageLimit                            int
}

func cleanName(s string) (string, error) {
	s = extract.CleanTitle(s)
	if s == "" {
		return "", invalid("name", "name_required", "A name is required.")
	}
	if r := []rune(s); len(r) > 200 {
		s = string(r[:200])
	}
	return s, nil
}

// siteError is the 422 of an address that cannot be read, with the problem
// as the detail's code.
func siteError(err error) error {
	var p site.Problem
	if !errors.As(err, &p) {
		if errors.Is(err, context.DeadlineExceeded) {
			p = site.Timeout
		} else {
			return err
		}
	}
	return invalid("url", string(p), "This address cannot be read: "+string(p))
}

// invalid is a 422 whose detail carries a code the panel explains.
func invalid(field, code, message string) error {
	e := apperr.Validation(field, message)
	e.Field = "" // it would add a first detail without our code
	e.Details = []apperr.Detail{{Field: field, Code: code, Message: message}}
	return e
}

// Create adds a website (and starts reading it) or an empty list.
func (s *Service) Create(ctx context.Context, in CreateInput) (db.KnowledgeSource, error) {
	id := uuid.Must(uuid.NewV7())
	row := db.InsertKnowledgeSourceParams{ID: id, Kind: in.Kind, Status: Ready, RefreshEvery: "never", CreatedBy: actor(ctx)}
	switch in.Kind {
	case Website:
		u, err := s.o.Sites.Parse(in.URL)
		if err != nil {
			return db.KnowledgeSource{}, siteError(err)
		}
		addr, scope, limit := u.String(), in.Scope, int64(1)
		if len(addr) > 2000 {
			return db.KnowledgeSource{}, invalid("url", "blocked_address", "The address is too long.")
		}
		if scope == "" {
			scope = "page"
		}
		if scope == "site" {
			limit = defaultPages
			if in.PageLimit > 0 {
				limit = int64(min(in.PageLimit, maxPages))
			}
		}
		if in.Name == "" {
			in.Name = u.Hostname()
		}
		if in.RefreshEvery != "" {
			row.RefreshEvery = in.RefreshEvery
		}
		row.Url, row.Scope, row.PageLimit, row.Status = &addr, &scope, &limit, Waiting
	case FAQ:
		now := s.o.Now()
		row.LastReadAt = &now
	default:
		return db.KnowledgeSource{}, apperr.Validation("kind", "A source is a website or a list of questions here.")
	}
	var err error
	if row.Name, err = cleanName(in.Name); err != nil {
		return db.KnowledgeSource{}, err
	}
	p, err := s.plan(ctx)
	if err != nil {
		return db.KnowledgeSource{}, err
	}
	var out db.KnowledgeSource
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		u, err := s.room(ctx, q, p)
		if err != nil {
			return err
		}
		if in.Kind == Website {
			if err := p.Allow(entitlements.KnowledgePages, u.Pages); err != nil {
				return err
			}
		}
		if out, err = q.InsertKnowledgeSource(ctx, row); err != nil {
			return err
		}
		if in.Kind == Website {
			if out, err = s.start(ctx, tx, q, id); err != nil {
				return err
			}
		}
		return record(ctx, q, "knowledge.source_create", out, nil)
	})
	return out, err
}

func record(ctx context.Context, q *db.Queries, action string, src db.KnowledgeSource, more map[string]any) error {
	ch := map[string]any{"name": src.Name, "kind": src.Kind}
	if src.Url != nil {
		if u, err := url.Parse(*src.Url); err == nil {
			ch["host"] = u.Host
		}
	}
	for k, v := range more {
		ch[k] = v
	}
	return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "knowledge_source", EntityID: &src.ID, Changes: ch})
}

// newList starts an empty list of questions in q's transaction.
func (s *Service) newList(ctx context.Context, q *db.Queries, name string) (uuid.UUID, error) {
	name, err := cleanName(name)
	if err != nil {
		return uuid.Nil, err
	}
	p, err := s.plan(ctx)
	if err != nil {
		return uuid.Nil, err
	}
	if _, err := s.room(ctx, q, p); err != nil {
		return uuid.Nil, err
	}
	now := s.o.Now()
	src, err := q.InsertKnowledgeSource(ctx, db.InsertKnowledgeSourceParams{ID: uuid.Must(uuid.NewV7()), Kind: FAQ, Name: name, Status: Ready,
		RefreshEvery: "never", CreatedBy: actor(ctx), LastReadAt: &now})
	if err != nil {
		return uuid.Nil, err
	}
	return src.ID, record(ctx, q, "knowledge.source_create", src, nil)
}

// UpdateInput changes a source; nil fields stay.
type UpdateInput struct {
	Name, RefreshEvery *string
	PageLimit          *int
}

// Update changes a source.
func (s *Service) Update(ctx context.Context, id uuid.UUID, in UpdateInput) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		src, err := q.LockKnowledgeSource(ctx, id)
		if err != nil {
			return notFound(err, "Source")
		}
		p := db.UpdateKnowledgeSourceParams{ID: id, Name: src.Name, RefreshEvery: src.RefreshEvery, NextReadAt: src.NextReadAt, PageLimit: src.PageLimit}
		if in.Name != nil {
			if p.Name, err = cleanName(*in.Name); err != nil {
				return err
			}
		}
		if in.PageLimit != nil {
			if src.Kind != Website || *src.Scope != "site" {
				return apperr.Validation("page_limit", "Only a whole website has a page limit.")
			}
			n := int64(min(max(*in.PageLimit, 1), maxPages))
			p.PageLimit = &n
		}
		if in.RefreshEvery != nil && *in.RefreshEvery != src.RefreshEvery {
			if src.Kind != Website {
				return apperr.Validation("refresh_every", "Only websites are read again by themselves.")
			}
			p.RefreshEvery = *in.RefreshEvery
			from := s.o.Now()
			if src.LastReadAt != nil {
				from = *src.LastReadAt
			}
			p.NextReadAt = nextRead(p.RefreshEvery, from)
			if src.RunID != nil {
				p.NextReadAt = nil // the read going on sets it when it ends
			}
		}
		out, err := q.UpdateKnowledgeSource(ctx, p)
		if err != nil {
			return err
		}
		return record(ctx, q, "knowledge.source_update", out, map[string]any{"refresh_every": []string{src.RefreshEvery, out.RefreshEvery}})
	})
}

func nextRead(every string, from time.Time) *time.Time {
	var t time.Time
	switch every {
	case "daily":
		t = from.AddDate(0, 0, 1)
	case "weekly":
		t = from.AddDate(0, 0, 7)
	case "monthly":
		t = from.AddDate(0, 1, 0)
	default:
		return nil
	}
	return &t
}

// deleteFiles removes stored files once the transaction is committed: the
// task is retried until the store has let go of them.
func deleteFiles(ctx context.Context, tx pgx.Tx, keys ...*string) error {
	var list []string
	for _, k := range keys {
		if k != nil && *k != "" {
			list = append(list, *k)
		}
	}
	if len(list) == 0 {
		return nil
	}
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeDeleteFiles), FilesPayload{Keys: list}, 0)
	return err
}

// Delete deletes a source with everything read from it and its file.
func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		src, err := q.DeleteKnowledgeSource(ctx, id)
		if err != nil {
			return notFound(err, "Source")
		}
		if err := deleteFiles(ctx, tx, src.StorageKey); err != nil {
			return err
		}
		return record(ctx, q, "knowledge.source_delete", src, nil)
	})
}

// ExtensionHooks is the extension core's install and uninstall hook.
type ExtensionHooks interface {
	OnStateChange(key string, fn func(ctx context.Context, tx pgx.Tx, active bool) error)
}

// RegisterLifecycle deletes the whole knowledge base when the company
// removes the extension: unlike other extensions it holds copies of
// outside content, which nobody could see or delete any more. A paused
// extension and a plan without it keep everything.
func (s *Service) RegisterLifecycle(ext ExtensionHooks) {
	ext.OnStateChange(Key, func(ctx context.Context, tx pgx.Tx, active bool) error {
		if active {
			return nil
		}
		q := db.New(tx)
		if err := q.DeleteAllKnowledgeQuestions(ctx); err != nil {
			return err
		}
		keys, err := q.DeleteAllKnowledgeSources(ctx)
		if err != nil {
			return err
		}
		return deleteFiles(ctx, tx, keys...)
	})
}

// ── Files ──────────────────────────────────────────────────────────────────

var fileExt = map[string]string{extract.PDF: "pdf", extract.DOCX: "docx", extract.Plain: "txt", extract.Markdown: "md"}

// Upload stores a file and starts reading it.
func (s *Service) Upload(ctx context.Context, filename, name string, body io.Reader) (db.KnowledgeSource, error) {
	var none db.KnowledgeSource
	filename, err := cleanName(filepath.Base(strings.ReplaceAll(filename, "\\", "/")))
	if err != nil {
		return none, invalid("filename", "name_required", "A file name is required.")
	}
	if name == "" {
		name = filename
	}
	if name, err = cleanName(name); err != nil {
		return none, err
	}
	p, err := s.plan(ctx)
	if err != nil {
		return none, err
	}
	tmp, n, err := s.spool(body, extract.MaxFile)
	if err != nil {
		return none, err
	}
	defer drop(tmp)
	mime, err := extract.Detect(tmp, n, filename)
	if err != nil {
		code, msg := fileProblem(err), "This file is not a PDF, DOCX, TXT or MD file."
		if code == "" {
			return none, err
		}
		if errors.Is(err, extract.ErrBroken) {
			msg = "The file is damaged."
		}
		return none, invalid("file", code, msg)
	}
	key, err := storage.Key(storage.TenantKey(ctx), "knowledge", fileExt[mime])
	if err != nil {
		return none, err
	}
	var out db.KnowledgeSource
	stored := false
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := s.room(ctx, q, p); err != nil {
			return err
		}
		if err := s.storageRoom(ctx, tx, q, p, n); err != nil {
			return err
		}
		if _, err := tmp.Seek(0, io.SeekStart); err != nil {
			return err
		}
		stored = true
		if err := s.o.Stores.Private.Put(ctx, key, tmp, n, mime, storage.PutOptions{}); err != nil {
			return err
		}
		id := uuid.Must(uuid.NewV7())
		if _, err := q.InsertKnowledgeSource(ctx, db.InsertKnowledgeSourceParams{ID: id, Kind: File, Name: name, Status: Waiting, RefreshEvery: "never",
			FileName: &filename, MimeType: &mime, StorageKey: &key, SizeBytes: n, CreatedBy: actor(ctx)}); err != nil {
			return err
		}
		if out, err = s.start(ctx, tx, q, id); err != nil {
			return err
		}
		return record(ctx, q, "knowledge.source_create", out, map[string]any{"size_bytes": n})
	})
	if err != nil && stored {
		_ = s.o.Stores.Private.Delete(context.WithoutCancel(ctx), key)
	}
	return out, err
}

// storageRoom checks the plan's storage as the media library does.
func (s *Service) storageRoom(ctx context.Context, tx pgx.Tx, q *db.Queries, p entitlements.Plan, n int64) error {
	if !p.Limited(entitlements.Storage) {
		return nil
	}
	if err := q.LockTenantPlanCounter(ctx, string(entitlements.Storage)); err != nil {
		return err
	}
	used, err := q.StorageBytesUsed(ctx)
	if err != nil {
		return err
	}
	if err := p.AllowAdd(entitlements.Storage, used, n); err != nil {
		return err
	}
	return notify.PlanLimit(ctx, tx, notify.Usage{Resource: notify.LimitStorage, Used: used + n, Limit: p.StorageBytes, Period: notify.MonthPeriod(s.o.Now())})
}

// spool copies body to scratch space.
func (s *Service) spool(body io.Reader, limit int64) (*os.File, int64, error) {
	if err := os.MkdirAll(s.o.Stores.Scratch, 0o700); err != nil {
		return nil, 0, err
	}
	f, err := os.CreateTemp(s.o.Stores.Scratch, "knowledge-*")
	if err != nil {
		return nil, 0, err
	}
	n, err := io.Copy(f, io.LimitReader(body, limit+1))
	switch {
	case err != nil:
	case n > limit:
		err = invalid("file", "too_big", fmt.Sprintf("The file is larger than %d MB.", limit>>20))
	case n == 0:
		err = invalid("file", "empty_file", "The file is empty.")
	}
	if err != nil {
		drop(f)
		return nil, 0, err
	}
	return f, n, nil
}

func drop(f *os.File) {
	_ = f.Close()
	_ = os.Remove(f.Name())
}

func fileProblem(err error) string {
	for e, code := range map[error]string{extract.ErrType: "type", extract.ErrBroken: "broken", extract.ErrPassword: "password",
		extract.ErrEmpty: "empty", extract.ErrTooBig: "too_big"} {
		if errors.Is(err, e) {
			return code
		}
	}
	return ""
}

func hash(title, body string) string {
	h := sha256.New()
	_, _ = io.WriteString(h, title+"\x00"+body)
	return hex.EncodeToString(h.Sum(nil))
}

func runes(s string) int { return utf8.RuneCountInString(s) }

// ── Preview ────────────────────────────────────────────────────────────────

// Preview is what a website source would read.
type Preview struct {
	site.Listing
	// Pages are at most what the plan still has room for.
	WillRead int
}

// Preview looks at a website without saving anything.
func (s *Service) Preview(ctx context.Context, in CreateInput) (Preview, error) {
	u, err := s.o.Sites.Parse(in.URL)
	if err != nil {
		return Preview{}, siteError(err)
	}
	if err := s.allow(ctx, "preview", ratelimit.PerMinute(previewsPerMin)); err != nil {
		return Preview{}, err
	}
	limit := defaultPages
	if in.PageLimit > 0 {
		limit = min(in.PageLimit, maxPages)
	}
	usage, p, err := s.Usage(ctx)
	if err != nil {
		return Preview{}, err
	}
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	l, err := s.o.Sites.List(ctx, u, in.Scope == "site", limit)
	if err != nil && len(l.Pages) == 0 {
		return Preview{}, siteError(err)
	}
	out := Preview{Listing: l, WillRead: len(l.Pages)}
	if p.Limited(entitlements.KnowledgePages) {
		out.WillRead = min(out.WillRead, int(max(p.Count(entitlements.KnowledgePages)-usage.Pages, 0)))
	}
	out.Pages = out.Pages[:min(out.WillRead, previewPages)]
	return out, nil
}
