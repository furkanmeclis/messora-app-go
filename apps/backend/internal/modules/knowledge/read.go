package knowledge

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/find"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/site"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Task types.
const (
	// TypeRead reads one source, for a few minutes at a time.
	TypeRead = "knowledge:read"
	// TypeTick starts the reads that are due and wakes lost ones.
	TypeTick = "knowledge:tick"
	// TypeDeleteFiles removes the files of deleted sources from the store.
	TypeDeleteFiles = "knowledge:delete_files"
)

// ReadPayload names a read. A source has one at a time: a newer one makes
// the older one stop.
type ReadPayload struct {
	SourceID uuid.UUID `json:"source_id"`
	RunID    uuid.UUID `json:"run_id"`
}

// FilesPayload names files to remove.
type FilesPayload struct {
	Keys []string `json:"keys"`
}

// giveUpAfter is how many pages in a row may fail to answer before the site
// counts as down.
const giveUpAfter = 5

// errReplaced ends a read that another one replaced, or whose source is gone.
var errReplaced = errors.New("knowledge: the read was replaced")

// start begins a read of the source.
func (s *Service) start(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID) (db.KnowledgeSource, error) {
	run := uuid.Must(uuid.NewV7())
	src, err := q.StartKnowledgeRun(ctx, db.StartKnowledgeRunParams{ID: id, RunID: &run})
	if err != nil {
		return src, err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeRead), ReadPayload{SourceID: id, RunID: run}, 0)
	return src, err
}

// Refresh reads a website or a file again now.
func (s *Service) Refresh(ctx context.Context, id uuid.UUID) error {
	if err := s.allow(ctx, "refresh", ratelimit.Limit{Rate: refreshesPerHour, Period: time.Hour, Burst: refreshesPerHour}); err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		src, err := q.LockKnowledgeSource(ctx, id)
		if err != nil {
			return notFound(err, "Source")
		}
		if src.Kind == FAQ {
			return apperr.Validation("source", "A list of questions has nothing to read again.")
		}
		if src.RunID != nil {
			return apperr.Conflict(CodeReading, "This source is being read already.")
		}
		if src, err = s.start(ctx, tx, q, id); err != nil {
			return err
		}
		return record(ctx, q, "knowledge.source_refresh", src, nil)
	})
}

// Tick starts the reads that are due and restarts those whose task was lost.
func (s *Service) Tick(ctx context.Context) error {
	ok, err := s.Active(ctx)
	if err != nil || !ok {
		return err
	}
	if err := s.indexMissing(ctx); err != nil {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.DeleteOldKnowledgeQuestions(ctx); err != nil {
			return err
		}
		due, err := q.DueKnowledgeSources(ctx)
		if err != nil {
			return err
		}
		for _, id := range due {
			if _, err := s.start(ctx, tx, q, id); err != nil {
				return err
			}
		}
		lost, err := q.StaleKnowledgeRuns(ctx)
		if err != nil {
			return err
		}
		for _, r := range lost {
			if _, err := q.TouchKnowledgeRun(ctx, db.TouchKnowledgeRunParams{ID: r.ID, RunID: &r.RunID}); err != nil {
				return err
			}
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRead), ReadPayload{SourceID: r.ID, RunID: r.RunID}, 0); err != nil {
				return err
			}
		}
		return nil
	})
}

// Read goes on with a read until it is done or its time is up; then the
// next task goes on where it stopped. Every page is saved on its own, so a
// restart loses at most one.
func (s *Service) Read(ctx context.Context, p ReadPayload) error {
	ok, err := s.Active(ctx)
	if err != nil || !ok {
		return err // paused: the tick goes on once it is active again
	}
	src, err := s.q.GetKnowledgeSource(ctx, p.SourceID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (src.RunID == nil || *src.RunID != p.RunID)) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := s.touch(ctx, s.q, p); err != nil {
		return ignoreReplaced(err)
	}
	if src.Kind == File {
		err = s.readFile(ctx, src, p)
	} else {
		err = s.readSite(ctx, src, p)
	}
	return ignoreReplaced(err)
}

func ignoreReplaced(err error) error {
	if errors.Is(err, errReplaced) {
		return nil
	}
	return err
}

func (s *Service) touch(ctx context.Context, q *db.Queries, p ReadPayload) error {
	n, err := q.TouchKnowledgeRun(ctx, db.TouchKnowledgeRunParams{ID: p.SourceID, RunID: &p.RunID})
	if err == nil && n == 0 {
		err = errReplaced
	}
	return err
}

func ptr[T comparable](v T) *T {
	var zero T
	if v == zero {
		return nil
	}
	return &v
}

// finish ends the read: the source is ready when anything of it can be used.
func (s *Service) finish(ctx context.Context, q *db.Queries, src db.KnowledgeSource, p ReadPayload, problem string) error {
	st, err := q.KnowledgeDocumentStats(ctx, src.ID)
	if err != nil {
		return err
	}
	status := Ready
	if st.Ready == 0 {
		status = Failed
		if problem == "" {
			problem = st.FirstProblem
		}
	}
	n, err := q.FinishKnowledgeRun(ctx, db.FinishKnowledgeRunParams{ID: src.ID, RunID: &p.RunID, Status: status, Problem: ptr(problem),
		NextReadAt: nextRead(src.RefreshEvery, s.o.Now())})
	if err == nil && n == 0 {
		err = errReplaced
	}
	return err
}

// textRoom reports whether the plan has room for n more bytes of text in
// place of old ones.
func (s *Service) textRoom(ctx context.Context, q *db.Queries, plan entitlements.Plan, old, n int64) (bool, error) {
	if !plan.Limited(entitlements.KnowledgeText) || n <= old {
		return true, nil
	}
	if err := q.LockTenantPlanCounter(ctx, string(entitlements.KnowledgeText)); err != nil {
		return false, err
	}
	u, err := q.KnowledgeUsage(ctx)
	return u.TextBytes-old+n <= plan.Count(entitlements.KnowledgeText), err
}

// ── A file ─────────────────────────────────────────────────────────────────

func (s *Service) readFile(ctx context.Context, src db.KnowledgeSource, p ReadPayload) error {
	t, err := s.fileText(ctx, src)
	problem := fileProblem(err)
	if err != nil && problem == "" {
		if errors.Is(err, storage.ErrNotFound) {
			problem = "broken"
		} else {
			return err // the store or the worker: tried again
		}
	}
	plan, err := s.plan(ctx)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := s.touch(ctx, q, p); err != nil {
			return err
		}
		if problem == "" {
			if t.Title == "" {
				t.Title = src.Name
			}
			// The old text goes first: it makes room for the new one.
			if err := q.DeleteKnowledgeDocuments(ctx, src.ID); err != nil {
				return err
			}
			ok, err := s.textRoom(ctx, q, plan, 0, int64(len(t.Title)+len(t.Body)))
			if err != nil {
				return err
			}
			if !ok {
				problem = problemPlanText
			} else {
				d, err := q.InsertKnowledgeDocument(ctx, db.InsertKnowledgeDocumentParams{SourceID: src.ID, Title: t.Title, Content: t.Body,
					ContentHash: hash(t.Title, t.Body)})
				if err != nil {
					return err
				}
				if err := index(ctx, q, src.ID, d.ID, t.Title, t.Body); err != nil {
					return err
				}
				if t.Truncated {
					problem = problemTruncated
				}
			}
		}
		return s.finish(ctx, q, src, p, problem)
	})
}

func (s *Service) fileText(ctx context.Context, src db.KnowledgeSource) (extract.Text, error) {
	r, _, err := s.o.Stores.Private.Get(ctx, *src.StorageKey)
	if err != nil {
		return extract.Text{}, err
	}
	defer func() { _ = r.Close() }()
	f, _, err := s.spool(r, extract.MaxFile)
	if err != nil {
		return extract.Text{}, err
	}
	defer drop(f)
	return extract.Run(ctx, f, *src.MimeType)
}

// DeleteFiles removes stored files of deleted sources.
func (s *Service) DeleteFiles(ctx context.Context, p FilesPayload) error {
	var errs []error
	for _, k := range p.Keys {
		if err := storage.CheckTenantKey(storage.TenantKey(ctx), k); err != nil {
			errs = append(errs, err)
			continue
		}
		errs = append(errs, s.o.Stores.Private.Delete(ctx, k))
	}
	return errors.Join(errs...)
}

// ── A website ──────────────────────────────────────────────────────────────

func problemOf(err error) string {
	var p site.Problem
	if errors.As(err, &p) {
		return string(p)
	}
	return ""
}

func (s *Service) readSite(ctx context.Context, src db.KnowledgeSource, p ReadPayload) error {
	until := time.Now().Add(s.budget)
	plan, err := s.plan(ctx)
	if err != nil {
		return err
	}
	var host *site.Host
	var first *extract.Page
	if !src.RunListed {
		l, err := s.list(ctx, src, p, plan)
		if err != nil || l.Host == nil {
			return err
		}
		host = l.Host
		if l.FirstProblem == nil {
			first = &l.First
		}
	}
	down := 0
	for {
		doc, err := s.q.NextKnowledgePage(ctx, db.NextKnowledgePageParams{SourceID: src.ID, RunID: p.RunID})
		if errors.Is(err, pgx.ErrNoRows) {
			return s.done(ctx, src, p)
		}
		if err != nil {
			return err
		}
		if time.Now().After(until) {
			return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
				if err := s.touch(ctx, q, p); err != nil {
					return err
				}
				_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRead), p, 0)
				return err
			})
		}
		u, err := url.Parse(*doc.Url)
		if err != nil {
			return err
		}
		var page extract.Page
		var problem error
		switch {
		case first != nil && doc.Position == 0:
			page, first = *first, nil // the listing has just read it
		default:
			if host == nil {
				if host, problem = s.o.Sites.Open(ctx, u); problem != nil {
					host = nil
				}
			}
			if problem == nil {
				page, _, problem = host.Page(ctx, u, doc.Position == 0)
			}
		}
		if problem != nil && problemOf(problem) == "" {
			return problem // the worker stops, or an error of ours
		}
		if err := s.savePage(ctx, p, doc, page, problemOf(problem), plan); err != nil {
			return err
		}
		if site.Problem(problemOf(problem)).Down() {
			down++
		} else {
			down = 0
		}
		if down >= giveUpAfter {
			return s.giveUp(ctx, src, p, problemOf(problem))
		}
	}
}

// list finds the site's pages and stores them as waiting. A Listing without
// a host means that the read has ended with a problem.
func (s *Service) list(ctx context.Context, src db.KnowledgeSource, p ReadPayload, plan entitlements.Plan) (site.Listing, error) {
	u, err := url.Parse(*src.Url)
	if err != nil {
		return site.Listing{}, err
	}
	l, err := s.o.Sites.List(ctx, u, *src.Scope == "site", int(*src.PageLimit))
	if err != nil {
		problem := problemOf(err)
		if problem == "" {
			return site.Listing{}, err
		}
		// Nothing was found, nothing is thrown away: the pages of an
		// earlier read stay, except a single page that is gone.
		return site.Listing{}, s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
			if err := s.touch(ctx, q, p); err != nil {
				return err
			}
			if *src.Scope == "page" && gone(problem) {
				if err := q.DeleteKnowledgeDocuments(ctx, src.ID); err != nil {
					return err
				}
			}
			return s.finish(ctx, q, src, p, problem)
		})
	}
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		problem := ""
		if err := q.LockTenantPlanCounter(ctx, string(entitlements.KnowledgePages)); err != nil {
			return err
		}
		pages := l.Pages
		if plan.Limited(entitlements.KnowledgePages) {
			others, err := q.KnowledgePagesOfOthers(ctx, src.ID)
			if err != nil {
				return err
			}
			if room := int(max(plan.Count(entitlements.KnowledgePages)-others, 0)); len(pages) > room {
				pages, problem = pages[:room], problemPlanPages
			}
		}
		for i, a := range pages {
			if err := q.ListKnowledgePage(ctx, db.ListKnowledgePageParams{SourceID: src.ID, Position: int64(i), Url: a, RunID: p.RunID}); err != nil {
				return err
			}
		}
		// Pages that left the site go now: they make room, and the AI must
		// not answer from them. When a sitemap did not answer nobody knows
		// which left, and all stay.
		if l.Unsure {
			problem = problemSitemap
		} else if _, err := q.DeleteUnlistedKnowledgePages(ctx, db.DeleteUnlistedKnowledgePagesParams{SourceID: src.ID, RunID: p.RunID}); err != nil {
			return err
		}
		n, err := q.SetKnowledgeRunListed(ctx, db.SetKnowledgeRunListedParams{ID: src.ID, RunID: &p.RunID, Problem: ptr(problem)})
		if err == nil && n == 0 {
			err = errReplaced
		}
		return err
	})
	return l, err
}

// gone reports a page its owner took away: its old text is not used any more.
func gone(problem string) bool {
	switch site.Problem(problem) {
	case site.NotFound, site.Robots, site.Forbidden, site.Blocked, site.OtherSite:
		return true
	}
	return false
}

func (s *Service) savePage(ctx context.Context, p ReadPayload, doc db.KnowledgeDocument, page extract.Page, problem string, plan entitlements.Plan) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := s.touch(ctx, q, p); err != nil {
			return err
		}
		if problem == "" {
			if page.Title == "" {
				page.Title = *doc.Url
			}
			page.Title = extract.CleanTitle(page.Title)
			ok, err := s.textRoom(ctx, q, plan, deref(doc.TextBytes), int64(len(page.Title)+len(page.Body)))
			if err != nil {
				return err
			}
			if ok {
				kept := ""
				if page.Truncated {
					kept = problemTruncated
				}
				h := hash(page.Title, page.Body)
				if err := q.SaveKnowledgeDocument(ctx, db.SaveKnowledgeDocumentParams{ID: doc.ID, Title: page.Title, Content: page.Body,
					ContentHash: h, Problem: ptr(kept)}); err != nil {
					return err
				}
				if h == doc.ContentHash && doc.WordsVersion == find.Version {
					return nil // the passages, and who cited them, stay
				}
				return index(ctx, q, doc.SourceID, doc.ID, page.Title, page.Body)
			}
			problem = problemPlanText
		}
		forget := gone(problem) || problem == problemPlanText
		if forget {
			if err := q.DeleteKnowledgePassages(ctx, doc.ID); err != nil {
				return err
			}
		}
		return q.FailKnowledgeDocument(ctx, db.FailKnowledgeDocumentParams{ID: doc.ID, Problem: problem, Forget: forget})
	})
}

func deref[T any](p *T) T {
	var zero T
	if p == nil {
		return zero
	}
	return *p
}

// giveUp ends the read of a site that stopped answering: what was read
// stays, the rest is marked and tried by the next read.
func (s *Service) giveUp(ctx context.Context, src db.KnowledgeSource, p ReadPayload, problem string) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := s.touch(ctx, q, p); err != nil {
			return err
		}
		if _, err := q.AbandonKnowledgePages(ctx, src.ID); err != nil {
			return err
		}
		return s.finish(ctx, q, src, p, problem)
	})
}

func (s *Service) done(ctx context.Context, src db.KnowledgeSource, p ReadPayload) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		now, err := q.LockKnowledgeSource(ctx, src.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			return errReplaced
		}
		if err != nil {
			return err
		}
		return s.finish(ctx, q, now, p, deref(now.Problem))
	})
}
