//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// Task 1.6 (preflight F-01, §8.6): `messora admin extensions-report`
// lists, per workspace, the built-ins the owner would have to install by
// hand to keep what the workspace uses today. It only reads: it runs on a
// read-only pool and changes nothing.
func TestExtensionsReport(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	now := time.Now()

	// A: growth (public_api, webhooks, ai_agents on), three built-ins
	// removed; an API key used yesterday (and one a while ago), a
	// conversation the AI answers and a connected app with two packs.
	h.setPlan(h.tenantID, "growth", "")
	h.connect()
	h.webhook(whatsapptest.InboundText(testPNID, testCustomer, "wamid.report-1", "Merhaba", "Ayşe Kaya", now))
	h.drain()
	h.uninstall("public-api", "webhooks", "ai-agents", "mcp", "mcp-contacts")
	h.ownerExec(`UPDATE conversations SET ai_mode = 'auto_reply' WHERE tenant_id = $1`, h.tenantID)
	for _, used := range []time.Duration{24 * time.Hour, 40 * 24 * time.Hour} {
		h.ownerExec(`INSERT INTO api_keys (tenant_id, name, prefix, key_hash, scopes, last_used_at)
			VALUES ($1, 'crm', 'msr_', $2, '{contacts.read}', $3)`, h.tenantID, []byte(uuid.NewString()), now.Add(-used))
	}
	var user uuid.UUID
	if err := h.owner.QueryRow(ctx, `SELECT user_id FROM tenant_memberships WHERE tenant_id = $1 LIMIT 1`, h.tenantID).Scan(&user); err != nil {
		t.Fatal(err)
	}
	var client uuid.UUID
	if err := h.owner.QueryRow(ctx, `INSERT INTO oauth_clients (client_id, auth_method, name, redirect_uris)
		VALUES ('mcp_report_test', 'none', 'Claude', '{https://claude.ai/cb}') RETURNING id`).Scan(&client); err != nil {
		t.Fatal(err)
	}
	h.ownerExec(`INSERT INTO oauth_grants (tenant_id, user_id, client_id, scopes, resource) VALUES ($1, $2, $3, '{contacts,insights}', 'https://messora.test/mcp')`,
		h.tenantID, user, client)

	// B: starter with webhooks taken away by the admin, nothing installed;
	// an active flow with an HTTP request and a paused one with an AI step.
	b := h.tenant("starter-co")
	h.setPlan(b.tenantID, "starter", `{"features": {"webhooks": false}}`)
	h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1`, b.tenantID)
	flow := func(id uuid.UUID, active bool, step string) {
		h.ownerExec(`INSERT INTO automations (tenant_id, name, active, trigger_type, steps, program)
			VALUES ($1, 'flow', $2, 'message_received', '[]', $3)`, id, active,
			`[{"op":"action","step":{"type":"add_tag","tag":"x"}},{"op":"action","step":`+step+`}]`)
	}
	flow(b.tenantID, true, `{"type":"http_request","url":"https://crm.example.com/h"}`)
	flow(b.tenantID, false, `{"type":"ai_detect_intent"}`)
	// E (below) hands conversations to the AI in an active flow.

	// C: an existing partner (provider) workspace on starter, approved
	// before public-api was an extension, with a granted MCP pack.
	c := h.tenant("partner-co")
	h.setPlan(c.tenantID, "starter", `{"features": {"partner": true, "mcp_server": true}}`)
	h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1`, c.tenantID)
	h.ownerExec(`INSERT INTO tenant_feature_grants (tenant_id, feature, starts_at, expires_at, source)
		VALUES ($1, 'mcp_contacts', now() - interval '1 day', now() + interval '30 days', 'admin')`, c.tenantID)

	// D: no catalogue plan (no extension system); E: everything installed;
	// F: deleted (not listed).
	d := h.tenant("noplan-co")
	h.ownerExec(`UPDATE tenants SET plan_key = NULL WHERE id = $1`, d.tenantID)
	h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1`, d.tenantID)
	e := h.tenant("full-co")
	h.setPlan(e.tenantID, "pro", "")
	flow(e.tenantID, true, `{"type":"handoff_to_ai","mode":"auto_reply"}`)
	// G: the assistant on without MCP (an override): the assistant used
	// the packs without mcp_server, so they count; mcp is listed only
	// because the assistant and the pack require it.
	g := h.tenant("assist-co")
	h.setPlan(g.tenantID, "starter", `{"features": {"ai_assistant": true, "mcp_server": false, "mcp_contacts": true}}`)
	h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1`, g.tenantID)
	f := h.tenant("gone-co")
	h.ownerExec(`UPDATE tenants SET status = 'deleted', deleted_at = now() WHERE id = $1`, f.tenantID)

	// The report reads through a read-only pool: a write there fails.
	ro, err := database.Open(ctx, database.PoolOptions{DSN: h.pool.Config().ConnString(), MaxConns: 2, TenantScoped: true, ReadOnly: true},
		30*time.Second, testutil.DiscardLogger())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(ro.Close)
	_, err = ro.Exec(tenant.WithID(ctx, h.tenantID), `INSERT INTO tags (name) VALUES ('report-write')`)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "25006" {
		t.Fatalf("read-only pool accepted a write: %v", err)
	}

	before := h.reportSnapshot()
	rep, err := extensions.HandInstallReport(ctx, ro, entitlements.NewDBProvider(ro, entitlements.NewSettingsProvider(ro)), "", now)
	if err != nil {
		t.Fatal(err)
	}
	if after := h.reportSnapshot(); after != before {
		t.Fatalf("the report changed the database: %s → %s", before, after)
	}

	byID := map[uuid.UUID]extensions.TenantReport{}
	for _, r := range rep.Tenants {
		byID[r.TenantID] = r
	}
	if _, ok := byID[f.tenantID]; ok {
		t.Fatal("a deleted workspace is listed")
	}
	need := func(r extensions.TenantReport, key string) extensions.HandInstall {
		t.Helper()
		for _, i := range r.Install {
			if i.Extension == key {
				return i
			}
		}
		t.Fatalf("%s: %s not listed in %+v", r.Slug, key, r.Install)
		return extensions.HandInstall{}
	}
	none := func(r extensions.TenantReport, key string) {
		t.Helper()
		for _, i := range r.Install {
			if i.Extension == key {
				t.Fatalf("%s: %s listed: %+v", r.Slug, key, i)
			}
		}
	}
	because := func(i extensions.HandInstall, want ...string) {
		t.Helper()
		for _, w := range want {
			if !slices.Contains(i.Because, w) {
				t.Fatalf("%s: because %v, want %s", i.Extension, i.Because, w)
			}
		}
	}

	a := byID[h.tenantID]
	if !a.Extensions || a.Plan != "growth" || a.Partner {
		t.Fatalf("A: %+v", a)
	}
	if a.Usage.APIKeysUsed != 1 || a.Usage.AIConversations != 1 || a.Usage.MCPGrants != 1 || !slices.Equal(a.Usage.MCPScopes, []string{"contacts", "insights"}) {
		t.Fatalf("A usage: %+v", a.Usage)
	}
	pa := need(a, "public-api")
	because(pa, "plan_feature", "api_keys")
	if pa.Offer != entitlements.OfferIncluded {
		t.Fatalf("A public-api: %+v", pa)
	}
	because(need(a, "webhooks"), "plan_feature")
	because(need(a, "ai-agents"), "plan_feature", "ai_conversations")
	because(need(a, "mcp"), "mcp_grants")
	because(need(a, "mcp-contacts"), "mcp_grants")
	// Installed built-ins are never listed, whatever their state (the
	// assistant waits for mcp here: installing mcp brings it back).
	none(a, "ai-assistant")

	bb := byID[b.tenantID]
	if bb.Usage.HTTPFlows != 1 || bb.Usage.AIFlows != 0 {
		t.Fatalf("B usage: %+v", bb.Usage)
	}
	wh := need(bb, "webhooks")
	if !slices.Equal(wh.Because, []string{"http_flows"}) {
		t.Fatalf("B webhooks (the admin's block is not a feature; the flow is): %+v", wh)
	}
	because(need(bb, "ai-agents"), "plan_feature")
	none(bb, "public-api")
	// Starter's mcp_ai_profiles flag without mcp_server was never usable.
	none(bb, "mcp-ai-profiles")
	none(bb, "mcp")

	cc := byID[c.tenantID]
	if !cc.Partner {
		t.Fatalf("C is a partner: %+v", cc)
	}
	because(need(cc, "public-api"), "partner")
	because(need(cc, "mcp-contacts"), "plan_feature")
	// A pack cannot be installed without mcp.
	because(need(cc, "mcp"), "plan_feature", "required_by:mcp-contacts")

	gg := byID[g.tenantID]
	because(need(gg, "ai-assistant"), "plan_feature")
	because(need(gg, "mcp-contacts"), "plan_feature")
	gm := need(gg, "mcp")
	because(gm, "required_by:ai-assistant", "required_by:mcp-contacts")
	if slices.Contains(gm.Because, "plan_feature") {
		t.Fatalf("G: mcp_server was off: %+v", gm)
	}

	if dd := byID[d.tenantID]; dd.Extensions || len(dd.Install) != 0 {
		t.Fatalf("D without a catalogue plan: %+v", dd)
	}
	if ee := byID[e.tenantID]; !ee.Extensions || len(ee.Install) != 0 || ee.Usage.AIFlows != 1 {
		t.Fatalf("E with everything installed (a handoff to the AI is an AI flow): %+v", ee)
	}

	// --tenant: one workspace, by slug or id; an unknown one is an error.
	one, err := extensions.HandInstallReport(ctx, ro, entitlements.NewDBProvider(ro, entitlements.NewSettingsProvider(ro)), "starter-co", now)
	if err != nil || len(one.Tenants) != 1 || one.Tenants[0].TenantID != b.tenantID {
		t.Fatalf("--tenant starter-co: %+v %v", one, err)
	}
	if one, err = extensions.HandInstallReport(ctx, ro, entitlements.NewDBProvider(ro, entitlements.NewSettingsProvider(ro)), c.tenantID.String(), now); err != nil || len(one.Tenants) != 1 {
		t.Fatalf("--tenant <id>: %+v %v", one, err)
	}
	if _, err := extensions.HandInstallReport(ctx, ro, entitlements.NewDBProvider(ro, entitlements.NewSettingsProvider(ro)), "nobody-co", now); err == nil {
		t.Fatal("an unknown workspace is not an error")
	}

	// The two outputs: a table and JSON.
	var text bytes.Buffer
	if err := rep.WriteText(&text); err != nil {
		t.Fatal(err)
	}
	t.Logf("report:\n%s", text.String())
	for _, want := range []string{"starter-co", "partner-co", "public-api", "included", "http_flows", "no catalogue plan"} {
		if !strings.Contains(text.String(), want) {
			t.Fatalf("table lacks %q:\n%s", want, text.String())
		}
	}
	var js bytes.Buffer
	if err := rep.WriteJSON(&js); err != nil {
		t.Fatal(err)
	}
	var parsed struct {
		GeneratedAt time.Time `json:"generated_at"`
		Tenants     []struct {
			TenantID string `json:"tenant_id"`
			Slug     string `json:"slug"`
			Install  []struct {
				Extension string   `json:"extension"`
				Offer     string   `json:"offer"`
				Because   []string `json:"because"`
			} `json:"install"`
		} `json:"tenants"`
	}
	if err := json.Unmarshal(js.Bytes(), &parsed); err != nil || parsed.GeneratedAt.IsZero() || len(parsed.Tenants) != len(rep.Tenants) {
		t.Fatalf("json: %v\n%s", err, js.String())
	}
}

// reportSnapshot sums what a writing report could have changed.
func (h *harness) reportSnapshot() string {
	h.t.Helper()
	var s string
	if err := h.owner.QueryRow(context.Background(), `SELECT concat_ws(',',
		(SELECT count(*) FROM extension_installations), (SELECT count(*) FROM extension_consents),
		(SELECT count(*) FROM tenant_extension_rights), (SELECT count(*) FROM audit_logs), (SELECT count(*) FROM platform_audit_logs),
		(SELECT count(*) FROM platform_settings), (SELECT count(*) FROM tenant_feature_grants),
		(SELECT coalesce(max(updated_at)::text, '') FROM tenants))`).Scan(&s); err != nil {
		h.t.Fatal(err)
	}
	return s
}

// Review I-2: no plan's matrix includes an extension whose requires (from
// the live manifests) the same plan does not include, neither the seeded
// plans (migration 00127) nor a plan the platform admin creates.
func TestMatrixIncludesWhatItRequires(t *testing.T) {
	h := newHarness(t)
	h.platformSession()
	r := h.adminDo(call{method: "POST", path: "/plans", body: map[string]any{"key": "packs-only", "name_tr": "P", "name_en": "P",
		"limits": map[string]any{}, "features": map[string]any{"mcp_contacts": true, "ai_assistant": true, "mcp_server": false}}})
	h.expect(r, 201, "")
	const orphans = `SELECT r.plan_key || ' × ' || r.extension_key || ' needs ' || req.key
		FROM extension_plan_rules r
		JOIN LATERAL (SELECT DISTINCT ON (key) key, manifest FROM extension_versions
		              WHERE key = r.extension_key AND state = 'live' ORDER BY key, published_at DESC, version DESC) v ON true
		CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(v.manifest->'requires', '[]'::jsonb)) AS req(key)
		LEFT JOIN extension_plan_rules m ON m.plan_key = r.plan_key AND m.extension_key = req.key
		WHERE r.state = 'included' AND coalesce(m.state, '') <> 'included'`
	rows, err := h.owner.Query(context.Background(), orphans)
	if err != nil {
		t.Fatal(err)
	}
	bad, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatal(err)
	}
	if len(bad) != 0 {
		t.Fatalf("included without what they require: %v", bad)
	}
	// The check sees the packs: the new plan has rows for them, all
	// purchasable without mcp.
	if n := h.ownerCount(`SELECT count(*) FROM extension_plan_rules WHERE plan_key = 'packs-only'
		AND extension_key IN ('mcp', 'mcp-contacts', 'ai-assistant') AND state = 'purchasable'`); n != 3 {
		t.Fatalf("packs-only: %d purchasable of mcp, mcp-contacts, ai-assistant", n)
	}
	if n := h.ownerCount(`SELECT count(*) FROM extension_plan_rules WHERE plan_key = 'starter' AND extension_key = 'mcp-ai-profiles' AND state = 'purchasable'`); n != 1 {
		t.Fatal("starter still includes mcp-ai-profiles")
	}
}
