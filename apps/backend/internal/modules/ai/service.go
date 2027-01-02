package ai

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// requestTimeout bounds one Generate call (a DeepSeek repair included).
const requestTimeout = 90 * time.Second

// Options configures the service.
type Options struct {
	// AllowFake enables the fake provider kind (AI_FAKE_PROVIDER).
	AllowFake bool
	// HTTP is the client for provider calls. nil = an SSRF-safe client
	// (internal/platform/safehttp), https only.
	HTTP *http.Client
	// BaseURLs replaces the default endpoint of a kind (tests point them at
	// local servers). A connection's own base_url still wins.
	BaseURLs map[Kind]string
	// Now is the clock (tests); nil = time.Now.
	Now func() time.Time
}

// Service is the AI module.
type Service struct {
	pool   *pgxpool.Pool
	q      *db.Queries
	sealer *crypto.Sealer
	log    *slog.Logger
	opts   Options

	mu   sync.RWMutex
	fake FakeScript

	// window is the campaign attribution window (SetAttributionWindow).
	window func(context.Context) (time.Duration, error)
	// onClassified stores a finished reply classification on the
	// campaign's recipient row (SetClassificationSink).
	onClassified ClassificationSink

	// lookups are the registered read-only tools (RegisterLookups).
	lookups []LookupGroup

	// plans gives the feature ai_agents (SetPlans); meter books the AI
	// credits of the calls (SetMeter).
	plans entitlements.Provider
	meter Meter
	// accessLost tells admins the company lost AI access (SetAccessNotifier).
	accessLost AccessNotifier
}

// New returns the service.
func New(pool *pgxpool.Pool, sealer *crypto.Sealer, opts Options, log *slog.Logger) *Service {
	if opts.HTTP == nil {
		opts.HTTP = safehttp.New(safehttp.Options{Timeout: requestTimeout}).HTTPClient()
	}
	if opts.Now == nil {
		opts.Now = time.Now
	}
	return &Service{pool: pool, q: db.New(pool), sealer: sealer, log: log, opts: opts}
}

// FakeAllowed reports whether the fake provider kind is available.
func (s *Service) FakeAllowed() bool { return s.opts.AllowFake }

// SetFakeScript scripts the fake provider (tests). nil restores its
// default answers.
func (s *Service) SetFakeScript(f FakeScript) {
	s.mu.Lock()
	s.fake = f
	s.mu.Unlock()
}

func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(s.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// txWith runs fn in a transaction it also hands over (outbox writes).
func (s *Service) txWith(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, s.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ErrNotFound is returned for unknown ids.
var ErrNotFound = errors.New("ai: not found")

// ---------------------------------------------------------------- providers

// ProviderInput creates or changes one of Messora's keys (platform.go); nil
// fields are unchanged.
type ProviderInput struct {
	Kind    Kind
	Name    *string
	APIKey  *string // a new key rotates the stored one
	BaseURL *string // "" removes the override
	Enabled *bool
}

func validKey(k string) error {
	if strings.TrimSpace(k) != k || len(k) < 8 || len(k) > 500 || strings.ContainsAny(k, " \t\r\n") {
		return &FieldError{"api_key", "The API key looks wrong (8–500 characters, no spaces)."}
	}
	return nil
}

func (s *Service) validKind(k Kind) error {
	if slices.Contains(Kinds, k) || (k == KindFake && s.opts.AllowFake) {
		return nil
	}
	return &FieldError{"kind", "Unknown provider."}
}

func validName(n string) (string, error) {
	n = strings.TrimSpace(n)
	if n == "" || len([]rune(n)) > 120 {
		return "", &FieldError{"name", "Name is required (at most 120 characters)."}
	}
	return n, nil
}

// ModelView is a catalogue entry with the price valid now.
type ModelView struct {
	Model        db.ListPlatformAIModelsRow
	Capabilities Capabilities
	Price        *db.GetAIPriceRow
}

// ------------------------------------------------------------------ prices

func priceFromRow(r db.GetAIPriceRow) Price {
	rules, _ := ParseRules(r.Rules)
	p := Price{ID: r.ID, Kind: Kind(r.ProviderKind), Pattern: r.ModelPattern, Currency: r.Currency,
		Input: ratOf(&r.Input), Output: ratOf(&r.Output), CachedInput: ratOf(nonEmpty(r.CachedInput)),
		CacheWrite5m: ratOf(nonEmpty(r.CacheWrite5m)), CacheWrite1h: ratOf(nonEmpty(r.CacheWrite1h)), Rules: rules,
		EffectiveFrom: r.EffectiveFrom.Time.UTC()}
	if r.EffectiveTo.Valid {
		t := r.EffectiveTo.Time.UTC()
		p.EffectiveTo = &t
	}
	return p
}

// ListPrices returns every price row.
func (s *Service) ListPrices(ctx context.Context) ([]db.GetAIPriceRow, error) {
	rows, err := s.q.ListAIPrices(ctx)
	out := make([]db.GetAIPriceRow, len(rows))
	for i, r := range rows {
		out[i] = db.GetAIPriceRow(r)
	}
	return out, err
}

func rulesJSON(r Rules) []byte {
	b, _ := json.Marshal(r)
	return b
}

func date(t time.Time) pgtype.Date { return pgtype.Date{Time: t, Valid: true} }

func dateP(t *time.Time) pgtype.Date {
	if t == nil {
		return pgtype.Date{}
	}
	return date(*t)
}

func upsertParams(in PriceInput) db.UpsertAIPriceParams {
	return db.UpsertAIPriceParams{ProviderKind: string(in.Kind), ModelPattern: in.Pattern, Currency: in.Currency, Input: in.Input,
		CachedInput: in.CachedInput, CacheWrite5m: in.CacheWrite5m, CacheWrite1h: in.CacheWrite1h, Output: in.Output,
		Rules: rulesJSON(in.Rules), EffectiveFrom: date(in.EffectiveFrom), EffectiveTo: dateP(in.EffectiveTo),
		Source: in.Source, SourceUrl: in.SourceURL, Notes: in.Notes}
}

// CreatePrice adds a price row entered by an admin; it counts as confirmed
// by them.
func (s *Service) CreatePrice(ctx context.Context, in PriceInput, actor *uuid.UUID) (db.GetAIPriceRow, error) {
	in.Source = "manual"
	if err := in.Validate(); err != nil {
		return db.GetAIPriceRow{}, err
	}
	var out db.GetAIPriceRow
	err := s.tx(ctx, func(q *db.Queries) error {
		row, err := q.InsertAIPrice(ctx, db.InsertAIPriceParams(upsertParams(in)))
		if isUnique(err) {
			return &FieldError{"effective_from", "A price for this model pattern and date already exists; edit it instead."}
		}
		if err != nil {
			return err
		}
		now := s.opts.Now()
		u, err := q.UpdateAIPrice(ctx, updateParams(db.GetAIPriceRow(row), in, actor, &now))
		if err != nil {
			return err
		}
		out = db.GetAIPriceRow(u)
		return audit.Record(ctx, q, audit.Entry{Action: "ai.price.create", EntityType: "ai_model_price", EntityID: &out.ID,
			Changes: map[string]any{"provider_kind": in.Kind, "model_pattern": in.Pattern, "input": in.Input, "output": in.Output,
				"effective_from": in.EffectiveFrom.Format(time.DateOnly)}})
	})
	return out, err
}

func updateParams(cur db.GetAIPriceRow, in PriceInput, by *uuid.UUID, at *time.Time) db.UpdateAIPriceParams {
	return db.UpdateAIPriceParams{ID: cur.ID, ModelPattern: in.Pattern, Currency: in.Currency, Input: in.Input,
		CachedInput: in.CachedInput, CacheWrite5m: in.CacheWrite5m, CacheWrite1h: in.CacheWrite1h, Output: in.Output,
		Rules: rulesJSON(in.Rules), EffectiveFrom: date(in.EffectiveFrom), EffectiveTo: dateP(in.EffectiveTo),
		SourceUrl: in.SourceURL, Notes: in.Notes, ConfirmedBy: by, ConfirmedAt: at}
}

// PriceFromRow turns a stored row back into an input (for partial edits).
func PriceFromRow(r db.GetAIPriceRow) PriceInput {
	rules, _ := ParseRules(r.Rules)
	in := PriceInput{Kind: Kind(r.ProviderKind), Pattern: r.ModelPattern, Currency: r.Currency, Input: r.Input, Output: r.Output,
		CachedInput: nonEmpty(r.CachedInput), CacheWrite5m: nonEmpty(r.CacheWrite5m), CacheWrite1h: nonEmpty(r.CacheWrite1h),
		Rules: rules, EffectiveFrom: r.EffectiveFrom.Time, Source: r.Source, SourceURL: r.SourceUrl, Notes: r.Notes}
	if r.EffectiveTo.Valid {
		t := r.EffectiveTo.Time
		in.EffectiveTo = &t
	}
	return in
}

// GetPrice returns one row.
func (s *Service) GetPrice(ctx context.Context, id uuid.UUID) (db.GetAIPriceRow, error) {
	r, err := s.q.GetAIPrice(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return r, ErrNotFound
	}
	return r, err
}

// UpdatePrice stores an edited row. confirm=true records the actor as
// having checked it against the source; any edit without confirm clears a
// previous confirmation. Costs already recorded keep their amount.
func (s *Service) UpdatePrice(ctx context.Context, id uuid.UUID, in PriceInput, confirm bool, actor *uuid.UUID) (db.GetAIPriceRow, error) {
	cur, err := s.GetPrice(ctx, id)
	if err != nil {
		return cur, err
	}
	in.Kind = Kind(cur.ProviderKind)
	if err := in.Validate(); err != nil {
		return cur, err
	}
	var by *uuid.UUID
	var at *time.Time
	if confirm {
		now := s.opts.Now()
		by, at = actor, &now
	} else if old := PriceFromRow(cur); old.Validate() == nil && old.sameFigures(in) {
		by, at = cur.ConfirmedBy, cur.ConfirmedAt // unchanged figures keep the confirmation
	}
	var out db.GetAIPriceRow
	err = s.tx(ctx, func(q *db.Queries) error {
		u, err := q.UpdateAIPrice(ctx, updateParams(cur, in, by, at))
		if isUnique(err) {
			return &FieldError{"effective_from", "A price for this model pattern and date already exists."}
		}
		if err != nil {
			return err
		}
		out = db.GetAIPriceRow(u)
		return audit.Record(ctx, q, audit.Entry{Action: "ai.price.update", EntityType: "ai_model_price", EntityID: &id,
			Changes: map[string]any{"model_pattern": in.Pattern, "input": []any{cur.Input, in.Input}, "output": []any{cur.Output, in.Output},
				"confirmed": confirm}})
	})
	return out, err
}

func (a PriceInput) sameFigures(b PriceInput) bool {
	ra, _ := json.Marshal(a.Rules)
	rb, _ := json.Marshal(b.Rules)
	return a.Pattern == b.Pattern && a.Currency == b.Currency && a.Input == b.Input && a.Output == b.Output &&
		deref(a.CachedInput) == deref(b.CachedInput) && deref(a.CacheWrite5m) == deref(b.CacheWrite5m) &&
		deref(a.CacheWrite1h) == deref(b.CacheWrite1h) && string(ra) == string(rb) &&
		a.EffectiveFrom.Equal(b.EffectiveFrom) && timePtrEq(a.EffectiveTo, b.EffectiveTo)
}

func timePtrEq(a, b *time.Time) bool {
	if a == nil || b == nil {
		return a == b
	}
	return a.Equal(*b)
}

// DeletePrice removes a row (recorded costs keep their amount).
func (s *Service) DeletePrice(ctx context.Context, id uuid.UUID) error {
	cur, err := s.GetPrice(ctx, id)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		if _, err := q.DeleteAIPrice(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "ai.price.delete", EntityType: "ai_model_price", EntityID: &id,
			Changes: map[string]any{"provider_kind": cur.ProviderKind, "model_pattern": cur.ModelPattern}})
	})
}

// ApplyCheckedPrice stores a price read by the price check that actor
// confirmed, in q's transaction (pricewatch writes the audit entry). A row of
// the same model and date is replaced.
func ApplyCheckedPrice(ctx context.Context, q *db.Queries, in PriceInput, actor *uuid.UUID, at time.Time) (uuid.UUID, error) {
	in.Source = "manual"
	if err := in.Validate(); err != nil {
		return uuid.Nil, err
	}
	row, err := q.UpsertAIPrice(ctx, upsertParams(in))
	if err != nil {
		return uuid.Nil, err
	}
	_, err = q.UpdateAIPrice(ctx, updateParams(db.GetAIPriceRow(row), in, actor, &at))
	return row.ID, err
}

// ImportPrices stores rows parsed from LiteLLM's list, replacing rows of
// the same kind, pattern and date (which then need a new confirmation).
func (s *Service) ImportPrices(ctx context.Context, res ImportResult) error {
	return s.tx(ctx, func(q *db.Queries) error {
		for _, p := range res.Prices {
			if _, err := q.UpsertAIPrice(ctx, upsertParams(p)); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "ai.price.import", EntityType: "ai_model_price",
			Changes: map[string]any{"source": "litellm", "prices": len(res.Prices), "skipped": res.Skipped}})
	})
}

const seededKey = "ai_prices_seeded"

// EnsureSeed stores the shipped seed prices once per installation; rows an
// admin deleted later do not come back. The price table and its marker are
// platform data (platform_settings), which messora_app may not write, so
// `messora migrate` runs this with the owner pool.
func EnsureSeed(ctx context.Context, owner *pgxpool.Pool) error {
	seed, err := SeedPrices()
	if err != nil {
		return err
	}
	tx, err := owner.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := db.New(tx)
	n, err := q.InsertPlatformSettingIfAbsent(ctx, db.InsertPlatformSettingIfAbsentParams{Key: seededKey, Value: []byte(`{"date":"` + SeedDate.Format(time.DateOnly) + `"}`)})
	if err != nil || n == 0 {
		return err
	}
	for _, p := range seed {
		if _, err := q.InsertAIPriceIfAbsent(ctx, db.InsertAIPriceIfAbsentParams(upsertParams(p))); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// ----------------------------------------------------------------- generate

// Call is one AI request with what it is for. Zero ids are unset.
type Call struct {
	Purpose         string
	ProfileID       *uuid.UUID
	ConversationID  *uuid.UUID
	ContactID       *uuid.UUID
	CampaignID      *uuid.UUID
	AutomationRunID *uuid.UUID
	// DepartmentID is the department a routing call is about (purpose
	// route; set when the answer names one).
	DepartmentID *uuid.UUID
	// Round numbers the requests of one turn that looks things up (0 = the
	// first, or the only one).
	Round int
	// Timeout bounds the provider call (0 = the default).
	Timeout time.Duration
	Request Request
}

// Result is a completed (or failed) request with its recorded cost.
type Result struct {
	Response
	UsageID      uuid.UUID
	ProviderName string
	ProviderKind Kind
	Cost         *string // nil = no price known for the model
	Currency     string
	Estimated    bool
	// CampaignID is the campaign the request was attributed to (nil = none).
	CampaignID *uuid.UUID
	// KeySource is KeySourcePlatform once a key was reached ("" before);
	// Credits the millicredits charged.
	// PlatformProviderID is only set until the call is recorded.
	KeySource          string
	PlatformProviderID *uuid.UUID
	Credits            int64
}

var purposes = []string{PurposeReply, PurposeSuggest, PurposeClassify, PurposeExtract, PurposeSummarize, PurposeAutomation, PurposeTest, PurposeAssistant,
	PurposeRoute, PurposeAutoReply, PurposeAnswerReview, PurposeRoutine}

// Generate runs a request through the configured provider and records
// exactly one ai_usage row, whether it succeeds or not. While AI is off it
// returns ErrAIDisabled (and records the refused call). Results and errors
// name neither provider nor model (SystemName); the usage row does.
func (s *Service) Generate(ctx context.Context, c Call) (Result, error) {
	if !slices.Contains(purposes, c.Purpose) {
		return Result{}, fmt.Errorf("ai: unknown purpose %q", c.Purpose)
	}
	start := s.opts.Now()
	res := Result{}
	rt, err := s.resolve(ctx)
	model := rt.model
	if rt.platform != nil {
		res.PlatformProviderID, res.ProviderName, res.ProviderKind, res.KeySource = &rt.platform.ID, rt.platform.Name, Kind(rt.platform.Kind), KeySourcePlatform
	}
	if err == nil {
		var cfg ProviderConfig
		if cfg, err = s.platformConfig(*rt.platform); err == nil {
			var client Client
			if client, err = NewClient(cfg); err == nil {
				req := c.Request
				req.Model = model
				timeout := requestTimeout
				if c.Timeout > 0 {
					timeout = c.Timeout
				}
				cctx, cancel := context.WithTimeout(ctx, timeout)
				res.Response, err = s.callWithImages(ctx, rt, req, func(r Request) (Response, error) { return client.Generate(cctx, r) })
				cancel()
			}
		}
	}
	var ie *Error
	if errors.As(err, &ie) && ie.Kind == KindInvalidOutput && ie.Code == "" {
		ie.Code = res.StopReason // max_tokens: the answer was cut off
	}
	if res.Model == "" {
		res.Model = model
	}
	if res.Latency == 0 {
		res.Latency = s.opts.Now().Sub(start)
	}
	s.record(ctx, c, model, start, &res, err)
	if res.KeySource == KeySourcePlatform {
		if err != nil {
			s.logSystemError(ctx, c, res, err)
			err = hideSystemError(err)
		}
		res.hideSystem()
	}
	return res, err
}

// record writes the usage row and fills the cost into res. A failure to
// record is logged, never returned: the answer already exists.
func (s *Service) record(ctx context.Context, c Call, model string, at time.Time, res *Result, callErr error) {
	params := db.InsertAIUsageParams{ProviderKind: string(res.ProviderKind), Model: model,
		Purpose: c.Purpose, ProfileID: c.ProfileID, ConversationID: c.ConversationID, ContactID: c.ContactID,
		CampaignID: c.CampaignID, AutomationRunID: c.AutomationRunID, DepartmentID: c.DepartmentID,
		Round:       int16(min(c.Round, 100)), //nolint:gosec // bounded
		InputTokens: res.Usage.InputTokens, CachedTokens: res.Usage.CachedInputTokens, CacheWriteTokens: res.Usage.CacheWriteTokens,
		CacheWrite1hTokens: res.Usage.CacheWrite1hTokens, OutputTokens: res.Usage.OutputTokens, ReasoningTokens: res.Usage.ReasoningTokens,
		LatencyMs: res.Latency.Milliseconds(), Status: "ok", PlatformProviderID: res.PlatformProviderID}
	if res.KeySource != "" {
		params.KeySource = &res.KeySource
	}
	if callErr != nil {
		params.Status = "error"
		k := string(KindOf(callErr))
		if k == "" {
			k = "internal"
		}
		params.ErrorKind = &k
	}
	if res.ProviderKind != "" && model != "" {
		if prices, err := s.q.ListAIPricesForKind(ctx, string(res.ProviderKind)); err == nil {
			domain := make([]Price, len(prices))
			for i, p := range prices {
				domain[i] = priceFromRow(db.GetAIPriceRow(p))
			}
			p, ok := SelectPrice(domain, res.ProviderKind, model, at)
			if !ok && res.Model != "" && res.Model != model {
				p, ok = SelectPrice(domain, res.ProviderKind, res.Model, at) // e.g. a dated snapshot id
			}
			if ok {
				if cost, err := PriceUsage(p, res.Usage, at); err == nil {
					amount := cost.String()
					res.Cost, res.Currency, res.Estimated = &amount, cost.Currency, cost.Estimated
					params.Cost, params.Currency, params.PriceID = &amount, &cost.Currency, &p.ID
				}
			}
		}
	}
	if params.CampaignID == nil && c.ConversationID != nil {
		// Campaign attribution at insert time; the reconcile job retries
		// rows left without one.
		if window, err := s.AttributionWindow(ctx); err == nil {
			if cid, err := attributeCampaign(ctx, s.q, *c.ConversationID, at, window); err == nil {
				params.CampaignID = cid
			} else {
				s.log.WarnContext(ctx, "ai usage campaign attribution", "err", err)
			}
		}
	}
	res.CampaignID = params.CampaignID
	// Calls with Messora's keys are paid with AI credits, booked in the
	// transaction that records the call.
	if res.KeySource == KeySourcePlatform && s.meter != nil {
		if !isIncluded(ctx) {
			res.Credits = s.meter.Charge(ctx, deref(res.Cost), callErr == nil)
		}
		credits := res.Credits
		params.Credits = &credits
	}
	var id uuid.UUID
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		var err error
		if id, err = s.q.WithTx(tx).InsertAIUsage(ctx, params); err != nil {
			return err
		}
		if res.Credits > 0 {
			return s.meter.Consume(ctx, tx, res.Credits)
		}
		return nil
	})
	if err != nil && res.Credits > 0 {
		// The call's row matters more than the booking: keep it.
		s.log.ErrorContext(ctx, "book ai credits", "err", err, "purpose", c.Purpose, "credits", res.Credits)
		id, err = s.q.InsertAIUsage(ctx, params)
	}
	if err != nil {
		s.log.ErrorContext(ctx, "record ai usage", "err", err, "purpose", c.Purpose)
		return
	}
	res.UsageID = id
}

// ------------------------------------------------------------------- utils

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func isUnique(err error) bool {
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23505"
}
