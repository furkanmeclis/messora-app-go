package registry

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Runtimes are the extensions whose Go code (runtime: service) this build
// contains, by key. An extension with a runtime that is not here is not
// published: the market would offer something nothing runs.
var Runtimes = map[string]bool{}

// Version states (extension_versions.state).
const (
	StateDraft    = "draft"
	StateLive     = "live"
	StateDisabled = "disabled"
)

// Outcome is what publishing did with one folder.
type Outcome string

// Outcomes of Publish.
const (
	// Published: a new version, stored with the initial state.
	Published Outcome = "published"
	// Unchanged: the version is stored with the same content.
	Unchanged Outcome = "unchanged"
	// Skipped: not publishable from this build (no runtime), or a
	// built-in left to the main app.
	Skipped Outcome = "skipped"
	// Promoted: the version was stored as a draft with the same content
	// and is now live (built-ins, PublishWith with Promote).
	Promoted Outcome = "promoted"
	// Conflict: the version is stored with other content; the folder
	// changed without a new version.
	Conflict Outcome = "conflict"
)

// Result is one folder's outcome.
type Result struct {
	Key, Version string
	Outcome      Outcome
	Reason       string
}

// ErrConflict is returned (joined) for every Conflict.
var ErrConflict = errors.New("registry: a published version changed")

// Options of PublishWith.
type Options struct {
	// State is the state a new version is stored in: draft or live.
	State string
	// SkipBuiltin leaves runtime: builtin folders and bundled content
	// packs to the main app, which publishes them itself (the
	// messora-extensions service).
	SkipBuiltin bool
	// Promote makes a stored draft of the same content live when no admin
	// ever changed its state (the main app's built-ins, which an older
	// extensions service may have stored as drafts). A state an admin set
	// (draft or disabled) stays.
	Promote bool
}

// Publish stores every extension version that is not stored yet, in state
// (draft unless configured otherwise), as the platform role. A stored
// version is immutable: the same key and version with another hash is a
// Conflict (reported, the stored one stays).
func Publish(ctx context.Context, pool *pgxpool.Pool, exts []Extension, state string) ([]Result, error) {
	return PublishWith(ctx, pool, exts, Options{State: state})
}

// PublishWith is Publish with options. A version another publisher stores
// at the same moment is read again once: it is then Unchanged (or
// Promoted).
func PublishWith(ctx context.Context, pool *pgxpool.Pool, exts []Extension, o Options) ([]Result, error) {
	if o.State != StateDraft && o.State != StateLive {
		return nil, fmt.Errorf("registry: initial state %q is not draft or live", o.State)
	}
	pctx := tenant.Platform(ctx)
	var out []Result
	var errs []error
	for _, e := range exts {
		r := Result{Key: e.Key, Version: e.Version}
		switch {
		case (e.Runtime == RuntimeBuiltin || e.Bundled) && o.SkipBuiltin:
			r.Outcome, r.Reason = Skipped, "a built-in extension or bundled pack, published by the main app"
			out = append(out, r)
			continue
		case e.Runtime == RuntimeService && !Runtimes[e.Key]:
			r.Outcome, r.Reason = Skipped, "its runtime is not in this build"
			out = append(out, r)
			continue
		}
		var err error
		for attempt := 0; attempt < 2; attempt++ {
			r.Outcome, r.Reason = "", ""
			err = database.InTx(pctx, pool, func(tx pgx.Tx) error { return publishOne(pctx, db.New(tx), e, o, &r) })
			if !isUniqueViolation(err) {
				break
			}
		}
		if err != nil {
			return out, fmt.Errorf("registry: publish %s %s: %w", e.Key, e.Version, err)
		}
		if r.Outcome == Conflict {
			errs = append(errs, fmt.Errorf("%w: %s %s", ErrConflict, e.Key, e.Version))
		}
		out = append(out, r)
	}
	return out, errors.Join(errs...)
}

// publishOne stores one version (or finds it stored) inside a transaction.
func publishOne(ctx context.Context, q *db.Queries, e Extension, o Options, r *Result) error {
	got, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: e.Key, Version: e.Version})
	switch {
	case err == nil && got.ContentHash != e.Hash:
		r.Outcome, r.Reason = Conflict, "the folder changed after "+e.Version+" was published; raise the version"
		return nil
	case err == nil && o.Promote && got.State == StateDraft && got.StateChangedAt == nil:
		// Guarded in the statement too: an admin's change that commits
		// after the read wins (0 rows: Unchanged).
		n, err := q.PromoteExtensionVersion(ctx, db.PromoteExtensionVersionParams{Key: e.Key, Version: e.Version})
		if err != nil {
			return err
		}
		r.Outcome = Unchanged
		if n > 0 {
			r.Outcome = Promoted
		}
		return nil
	case err == nil:
		r.Outcome = Unchanged
		if got.State != StateLive && got.StateChangedAt != nil {
			r.Reason = got.State + " by an admin"
		}
		return nil
	case !errors.Is(err, pgx.ErrNoRows):
		return err
	}
	locales, err := json.Marshal(e.Locales)
	if err != nil {
		return err
	}
	guides, err := json.Marshal(e.Guides)
	if err != nil {
		return err
	}
	categories := e.Categories
	if categories == nil {
		categories = []string{}
	}
	if err := q.InsertExtensionVersion(ctx, db.InsertExtensionVersionParams{Key: e.Key, Version: e.Version, Kind: e.Kind,
		Runtime: e.Runtime, Categories: categories, ContentHash: e.Hash, Manifest: e.Manifest, Privacy: e.Privacy,
		PrivacyVersion: e.PrivacyVersion, Content: e.Content, Locales: locales, Guides: guides, Icon: e.Icon,
		State: o.State}); err != nil {
		return err
	}
	r.Outcome = Published
	model, trial := SeedPricing(e.Manifest)
	return q.EnsureExtensionSettings(ctx, db.EnsureExtensionSettingsParams{Key: e.Key, PriceModel: model, TrialDays: trial, Rollout: SeedRollout(e.Manifest)})
}

// Rollouts (extension_settings.rollout).
const (
	RolloutAll        = "all"
	RolloutWorkspaces = "workspaces"
)

// SeedRollout is the rollout a manifest seeds a new settings row with.
func SeedRollout(manifest []byte) string {
	var m struct {
		Rollout string `json:"rollout"`
	}
	if json.Unmarshal(manifest, &m) == nil && m.Rollout == RolloutWorkspaces {
		return RolloutWorkspaces
	}
	return RolloutAll
}

// SeedPricing is the price model and trial length a manifest's pricing
// seeds a new settings row with (modules as extensions, Task 2.2): a
// subscription when any price is one, else one-time when any is, else
// free; the longest trial, never on a free extension. Amounts are the
// platform admin's: a seeded paid model has none until the admin sets
// them, and billing refuses to sell it meanwhile.
func SeedPricing(manifest []byte) (string, int32) {
	var m struct {
		Pricing []struct {
			Model     string `json:"model"`
			TrialDays int32  `json:"trial_days"`
		} `json:"pricing"`
	}
	_ = json.Unmarshal(manifest, &m)
	model, trial := "free", int32(0)
	for _, p := range m.Pricing {
		switch {
		case p.Model == "subscription":
			model = "subscription"
		case p.Model == "one_time" && model == "free":
			model = "one_time"
		}
		trial = max(trial, min(p.TrialDays, 60))
	}
	if model == "free" {
		trial = 0
	}
	return model, trial
}

// isUniqueViolation reports a unique violation: another publisher stored
// the version first.
func isUniqueViolation(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23505"
}
