package registry

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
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
	// Skipped: not publishable from this build (no runtime).
	Skipped Outcome = "skipped"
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

// Publish stores every extension version that is not stored yet, in state
// (draft unless configured otherwise), as the platform role. A stored
// version is immutable: the same key and version with another hash is a
// Conflict (reported, the stored one stays).
func Publish(ctx context.Context, pool *pgxpool.Pool, exts []Extension, state string) ([]Result, error) {
	if state != StateDraft && state != StateLive {
		return nil, fmt.Errorf("registry: initial state %q is not draft or live", state)
	}
	pctx := tenant.Platform(ctx)
	var out []Result
	var errs []error
	for _, e := range exts {
		r := Result{Key: e.Key, Version: e.Version}
		if e.Runtime == "service" && !Runtimes[e.Key] {
			r.Outcome, r.Reason = Skipped, "its runtime is not in this build"
			out = append(out, r)
			continue
		}
		err := database.InTx(pctx, pool, func(tx pgx.Tx) error {
			q := db.New(tx)
			got, err := q.GetExtensionVersion(pctx, db.GetExtensionVersionParams{Key: e.Key, Version: e.Version})
			switch {
			case err == nil && got.ContentHash == e.Hash:
				r.Outcome = Unchanged
				return nil
			case err == nil:
				r.Outcome, r.Reason = Conflict, "the folder changed after "+e.Version+" was published; raise the version"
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
			if err := q.InsertExtensionVersion(pctx, db.InsertExtensionVersionParams{Key: e.Key, Version: e.Version, Kind: e.Kind,
				Runtime: e.Runtime, Categories: categories, ContentHash: e.Hash, Manifest: e.Manifest, Privacy: e.Privacy,
				PrivacyVersion: e.PrivacyVersion, Content: e.Content, Locales: locales, Guides: guides, Icon: e.Icon,
				State: state}); err != nil {
				return err
			}
			r.Outcome = Published
			return q.EnsureExtensionSettings(pctx, e.Key)
		})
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
