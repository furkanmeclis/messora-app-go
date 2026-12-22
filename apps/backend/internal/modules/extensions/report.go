package extensions

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"slices"
	"strings"
	"text/tabwriter"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The hand-install report (`messora admin extensions-report`; spec §5.2,
// preflight F-01): after the modules became built-in extensions nothing
// installs them on a company's behalf. The report tells the operator,
// per workspace, which built-ins the owner would have to install by hand
// to keep what the workspace has and uses today. It only reads; the
// command runs it on a read-only pool.

// Reasons a built-in is listed (HandInstall.Because).
const (
	// BecausePlanFeature: the feature the extension replaces was on —
	// the plan's (frozen) features, the company's overrides and its
	// granted features, as before the change — when it was usable then:
	// a pack's flag counts with mcp_server or ai_assistant, the assistant
	// on its own.
	BecausePlanFeature = "plan_feature"
	// BecausePartner: a notification provider; the Partner API needs
	// public-api.
	BecausePartner = "partner"
	// BecauseHTTPFlows: an active flow has an HTTP request step.
	BecauseHTTPFlows = "http_flows"
	// BecauseAIFlows: an active flow has an AI step or hands over to the
	// AI.
	BecauseAIFlows = "ai_flows"
	// BecauseAIConversations: conversations are in an AI mode.
	BecauseAIConversations = "ai_conversations"
	// BecauseMCPGrants: a connected app (live OAuth grant) uses MCP and
	// these packs.
	BecauseMCPGrants = "mcp_grants"
	// BecauseAPIKeys: an API key was used in the last 30 days.
	BecauseAPIKeys = "api_keys"
	// BecauseRequiredBy is the prefix of "required_by:<key>": another
	// listed extension cannot be installed without this one.
	BecauseRequiredBy = "required_by:"
)

// apiKeyWindow is how recent an API key's use counts.
const apiKeyWindow = 30 * 24 * time.Hour

// HandInstall is a built-in the workspace has not installed but uses.
type HandInstall struct {
	Extension string `json:"extension"`
	// Offer is the workspace's offer of it (included, purchasable,
	// hidden, owned): only included and owned install without a
	// purchase or a right.
	Offer   string   `json:"offer"`
	Because []string `json:"because"`
}

// Usage is what the workspace uses today that needs a built-in.
type Usage struct {
	// HTTPFlows and AIFlows count active flows with such a step.
	HTTPFlows int `json:"http_flows"`
	AIFlows   int `json:"ai_flows"`
	// AIConversations counts conversations whose AI mode is not off.
	AIConversations int `json:"ai_conversations"`
	// MCPGrants counts connected apps (live OAuth grants); MCPScopes are
	// the tool packs they were given.
	MCPGrants int      `json:"mcp_grants"`
	MCPScopes []string `json:"mcp_scopes"`
	// APIKeysUsed counts live API keys used in the last 30 days.
	APIKeysUsed int `json:"api_keys_used_30d"`
}

// TenantReport is one workspace's part of the report.
type TenantReport struct {
	TenantID uuid.UUID `json:"tenant_id"`
	Slug     string    `json:"slug"`
	Name     string    `json:"name"`
	Status   string    `json:"status"`
	Plan     string    `json:"plan"`
	Partner  bool      `json:"partner"`
	// Extensions is false for a workspace without a catalogue plan: it
	// has no extension system, features decide and nothing changes.
	Extensions bool          `json:"extensions"`
	Install    []HandInstall `json:"install"`
	Usage      Usage         `json:"usage"`
	// Error is why the workspace could not be read ("" when it was).
	Error string `json:"error,omitempty"`
}

// Report is the hand-install report.
type Report struct {
	GeneratedAt time.Time      `json:"generated_at"`
	Tenants     []TenantReport `json:"tenants"`
	// requires is each live extension's requires (InstallPlan orders by
	// them).
	requires map[string][]string
}

// HandInstallReport builds the report for every workspace that is not
// deleted, or for one (which: its ID or slug). plans must read the same
// database (a DBProvider on pool). It writes nothing.
func HandInstallReport(ctx context.Context, pool *pgxpool.Pool, plans entitlements.Provider, which string, now time.Time) (Report, error) {
	rep := Report{GeneratedAt: now.UTC(), Tenants: []TenantReport{}}
	tenants, err := reportTenants(ctx, pool, which)
	if err != nil {
		return rep, err
	}
	requires, err := liveRequires(ctx, pool)
	if err != nil {
		return rep, err
	}
	rep.requires = requires
	for _, t := range tenants {
		if err := t.fill(ctx, pool, plans, requires, now); err != nil {
			t.Error = err.Error()
		}
		rep.Tenants = append(rep.Tenants, t)
	}
	return rep, nil
}

// reportTenants lists the workspaces (platform table).
func reportTenants(ctx context.Context, pool *pgxpool.Pool, which string) ([]TenantReport, error) {
	sys := tenant.System(ctx)
	which = strings.TrimSpace(which)
	q := `SELECT id, slug, name, status FROM tenants WHERE status <> 'deleted' ORDER BY created_at, id`
	var args []any
	if which != "" {
		q = `SELECT id, slug, name, status FROM tenants WHERE (id::text = $1 OR slug = lower($1)) AND status <> 'deleted'`
		args = []any{which}
	}
	rows, err := pool.Query(sys, q, args...)
	if err != nil {
		return nil, err
	}
	out, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (TenantReport, error) {
		t := TenantReport{Install: []HandInstall{}, Usage: Usage{MCPScopes: []string{}}}
		return t, r.Scan(&t.TenantID, &t.Slug, &t.Name, &t.Status)
	})
	if err != nil {
		return nil, err
	}
	if which != "" && len(out) == 0 {
		return nil, fmt.Errorf("no workspace %q", which)
	}
	return out, nil
}

// liveRequires is each live extension's requires (its newest manifest).
func liveRequires(ctx context.Context, pool *pgxpool.Pool) (map[string][]string, error) {
	rows, err := db.New(pool).ListLiveExtensionRequires(tenant.System(ctx))
	if err != nil {
		return nil, err
	}
	out := map[string][]string{}
	for _, r := range rows {
		var req []string
		if len(r.Requires) > 0 {
			if err := json.Unmarshal(r.Requires, &req); err != nil {
				return nil, fmt.Errorf("requires of %s: %w", r.Key, err)
			}
		}
		out[r.Key] = req
	}
	return out, nil
}

// fill reads the workspace's plan and usage and lists its hand installs.
func (t *TenantReport) fill(ctx context.Context, pool *pgxpool.Pool, plans entitlements.Provider, requires map[string][]string, now time.Time) error {
	pl, err := plans.Limits(ctx, t.TenantID)
	if err != nil {
		return fmt.Errorf("read the plan: %w", err)
	}
	t.Plan = pl.Key
	t.Partner = pl.Features[entitlements.Partner]
	t.Extensions = pl.Extensions != nil
	if t.Usage, err = readUsage(tenant.WithID(ctx, t.TenantID), pool, now); err != nil {
		return fmt.Errorf("read the usage: %w", err)
	}
	if !t.Extensions {
		return nil
	}
	because := map[string][]string{}
	add := func(key, why string) {
		if pl.Extension(key) == entitlements.ExtNotInstalled && !slices.Contains(because[key], why) {
			because[key] = append(because[key], why)
		}
	}
	keys := entitlements.MatrixKeys()
	ext := func(f entitlements.Feature) string { return entitlements.ExtensionOf[f] }
	had := func(key string) bool {
		f, ok := entitlements.MainFeature(key)
		return ok && pl.Features[f]
	}
	// A feature counts only when it was usable. Before the change the
	// assistant needed only ai_assistant, and a pack's tools reached a
	// workspace through MCP (mcp_server) or the assistant (ai_assistant);
	// a pack flag with neither was never usable.
	mcpKey, assistantKey := ext(entitlements.MCPServer), ext(entitlements.AIAssistant)
	usable := func(key string) bool {
		switch {
		case !had(key):
			return false
		case key == assistantKey:
			return true
		case slices.Contains(requires[key], mcpKey):
			return had(mcpKey) || had(assistantKey)
		}
		return !slices.ContainsFunc(requires[key], func(r string) bool { return !had(r) })
	}
	for _, key := range keys {
		if usable(key) {
			add(key, BecausePlanFeature)
		}
	}
	if t.Partner {
		add(ext(entitlements.PublicAPI), BecausePartner)
	}
	if t.Usage.APIKeysUsed > 0 {
		add(ext(entitlements.PublicAPI), BecauseAPIKeys)
	}
	if t.Usage.HTTPFlows > 0 {
		add(ext(entitlements.Webhooks), BecauseHTTPFlows)
	}
	if t.Usage.AIFlows > 0 {
		add(ext(entitlements.AIAgents), BecauseAIFlows)
	}
	if t.Usage.AIConversations > 0 {
		add(ext(entitlements.AIAgents), BecauseAIConversations)
	}
	if t.Usage.MCPGrants > 0 {
		add(ext(entitlements.MCPServer), BecauseMCPGrants)
		for _, s := range t.Usage.MCPScopes {
			if key, ok := entitlements.ExtensionOf[entitlements.Feature("mcp_"+s)]; ok {
				add(key, BecauseMCPGrants)
			}
		}
	}
	// What a listed extension requires must be installed first.
	for changed := true; changed; {
		changed = false
		for _, key := range keys {
			if len(because[key]) == 0 {
				continue
			}
			for _, r := range requires[key] {
				why := BecauseRequiredBy + key
				if pl.Extension(r) == entitlements.ExtNotInstalled && !slices.Contains(because[r], why) {
					because[r] = append(because[r], why)
					changed = true
				}
			}
		}
	}
	for _, key := range keys {
		if len(because[key]) > 0 {
			t.Install = append(t.Install, HandInstall{Extension: key, Offer: pl.Offer(key), Because: because[key]})
		}
	}
	return nil
}

// readUsage reads the workspace's usage (ctx carries its tenant).
func readUsage(ctx context.Context, pool *pgxpool.Pool, now time.Time) (Usage, error) {
	u := Usage{}
	err := pool.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM conversations WHERE ai_mode <> 'off'),
		(SELECT count(*) FROM oauth_grants WHERE revoked_at IS NULL),
		(SELECT coalesce(array_agg(DISTINCT s ORDER BY s), '{}') FROM oauth_grants g, unnest(g.scopes) AS s WHERE g.revoked_at IS NULL),
		(SELECT count(*) FROM api_keys WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > $1) AND last_used_at >= $2)`,
		now, now.Add(-apiKeyWindow)).Scan(&u.AIConversations, &u.MCPGrants, &u.MCPScopes, &u.APIKeysUsed)
	if err != nil {
		return u, err
	}
	rows, err := pool.Query(ctx, `SELECT program FROM automations WHERE active`)
	if err != nil {
		return u, err
	}
	programs, err := pgx.CollectRows(rows, pgx.RowTo[[]byte])
	if err != nil {
		return u, err
	}
	for _, raw := range programs {
		var prog []automation.Instr
		if err := json.Unmarshal(raw, &prog); err != nil {
			return u, fmt.Errorf("a flow's program: %w", err)
		}
		hasHTTP, hasAI := false, false
		for _, in := range prog {
			if in.Step == nil {
				continue
			}
			hasHTTP = hasHTTP || in.Step.Type == "http_request"
			hasAI = hasAI || automation.IsAIStep(in.Step.Type) || in.Step.Type == "handoff_to_ai"
		}
		if hasHTTP {
			u.HTTPFlows++
		}
		if hasAI {
			u.AIFlows++
		}
	}
	return u, nil
}

// WriteJSON writes the report as one JSON document.
func (r Report) WriteJSON(w io.Writer) error {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	return enc.Encode(r)
}

// WriteText writes the report as a table per workspace.
func (r Report) WriteText(w io.Writer) error {
	tw := tabwriter.NewWriter(w, 0, 0, 2, ' ', 0)
	p := func(format string, a ...any) { _, _ = fmt.Fprintf(tw, format, a...) }
	p("Built-in extensions to install by hand (%s)\n", r.GeneratedAt.Format("2006-01-02 15:04 MST"))
	p("Read-only: nothing was installed or changed.\n\n")
	need, installs := 0, 0
	for _, t := range r.Tenants {
		head := fmt.Sprintf("%s (%s) · %s · %s", t.Slug, t.Name, t.Plan, t.TenantID)
		if t.Partner {
			head += " · partner"
		}
		if t.Status != "active" {
			head += " · " + t.Status
		}
		p("%s\n", head)
		switch {
		case t.Error != "":
			p("  could not be read: %s\n", t.Error)
		case !t.Extensions:
			p("  no catalogue plan: features decide, nothing to install\n")
		case len(t.Install) == 0:
			p("  nothing to install by hand\n")
		default:
			need++
			installs += len(t.Install)
			p("  INSTALL\tOFFER\tBECAUSE\n")
			for _, i := range t.Install {
				p("  %s\t%s\t%s\n", i.Extension, i.Offer, strings.Join(i.Because, ", "))
			}
		}
		u := t.Usage
		p("  usage: HTTP flows %d, AI flows %d, AI conversations %d, MCP connections %d%s, API keys used in 30 days %d\n\n",
			u.HTTPFlows, u.AIFlows, u.AIConversations, u.MCPGrants, scopes(u.MCPScopes), u.APIKeysUsed)
	}
	p("%d workspaces, %d need hand installs (%d installations).\n", len(r.Tenants), need, installs)
	p("Because: %s = the feature was on (plan, overrides or a grant); %s = notification provider (Partner API);\n", BecausePlanFeature, BecausePartner)
	p("  %s / %s = active flows with HTTP / AI steps; %s = conversations in an AI mode;\n", BecauseHTTPFlows, BecauseAIFlows, BecauseAIConversations)
	p("  %s = connected MCP apps and their packs; %s = API keys used in 30 days; %s<key> = needed to install <key>.\n",
		BecauseMCPGrants, BecauseAPIKeys, BecauseRequiredBy)
	p("Offer: included and owned install from the Market; purchasable and hidden need a purchase or a right.\n")
	return tw.Flush()
}

func scopes(s []string) string {
	if len(s) == 0 {
		return ""
	}
	return " (" + strings.Join(s, ", ") + ")"
}
