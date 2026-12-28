//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// promo starts a marketing campaign to n new contacts and sends the first
// attempts messages, answered by script.
func (h *harness) promo(token, prefix string, n, attempts int, script ...whatsapptest.Behavior) string {
	h.t.Helper()
	tag := h.seedTagged(n, prefix, "t"+prefix)
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET marketing_consent = 'opted_in' WHERE phone_e164 LIKE $1", prefix+"%"); err != nil {
		h.t.Fatal(err)
	}
	id := h.newCampaign(token, map[string]any{"template_name": "spring_sale", "audience": map[string]any{"tag_id": tag}, "window_size": 5})
	h.meta.Script(script...)
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	h.sendUntil(id, attempts)
	return id
}

// sendUntil pumps until the campaign attempted n people or stopped.
func (h *harness) sendUntil(id string, n int) {
	h.t.Helper()
	for range 200 {
		if h.attempted(id) >= n || h.status(id) == "paused" || h.status(id) == "completed" {
			return
		}
		h.pump(h.ctx(), 1)
	}
	h.t.Fatalf("campaign attempted %d of %d (%s)", h.attempted(id), n, h.status(id))
}

func (h *harness) attempted(id string) int {
	return h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND attempted_at IS NOT NULL", id)
}

func (h *harness) pauseDetail(id string) map[string]any {
	h.t.Helper()
	var raw []byte
	if err := h.pool.QueryRow(h.ctx(), "SELECT detail FROM campaign_pauses WHERE campaign_id = $1 ORDER BY id DESC LIMIT 1", id).Scan(&raw); err != nil {
		h.t.Fatal(err)
	}
	d := map[string]any{}
	_ = json.Unmarshal(raw, &d)
	return d
}

func (h *harness) wantStop(id, rule, severity string) map[string]any {
	h.t.Helper()
	if st := h.status(id); st != "paused" {
		h.t.Fatalf("%s: campaign is %s", rule, st)
	}
	if reason, got := h.lastPause(id); reason != campaigns.PauseReasonSpam || got != rule {
		h.t.Fatalf("paused by %s/%s, want %s", reason, got, rule)
	}
	d := h.pauseDetail(id)
	if d["severity"] != severity || d["totals"] == nil {
		h.t.Fatalf("%s: detail %v", rule, d)
	}
	return d
}

func (h *harness) wantSending(id, when string) {
	h.t.Helper()
	if st := h.status(id); st == "paused" {
		h.t.Fatalf("%s: campaign stopped: %v", when, h.pauseDetail(id))
	}
}

func (h *harness) resume(token, id string) {
	h.t.Helper()
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}), 200, "")
}

func (h *harness) health(token, id string) (map[string]any, map[string]map[string]any) {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/health", token: token})
	h.expect(r, 200, "")
	by := map[string]map[string]any{}
	for _, s := range r.data()["signals"].([]any) {
		m := s.(map[string]any)
		by[m["key"].(string)] = m
	}
	return r.data(), by
}

func protectionHarness(t *testing.T) (*harness, string) {
	h := newHarness(t)
	token, _ := h.connect()
	h.addMarketingTemplate()
	h.svc.campaigns.TickInterval = 0
	h.protection(token, map[string]any{"window": 20, "min_attempts": 10})
	return h, token
}

func failures(good int, codes ...int) []whatsapptest.Behavior {
	out := make([]whatsapptest.Behavior, good)
	for _, c := range codes {
		out = append(out, whatsapptest.Behavior{ErrorCode: c})
	}
	return out
}

// Messages Meta puts off (131049) and people who had turned marketing off
// before (131050) do not stop a campaign; 131049 does when the company says
// so, 131050 never.
func TestCampaignPutOffMessagesOnlyWarn(t *testing.T) {
	h, token := protectionHarness(t)
	ctx := h.ctx()
	id := h.promo(token, "+90580", 60, 25, failures(8, 131049, 131049, 131049, 131049, 131049, 131050, 131050, 131050)...)
	h.wantSending(id, "after 131049 and 131050")
	if _, err := h.svc.campaigns.ReconcileCounters(ctx); err != nil {
		t.Fatal(err)
	}
	h.wantSending(id, "after the periodic check")
	// The person who had turned marketing off is marked at once.
	if n := h.count("SELECT count(*) FROM contacts WHERE meta_marketing_stopped_at IS NOT NULL"); n != 3 {
		t.Fatalf("marked %d people, want 3", n)
	}
	data, sig := h.health(token, id)
	totals := data["totals"].(map[string]any)
	for key, want := range map[string]float64{"deferred": 5, "marketing_off": 3, "spam_limited": 0, "opted_out": 0} {
		if got := totals[key].(map[string]any)["count"]; got != want {
			t.Errorf("%s: %v want %v", key, got, want)
		}
	}
	if sig["deferred"]["level"] != "warning" || sig["deferred"]["stops"] != false || sig["marketing_off"]["level"] != "ok" || sig["opt_out"]["level"] != "ok" {
		t.Fatalf("signals %v", sig)
	}
	if h := data["history"].(map[string]any); h["enough"] != false || h["totals"] != nil {
		t.Fatalf("a company without earlier campaigns: %v", h)
	}
	if len(data["timeline"].([]any)) == 0 {
		t.Fatal("no timeline")
	}

	// Turned on by the company: the same numbers stop it.
	h.protection(token, map[string]any{"stop_on_deferred": true, "ecosystem_rate_pct": 12.5})
	if _, err := h.svc.campaigns.ReconcileCounters(ctx); err != nil {
		t.Fatal(err)
	}
	d := h.wantStop(id, campaigns.RuleDeferredRate, "warning")
	if d["count"] != float64(5) || d["threshold_pct"] != 12.5 || d["totals"].(map[string]any)["marketing_off"] != float64(3) {
		t.Fatalf("detail %v", d)
	}

	// Resumed: counting starts again, also for a webhook that comes late
	// about a message sent before.
	h.resume(token, id)
	if _, err := h.svc.campaigns.ReconcileCounters(ctx); err != nil {
		t.Fatal(err)
	}
	h.wantSending(id, "resumed")
	var m sentMsg
	if err := h.pool.QueryRow(ctx, `SELECT m.id::text, m.wamid, c.phone_e164 FROM messages m JOIN contacts c ON c.id = m.contact_id
		WHERE m.campaign_id = $1 AND m.status = 'sent' ORDER BY m.sent_at LIMIT 1`, id).Scan(&m.id, &m.wamid, &m.phone); err != nil {
		t.Fatal(err)
	}
	h.webhook(whatsapptest.StatusUpdate(testPNID, m.wamid, "failed", m.phone[1:], m.id, time.Now(), 131048))
	h.wantSending(id, "131048 reported late about a message sent before the resume")
	if n := h.count("SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND spam_limited_at IS NOT NULL", id); n != 1 {
		t.Fatalf("the late 131048 is counted %d times", n)
	}
	// New ones after the resume count.
	h.meta.Script(failures(5, 131049, 131049, 131049, 131049, 131049, 131049)...)
	h.sendUntil(id, 60)
	h.wantStop(id, campaigns.RuleDeferredRate, "warning")
}

// Every danger signal stops a campaign on its own.
func TestCampaignDangerSignalsStop(t *testing.T) {
	h, token := protectionHarness(t)
	ctx := h.ctx()
	cancel := func(id string) {
		h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/cancel", token: token}), 200, "")
	}

	// The account: limits on calls are not about messages, limits on
	// messages are.
	id := h.promo(token, "+90581", 40, 12)
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RESTRICTION", map[string]any{"restriction_info": []any{
		map[string]any{"restriction_type": "RESTRICTED_ADD_PHONE_NUMBER_ACTION"}}}))
	h.wantSending(id, "a limit on adding numbers")
	h.webhook(whatsapptest.AccountUpdate(testWABA, "ACCOUNT_RESTRICTION", map[string]any{"restriction_info": []any{
		map[string]any{"restriction_type": "RESTRICTED_BIZ_INITIATED_MESSAGING"}}}))
	h.wantStop(id, campaigns.RuleAccountRestriction, "danger")
	if _, sig := h.health(token, id); sig["account_restriction"]["level"] != "danger" {
		t.Fatalf("health %v", sig["account_restriction"])
	}
	cancel(id)

	// 131048.
	id = h.promo(token, "+90582", 40, 40, failures(6, 131048)...)
	h.wantStop(id, campaigns.RuleSpamRateLimit, "danger")
	cancel(id)

	// The number's quality fell to yellow since the start (the hourly sync
	// writes it); after a resume the same yellow does not stop again.
	id = h.promo(token, "+90583", 60, 12)
	if _, err := h.pool.Exec(ctx, "UPDATE phone_numbers SET quality_rating = 'YELLOW'"); err != nil {
		t.Fatal(err)
	}
	var account uuid.UUID
	if err := h.pool.QueryRow(ctx, "SELECT id FROM whatsapp_accounts").Scan(&account); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.campaigns.ProtectAccount(ctx, account); err != nil {
		t.Fatal(err)
	}
	if d := h.wantStop(id, campaigns.RuleNumberQuality, "danger"); d["from"] != "GREEN" || d["quality"] != "YELLOW" {
		t.Fatalf("detail %v", d)
	}
	h.resume(token, id)
	if err := h.svc.campaigns.ProtectAccount(ctx, account); err != nil {
		t.Fatal(err)
	}
	h.wantSending(id, "unchanged quality after a resume")
	if _, err := h.pool.Exec(ctx, "UPDATE phone_numbers SET quality_rating = 'RED'"); err != nil {
		t.Fatal(err)
	}
	if err := h.svc.campaigns.ProtectAccount(ctx, account); err != nil {
		t.Fatal(err)
	}
	h.wantStop(id, campaigns.RuleNumberQuality, "danger")
	cancel(id)
	if _, err := h.pool.Exec(ctx, "UPDATE phone_numbers SET quality_rating = 'GREEN'"); err != nil {
		t.Fatal(err)
	}

	// The template's quality, then its status.
	id = h.promo(token, "+90584", 40, 12)
	h.webhook(whatsapptest.TemplateQuality(testWABA, "779", "spring_sale", "en", "GREEN", "RED"))
	h.wantStop(id, campaigns.RuleTemplateQuality, "danger")
	cancel(id)
	h.webhook(whatsapptest.TemplateQuality(testWABA, "779", "spring_sale", "en", "RED", "GREEN"))
	id = h.promo(token, "+90585", 40, 12)
	h.webhook(whatsapptest.TemplateStatus(testWABA, "779", "spring_sale", "en", "PAUSED", "NONE"))
	h.wantStop(id, campaigns.RuleTemplatePaused, "danger")
}

// People who leave after the campaign: in the panel and with WhatsApp's own
// Stop, and long after the latest attempts moved on.
func TestCampaignOptOutsStop(t *testing.T) {
	h, token := protectionHarness(t)
	h.protection(token, map[string]any{"opt_out_rate_pct": 4})
	id := h.promo(token, "+90586", 80, 50)
	leave := func(i int) (contact, phone string) {
		if err := h.pool.QueryRow(h.ctx(), `SELECT contact_id::text, phone_e164 FROM campaign_recipients
			WHERE campaign_id = $1 AND msg_status = 'sent' ORDER BY attempted_at, id OFFSET $2 LIMIT 1`, id, i).Scan(&contact, &phone); err != nil {
			t.Fatal(err)
		}
		return contact, phone
	}
	n := h.attempted(id)
	contact, _ := leave(0)
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + contact + "/consent", token: token,
		body: map[string]any{"status": "opted_out", "category": "marketing"}}), 200, "")
	h.wantSending(id, "one opt-out")
	for i := 1; i <= n*4/100; i++ {
		h.wantSending(id, fmt.Sprintf("%d opt-outs of %d", i, n))
		_, phone := leave(i)
		h.webhook(whatsapptest.UserPreferences(testWABA, testPNID, whatsapp.UserPreference{WaID: phone[1:], Category: "marketing_messages",
			Value: "stop", Timestamp: json.Number(fmt.Sprint(time.Now().Unix()))}))
		h.pumpTopic(messaging.TypeUserPreference)
	}
	d := h.wantStop(id, campaigns.RuleOptOutRate, "danger")
	if d["scope"] != "campaign" || d["attempts"] != float64(n) || d["count"] != float64(n*4/100+1) {
		t.Fatalf("detail %v", d)
	}
	_, sig := h.health(token, id)
	if sig["opt_out"]["level"] != "danger" || sig["opt_out"]["judged"].(map[string]any)["attempts"] != float64(n) {
		t.Fatalf("health %v", sig["opt_out"])
	}
}

// The preview replays stored campaigns and changes nothing; the comparison
// totals and the settings of older clients.
func TestCampaignProtectionPreview(t *testing.T) {
	h, token := protectionHarness(t)
	preview := func(change map[string]any) map[string]any {
		t.Helper()
		body := h.do(call{method: "GET", path: "/api/v1/settings/campaign-protection", token: token}).data()
		for k, v := range change {
			body[k] = v
		}
		r := h.do(call{method: "POST", path: "/api/v1/settings/campaign-protection/preview", token: token, body: body})
		h.expect(r, 200, "")
		return r.data()
	}
	p := preview(nil)
	if len(p["campaigns"].([]any)) != 0 || p["history"].(map[string]any)["enough"] != false || p["suggested_deferred_pct"] != nil {
		t.Fatalf("nothing sent yet: %v", p)
	}

	a := h.promo(token, "+90587", 30, 30, failures(10, 131049, 131049, 131049, 131049)...)
	b := h.promo(token, "+90588", 30, 30, failures(10, 131050)...)
	for _, id := range []string{a, b} {
		h.wantSending(id, "preview setup")
		if h.status(id) != "completed" {
			h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/cancel", token: token}), 200, "")
		}
	}
	state := func() string {
		var v string
		if err := h.pool.QueryRow(h.ctx(), `SELECT md5(concat(
			(SELECT string_agg(c::text, '|' ORDER BY id) FROM campaigns c), (SELECT string_agg(r::text, '|' ORDER BY id) FROM campaign_recipients r),
			(SELECT string_agg(s::text, '|' ORDER BY key) FROM settings s), (SELECT string_agg(x::text, '|' ORDER BY id) FROM campaign_pauses x),
			(SELECT count(*) FROM audit_logs)))`).Scan(&v); err != nil {
			t.Fatal(err)
		}
		return v
	}
	before := state()
	find := func(p map[string]any, id string) map[string]any {
		for _, c := range p["campaigns"].([]any) {
			if m := c.(map[string]any); m["campaign_id"] == id {
				return m
			}
		}
		t.Fatalf("campaign %s not in %v", id, p)
		return nil
	}
	p = preview(nil)
	if c := find(p, a); c["would_stop"] != false || c["would_warn"] != true || c["rule"] != nil {
		t.Fatalf("with the defaults: %v", c)
	}
	p = preview(map[string]any{"stop_on_deferred": true})
	c := find(p, a)
	if c["would_stop"] != true || c["rule"] != campaigns.RuleDeferredRate || c["severity"] != "warning" || c["stop_at"] == nil || c["after_attempts"].(float64) < 10 {
		t.Fatalf("with the stop on: %v", c)
	}
	if c := find(p, b); c["would_stop"] != false || c["would_warn"] != false {
		t.Fatalf("131050 only: %v", c)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/settings/campaign-protection/preview", token: token, body: map[string]any{
		"enabled": true, "window": 1, "min_attempts": 1, "stop_on_131048": true, "stop_on_account_restriction": true, "ecosystem_rate_pct": 10,
		"opt_out_rate_pct": 2, "quality_stop": "red", "stop_on_template_paused": true, "attribution_days": 7}}), 422, "VALIDATION_ERROR")
	if after := state(); after != before {
		t.Fatal("the preview changed something")
	}

	// Totals of several campaigns, in the order asked.
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/signal-totals?ids=" + b + "," + a, token: token})
	h.expect(r, 200, "")
	first, second := r.list()[0].(map[string]any), r.list()[1].(map[string]any)
	if first["campaign_id"] != b || first["marketing_off"].(map[string]any)["count"] != float64(1) || second["deferred"].(map[string]any)["count"] != float64(4) {
		t.Fatalf("totals %s", r.raw)
	}

	// An app that does not know the new fields leaves them as they are.
	h.protection(token, map[string]any{"stop_on_deferred": true, "stop_on_quality_drop": false})
	old := h.do(call{method: "GET", path: "/api/v1/settings/campaign-protection", token: token}).data()
	delete(old, "stop_on_deferred")
	delete(old, "stop_on_quality_drop")
	old["opt_out_rate_pct"] = 3
	r = h.do(call{method: "PUT", path: "/api/v1/settings/campaign-protection", token: token, body: old})
	h.expect(r, 200, "")
	if d := r.data(); d["stop_on_deferred"] != true || d["stop_on_quality_drop"] != false || d["opt_out_rate_pct"] != float64(3) {
		t.Fatalf("settings %v", d)
	}
}

// How a template changed is read from the stored changes, whether a webhook
// or the sync saw it first: both name the template and carry the old and the
// new status and quality.
func TestCampaignProtectionReadsTemplateChanges(t *testing.T) {
	h, token := protectionHarness(t)
	since := time.Now().Add(-time.Minute)
	var account, number uuid.UUID
	if err := h.pool.QueryRow(h.ctx(), "SELECT account_id, id FROM phone_numbers").Scan(&account, &number); err != nil {
		t.Fatal(err)
	}
	seen := 0
	next := func(what, statusFrom, statusTo, qualityFrom, qualityTo string) {
		t.Helper()
		rows, err := db.New(h.pool).QualityChanges(h.ctx(), db.QualityChangesParams{AccountID: account, Since: since, PhoneNumberID: number,
			TemplateName: "spring_sale", TemplateLanguage: "en"})
		if err != nil {
			t.Fatal(err)
		}
		if len(rows) != seen+1 {
			t.Fatalf("%s: %d stored changes, want %d", what, len(rows), seen+1)
		}
		seen++
		p := map[string]any{}
		if err := json.Unmarshal(rows[len(rows)-1].Payload, &p); err != nil {
			t.Fatal(err)
		}
		for k, want := range map[string]string{"template": "spring_sale", "language": "en", "status_from": statusFrom, "status_to": statusTo,
			"quality_from": qualityFrom, "quality_to": qualityTo} {
			if p[k] != want {
				t.Errorf("%s: %s is %v, want %s", what, k, p[k], want)
			}
		}
	}
	quality := func() string {
		t.Helper()
		var q string
		if err := h.pool.QueryRow(h.ctx(), "SELECT quality_score FROM message_templates WHERE name = 'spring_sale'").Scan(&q); err != nil {
			t.Fatal(err)
		}
		return q
	}
	h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: "779", Name: "spring_sale", Language: "en", Category: "MARKETING", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Spring sale!"}]`)})
	was := quality()
	h.webhook(whatsapptest.TemplateQuality(testWABA, "779", "spring_sale", "en", was, "YELLOW"))
	next("quality webhook", "APPROVED", "APPROVED", was, "YELLOW")

	// The sync finds a pause while the campaign sends: it stops, and its
	// health shows the change.
	id := h.promo(token, "+90587", 40, 12)
	h.meta.SetTemplateStatus(testWABA, "spring_sale", "en", "PAUSED", "")
	if _, err := h.svc.channels.SyncTemplates(h.ctx(), account); err != nil {
		t.Fatal(err)
	}
	next("sync", "APPROVED", "PAUSED", "YELLOW", quality())
	if err := h.svc.campaigns.ProtectAccount(h.ctx(), account); err != nil {
		t.Fatal(err)
	}
	h.wantStop(id, campaigns.RuleTemplatePaused, "danger")

	h.webhook(whatsapptest.TemplateStatus(testWABA, "779", "spring_sale", "en", "APPROVED", "NONE"))
	q := quality()
	next("status webhook", "PAUSED", "APPROVED", q, q)
}
