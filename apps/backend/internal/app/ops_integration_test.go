//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

// sqlOne runs SQL against the test database and returns the first column of
// the first row (or "").
func (h *harness) sqlOne(query string, args ...any) string {
	h.t.Helper()
	var out *string
	rows, err := h.pool.Query(h.ctx(), query, args...)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	if rows.Next() {
		if err := rows.Scan(&out); err != nil {
			h.t.Fatal(err)
		}
	}
	if err := rows.Err(); err != nil {
		h.t.Fatal(err)
	}
	if out == nil {
		return ""
	}
	return *out
}

func (h *harness) overview(token, query string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/ops/overview" + query, token: token})
	h.expect(r, 200, "")
	return r.data()
}

func section(t *testing.T, o map[string]any, name string) map[string]any {
	t.Helper()
	s, ok := o[name].(map[string]any)
	if !ok {
		t.Fatalf("section %s missing: %v", name, o)
	}
	return s
}

func opsIDs(list any, key string) []string {
	var out []string
	for _, x := range list.([]any) {
		out = append(out, x.(map[string]any)[key].(string))
	}
	return out
}

func opsHints(h *harness, section string) int {
	n := 0
	for _, e := range h.eventsOfType(realtime.OpsChannel, realtime.TypeOpsUpdated) {
		if e.body["section"] == section {
			n++
		}
	}
	return n
}

func TestOpsOverview(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	ownerID := h.do(call{method: "GET", path: "/api/v1/me", token: owner}).data()["user"].(map[string]any)["id"].(string)

	// A number, a running and a limit-paused campaign, and a draft (not listed).
	pn := h.sqlOne(`WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, currency)
	                           VALUES ('Ops', '5550001', '\x00', 'TRY') RETURNING id)
	                INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, quality_rating)
	                SELECT id, '5550002', '+90 555 000 00 02', 'YELLOW' FROM a RETURNING id::text`)
	campaign := func(name, status string, extra string) string {
		return h.sqlOne(`INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, template_params,
		                                       audience, total_recipients, started_at, paused_reason, send_rate)
		                 VALUES ($1, $2, $3, 'promo', 'tr', '{}', '{"all":true}', 100, now(), nullif($4, ''), 10)
		                 RETURNING id::text`, name, status, pn, extra)
	}
	running := campaign("Running sale", "running", "")
	limited := campaign("Waiting for the limit", "paused_limit", "messaging_limit")
	campaign("Draft", "draft", "")

	// Conversations: an unassigned escalation (everyone with
	// conversations.read sees it), an escalation assigned to the owner (the
	// agent does not), and an unassigned customer waiting.
	conv := func(phone, name string, assignee any, escalate bool) string {
		id := h.sqlOne(`WITH c AS (INSERT INTO contacts (phone_e164, name) VALUES ($1, $2) RETURNING id),
		                     m AS (INSERT INTO messages (phone_number_id, contact_id, direction, type, body, status, source)
		                           SELECT $3, id, 'inbound', 'text', 'Merhaba, yardım lazım', 'received', 'webhook' FROM c
		                           RETURNING id, contact_id, created_at)
		               INSERT INTO conversations (contact_id, phone_number_id, assignee_id, last_message_id, last_message_at,
		                                          last_inbound_at, waiting_since, unread_count, owner_type)
		               SELECT contact_id, $3, $4::uuid, id, created_at, created_at, created_at, 1, CASE WHEN $5 THEN 'human' ELSE 'none' END FROM m
		               RETURNING id::text`, phone, name, pn, assignee, escalate)
		if escalate {
			h.sqlOne(`WITH x AS (INSERT INTO conversation_handoffs (conversation_id, from_type, to_type, reason, reason_detail, actor_type)
			                     VALUES ($1, 'ai', 'pool', 'customer_request', 'İnsan istedi', 'ai') RETURNING id)
			          UPDATE conversations SET pending_handoff_id = x.id, ai_mode = 'off' FROM x WHERE conversations.id = $1
			          RETURNING x.id::text`, id)
		}
		return id
	}
	pooled := conv("+905550000011", "Ayşe Havuz", nil, true)
	mine := conv("+905550000012", "Burak Sahip", ownerID, true)
	waiting := conv("+905550000013", "Cem Bekleyen", nil, false)
	withAI := conv("+905550000014", "Deniz AI", nil, false)
	h.sqlOne(`UPDATE conversations SET owner_type = 'ai', ai_mode = 'auto_reply' WHERE id = $1`, withAI)

	// A failed and a running automation run.
	auto := h.sqlOne(`INSERT INTO automations (name, trigger_type, steps, program) VALUES ('Karşılama', 'message_received', '[]', '[]')
	                  RETURNING id::text`)
	hintsBefore := opsHints(h, "automations")
	h.sqlOne(`INSERT INTO automation_runs (automation_id, automation_version, event_key, event, status, error, finished_at, conversation_id, error_code, attempt)
	          VALUES ($1, 1, 'e1', '{}', 'failed', 'HTTP step: 500', now(), $2, 'retries_exhausted', 3),
	                 ($1, 1, 'e2', '{}', 'running', NULL, NULL, NULL, NULL, 0)`, auto, mine)
	if got := opsHints(h, "automations"); got != hintsBefore+2 {
		t.Fatalf("automation hints = %d, want %d (one per started run)", got, hintsBefore+2)
	}
	h.sqlOne(`UPDATE automation_runs SET status = 'waiting' WHERE event_key = 'e2'`)
	if got := opsHints(h, "automations"); got != hintsBefore+2 {
		t.Fatalf("waiting is still in progress, no hint expected: %d", got)
	}

	// A job in the dead letter announces itself (worker error handler).
	alertHints := opsHints(h, "alerts")
	h.failJob("whatsapp:send", `{"message_id":"0193a5a0-0000-7000-8000-000000000001"}`, "ops-job")
	if got := opsHints(h, "alerts"); got != alertHints+1 {
		t.Fatalf("failed-job hints = %d, want %d", got, alertHints+1)
	}

	start := time.Now()
	o := h.overview(owner, "?tz=Europe/Istanbul")
	if d := time.Since(start); d > 2*time.Second {
		t.Fatalf("overview took %v", d)
	}
	for _, s := range []string{"campaigns", "conversations", "activity", "automations", "alerts"} {
		section(t, o, s)
	}
	c := section(t, o, "campaigns")
	counts := c["counts"].(map[string]any)
	if counts["running"] != float64(1) || counts["paused"] != float64(1) || counts["paused_limit"] != float64(1) {
		t.Fatalf("campaign counts: %v", counts)
	}
	if got := opsIDs(c["active"], "id"); len(got) != 2 || got[0] != running || got[1] != limited {
		t.Fatalf("active campaigns %v, want running then limited", got)
	}
	first := c["active"].([]any)[0].(map[string]any)
	if first["currency"] != "TRY" || first["eta_seconds"] == nil || first["counts"] == nil {
		t.Fatalf("running campaign: %v", first)
	}
	if q := c["queue"].([]any); len(q) != 1 {
		t.Fatalf("queue: %v", q)
	}

	cv := section(t, o, "conversations")
	if got := opsIDs(cv["awaiting_human"], "conversation_id"); len(got) != 2 || cv["awaiting_human_total"] != float64(2) {
		t.Fatalf("owner awaiting human: %v", got)
	}
	if got := opsIDs(cv["unassigned"], "conversation_id"); len(got) != 1 || got[0] != waiting {
		t.Fatalf("unassigned waiting: %v", got)
	}
	if cv["ai_active"] != float64(1) || len(cv["recent_inbound"].([]any)) != 4 {
		t.Fatalf("ai_active %v, recent inbound %v", cv["ai_active"], cv["recent_inbound"])
	}

	au := section(t, o, "automations")
	if au["failed_total"] != float64(1) || au["running_total"] != float64(1) {
		t.Fatalf("automations: %v", au)
	}
	failed := au["failed"].([]any)[0].(map[string]any)
	if failed["automation_name"] != "Karşılama" || failed["error"] != "HTTP step: 500" || failed["error_code"] != "retries_exhausted" || failed["attempt"] != float64(3) || failed["conversation_id"] != mine {
		t.Fatalf("failed run: %v", failed)
	}

	al := section(t, o, "alerts")
	if al["failed_jobs"] != float64(1) || len(al["numbers"].([]any)) != 1 {
		t.Fatalf("alerts: %v", al)
	}
	// A template's review says which template and how it ended.
	h.sqlOne(`INSERT INTO whatsapp_account_events (account_id, kind, payload, occurred_at)
	          SELECT id, 'template_change', '{"template":"welcome","status_from":"PENDING","status_to":"APPROVED","quality_from":"UNKNOWN","quality_to":"UNKNOWN"}', now()
	          FROM whatsapp_accounts LIMIT 1 RETURNING id::text`)
	found := false
	for _, x := range section(t, h.overview(owner, ""), "alerts")["events"].([]any) {
		e := x.(map[string]any)
		found = found || e["kind"] == "template_change" && e["template"] == "welcome" && e["status"] == "APPROVED" && e["quality"] == "UNKNOWN"
	}
	if !found {
		t.Fatalf("the template event misses its details: %v", al)
	}

	// The agent: conversations only, and only what the agent may open.
	o = h.overview(agent, "")
	for _, s := range []string{"campaigns", "activity", "automations", "alerts"} {
		if _, ok := o[s]; ok {
			t.Fatalf("agent got section %s", s)
		}
	}
	cv = section(t, o, "conversations")
	if got := opsIDs(cv["awaiting_human"], "conversation_id"); len(got) != 1 || got[0] != pooled {
		t.Fatalf("agent awaiting human: %v", got)
	}
	for _, m := range cv["recent_inbound"].([]any) {
		if m.(map[string]any)["conversation_id"] == mine {
			t.Fatal("agent sees a message of a conversation assigned to someone else")
		}
	}
	if len(cv["recent_inbound"].([]any)) != 3 || cv["ai_active"] != float64(1) {
		t.Fatalf("agent recent inbound: %v", cv["recent_inbound"])
	}
	// Asking for a section one may not read returns nothing for it.
	o = h.overview(agent, "?sections=campaigns,alerts")
	if _, ok := o["campaigns"]; ok || o["conversations"] != nil {
		t.Fatalf("agent asking for campaigns: %v", o)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/ops/overview?tz=Mars/Base", token: owner}), 422, "VALIDATION_ERROR")

	// Quick actions: the agent takes the pooled escalation over; it leaves
	// the queue and the change reaches the overview of the agent over the
	// unassigned channel (and the owner's over inbox:all).
	before := len(h.eventsOfType(realtime.UnassignedChannel, realtime.TypeConversationUpdated))
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + pooled + "/takeover", token: agent}), 200, "")
	if n := len(h.eventsOfType(realtime.UnassignedChannel, realtime.TypeConversationUpdated)); n <= before {
		t.Fatal("takeover did not announce the handoff to the unassigned pool")
	}
	cv = section(t, h.overview(owner, "?sections=conversations"), "conversations")
	if got := opsIDs(cv["awaiting_human"], "conversation_id"); len(got) != 1 || got[0] != mine {
		t.Fatalf("after takeover: %v", got)
	}

	// Pausing the running campaign announces it on campaign:all, and the
	// counts follow.
	before = len(h.eventsOfType(realtime.CampaignsChannel, realtime.TypeCampaignUpdated))
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + running + "/pause", token: owner}), 200, "")
	if n := len(h.eventsOfType(realtime.CampaignsChannel, realtime.TypeCampaignUpdated)); n <= before {
		t.Fatal("pause was not announced on campaign:all")
	}
	counts = section(t, h.overview(owner, "?sections=campaigns"), "campaigns")["counts"].(map[string]any)
	if counts["running"] != float64(0) || counts["paused"] != float64(2) {
		t.Fatalf("counts after pause: %v", counts)
	}

	// Meta alerts and number quality changes hint the alerts section.
	alertHints = opsHints(h, "alerts")
	h.sqlOne(`UPDATE phone_numbers SET quality_rating = 'RED' WHERE id = $1`, pn)
	h.sqlOne(`UPDATE phone_numbers SET quality_rating = 'RED' WHERE id = $1`, pn) // unchanged: no hint
	if got := opsHints(h, "alerts"); got != alertHints+1 {
		t.Fatalf("quality hints = %d, want %d", got, alertHints+1)
	}
}

// The pulse: the last 7 days against the 7 before, per permission.
func TestOpsPulse(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	agent, _ := h.invite(owner, "agent@example.com", "agent")

	// The workspace has AI switched on (the AI-only figure needs it).
	h.sqlOne(`INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
	          ON CONFLICT (tenant_id, key) DO UPDATE SET value = jsonb_set(settings.value, '{enabled}', 'true')`)
	pn := h.sqlOne(`WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, currency)
	                           VALUES ('Pulse', '5550101', '\x00', 'TRY') RETURNING id)
	                INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number)
	                SELECT id, '5550102', '+90 555 000 01 02' FROM a RETURNING id::text`)
	usage := h.sqlOne(`INSERT INTO ai_usage (provider_kind, model, purpose, status) VALUES ('openai', 'fake', 'reply', 'ok') RETURNING id::text`)
	conv := func(phone string) (contact, conversation string) {
		contact = h.sqlOne(`INSERT INTO contacts (phone_e164, name) VALUES ($1, $1) RETURNING id::text`, phone)
		conversation = h.sqlOne(`INSERT INTO conversations (contact_id, phone_number_id) VALUES ($1, $2) RETURNING id::text`, contact, pn)
		return contact, conversation
	}
	// msg adds a message ago before now; outbound ones carry who wrote them.
	msg := func(contact, direction, source, status, sentBy string, usageID any, ago string) {
		h.sqlOne(`INSERT INTO messages (phone_number_id, contact_id, direction, type, body, status, source, sent_by, ai_usage_id, created_at)
		          VALUES ($1, $2, $3, 'text', 'x', $4, $5, nullif($6, ''), $7::uuid, now() - $8::interval)`,
			pn, contact, direction, status, source, sentBy, usageID, ago)
	}
	// A: answered after 60 s, then a message nobody answered yet.
	a, convA := conv("+905550001001")
	msg(a, "inbound", "webhook", "received", "", nil, "3 hours")
	msg(a, "outbound", "panel", "sent", "user", nil, "3 hours -60 seconds")
	msg(a, "inbound", "webhook", "received", "", nil, "1 hour")
	// B: answered after 180 s.
	b, _ := conv("+905550001002")
	msg(b, "inbound", "webhook", "received", "", nil, "2 hours")
	msg(b, "outbound", "panel", "sent", "user", nil, "2 hours -180 seconds")
	// C: the AI answered after 120 s, no person and no handoff.
	c, _ := conv("+905550001003")
	msg(c, "inbound", "webhook", "received", "", nil, "4 hours")
	msg(c, "outbound", "api", "sent", "ai", usage, "4 hours -120 seconds")
	// F: the AI's reply failed; it never reached the customer, so F is not
	// answered by the AI and has no answered wait.
	f, _ := conv("+905550001006")
	msg(f, "inbound", "webhook", "received", "", nil, "6 hours")
	msg(f, "outbound", "api", "failed", "ai", usage, "6 hours -30 seconds")
	// The week before: one message, never answered.
	d, _ := conv("+905550001004")
	msg(d, "inbound", "webhook", "received", "", nil, "10 days")
	// Imported history never counts.
	msg(d, "inbound", "history", "received", "", nil, "2 days")
	// Two campaign messages this week, one of them read.
	e, _ := conv("+905550001005")
	msg(e, "outbound", "campaign", "read", "system", nil, "5 hours")
	msg(e, "outbound", "campaign", "delivered", "system", nil, "5 hours")
	// A was closed this week.
	h.sqlOne(`INSERT INTO conversation_activity (conversation_id, kind, actor_type) VALUES ($1, 'closed', 'user')`, convA)

	p := section(t, h.overview(owner, "?sections=pulse"), "pulse")
	metric := func(name string) [2]float64 {
		t.Helper()
		m, ok := p[name].(map[string]any)
		if !ok {
			t.Fatalf("pulse.%s missing: %v", name, p)
		}
		return [2]float64{m["value"].(float64), m["previous"].(float64)}
	}
	if p["window_days"] != float64(7) {
		t.Fatalf("window_days: %v", p)
	}
	for name, want := range map[string][2]float64{
		"inbound":                {5, 1},
		"first_response_seconds": {120, 0}, // median of 60, 120 and 180; nothing answered the week before
		"ai_only":                {1, 0},
		"closed":                 {1, 0},
		"campaign_sent":          {2, 0},
		"campaign_read_rate":     {5000, 0},
	} {
		if got := metric(name); got != want {
			t.Errorf("pulse.%s = %v, want %v", name, got, want)
		}
	}

	// Without AI there is no AI-only figure.
	h.sqlOne(`UPDATE settings SET value = jsonb_set(value, '{enabled}', 'false') WHERE key = 'ai'`)
	p = section(t, h.overview(owner, "?sections=pulse"), "pulse")
	if _, ok := p["ai_only"]; ok {
		t.Fatalf("ai_only without AI: %v", p)
	}
	if _, ok := p["closed"]; !ok {
		t.Fatalf("closed missing: %v", p)
	}

	// An agent sees only some conversations: no pulse at all.
	o := h.overview(agent, "")
	if _, ok := o["pulse"]; ok {
		t.Fatalf("agent got the pulse: %v", o["pulse"])
	}
}

// The home dashboard: a range of days against the one before, per card and
// permission.
func TestOpsDashboard(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	ownerID := h.do(call{method: "GET", path: "/api/v1/me", token: owner}).data()["user"].(map[string]any)["id"].(string)

	number := func(meta string) string {
		return h.sqlOne(`WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, currency)
		                           VALUES ('Dash', '9' || $1, '\x00', 'TRY') RETURNING id)
		                INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number)
		                SELECT id, $1, '+90 555 ' || $1 FROM a RETURNING id::text`, meta)
	}
	busy, quiet := number("5550201"), number("5550202")
	contact := h.sqlOne(`INSERT INTO contacts (phone_e164, name) VALUES ('+905550002001', 'Ayşe') RETURNING id::text`)
	campaign := h.sqlOne(`INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, template_params, audience)
	                      VALUES ('Sale', 'completed', $1, 'sale', 'tr', '{}', '{"all":true}') RETURNING id::text`, busy)
	msg := func(pn, direction, source, status, sentBy string, days int) {
		h.sqlOne(`INSERT INTO messages (phone_number_id, contact_id, direction, type, body, status, source, sent_by, created_by, campaign_id, created_at)
		          VALUES ($1, $2, $3, 'text', 'x', $4, $5, nullif($6, ''), CASE WHEN $6 = 'user' THEN $7::uuid END,
		                  CASE WHEN $5 = 'campaign' THEN $8::uuid END, now() - make_interval(days => $9))`,
			pn, contact, direction, status, source, sentBy, ownerID, campaign, days)
	}
	msg(busy, "inbound", "webhook", "received", "", 0)
	msg(busy, "inbound", "webhook", "received", "", 2)
	msg(busy, "outbound", "panel", "read", "user", 2)
	msg(busy, "outbound", "panel", "failed", "user", 2) // never sent
	msg(busy, "outbound", "campaign", "read", "system", 3)
	msg(busy, "outbound", "campaign", "delivered", "system", 3)
	msg(quiet, "inbound", "webhook", "received", "", 1)
	msg(busy, "inbound", "history", "received", "", 1) // imported
	msg(busy, "inbound", "webhook", "received", "", 9) // the period before
	msg(busy, "outbound", "panel", "sent", "user", 9)
	msg(busy, "inbound", "webhook", "received", "", 20) // neither

	today := time.Now().UTC()
	query := "/api/v1/ops/dashboard?from=" + today.AddDate(0, 0, -6).Format("2006-01-02") + "&to=" + today.Format("2006-01-02")
	get := func(token, extra string) map[string]any {
		t.Helper()
		r := h.do(call{method: "GET", path: query + extra, token: token})
		h.expect(r, 200, "")
		return r.data()
	}
	d := get(owner, "")
	figures := section(t, d, "figures")
	for name, want := range map[string][2]float64{
		"inbound": {3, 1}, "outbound": {3, 1}, "campaign_sent": {2, 0}, "campaign_read_rate": {5000, 0},
	} {
		m, ok := figures[name].(map[string]any)
		if !ok || m["value"] != want[0] || m["previous"] != want[1] {
			t.Errorf("figures.%s = %v, want %v", name, figures[name], want)
		}
	}
	if _, ok := figures["closed"]; ok {
		t.Errorf("closed without anything to measure: %v", figures)
	}
	days := d["days"].([]any)
	if len(days) != 7 {
		t.Fatalf("days: %v", days)
	}
	sum := map[string]float64{}
	for _, x := range days {
		for _, k := range []string{"inbound", "outbound", "previous_inbound", "previous_outbound"} {
			sum[k] += x.(map[string]any)[k].(float64)
		}
	}
	if sum["inbound"] != 3 || sum["outbound"] != 3 || sum["previous_inbound"] != 1 || sum["previous_outbound"] != 1 {
		t.Errorf("days do not add up to the figures: %v", sum)
	}
	if last := days[6].(map[string]any); last["date"] != today.Format("2006-01-02") || last["inbound"] != float64(1) {
		t.Errorf("last day: %v", last)
	}
	if ids := opsIDs(d["numbers"], "phone_number_id"); len(ids) != 2 || ids[0] != busy || ids[1] != quiet {
		t.Errorf("numbers: %v", d["numbers"])
	}
	if c := d["campaigns"].([]any); len(c) != 1 || c[0].(map[string]any)["sent"] != float64(2) || c[0].(map[string]any)["read"] != float64(1) {
		t.Errorf("campaigns: %v", c)
	}
	if p := d["people"].([]any); len(p) != 1 || p[0].(map[string]any)["messages"] != float64(1) {
		t.Errorf("people: %v", p)
	}

	// One card at a time.
	if one := get(owner, "&cards=numbers"); one["numbers"] == nil || one["figures"] != nil || one["days"] != nil {
		t.Errorf("cards=numbers: %v", one)
	}
	// An agent sees only some conversations: no figure of the workspace.
	a := get(agent, "")
	for _, k := range []string{"days", "numbers", "people"} {
		if a[k] != nil {
			t.Errorf("agent got %s: %v", k, a[k])
		}
	}
	if f, ok := a["figures"].(map[string]any); ok && f["inbound"] != nil {
		t.Errorf("agent got the conversation figures: %v", f)
	}
	h.expect(h.do(call{method: "GET", path: query + "&tz=Nowhere/Land", token: owner}), 422, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/ops/dashboard?from=2020-01-01&to=2026-01-01", token: owner}), 422, "")
}
