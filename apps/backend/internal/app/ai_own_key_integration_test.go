//go:build integration

package app

import (
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

const (
	secretKeyName = "Zebra Platform Key"
	secretModel   = "zebra-model-9"
)

// platformDefault gives Messora's (fake) key of setupAI a telling name and
// makes secretModel the default model.
func (h *harness) platformDefault() string {
	h.t.Helper()
	r := h.adminDo(call{method: "GET", path: "/ai-providers"})
	h.expect(r, 200, "")
	id := r.list()[0].(map[string]any)["id"].(string)
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-providers/" + id, body: map[string]any{"name": secretKeyName}}), 200, "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{"default_provider_id": id, "default_model": secretModel}}), 200, "")
	return id
}

// Whatever older versions stored, every call goes to Messora's default key
// and model; a company cannot choose another.
func TestCompaniesCannotChooseAI(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	platformID := h.platformDefault()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := h.pool.Exec(h.ctx(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	profile := func(provider, model any) resp {
		return h.do(call{method: "PUT", path: "/api/v1/ai/profiles/" + env.profileID, token: env.owner,
			body: map[string]any{"name": "Destek", "phone_number_id": env.phoneID, "auto_reply": true, "provider_id": provider, "model": model}})
	}
	test := func() resp {
		return h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + env.profileID + "/test", token: env.owner,
			body: map[string]any{"messages": []any{map[string]any{"role": "user", "text": "hi"}}}})
	}

	t.Run("the removed endpoints answer 404", func(t *testing.T) {
		for _, c := range []call{{method: "GET", path: "/ai/providers"}, {method: "GET", path: "/ai/models"}, {method: "GET", path: "/ai/prices"},
			{method: "GET", path: "/ai/platform-providers"},
			{method: "POST", path: "/ai/providers", body: map[string]any{"kind": "openai", "name": "Own", "api_key": aiKey}}} {
			c.path, c.token = "/api/v1"+c.path, env.owner
			h.expect(h.do(c), 404, "")
		}
	})

	t.Run("a profile takes no provider or model", func(t *testing.T) {
		h.expect(profile(platformID, nil), 422, "VALIDATION_ERROR")
		h.expect(profile(nil, secretModel), 422, "VALIDATION_ERROR")
		// The released mobile app sends back the nulls it read.
		r := profile(nil, nil)
		h.expect(r, 200, "")
		if d := r.data(); d["provider_id"] != nil || d["model"] != nil || d["system_ai"] != true {
			t.Fatalf("profile: %s", r.raw)
		}
	})

	t.Run("a stored own key is never used", func(t *testing.T) {
		own := uuid.NewString()
		exec(`INSERT INTO ai_providers (id, kind, name, api_key_enc, status) VALUES ($1, 'fake', 'Own', '\x00', 'ok')`, own)
		exec(`UPDATE ai_profiles SET provider_id = $1, model = 'fake-large' WHERE id = $2`, own, env.profileID)
		exec(`UPDATE settings SET value = value || jsonb_build_object('default_provider_id', $1::text, 'default_model', 'fake-large') WHERE key = 'ai'`, own)
		r := test()
		h.expect(r, 200, "")
		if r.data()["credits"].(float64) <= 0 {
			t.Fatalf("no credits charged: %s", r.raw)
		}
		if n := h.count(`SELECT count(*) FROM ai_usage WHERE platform_provider_id = $1 AND model = $2 AND key_source = 'platform' AND provider_id IS NULL`, platformID, secretModel); n != 1 {
			t.Fatal("the call did not use Messora's key")
		}
	})
}

// A company never reads the platform's key, provider or model.
func TestCompaniesDoNotSeePlatformAI(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	platformID := h.platformDefault()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := h.pool.Exec(h.ctx(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}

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
	d := okTest.data()
	for _, k := range []string{"provider_id", "provider_name", "model", "usage", "cost", "currency", "key_source", "price"} {
		if _, shown := d[k]; shown {
			t.Errorf("test result shows %s: %s", k, okTest.raw)
		}
	}
	if d["credits"].(float64) <= 0 {
		t.Errorf("credits of the test result: %s", okTest.raw)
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
		for _, p := range []string{"/ai/settings", "/ai/profiles", "/ai/profiles/" + env.profileID,
			q("purpose"), q("day"), q("campaign"), "/automations/" + automationID + "/runs",
			"/automation-runs/" + okRun["id"].(string), "/automation-runs/" + failedRun["id"].(string), "/audit-logs?limit=200",
			"/conversations/" + conv, "/conversations/" + conv + "/activity", "/conversations/" + conv + "/automation-runs",
			"/conversations/" + conv + "/handoffs", "/ops/overview", "/notifications", "/assistant/info", "/plan", "/me", "/settings",
			"/system/failed-jobs"} {
			r := h.do(call{method: "GET", path: "/api/v1" + p, token: env.owner})
			h.expect(r, 200, "")
			raw := string(r.raw)
			for _, s := range secrets {
				if strings.Contains(raw, s) {
					t.Errorf("%s: %s shows %q: %s", when, p, s, raw)
				}
			}
		}
	}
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

	t.Run("the platform keeps the names", func(t *testing.T) {
		if n := h.count(`SELECT count(*) FROM ai_usage WHERE platform_provider_id = $1 AND model = $2 AND provider_kind = 'fake'`, platformID, secretModel); n < 4 {
			t.Fatalf("complete usage rows: %d", n)
		}
		r := h.adminDo(call{method: "GET", path: "/ai-settings"})
		if r.data()["default_model"] != secretModel || len(r.data()["models"].([]any)) == 0 {
			t.Fatalf("platform settings: %s", r.raw)
		}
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
		for _, k := range []string{"input_tokens", "output_tokens", "cached_tokens", "cache_write_tokens", "cost", "currency"} {
			if _, shown := m[k]; shown {
				t.Errorf("%s is shown: %v", k, m)
			}
		}
		if m["credits"] != credits {
			t.Errorf("credits = %v, want %v", m["credits"], credits)
		}
	}
	d := summary("day")
	hidden(t, d["totals"].(map[string]any), 1.75)
	for _, g := range d["groups"].([]any) {
		hidden(t, g.(map[string]any), 1.75)
	}
	for _, g := range summary("purpose")["groups"].([]any) {
		m := g.(map[string]any)
		hidden(t, m, map[string]float64{"classify": 0.25, "reply": 1.5}[m["key"].(string)])
	}
	summary("campaign")

	// The released mobile app reads the fields of ai_cost: they stay, null.
	for id, want := range map[string][2]float64{mixed: {2, 1.5}, system: {1, 0.25}} {
		r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/analytics", token: env.owner})
		h.expect(r, 200, "")
		rows := r.data()["ai_cost"].([]any)
		if len(rows) != 1 {
			t.Fatalf("ai_cost: %s", r.raw)
		}
		c := rows[0].(map[string]any)
		for _, k := range []string{"input_tokens", "output_tokens", "cached_tokens", "cost"} {
			if v, there := c[k]; !there || v != nil {
				t.Errorf("%s = %v (there: %v), want null", k, v, there)
			}
		}
		if c["currency"] != "USD" || c["requests"] != want[0] || c["credits"] != want[1] || num(t, r.data()["total_cost"]) != 0 {
			t.Errorf("campaign: %v, total %v", c, r.data()["total_cost"])
		}
	}
	if n := h.count(`SELECT count(*) FROM ai_usage WHERE model = $1 AND input_tokens = 77777777 AND cost = 3.21`, secretModel); n != 2 {
		t.Errorf("complete rows: %d", n)
	}
}

// DeepSeek never serves Messora AI: it is not a published sub-processor.
func TestDeepSeekIsNoPlatformKey(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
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
