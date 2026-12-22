// Package departments owns the Departmanlar extension package: departments,
// their members and leads, the routing of incoming conversations, transfers,
// presence and in-department assignment (docs/superpowers/specs/
// 2026-12-13-departments-module-design.md). Everything here is gated by the
// built-in extensions of the package through the extension core, never by
// plan features.
package departments

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// Extension keys of the package (registry pattern ^[a-z0-9][a-z0-9-]{1,39}$).
const (
	KeyDepartments    = "departments"
	KeyTickets        = "departments-tickets"
	KeyNotes          = "departments-notes"
	KeySLA            = "departments-sla"
	KeyMCPDepartments = "mcp-departments"
	KeyMCPTickets     = "mcp-tickets"
)

// Extension keys of the core the package works with.
const (
	KeyPublicAPI = "public-api"
	KeyWebhooks  = "webhooks"
	KeyAIAgents  = "ai-agents"
	KeyMCP       = "mcp"
)

// requires is what each extension of the package requires (the manifests'
// requires), for workspaces without the extension system, where the
// entitlements provider decides nothing.
var requires = map[string][]string{
	KeyTickets:        {KeyDepartments},
	KeyNotes:          {KeyDepartments},
	KeySLA:            {KeyDepartments},
	KeyMCPDepartments: {KeyMCP, KeyDepartments},
	KeyMCPTickets:     {KeyMCP, KeyTickets},
}

// Gate answers whether an extension is active in the context's workspace:
// installed, entitled, not paused, and everything it requires active.
type Gate interface {
	Active(ctx context.Context, key string) (bool, error)
}

// ActiveAll reports whether every key is active; a gate error is returned
// unchanged.
func ActiveAll(ctx context.Context, g Gate, keys ...string) (bool, error) {
	for _, k := range keys {
		ok, err := g.Active(ctx, k)
		if err != nil || !ok {
			return false, err
		}
	}
	return true, nil
}

// stater is a Gate that also knows why an extension is not active.
type stater interface {
	State(ctx context.Context, key string) (entitlements.ExtState, error)
}

// Require returns the 403 EXTENSION_NOT_ACTIVE of key (with its state
// when the gate knows it) unless key is active.
func Require(ctx context.Context, g Gate, key string) error {
	if s, ok := g.(stater); ok {
		st, err := s.State(ctx, key)
		if err != nil {
			return err
		}
		if st != entitlements.ExtActive {
			return entitlements.ErrExtension(key, st)
		}
		return nil
	}
	ok, err := g.Active(ctx, key)
	if err != nil {
		return err
	}
	if !ok {
		return entitlements.ErrExtension(key, entitlements.ExtNotInstalled)
	}
	return nil
}

// PlanGate is the Gate of the extension core: the entitlements provider's
// extension states (the plan, the matrix, rights, installations). A
// workspace without the extension system (self-host, the default plan)
// has no states there; for it the installation decides: installed and not
// paused, with what it requires likewise.
type PlanGate struct {
	Plans entitlements.Provider
	// Installed lists the context workspace's installations and their
	// status (active, paused, disabled).
	Installed func(ctx context.Context) (map[string]string, error)
}

// NewPlanGate builds the gate over plans, reading installations through
// pool.
func NewPlanGate(plans entitlements.Provider, pool *pgxpool.Pool) *PlanGate {
	return &PlanGate{Plans: plans, Installed: func(ctx context.Context) (map[string]string, error) {
		rows, err := db.New(pool).ListTenantExtensionStatuses(ctx)
		if err != nil {
			return nil, err
		}
		out := make(map[string]string, len(rows))
		for _, r := range rows {
			out[r.ExtensionKey] = r.Status
		}
		return out, nil
	}}
}

// Active implements Gate.
func (g *PlanGate) Active(ctx context.Context, key string) (bool, error) {
	st, err := g.State(ctx, key)
	return st == entitlements.ExtActive, err
}

// State is key's state in the context's workspace.
func (g *PlanGate) State(ctx context.Context, key string) (entitlements.ExtState, error) {
	plan, err := entitlements.For(ctx, g.Plans)
	if err != nil {
		return "", err
	}
	if st := plan.Extension(key); st != "" {
		return st, nil
	}
	if g.Installed == nil {
		return entitlements.ExtNotInstalled, nil
	}
	inst, err := g.Installed(ctx)
	if err != nil {
		return "", err
	}
	return installedState(inst, key, nil), nil
}

// installedState decides key's state from the installations alone.
func installedState(inst map[string]string, key string, seen []string) entitlements.ExtState {
	status, ok := inst[key]
	switch {
	case !ok:
		return entitlements.ExtNotInstalled
	case status != "active":
		return entitlements.ExtPaused
	}
	for _, r := range requires[key] {
		for _, s := range seen {
			if s == r {
				return entitlements.ExtRequiresInactive
			}
		}
		if installedState(inst, r, append(seen, key)) != entitlements.ExtActive {
			return entitlements.ExtRequiresInactive
		}
	}
	return entitlements.ExtActive
}
