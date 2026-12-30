// Package runtime is the messora-extensions service's work for installed
// integrations (docs/EXTENSIONS.md §3, §13): the public endpoints on
// extensions.messora.tech (third-party webhooks at /hooks/<connection>/<path>
// and the single authorization callback at /oauth/callback), the tasks of
// the extensions queue (connect, check, disconnect, process a webhook, run
// an automation action, a runtime's own jobs) and the minute tick (health
// checks every five minutes, clean-up). Every piece of work runs as the
// connection's tenant under row-level security; an extension's code
// (sdk.Runtime) acts in Messora only through the Host, within its
// manifest's permissions.
package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/commerce"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
)

// Contacts finds or creates contacts (the contacts module).
type Contacts interface {
	FindOrCreate(ctx context.Context, phone, name, email string) (uuid.UUID, bool, error)
	// Find answers uuid.Nil when nobody has the number.
	Find(ctx context.Context, phone string) (uuid.UUID, error)
	Read(ctx context.Context, id uuid.UUID) (sdk.Contact, error)
	Update(ctx context.Context, id uuid.UUID, up sdk.ContactUpdate) error
	// OptOut records that the person wants no marketing messages.
	OptOut(ctx context.Context, id uuid.UUID, reason string) error
}

// Assigner gives a contact's open conversations to a member; without
// reassign only those nobody has (the departments module: its rules, the
// history and the notification apply).
type Assigner interface {
	AssignContact(ctx context.Context, contact, user uuid.UUID, reassign bool) error
}

// Options configure the service.
type Options struct {
	Pool   *pgxpool.Pool
	Sealer *crypto.Sealer
	// Runtimes are the extensions whose code this build has.
	Runtimes []sdk.Runtime
	// PublicURL is the service's public address (webhooks, callback).
	PublicURL string
	// HTTP reaches the third parties (the safe client in production).
	HTTP     *http.Client
	Contacts Contacts
	// Assigner is needed by extensions that name who looks after a contact.
	Assigner Assigner
	// TimeZone is the workspace's time zone (dates in event values).
	TimeZone func(ctx context.Context) string
	Logger   *slog.Logger
	// ProbeEvery is how often a connection is checked (5 minutes).
	ProbeEvery time.Duration
}

// Service runs the installed integrations.
type Service struct {
	o        Options
	q        *db.Queries
	runtimes map[string]sdk.Runtime
	log      *slog.Logger
	commerce *commerce.Service
	// tidied is when Tick last deleted what is kept for a time only.
	tidied time.Time
}

// New returns the service.
func New(o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	if o.PublicURL == "" {
		o.PublicURL = connect.DefaultPublicURL
	}
	if o.ProbeEvery <= 0 {
		o.ProbeEvery = 5 * time.Minute
	}
	if o.HTTP == nil {
		o.HTTP = &http.Client{Timeout: 20 * time.Second}
	}
	s := &Service{o: o, q: db.New(o.Pool), runtimes: map[string]sdk.Runtime{}, log: o.Logger,
		commerce: commerce.New(o.Pool, o.Logger)}
	for _, r := range o.Runtimes {
		s.runtimes[r.Key()] = r
	}
	return s
}

// Keys are the extensions with code in this build (registry.Runtimes).
func (s *Service) Keys() []string {
	out := make([]string, 0, len(s.runtimes))
	for k := range s.runtimes {
		out = append(out, k)
	}
	slices.Sort(out)
	return out
}

// errNoRuntime is a connection of an extension this build cannot run.
var errNoRuntime = errors.New("extensions: no runtime for this extension in this build")

// loaded is a connection with what its work needs.
type loaded struct {
	row      db.ExtensionConnection
	conn     *sdk.Conn
	rt       sdk.Runtime
	manifest manifestInfo
	settings sdk.Settings
}

// manifestInfo is what the service reads of the installed version's
// manifest.
type manifestInfo struct {
	Permissions []string `json:"permissions"`
	WebhooksIn  []struct {
		Path string `json:"path"`
	} `json:"webhooks_in"`
	Limits struct {
		RequestsPerMinute int `json:"requests_per_minute"`
	} `json:"limits"`
	Settings []struct {
		Key     string `json:"key"`
		Default any    `json:"default"`
	} `json:"settings"`
	points registry.Contributions
}

func (m manifestInfo) permits(p string) bool { return slices.Contains(m.Permissions, p) }

func (m manifestInfo) hookPath(p string) bool {
	return slices.ContainsFunc(m.WebhooksIn, func(w struct {
		Path string `json:"path"`
	}) bool {
		return w.Path == p
	})
}

// load reads a connection of ctx's tenant with its credentials and the
// manifest of the installed version (the newest published one for a
// connection whose installation was removed).
func (s *Service) load(ctx context.Context, q *db.Queries, id uuid.UUID) (loaded, error) {
	row, err := q.GetExtensionConnection(ctx, id)
	if err != nil {
		return loaded{}, err
	}
	l := loaded{row: row}
	rt, ok := s.runtimes[row.ExtensionKey]
	if !ok {
		return l, errNoRuntime
	}
	l.rt = rt
	var manifest []byte
	stored := map[string]any{}
	if inst, err := q.GetExtensionInstallation(ctx, row.ExtensionKey); err == nil {
		v, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
		if err != nil {
			return l, err
		}
		manifest = v.Manifest
		_ = json.Unmarshal(inst.Settings, &stored)
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return l, err
	}
	l.settings = sdk.Settings{}
	if manifest != nil {
		if err := json.Unmarshal(manifest, &l.manifest); err != nil {
			return l, fmt.Errorf("extensions: manifest: %w", err)
		}
		if l.manifest.points, err = registry.ParseContributions(manifest); err != nil {
			return l, err
		}
		for _, d := range l.manifest.Settings {
			if d.Default != nil {
				l.settings[d.Key] = d.Default
			}
			if v, ok := stored[d.Key]; ok {
				l.settings[d.Key] = v
			}
		}
	}
	creds, err := connect.LoadCredentials(ctx, q, s.o.Sealer, row)
	if err != nil {
		return l, err
	}
	remote := json.RawMessage(row.Remote)
	if len(remote) == 0 {
		remote = json.RawMessage("{}")
	}
	l.conn = &sdk.Conn{ID: row.ID, TenantID: row.TenantID, Extension: row.ExtensionKey, Name: row.Name, ExternalURL: row.ExternalUrl,
		Creds: creds, Remote: remote, HTTP: s.o.HTTP, Settings: l.settings, Workspace: s.workspace(ctx, q, row),
		HookURL: func(path string) string { return connect.HookURL(s.o.PublicURL, row.ID, path) }}
	return l, nil
}

// apiPath is the public API's path on a workspace's address.
const apiPath = "/api/v1"

// workspace is what the runtime may tell of the connection's workspace.
func (s *Service) workspace(ctx context.Context, q *db.Queries, row db.ExtensionConnection) sdk.Workspace {
	w := sdk.Workspace{URL: row.WorkspaceUrl, Location: time.UTC}
	if w.URL != "" {
		w.APIBase = w.URL + apiPath
	}
	if name, err := q.TenantName(ctx); err == nil {
		w.Name = name
	}
	if s.o.TimeZone != nil {
		if loc, err := time.LoadLocation(s.o.TimeZone(ctx)); err == nil {
			w.Location = loc
		}
	}
	return w
}
