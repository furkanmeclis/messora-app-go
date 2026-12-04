//go:build integration

package app

import (
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

const (
	secretKeyName = "Zebra Platform Key"
	secretModel   = "zebra-model-9"
)

// platformDefault stores Messora's (fake) key with a telling name and makes
// secretModel its default model.
func (h *harness) platformDefault() string {
	h.t.Helper()
	r := h.adminDo(call{method: "POST", path: "/ai-providers", body: map[string]any{"kind": "fake", "name": secretKeyName, "api_key": aiKey}})
	h.expect(r, 201, "")
	id := r.data()["id"].(string)
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{"default_provider_id": id, "default_model": secretModel}}), 200, "")
	return id
}

// Which key and model a call uses (ai.Service.resolve).
func TestAIKeyResolution(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	platformID := h.platformDefault()
	second := h.aiProvider(env.owner, "fake", "Second", aiKey)["id"].(string)
	h.expect(h.do(call{method: "POST", path: "/api/v1/ai/providers/" + env.providerID + "/sync", token: env.owner}), 200, "")

	type row struct {
		name string
		// The stored company default and profile choice ("" = none). "own"
		// and "second" are the company's connections, "platform" Messora's.
		def, defModel, profile, profileModel string
		plan                                 string // "" = enterprise
		off                                  string // the connection that is switched off
		call                                 ai.Call
		provider, model                      string // what must serve the call
	}
	ids := map[string]string{"own": env.providerID, "second": second, "platform": platformID}
	uid := func(k string) *uuid.UUID { id := uuid.MustParse(ids[k]); return &id }
	gone := uuid.New()
	for _, c := range []row{
		{name: "own default", def: "own", defModel: "fake-small", provider: "own", model: "fake-small"},
		{name: "own default switched off", def: "own", defModel: "fake-small", off: "own", provider: "platform", model: secretModel},
		{name: "own default, plan without own keys", def: "own", defModel: "fake-small", plan: "growth", provider: "platform", model: secretModel},
		{name: "nothing chosen", provider: "platform", model: secretModel},
		{name: "stored platform default", def: "platform", defModel: "other-model", provider: "platform", model: secretModel},
		{name: "stored platform default, plan without own keys", def: "platform", defModel: "other-model", plan: "growth", provider: "platform", model: secretModel},
		{name: "profile's own connection", def: "own", defModel: "fake-small", profile: "second", profileModel: "fake-large", provider: "second", model: "fake-large"},
		{name: "profile's own connection without a default", profile: "second", profileModel: "fake-large", provider: "second", model: "fake-large"},
		{name: "profile's own connection switched off", def: "own", defModel: "fake-small", profile: "second", profileModel: "fake-large", off: "second",
			provider: "platform", model: secretModel},
		{name: "profile's own connection, plan without own keys", profile: "second", profileModel: "fake-large", plan: "growth", provider: "platform", model: secretModel},
		{name: "profile's platform key", profile: "platform", profileModel: "other-model", provider: "platform", model: secretModel},
		{name: "profile's platform key under an own default", def: "own", defModel: "fake-small", profile: "platform", profileModel: "other-model",
			provider: "own", model: "fake-small"},
		{name: "model without a provider", profileModel: "other-model", provider: "platform", model: secretModel},
		{name: "model without a provider the own default lists", def: "own", defModel: "fake-small", profileModel: "fake-large", provider: "own", model: "fake-large"},
		{name: "model without a provider the own default does not list", def: "own", defModel: "fake-small", profileModel: "other-model",
			provider: "own", model: "fake-small"},
		{name: "model without a provider, own default switched off", def: "own", defModel: "fake-small", profileModel: "fake-large", off: "own",
			provider: "platform", model: secretModel},
		{name: "the call's own connection", def: "own", defModel: "fake-small", call: ai.Call{ProviderID: uid("second"), Model: "fake-large"},
			provider: "second", model: "fake-large"},
		{name: "the call names the platform's key", call: ai.Call{ProviderID: uid("platform"), Model: "other-model"}, provider: "platform", model: secretModel},
		{name: "the call names a model only", call: ai.Call{Model: "other-model"}, provider: "platform", model: secretModel},
		{name: "the call names an unknown connection", def: "own", defModel: "fake-small", call: ai.Call{ProviderID: &gone, Model: "other-model"},
			provider: "own", model: "fake-small"},
	} {
		t.Run(c.name, func(t *testing.T) {
			h.t = t
			plan := c.plan
			if plan == "" {
				plan = "enterprise"
			}
			h.setPlan(tenant.DefaultID, plan, "")
			exec := func(sql string, args ...any) {
				t.Helper()
				if _, err := h.pool.Exec(h.ctx(), sql, args...); err != nil {
					t.Fatal(err)
				}
			}
			null := func(v string) any {
				if v == "" {
					return nil
				}
				return v
			}
			exec(`UPDATE ai_providers SET enabled = (id::text <> $1)`, ids[c.off])
			exec(`UPDATE settings SET value = value || jsonb_build_object('enabled', true, 'default_provider_id', $1::text, 'default_model', $2::text) WHERE key = 'ai'`,
				null(ids[c.def]), c.defModel)
			own, platform := ids[c.profile], ""
			if c.profile == "platform" {
				own, platform = "", own
			}
			exec(`UPDATE ai_profiles SET provider_id = $1, platform_provider_id = $2, model = $3 WHERE id = $4`, null(own), null(platform), null(c.profileModel), env.profileID)

			profile := uuid.MustParse(env.profileID)
			in := c.call
			in.Purpose, in.ProfileID = ai.PurposeAutomation, &profile
			in.Request = ai.Request{Messages: []ai.Message{{Role: ai.RoleUser, Text: "hi"}}}
			res, err := h.svc.ai.Generate(h.ctx(), in)
			if err != nil {
				t.Fatal(err)
			}
			var got, source, model string
			if err := h.pool.QueryRow(h.ctx(), `SELECT coalesce(provider_id, platform_provider_id)::text, key_source, model FROM ai_usage WHERE id = $1`,
				res.UsageID).Scan(&got, &source, &model); err != nil {
				t.Fatal(err)
			}
			wantSource, wantName, wantModel := "tenant", map[string]string{"own": "Fake", "second": "Second"}[c.provider], c.model
			if c.provider == "platform" {
				wantSource, wantName, wantModel = "platform", ai.SystemName, ai.SystemName
			}
			if got != ids[c.provider] || source != wantSource || model != c.model {
				t.Fatalf("served by %s (%s) with %s", got, source, model)
			}
			if c.call.ProviderID == nil && c.call.Model == "" {
				p, err := h.svc.ai.GetProfile(h.ctx(), profile)
				if err != nil || p.SystemAI != (c.provider == "platform") {
					t.Fatalf("profile says system_ai %v (%v)", p.SystemAI, err)
				}
			}
			// What the caller learns.
			if res.ProviderName != wantName || res.Model != wantModel || res.KeySource != wantSource {
				t.Fatalf("result: %s %s %s", res.ProviderName, res.Model, res.KeySource)
			}
		})
	}
	h.t = t
}

// A company accepts only its own connections and never reads the
// platform's key, provider or model.
func TestCompaniesDoNotSeePlatformAI(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	platformID := h.platformDefault()
	settings := func(provider any, model string) resp {
		return h.do(call{method: "PUT", path: "/api/v1/ai/settings", token: env.owner, body: map[string]any{
			"enabled": true, "default_provider_id": provider, "default_model": model, "max_replies_per_hour": 33,
			"disclosure": map[string]any{"tr": "AI", "en": "AI"}, "data_sharing_notice": map[string]any{"tr": "", "en": ""}}})
	}
	profile := func(provider, model any) resp {
		return h.do(call{method: "PUT", path: "/api/v1/ai/profiles/" + env.profileID, token: env.owner,
			body: map[string]any{"name": "Destek", "phone_number_id": env.phoneID, "auto_reply": true, "provider_id": provider, "model": model}})
	}
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := h.pool.Exec(h.ctx(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}

	t.Run("only own connections are accepted", func(t *testing.T) {
		h.expect(settings(platformID, secretModel), 422, "VALIDATION_ERROR")
		h.expect(settings(nil, secretModel), 422, "VALIDATION_ERROR")
		h.expect(settings(env.providerID, ""), 422, "VALIDATION_ERROR")
		h.expect(profile(platformID, secretModel), 422, "VALIDATION_ERROR")
		h.expect(profile(nil, secretModel), 422, "VALIDATION_ERROR")
		r := profile(env.providerID, "fake-large")
		h.expect(r, 200, "")
		if r.data()["provider_id"] != env.providerID || r.data()["model"] != "fake-large" {
			t.Fatalf("own choice: %s", r.raw)
		}
	})

	t.Run("a deleted connection takes its models along", func(t *testing.T) {
		p := h.aiProvider(env.owner, "fake", "Short-lived", aiKey)["id"].(string)
		h.expect(profile(p, "fake-large"), 200, "")
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/ai/providers/" + p, token: env.owner}), 204, "")
		if n := h.count(`SELECT count(*) FROM ai_profiles WHERE id = $1 AND provider_id IS NULL AND model IS NULL`, env.profileID); n != 1 {
			t.Fatal("the deleted connection's model is still stored")
		}
	})

	t.Run("old platform choices read as the default and are dropped on save", func(t *testing.T) {
		exec(`UPDATE settings SET value = value || jsonb_build_object('default_provider_id', $1::text, 'default_model', $2::text) WHERE key = 'ai'`, platformID, secretModel)
		exec(`UPDATE ai_profiles SET provider_id = NULL, platform_provider_id = $1, model = $2 WHERE id = $3`, platformID, secretModel, env.profileID)
		r := h.do(call{method: "GET", path: "/api/v1/ai/settings", token: env.owner})
		if d := r.data(); d["default_provider_id"] != nil || d["default_model"] != "" || d["system_ai_available"] != true {
			t.Fatalf("settings: %s", r.raw)
		}
		// A client that still holds the old choice, and one that read it now.
		r = settings(platformID, secretModel)
		h.expect(r, 200, "")
		if d := r.data(); d["default_provider_id"] != nil || d["default_model"] != "" || d["max_replies_per_hour"] != float64(33) {
			t.Fatalf("saved settings: %s", r.raw)
		}
		h.expect(settings(nil, ""), 200, "")
		h.expect(profile(platformID, secretModel), 200, "")
		h.expect(profile(nil, nil), 200, "")
		if n := h.count(`SELECT count(*) FROM ai_profiles WHERE model IS NOT NULL OR platform_provider_id IS NOT NULL`); n != 0 {
			t.Fatal("the old profile choice is still stored")
		}
		if n := h.count(`SELECT count(*) FROM settings WHERE key = 'ai' AND value::text LIKE '%' || $1 || '%'`, platformID); n != 0 {
			t.Fatal("the old default is still stored")
		}
	})

	// Records of calls with Messora's key, new ones and ones of earlier
	// versions (named errors, models and choices).
	automationID := h.automation(env.owner, map[string]any{"name": "Analyse", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"id": "a", "type": "ai_generate_message", "prompt": "Say hello"}}})
	env.script.answer(func(ai.Request) (ai.Response, error) {
		return ai.Response{Text: "Merhaba", Usage: ai.Usage{InputTokens: 10, OutputTokens: 5}, StopReason: ai.StopEnd}, nil
	})
	h.say("wamid.sys1", "selam")
	okRun := h.lastRun(env.owner, automationID)
	if okRun["status"] != "completed" {
		t.Fatalf("run: %v", okRun)
	}
	env.script.answer(func(ai.Request) (ai.Response, error) {
		return ai.Response{}, &ai.Error{Kind: ai.KindBadRequest, Provider: ai.KindFake, Status: 400, Message: secretModel + " not found"}
	})
	h.say("wamid.sys2", "yine ben")
	failedRun := h.lastRun(env.owner, automationID)
	if failedRun["status"] != "failed" || !strings.Contains(failedRun["error"].(string), "Messora AI") {
		t.Fatalf("failed run: %v", failedRun)
	}
	test := h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + env.profileID + "/test", token: env.owner,
		body: map[string]any{"messages": []any{map[string]any{"role": "user", "text": "hi"}}}})
	h.expect(test, 502, "AI_BAD_REQUEST")
	env.script.answer(aiReply("Merhaba", 0.9, "greeting"))
	okTest := h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + env.profileID + "/test", token: env.owner,
		body: map[string]any{"messages": []any{map[string]any{"role": "user", "text": "hi"}}}})
	h.expect(okTest, 200, "")
	if d := okTest.data(); d["provider_name"] != ai.SystemName || d["model"] != ai.SystemName || d["provider_id"] != nil || d["key_source"] != "platform" {
		t.Fatalf("test result: %s", okTest.raw)
	} else {
		// No tokens and no cost, only the credits.
		for k, v := range d["usage"].(map[string]any) {
			if v != nil {
				t.Errorf("test result shows usage.%s = %v", k, v)
			}
		}
		if d["cost"] != nil || d["currency"] != nil || d["estimated"] != false || d["credits"] == nil || d["credits"].(float64) <= 0 {
			t.Errorf("cost of the test result: %s", okTest.raw)
		}
	}
	conv := h.conversationOf(testCustomer)
	old := "AI request failed: ai fake: bad_request (400): " + secretModel + " not found"
	check := func(t *testing.T, when string) {
		t.Helper()
		q := func(group string) string {
			return "/ai/usage/summary?" + url.Values{"from": {time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)},
				"to": {time.Now().Add(time.Hour).UTC().Format(time.RFC3339)}, "group_by": {group}}.Encode()
		}
		secrets := []string{platformID, secretKeyName, secretModel, `"fake"`, "ai fake", "fake/"}
		for _, p := range []string{"/ai/settings", "/ai/models", "/ai/prices", "/ai/profiles", "/ai/profiles/" + env.profileID,
			q("model"), q("provider"), q("purpose"), q("day"), q("campaign"), "/automations/" + automationID + "/runs",
			"/automation-runs/" + okRun["id"].(string), "/automation-runs/" + failedRun["id"].(string), "/audit-logs?limit=200",
			"/conversations/" + conv, "/conversations/" + conv + "/activity", "/conversations/" + conv + "/automation-runs",
			"/conversations/" + conv + "/handoffs", "/ops/overview", "/notifications", "/assistant/info", "/plan", "/me", "/settings",
			"/system/failed-jobs"} {
			r := h.do(call{method: "GET", path: "/api/v1" + p, token: env.owner})
			h.expect(r, 200, "")
			raw := string(r.raw)
			if strings.HasPrefix(p, "/audit-logs") {
				// The company's own connections are of the fake kind too.
				raw = strings.ReplaceAll(raw, `"kind":"fake"`, "")
			}
			for _, s := range secrets {
				if strings.Contains(raw, s) {
					t.Errorf("%s: %s shows %q: %s", when, p, s, raw)
				}
			}
		}
	}
	// The company still has an own connection whose calls are of kind fake;
	// without it and its usage the kind must not appear at all.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/ai/providers/" + env.providerID, token: env.owner}), 204, "")

	t.Run("reads", func(t *testing.T) { check(t, "new records") })

	t.Run("records of earlier versions", func(t *testing.T) {
		exec(`UPDATE automation_runs SET error = $1 WHERE id = $2`, old, failedRun["id"])
		exec(`UPDATE automation_run_steps SET detail = detail || jsonb_build_object('error', $1::text) WHERE run_id = $2`, old, failedRun["id"])
		exec(`UPDATE automation_run_steps SET detail = detail || jsonb_build_object('model', $1::text) WHERE run_id = $2`, secretModel, okRun["id"])
		exec(`UPDATE conversation_activity SET data = data || jsonb_build_object('error', $1::text) WHERE kind = 'automation_failed'`, old)
		exec(`UPDATE notifications SET body = $1 WHERE kind = 'automation.failed'`, old)
		exec(`UPDATE ai_profiles SET platform_provider_id = $1, model = $2 WHERE id = $3`, platformID, secretModel, env.profileID)
		exec(`UPDATE settings SET value = value || jsonb_build_object('default_provider_id', $1::text, 'default_model', $2::text) WHERE key = 'ai'`, platformID, secretModel)
		exec(`INSERT INTO audit_logs (actor_type, action, entity_type, changes) VALUES ('system', 'ai.settings.update', 'ai_settings',
			jsonb_build_object('default_provider_id', jsonb_build_array(NULL, $1::text), 'default_model', jsonb_build_array('', $2::text)))`, platformID, secretModel)
		if n := h.count(`SELECT count(*) FROM conversation_activity WHERE data->>'error' = $1`, old); n == 0 {
			t.Fatal("no failed run in the timeline")
		}
		check(t, "old records")
		d := h.do(call{method: "GET", path: "/api/v1/automation-runs/" + failedRun["id"].(string), token: env.owner}).data()
		if !strings.Contains(d["error"].(string), "Messora AI could not process the request") {
			t.Fatalf("old error: %v", d["error"])
		}
	})

	t.Run("usage has one Messora AI group; the platform keeps the names", func(t *testing.T) {
		for _, g := range []string{"model", "provider"} {
			r := h.do(call{method: "GET", path: "/api/v1/ai/usage/summary?" + url.Values{"from": {time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)},
				"to": {time.Now().Add(time.Hour).UTC().Format(time.RFC3339)}, "group_by": {g}}.Encode(), token: env.owner})
			gs := r.data()["groups"].([]any)
			if len(gs) != 1 || gs[0].(map[string]any)["key"] != ai.SystemKey || gs[0].(map[string]any)["label"] != ai.SystemName {
				t.Fatalf("%s groups: %s", g, r.raw)
			}
		}
		if n := h.count(`SELECT count(*) FROM ai_usage WHERE platform_provider_id = $1 AND model = $2 AND provider_kind = 'fake'`, platformID, secretModel); n < 4 {
			t.Fatalf("complete usage rows: %d", n)
		}
		r := h.adminDo(call{method: "GET", path: "/ai-settings"})
		if r.data()["default_model"] != secretModel || len(r.data()["models"].([]any)) == 0 {
			t.Fatalf("platform settings: %s", r.raw)
		}
	})

	t.Run("the removed list answers 404", func(t *testing.T) {
		h.expect(h.do(call{method: "GET", path: "/api/v1/ai/platform-providers", token: env.owner}), 404, "")
	})

	t.Run("without a platform default", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{"default_provider_id": nil, "default_model": ""}}), 200, "")
		if r := h.do(call{method: "GET", path: "/api/v1/ai/settings", token: env.owner}); r.data()["system_ai_available"] != false {
			t.Fatalf("settings: %s", r.raw)
		}
		r := h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + env.profileID + "/test", token: env.owner,
			body: map[string]any{"messages": []any{map[string]any{"role": "user", "text": "hi"}}}})
		h.expect(r, 409, "AI_NOT_CONFIGURED")
	})
}

// Tokens and USD cost of calls with Messora's key would tell the model:
// companies read the AI credits instead, the rows keep everything.
func TestMessoraAICostIsHidden(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	h.say("wamid.cost1", "Merhaba")
	start := time.Now()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := h.pool.Exec(h.ctx(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	mixed := h.campaignReached(env.phoneID, "Mixed", time.Now())
	system := h.campaignReached(env.phoneID, "Messora AI only", time.Now())
	exec(`DELETE FROM ai_usage`)
	row := `INSERT INTO ai_usage (provider_kind, model, purpose, campaign_id, input_tokens, output_tokens, cached_tokens, cost, currency, latency_ms, status, key_source, credits)
		VALUES ('fake', $1, $2, $3, $4, $5, $6, $7, $8, 10, 'ok', $9, $10)`
	exec(row, "fake-small", "reply", mixed, 100, 20, 7, "0.5", "USD", "tenant", 0)
	// The platform's price may be in another currency: it must not show either.
	exec(row, secretModel, "reply", mixed, 77777777, 88888888, 99999999, "3.21", "EUR", "platform", 1500)
	exec(row, secretModel, "classify", system, 77777777, 88888888, 99999999, "3.21", "USD", "platform", 250)

	summary := func(group string) map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/ai/usage/summary?" + url.Values{"from": {start.Add(-time.Hour).UTC().Format(time.RFC3339)},
			"to": {start.Add(time.Hour).UTC().Format(time.RFC3339)}, "group_by": {group}}.Encode(), token: env.owner})
		h.expect(r, 200, "")
		for _, s := range []string{"77777777", "88888888", "99999999", "3.21", secretModel} {
			if strings.Contains(string(r.raw), s) {
				t.Errorf("%s: the summary shows %s: %s", group, s, r.raw)
			}
		}
		return r.data()
	}
	hidden := func(t *testing.T, m map[string]any, credits float64) {
		t.Helper()
		for _, k := range []string{"input_tokens", "output_tokens", "cached_tokens", "cache_write_tokens", "cost"} {
			if v := m[k]; v != nil {
				t.Errorf("%s = %v, want null", k, v)
			}
		}
		if m["credits"] != credits {
			t.Errorf("credits = %v, want %v", m["credits"], credits)
		}
	}
	own := func(t *testing.T, m map[string]any, credits float64) {
		t.Helper()
		if m["input_tokens"] != float64(100) || m["output_tokens"] != float64(20) || m["cached_tokens"] != float64(7) ||
			num(t, m["cost"]) != 0.5 || m["credits"] != credits {
			t.Errorf("own figures: %v", m)
		}
	}

	d := summary("model")
	own(t, d["totals"].(map[string]any), 1.75)
	for _, g := range d["groups"].([]any) {
		if m := g.(map[string]any); m["key"] == ai.SystemKey {
			hidden(t, m, 1.75)
		} else {
			own(t, m, 0)
		}
	}
	for _, g := range summary("purpose")["groups"].([]any) {
		if m := g.(map[string]any); m["key"] == "classify" {
			hidden(t, m, 0.25)
		} else {
			own(t, m, 1.5)
		}
	}
	summary("day")
	summary("provider")
	summary("campaign")

	analytics := func(id string) (map[string]any, map[string]any) {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/analytics", token: env.owner})
		h.expect(r, 200, "")
		rows := r.data()["ai_cost"].([]any)
		if len(rows) != 1 || rows[0].(map[string]any)["currency"] != "USD" {
			t.Fatalf("ai_cost: %s", r.raw)
		}
		return r.data(), rows[0].(map[string]any)
	}
	a, c := analytics(mixed)
	if c["requests"] != float64(2) || c["input_tokens"] != float64(100) || c["output_tokens"] != float64(20) ||
		num(t, c["cost"]) != 0.5 || c["credits"] != 1.5 || num(t, a["total_cost"]) != 0.5 {
		t.Errorf("mixed campaign: %v, total %v", c, a["total_cost"])
	}
	a, c = analytics(system)
	if c["requests"] != float64(1) || c["input_tokens"] != nil || c["output_tokens"] != nil || c["cached_tokens"] != nil ||
		c["cost"] != nil || c["credits"] != 0.25 || num(t, a["total_cost"]) != 0 {
		t.Errorf("Messora AI campaign: %v, total %v", c, a["total_cost"])
	}

	exec(`DELETE FROM ai_usage WHERE key_source = 'tenant'`)
	hidden(t, summary("day")["totals"].(map[string]any), 1.75)
	if n := h.count(`SELECT count(*) FROM ai_usage WHERE model = $1 AND input_tokens = 77777777 AND cost = 3.21`, secretModel); n != 2 {
		t.Errorf("complete rows: %d", n)
	}
}

// DeepSeek never serves Messora AI: the sub-processor list says it is used
// only with a company's own key.
func TestDeepSeekIsNoPlatformKey(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/ai/providers/" + env.providerID, token: env.owner}), 204, "")
	good := h.platformDefault()
	field := func(r resp, want string) {
		t.Helper()
		h.expect(r, 422, "VALIDATION_ERROR")
		if !strings.Contains(string(r.raw), `"field":"`+want+`"`) || !strings.Contains(string(r.raw), "DeepSeek") {
			t.Fatalf("want a DeepSeek message on %s: %s", want, r.raw)
		}
	}
	create := func(kind, base string) resp {
		body := map[string]any{"kind": kind, "name": "Key", "api_key": aiKey}
		if base != "" {
			body["base_url"] = base
		}
		return h.adminDo(call{method: "POST", path: "/ai-providers", body: body})
	}
	field(create("deepseek", ""), "kind")
	field(create("openai", "https://api.deepseek.com/v1"), "base_url")
	field(create("openai", "https://API.DeepSeek.com."), "base_url")

	// A key and a choice stored before the rule.
	old := uuid.NewString()
	if _, err := h.owner.Exec(h.ctx(), `INSERT INTO platform_ai_providers (id, kind, name, api_key_enc, status) VALUES ($1, 'deepseek', 'Old key', '\x00', 'ok')`, old); err != nil {
		t.Fatal(err)
	}
	patch := func(path string, body map[string]any) resp {
		return h.adminDo(call{method: "PATCH", path: path, body: body})
	}
	field(patch("/ai-settings", map[string]any{"default_provider_id": old, "default_model": "deepseek-chat"}), "default_provider_id")
	field(patch("/ai-settings", map[string]any{"assistant": map[string]any{"provider_id": old, "model": "deepseek-chat"}}), "assistant.provider_id")
	available := func() any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/ai/settings", token: env.owner})
		h.expect(r, 200, "")
		return r.data()["system_ai_available"]
	}
	if available() != true {
		t.Fatal("the allowed default must work")
	}
	if _, err := h.owner.Exec(h.ctx(), `UPDATE platform_settings SET value = jsonb_build_object('default_provider_id', $1::text, 'default_model', 'deepseek-chat',
		'assistant_provider_id', $1::text, 'assistant_model', 'deepseek-chat') WHERE key = 'ai_platform'`, old); err != nil {
		t.Fatal(err)
	}
	if available() != false {
		t.Fatal("a stored DeepSeek default counts as available")
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + env.profileID + "/test", token: env.owner,
		body: map[string]any{"messages": []any{map[string]any{"role": "user", "text": "hi"}}}}), 409, "AI_NOT_CONFIGURED")
	if r := h.do(call{method: "GET", path: "/api/v1/assistant/info", token: env.owner}); r.data()["available"] != false {
		t.Fatalf("the assistant uses the stored DeepSeek key: %s", r.raw)
	}
	if n := h.count(`SELECT count(*) FROM ai_usage WHERE platform_provider_id = $1 AND status = 'ok'`, old); n != 0 {
		t.Fatalf("%d calls went to DeepSeek", n)
	}

	// The old key can be renamed, switched off and removed, nothing else;
	// the other settings stay editable.
	key := "/ai-providers/" + old
	field(patch(key, map[string]any{"api_key": aiKey}), "api_key")
	field(patch(key, map[string]any{"base_url": ""}), "base_url")
	h.expect(patch(key, map[string]any{"name": "Renamed"}), 200, "")
	h.expect(patch(key, map[string]any{"enabled": false}), 200, "")
	field(patch(key, map[string]any{"enabled": true}), "enabled")
	h.expect(patch("/ai-settings", map[string]any{"markup": "2"}), 200, "")
	h.expect(patch("/ai-settings", map[string]any{"assistant": map[string]any{"provider_id": nil, "model": ""}}), 200, "")
	h.expect(h.adminDo(call{method: "DELETE", path: key}), 204, "")
	h.expect(patch("/ai-settings", map[string]any{"default_provider_id": good, "default_model": secretModel}), 200, "")
	if available() != true {
		t.Fatal("the new default must work")
	}
}
