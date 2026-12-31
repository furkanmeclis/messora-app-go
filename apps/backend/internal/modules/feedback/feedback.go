// Package feedback is the feedback engine (docs/SUPPORT.md "Feedback
// engine"): short forms about a module, about what a person used lately and
// about Messora as a whole; how often they are asked; the permission to
// publish a text on the website and to name a company among the customers;
// and how often members open which module, which decides what is asked.
//
// Quick feedback (five faces, POST /support/feedback) is the support
// module's; its 1–5 ratings and the 1–10 scores here are never mixed.
//
// Answers are for Messora only. The workspace's database role may write them
// but not read a score or a text back, they are in no audit log, notice or
// log line, and only the platform panel shows them.
package feedback

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// SettingKey is the platform setting that says what is on.
const SettingKey = "feedback"

// PermissionCompany lets a member speak for the company: sign a published
// text with its name and put it on the customers' list.
const PermissionCompany = "settings.update"

// maxFiles is how many screenshots go with a form.
const maxFiles = 3

// maxAnswer is the longest answer, in characters.
const maxAnswer = 2000

// Options wires the service.
type Options struct {
	// Plans is the companies' plan provider, asked at call time.
	Plans func() entitlements.Provider
	// Company is the workspace's name and whether it has a logo.
	Company func(ctx context.Context) (name string, logo bool, err error)
	// Attachments are the platform's limits of uploaded files.
	Attachments func(ctx context.Context) (api.SupportAttachmentLimits, error)
	Logger      *slog.Logger
}

// Service implements the feedback engine.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	now  func() time.Time

	mu       sync.Mutex
	cached   *api.PlatformFeedbackSettings
	cachedAt time.Time
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), o: o, now: time.Now}
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	return database.InTx(ctx, s.pool, func(tx pgx.Tx) error { return fn(s.q.WithTx(tx)) })
}

const settingsTTL = 15 * time.Second

// Settings say what is on (cached for 15 seconds); all of it is off until
// an admin turns it on.
func (s *Service) Settings(ctx context.Context) (api.PlatformFeedbackSettings, error) {
	s.mu.Lock()
	if s.cached != nil && s.now().Sub(s.cachedAt).Abs() < settingsTTL {
		v := *s.cached
		s.mu.Unlock()
		return v, nil
	}
	s.mu.Unlock()
	var v api.PlatformFeedbackSettings
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), SettingKey)
	if err != nil && !noRows(err) {
		return v, err
	}
	if err == nil {
		if err := json.Unmarshal(raw, &v); err != nil {
			return api.PlatformFeedbackSettings{}, err
		}
	}
	s.mu.Lock()
	s.cached, s.cachedAt = &v, s.now()
	s.mu.Unlock()
	return v, nil
}

func (s *Service) invalidate() {
	s.mu.Lock()
	s.cached = nil
	s.mu.Unlock()
}

// switchOf is the switch of a question set.
func switchOf(st api.PlatformFeedbackSettings, set string) api.PlatformFeedbackSetSwitch {
	switch set {
	case setModule:
		return st.Module
	case setPeriodic:
		return st.Periodic
	case setGeneral:
		return st.General
	}
	return api.PlatformFeedbackSetSwitch{Enabled: st.Listing}
}

// set is question set key in version (0: the latest).
func (s *Service) set(ctx context.Context, key string, version int64) (questionSet, error) {
	out := questionSet{key: key, version: 1, texts: builtin[key]}
	if version == 1 {
		return out, nil
	}
	c := tenant.System(ctx)
	var row db.FeedbackQuestionSet
	var err error
	if version > 1 {
		row, err = s.q.GetFeedbackQuestionSet(c, db.GetFeedbackQuestionSetParams{Key: key, Version: version})
		if noRows(err) {
			return out, apperr.Validation("version", "Unknown version")
		}
	} else {
		row, err = s.latest(c, key)
		if noRows(err) {
			return out, nil
		}
	}
	if err != nil {
		return out, err
	}
	out.version, out.texts = row.Version, nil
	return out, json.Unmarshal(row.Texts, &out.texts)
}

func (s *Service) latest(ctx context.Context, key string) (db.FeedbackQuestionSet, error) {
	rows, err := s.q.ListLatestFeedbackQuestionSets(ctx)
	if err != nil {
		return db.FeedbackQuestionSet{}, err
	}
	if i := slices.IndexFunc(rows, func(r db.FeedbackQuestionSet) bool { return r.Key == key }); i >= 0 {
		return rows[i], nil
	}
	return db.FeedbackQuestionSet{}, pgx.ErrNoRows
}

// person is the member a request is about.
type person struct {
	p      *principal.Principal
	user   db.User
	loc    *time.Location
	locale string
}

// member is the signed-in member acting in person. A platform admin in the
// company's panel through support access is nobody to ask.
func (s *Service) member(ctx context.Context, l *api.Locale) (person, error) {
	p := principal.From(ctx)
	if p == nil || p.Kind != principal.KindUser {
		return person{}, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	if p.Support != nil || !p.InPerson() {
		return person{}, apperr.Forbidden("SUPPORT_SESSION_NOT_ALLOWED", "Feedback is the member's own.")
	}
	u, err := s.q.GetUserByID(tenant.System(ctx), p.ID)
	if err != nil {
		return person{}, err
	}
	out := person{p: p, user: u, loc: zone(u.Timezone), locale: language(u.Locale)}
	if l != nil && *l != "" {
		out.locale = language(string(*l))
	}
	return out, nil
}

// company reports whether the person may speak for the company.
func (m person) company() bool { return m.p.Has(PermissionCompany) }

func (s *Service) openModules(ctx context.Context, p *principal.Principal) ([]module, error) {
	plan, err := entitlements.For(ctx, s.o.Plans())
	if err != nil {
		return nil, err
	}
	out := []module{}
	for _, m := range modules {
		if m.open(p, plan) {
			out = append(out, m)
		}
	}
	return out, nil
}

func (s *Service) preference(ctx context.Context, id uuid.UUID) (db.FeedbackPreference, error) {
	v, err := s.q.GetFeedbackPreference(ctx, id)
	if noRows(err) {
		return db.FeedbackPreference{UserID: id, Frequency: monthly}, nil
	}
	return v, err
}

// State is what the panel and the app show: the person's setting, the forms
// they may open and whether an invitation is due.
func (s *Service) State(ctx context.Context, l *api.Locale) (api.FeedbackState, error) {
	out := api.FeedbackState{Frequency: monthly, Forms: []api.FeedbackStateForms{}, Modules: []string{}}
	st, err := s.Settings(ctx)
	if err != nil {
		return out, err
	}
	if out.Attachments, err = s.o.Attachments(ctx); err != nil {
		return out, err
	}
	out.Attachments.MaxFiles = min(maxFiles, out.Attachments.MaxFiles)
	if p := principal.From(ctx); p != nil && p.Support != nil {
		return out, nil
	}
	m, err := s.member(ctx, l)
	if err != nil {
		return out, err
	}
	pref, err := s.preference(ctx, m.p.ID)
	if err != nil {
		return out, err
	}
	out.Frequency = api.FeedbackFrequency(pref.Frequency)
	if !st.Enabled {
		return out, nil
	}
	out.Enabled = true
	open, err := s.openModules(ctx, m.p)
	if err != nil {
		return out, err
	}
	for _, o := range open {
		out.Modules = append(out.Modules, o.key)
	}
	if st.Module.Enabled && len(open) > 0 {
		out.Forms = append(out.Forms, api.FeedbackStateFormsModule)
	}
	if st.General.Enabled {
		out.Forms = append(out.Forms, api.FeedbackStateFormsGeneral)
	}
	if st.Listing && m.company() {
		has, err := s.q.HasFeedbackListing(ctx)
		if err != nil {
			return out, err
		}
		if !has {
			out.Forms = append(out.Forms, api.FeedbackStateFormsListing)
		}
	}
	form, err := s.next(ctx, s.q, m, st, pref)
	out.InvitationDue = form != nil
	return out, err
}

// SetFrequency changes how often the person is asked; reason is why they do
// not want to be.
func (s *Service) SetFrequency(ctx context.Context, l *api.Locale, in api.FeedbackFrequencyRequest) (api.FeedbackState, error) {
	m, err := s.member(ctx, l)
	if err != nil {
		return api.FeedbackState{}, err
	}
	f := string(in.Frequency)
	if !slices.Contains([]string{daily, weekly, monthly, never}, f) {
		return api.FeedbackState{}, apperr.Validation("frequency", "daily, weekly, monthly or never")
	}
	reason := ""
	if in.Reason != nil {
		reason = strings.TrimSpace(*in.Reason)
	}
	if len([]rune(reason)) > maxAnswer {
		return api.FeedbackState{}, tooLong("reason")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.FeedbackState{}, err
	}
	set, err := s.set(ctx, setOptOut, 0)
	if err != nil {
		return api.FeedbackState{}, err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		if err := q.SetFeedbackFrequency(ctx, db.SetFeedbackFrequencyParams{UserID: m.p.ID, Frequency: f}); err != nil {
			return err
		}
		if f != never || reason == "" || !st.Enabled {
			return nil
		}
		id := newID()
		raw, _ := json.Marshal([]answer{{Key: "reason", Question: set.text(m.locale, "reason"), Answer: reason}})
		return q.InsertFeedbackResponse(ctx, db.InsertFeedbackResponseParams{ID: id, SubmissionID: id, CreatedBy: m.p.ID, Kind: setOptOut,
			Answers: raw, SetVersion: set.version, Locale: m.locale, Source: source(m.p)})
	})
	if err != nil {
		return api.FeedbackState{}, err
	}
	return s.State(ctx, l)
}

// Claim takes the invitation that is due and returns its form: the row lock
// lets one device have it, the others get none.
func (s *Service) Claim(ctx context.Context, l *api.Locale) (api.FeedbackInvitation, error) {
	var out api.FeedbackInvitation
	st, err := s.Settings(ctx)
	if err != nil || !st.Enabled {
		return out, err
	}
	m, err := s.member(ctx, l)
	if err != nil {
		return out, err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		pref, err := q.LockFeedbackPreference(ctx, m.p.ID)
		if err != nil {
			return err
		}
		form, err := s.next(ctx, q, m, st, pref)
		if err != nil || form == nil {
			return err
		}
		out.Form = form
		return q.MarkFeedbackInvited(ctx, db.MarkFeedbackInvitedParams{UserID: m.p.ID, Now: s.now(), Form: string(form.Kind)})
	})
	if err != nil {
		return api.FeedbackInvitation{}, err
	}
	return out, nil
}

// Later puts the invitation off.
func (s *Service) Later(ctx context.Context, l *api.Locale) (api.FeedbackState, error) {
	m, err := s.member(ctx, l)
	if err != nil {
		return api.FeedbackState{}, err
	}
	if err := s.q.SnoozeFeedback(ctx, db.SnoozeFeedbackParams{UserID: m.p.ID, Until: s.now().Add(laterWait)}); err != nil {
		return api.FeedbackState{}, err
	}
	return s.State(ctx, l)
}

// next is the form to invite the person to now (nil: none is due).
func (s *Service) next(ctx context.Context, q *db.Queries, m person, st api.PlatformFeedbackSettings, pref db.FeedbackPreference) (*api.FeedbackForm, error) {
	now := s.now()
	if !st.Enabled || !due(pref, m.user.CreatedAt, now, m.loc) {
		return nil, nil //nolint:nilnil // nothing to ask is no error
	}
	open, err := s.openModules(ctx, m.p)
	if err != nil {
		return nil, err
	}
	var u usage
	var asked []string
	if st.Module.Enabled || st.Periodic.Enabled {
		if u, err = s.usageOf(ctx, q, m, now); err != nil {
			return nil, err
		}
		if asked, err = q.ListAskedModules(ctx, db.ListAskedModulesParams{UserID: m.p.ID, Since: now.Add(-askedAgain)}); err != nil {
			return nil, err
		}
	}
	for _, kind := range rotation(pref.LastForm) {
		if !switchOf(st, kind).Enabled {
			continue
		}
		var form api.FeedbackForm
		switch kind {
		case setModule:
			key := favourite(open, u, asked)
			if key == "" {
				continue
			}
			form, err = s.form(ctx, m, st, kind, []string{key}, "")
		case setPeriodic:
			keys, unused := periodic(open, u, asked)
			if len(keys) == 0 && unused == "" {
				continue
			}
			form, err = s.form(ctx, m, st, kind, keys, unused)
		case setGeneral:
			form, err = s.form(ctx, m, st, kind, nil, "")
		case setListing:
			if !m.company() || pref.ListingAskedAt != nil {
				continue
			}
			var has bool
			if has, err = q.HasFeedbackListing(ctx); err != nil {
				return nil, err
			}
			if has {
				continue
			}
			form, err = s.listingForm(ctx, m)
		}
		if err != nil {
			return nil, err
		}
		return &form, nil
	}
	return nil, nil //nolint:nilnil // nothing to ask is no error
}

func (s *Service) usageOf(ctx context.Context, q *db.Queries, m person, now time.Time) (usage, error) {
	today := day(now, m.loc)
	since := pgtype.Date{Time: today.AddDate(0, 0, -usagePeriod), Valid: true}
	rows, err := q.ListModuleUsage(ctx, db.ListModuleUsageParams{UserID: m.p.ID, Since: since})
	if err != nil {
		return usage{}, err
	}
	days, err := q.CountUsageDays(ctx, db.CountUsageDaysParams{UserID: m.p.ID, Since: since})
	if err != nil {
		return usage{}, err
	}
	var out usage
	first := today
	for _, r := range rows {
		out.modules = append(out.modules, used{module: r.Module, days: r.Days})
		if r.FirstDay.Time.Before(first) {
			first = r.FirstDay.Time
		}
	}
	out.known = days >= knownDays && !first.After(today.AddDate(0, 0, -knownFor))
	return out, nil
}

// CountUsage adds how often the person opened modules, on their own calendar
// day. Unknown modules and ones they may not open are left out.
func (s *Service) CountUsage(ctx context.Context, in api.ModuleUsageRequest) error {
	st, err := s.Settings(ctx)
	if err != nil || !st.Enabled {
		return err
	}
	if p := principal.From(ctx); p != nil && p.Support != nil {
		return nil
	}
	m, err := s.member(ctx, nil)
	if err != nil {
		return err
	}
	open, err := s.openModules(ctx, m.p)
	if err != nil {
		return err
	}
	counts := map[string]int64{}
	for _, o := range open {
		if n := in.Modules[o.key]; o.counted && n > 0 {
			counts[o.key] = int64(min(n, 1000))
		}
	}
	if len(counts) == 0 {
		return nil
	}
	raw, err := json.Marshal(counts)
	if err != nil {
		return err
	}
	return s.q.AddModuleUsage(ctx, db.AddModuleUsageParams{UserID: m.p.ID, Day: pgtype.Date{Time: day(s.now(), m.loc), Valid: true}, Counts: raw})
}

// CleanUsage removes ctx's company's usage older than 90 days (the hourly
// support:tick).
func (s *Service) CleanUsage(ctx context.Context) (int64, error) {
	return s.q.DeleteOldModuleUsage(ctx, pgtype.Date{Time: day(s.now(), time.UTC).AddDate(0, 0, -KeepUsage), Valid: true})
}

// source is where the person answered.
func source(p *principal.Principal) string {
	if p.Mobile() {
		return "mobile"
	}
	return "web"
}

func newID() uuid.UUID { return uuid.Must(uuid.NewV7()) }

func tooLong(field string) error { return apperr.Validation(field, "At most 2000 characters") }

func noRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

func duplicate(err error) bool {
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23505"
}

func ptr[T any](v T) *T { return &v }
