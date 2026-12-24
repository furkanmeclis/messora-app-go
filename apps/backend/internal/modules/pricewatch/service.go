package pricewatch

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"maps"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// TypeCheck is the hourly platform job; each source is read once a day, a
// failed one every hour until it reads again.
const TypeCheck = queue.TypePriceCheck

// SettingKey is the platform_settings key of what the checks read.
const SettingKey = "price_checks"

const (
	every = 24 * time.Hour
	// A page that fails once is mostly a network fault: the alert goes out
	// at the third failed hour in a row, then once a day.
	alertAfter = 3
)

// state is what the last checks of a source found.
type state struct {
	LastCheckedAt *time.Time `json:"last_checked_at,omitempty"`
	// LastReadAt is the last check that read the page; Cards, Models and
	// Unread are what it said.
	LastReadAt *time.Time   `json:"last_read_at,omitempty"`
	Error      string       `json:"error,omitempty"`
	Failures   int          `json:"failures,omitempty"`
	FailingAt  *time.Time   `json:"failing_at,omitempty"`
	Cards      []time.Time  `json:"cards,omitempty"`
	Models     []ModelPrice `json:"models,omitempty"`
	Unread     []string     `json:"unread,omitempty"`
	// Alerted names the differences the last alert was about.
	Alerted string `json:"alerted,omitempty"`
}

// Options wires the service.
type Options struct {
	Queries *db.Queries
	// Tx runs platform work in a transaction (identity.PlatformTx).
	Tx func(ctx context.Context, fn func(q *db.Queries) error) error
	AI *ai.Service
	// Raise sends an operations alert (alerts.Service.Raise).
	Raise func(ctx context.Context, a alerts.Alert) (alerts.Event, error)
	// Scheduled is false where the job does not run (PRICE_CHECKS=false).
	Scheduled bool
	Logger    *slog.Logger
	Now       func() time.Time
}

// Service checks prices.
type Service struct {
	o    Options
	mu   sync.RWMutex
	urls map[Source]string
	http *http.Client
}

// New returns the service.
func New(o Options) *Service {
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{o: o, urls: maps.Clone(urls), http: &http.Client{Timeout: 30 * time.Second}}
}

// SetURLs points the checks at other pages (tests).
func (s *Service) SetURLs(u map[Source]string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.urls = maps.Clone(u)
}

func (s *Service) url(src Source) string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.urls[src]
}

func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

func (s *Service) load(ctx context.Context, q *db.Queries) (map[Source]state, error) {
	st := map[Source]state{}
	raw, err := q.GetPlatformSetting(pctx(ctx), SettingKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return st, nil
	}
	if err != nil {
		return nil, err
	}
	if json.Unmarshal(raw, &st) != nil || st == nil {
		return map[Source]state{}, nil // read again by the next check
	}
	return st, nil
}

// update changes one source's state; checks of two sources, or of the
// worker and an admin, do not undo each other.
func (s *Service) update(ctx context.Context, src Source, fn func(*state)) (state, error) {
	var out state
	err := s.o.Tx(ctx, func(q *db.Queries) error {
		if err := q.LockPriceChecks(pctx(ctx)); err != nil {
			return err
		}
		all, err := s.load(ctx, q)
		if err != nil {
			return err
		}
		out = all[src]
		fn(&out)
		all[src] = out
		raw, err := json.Marshal(all)
		if err != nil {
			return err
		}
		return q.UpsertPlatformSetting(pctx(ctx), db.UpsertPlatformSettingParams{Key: SettingKey, Value: raw})
	})
	return out, err
}

// Tick checks the sources that are due.
func (s *Service) Tick(ctx context.Context) error {
	if !s.o.Scheduled {
		return nil
	}
	st, err := s.load(ctx, s.o.Queries)
	if err != nil {
		return err
	}
	var errs []error
	for _, src := range Sources {
		c := st[src]
		// Half an hour of slack: the hourly job never skips a day's check.
		if c.Failures == 0 && c.LastCheckedAt != nil && s.o.Now().Sub(*c.LastCheckedAt) < every-30*time.Minute {
			continue
		}
		errs = append(errs, s.Check(ctx, src))
	}
	return errors.Join(errs...)
}

// Check reads one source's page and records what it says. An unreadable
// page is recorded, not returned; what was read before stays.
func (s *Service) Check(ctx context.Context, src Source) error {
	now := s.o.Now().UTC()
	var cards []time.Time
	var models []ModelPrice
	var unread []string
	page, rerr := fetch(ctx, s.http, s.url(src))
	switch {
	case rerr != nil:
	case src == Meta:
		cards, rerr = parseMeta(page)
	default:
		models, unread, rerr = parseModels(src, page, now)
	}
	st, err := s.update(ctx, src, func(c *state) {
		c.LastCheckedAt = &now
		if rerr != nil {
			if c.Failures == 0 {
				c.FailingAt = &now
			}
			c.Failures++
			c.Error = clip(rerr.Error())
			return
		}
		c.LastReadAt, c.Error, c.Cards, c.Models, c.Unread = &now, "", cards, models, unread
	})
	if err != nil {
		return err
	}
	if rerr != nil {
		s.o.Logger.WarnContext(ctx, "price check failed", "source", src, "failures", st.Failures, "err", rerr)
		if st.Failures%int(every/time.Hour) == alertAfter {
			s.raise(ctx, failureAlert(src, s.url(src), st))
		}
		return nil
	}
	return s.report(ctx, src, st)
}

// report ends a failure and tells about differences not told yet.
func (s *Service) report(ctx context.Context, src Source, st state) error {
	found, err := s.differences(ctx, src, st)
	if err != nil {
		return err
	}
	seen := digest(found)
	if st.Failures == 0 && seen == st.Alerted {
		return nil
	}
	if _, err := s.update(ctx, src, func(c *state) { c.Failures, c.FailingAt, c.Alerted = 0, nil, seen }); err != nil {
		return err
	}
	if st.Failures >= alertAfter {
		s.raise(ctx, recoveredAlert(src, st))
	}
	if seen != "" && seen != st.Alerted {
		s.raise(ctx, changeAlert(src, s.url(src), found))
	}
	return nil
}

// differences describes what the admin should be told about a source: a
// card that is missing, or changed prices (a model without a price is shown
// on the page only).
func (s *Service) differences(ctx context.Context, src Source, st state) ([]string, error) {
	var out []string
	if src == Meta {
		cards, err := s.cards(ctx, st)
		for _, c := range cards {
			if !c.Imported {
				out = append(out, c.EffectiveFrom.Format(time.DateOnly))
			}
		}
		return out, err
	}
	in, err := s.inputs(ctx)
	if err != nil {
		return nil, err
	}
	changes, _ := s.compare(src, st, in)
	for _, p := range changes {
		if p.Change == ChangeDifference {
			out = append(out, p.Model+" ("+trim(p.Current.Input)+" / "+trim(p.Current.Output)+" → "+trim(p.Next.Input)+" / "+trim(p.Next.Output)+")")
		}
	}
	return out, nil
}

func (s *Service) raise(ctx context.Context, a alerts.Alert) {
	if s.o.Raise == nil {
		return
	}
	if _, err := s.o.Raise(ctx, a); err != nil {
		s.o.Logger.ErrorContext(ctx, "price check alert", "err", err)
	}
}

// Card is a rate card Meta publishes.
type Card struct {
	EffectiveFrom time.Time
	Upcoming      bool
	// Imported: a card starting on that day (or later, but already in
	// force) is in the price table.
	Imported bool
}

func (s *Service) cards(ctx context.Context, st state) ([]Card, error) {
	rows, err := s.o.Queries.MetaRateDates(pctx(ctx))
	if err != nil {
		return nil, err
	}
	now := s.o.Now().UTC()
	out := []Card{}
	for _, d := range st.Cards {
		c := Card{EffectiveFrom: d, Upcoming: d.After(now)}
		for _, r := range rows {
			from := r.EffectiveFrom.Time
			if !from.Before(d) && (c.Upcoming || !from.After(now)) {
				c.Imported = true
			}
		}
		out = append(out, c)
	}
	// A card replaced by a later one that is in force already is history.
	for len(out) > 1 && !out[1].Upcoming {
		out = out[1:]
	}
	return out, nil
}

type inputs struct {
	prices    []db.GetAIPriceRow
	catalogue map[ai.Kind][]string
}

func (s *Service) inputs(ctx context.Context) (inputs, error) {
	in := inputs{catalogue: map[ai.Kind][]string{}}
	var err error
	if in.prices, err = s.o.AI.ListPrices(pctx(ctx)); err != nil {
		return in, err
	}
	models, err := s.o.Queries.ListPlatformAIModels(pctx(ctx), false)
	for _, m := range models {
		k := ai.Kind(m.ProviderKind)
		in.catalogue[k] = append(in.catalogue[k], m.ModelID)
	}
	return in, err
}

func (s *Service) compare(src Source, st state, in inputs) ([]Proposal, []string) {
	if len(st.Models) == 0 {
		return nil, nil
	}
	return compare(src, s.url(src), st.Models, in.prices, in.catalogue[ai.Kind(src)], s.o.Now())
}

// Choice is a difference an admin applies, as they saw it.
type Choice struct {
	Kind   ai.Kind
	Model  string
	Digest string
	// Held confirms a difference that is held for review.
	Held bool
}

// Apply writes the chosen prices, valid from today and confirmed by the
// admin. Nothing is written when one of them is no longer what the admin
// saw, or is held and not confirmed.
func (s *Service) Apply(ctx context.Context, choices []Choice, actor *uuid.UUID) error {
	st, err := s.load(ctx, s.o.Queries)
	if err != nil {
		return err
	}
	in, err := s.inputs(ctx)
	if err != nil {
		return err
	}
	var apply []Proposal
	for _, c := range choices {
		found, _ := s.compare(Source(c.Kind), st[Source(c.Kind)], in)
		i := slices.IndexFunc(found, func(p Proposal) bool { return p.Model == c.Model && p.Digest == c.Digest })
		if i < 0 {
			return apperr.Conflict("PRICE_CHECK_CHANGED", "The price of "+c.Model+" changed since you opened the page. Look at it again.")
		}
		if len(found[i].Held) > 0 && !c.Held {
			return apperr.Conflict("PRICE_HELD", "The price of "+c.Model+" is unusual and needs its own confirmation.")
		}
		apply = append(apply, found[i])
	}
	return s.o.Tx(ctx, func(q *db.Queries) error {
		now := s.o.Now().UTC()
		day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
		for _, p := range apply {
			p.Next.EffectiveFrom = day
			row, err := ai.ApplyCheckedPrice(pctx(ctx), q, p.Next, actor, now)
			if err != nil {
				return err
			}
			changes := map[string]any{"provider_kind": p.Kind, "model_pattern": p.Model, "input": p.Next.Input, "output": p.Next.Output,
				"effective_from": day.Format(time.DateOnly), "source_url": p.Next.SourceURL}
			if p.Current != nil {
				changes["input"] = []any{trim(p.Current.Input), p.Next.Input}
				changes["output"] = []any{trim(p.Current.Output), p.Next.Output}
			}
			if len(p.Held) > 0 {
				changes["held"] = p.Held
			}
			if err := audit.Record(pctx(ctx), q, audit.Entry{Action: "ai.price.apply", EntityType: "ai_model_price", EntityID: &row, Changes: changes}); err != nil {
				return err
			}
		}
		return nil
	})
}

func trim(v string) string {
	if strings.Contains(v, ".") {
		v = strings.TrimSuffix(strings.TrimRight(v, "0"), ".")
	}
	return v
}

func clip(v string) string {
	if r := []rune(v); len(r) > 300 {
		return string(r[:300])
	}
	return v
}
