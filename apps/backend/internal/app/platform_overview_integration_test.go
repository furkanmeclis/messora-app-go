//go:build integration

package app

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The admin panel's first page and a company's insight: what waits, the
// figures against the days before, and never a message or a customer.

// storedMessages stores n messages of one contact made age ago (ids are UUIDv7, as
// the application makes them).
func (h *harness) storedMessages(phoneID, customer string, n int, direction, status string, age time.Duration) {
	h.t.Helper()
	if _, err := h.pool.Exec(h.ctx(), `WITH c AS (
			INSERT INTO contacts (phone_e164, name) VALUES ($2, 'Gizli Müşteri') ON CONFLICT (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL DO UPDATE SET name = excluded.name RETURNING id)
		INSERT INTO messages (id, phone_number_id, contact_id, direction, type, body, status, source, error_code, error_title, created_at)
		SELECT uuidv7(-$6::interval), $1, c.id, $4, 'text', 'gizli içerik', $5, CASE WHEN $4 = 'inbound' THEN 'webhook' ELSE 'api' END,
			CASE WHEN $5 = 'failed' THEN '131026' END, CASE WHEN $5 = 'failed' THEN 'Message undeliverable' END, now() - $6::interval
		FROM c, generate_series(1, $3)`, phoneID, customer, n, direction, status, age); err != nil {
		h.t.Fatal(err)
	}
}

func attentionOf(t *testing.T, r resp) map[string]map[string]any {
	t.Helper()
	out := map[string]map[string]any{}
	for _, v := range r.data()["attention"].([]any) {
		m := v.(map[string]any)
		out[m["kind"].(string)] = m
	}
	return out
}

func TestPlatformOverviewAndInsight(t *testing.T) {
	h := newHarness(t)
	h.platformSession()
	ctx := context.Background()

	r := h.adminDo(call{method: "GET", path: "/overview"})
	h.expect(r, 200, "")
	if n := len(attentionOf(t, r)); n != 0 {
		t.Fatalf("an empty platform waits for nothing: %s", r.raw)
	}
	if s := r.data()["series"].([]any); len(s) != 30 {
		t.Fatalf("series: %d days", len(s))
	}

	// The figures are of a customer: the platform's own workspace never counts.
	own := h.tenantID
	h = h.tenant("firma")
	token, phoneID := h.connect()
	const day = 24 * time.Hour
	h.storedMessages(phoneID, "+905550000001", 3, "inbound", "received", 0)
	h.storedMessages(phoneID, "+905550000001", 2, "outbound", "sent", 5*day)
	h.storedMessages(phoneID, "+905550000001", 1, "outbound", "failed", 2*day)
	h.storedMessages(phoneID, "+905550000001", 4, "outbound", "sent", 40*day)
	h.storedMessages(phoneID, "+905550000001", 9, "outbound", "sent", 120*day) // older than what is counted

	for range 2 { // counting again changes nothing
		if _, err := h.svc.platform.CountActivity(ctx, h.sys); err != nil {
			t.Fatal(err)
		}
	}
	// A new message of a counted day is picked up by the next run.
	h.storedMessages(phoneID, "+905550000001", 1, "inbound", "received", 0)
	if _, err := h.svc.platform.CountActivity(ctx, h.sys); err != nil {
		t.Fatal(err)
	}

	if _, err := h.owner.Exec(ctx, `INSERT INTO tenant_activity_daily (tenant_id, day, inbound, outbound, failed) VALUES ($1, current_date - 1, 500, 500, 9)`, own); err != nil {
		t.Fatal(err)
	}

	metric := func(r resp, name string) (now, before float64) {
		m := r.data()["metrics"].(map[string]any)[name].(map[string]any)
		return m["value"].(float64), m["previous"].(float64)
	}
	// What waits: a trial about to end, a ticket past its deadline and a
	// payment that failed.
	if _, err := h.owner.Exec(ctx, `UPDATE tenants SET subscription_status = 'trial', trial_ends_at = now() + interval '2 days' WHERE id = $1`, h.tenantID); err != nil {
		t.Fatal(err)
	}
	ticket := h.do(call{method: "POST", path: "/api/v1/support/tickets", token: token, body: map[string]any{
		"category": "bug", "priority": "normal", "subject": "Kurulum", "description": "Yardım"}})
	h.expect(ticket, 201, "")
	if _, err := h.owner.Exec(ctx, `UPDATE support_tickets SET first_response_due_at = now() - interval '1 hour' WHERE id = $1`, ticket.data()["id"]); err != nil {
		t.Fatal(err)
	}
	// Another admin's ticket, in time: never the signed-in admin's.
	colleague, _, err := h.svc.identity.CreatePlatformAdmin(ctx, "colleague@messora.test", "Colleague", ownerPassword)
	if err != nil {
		t.Fatal(err)
	}
	theirs := h.do(call{method: "POST", path: "/api/v1/support/tickets", token: token, body: map[string]any{
		"category": "bug", "priority": "normal", "subject": "Fatura", "description": "Soru"}})
	h.expect(theirs, 201, "")
	if _, err := h.owner.Exec(ctx, `UPDATE support_tickets SET assignee_id = $2 WHERE id = $1`, theirs.data()["id"], colleague); err != nil {
		t.Fatal(err)
	}
	// An open mobile app issue and a resolved one.
	if _, err := h.owner.Exec(ctx, `INSERT INTO mobile_error_issues (fingerprint, kind, name, status, last_seen) VALUES
		(md5('a'), 'js_error', 'TypeError', 'open', now() - interval '2 hours'),
		(md5('b'), 'js_fatal', 'Crash', 'resolved', now())`); err != nil {
		t.Fatal(err)
	}
	// An overdue proforma whose card was refused; the payments are made up.
	if _, err := h.owner.Exec(ctx, `WITH p AS (
			INSERT INTO proformas (currency, tenant_id, number, reference, kind, status, renewal, lines, net_kurus, vat_rate_bp, vat_kurus, total_kurus,
				paid_kurus, plan_key, billing_cycle, buyer, seller, due_at)
			VALUES ('USD', $1, 'PF-2026-000001', 'MSR000000001', 'subscription', 'open', false, '[{}]', 100000, 2000, 20000, 120000, 0, 'growth', 'monthly', '{}', '{}',
				now() - interval '1 day') RETURNING id),
		c AS (INSERT INTO card_payments (currency, tenant_id, proforma_id, merchant_oid, kind, status, amount_kurus, attempt, failed_reason_code, failed_reason, failed_at)
			SELECT 'USD', $1, id, 'OID0000011', 'recurring', 'failed', 120000, 1, '10', 'Limit', now() FROM p),
		-- A lira document of before the dollar prices, overdue too.
		old AS (INSERT INTO proformas (currency, tenant_id, number, reference, kind, status, renewal, lines, net_kurus, vat_rate_bp, vat_kurus, total_kurus,
				paid_kurus, plan_key, billing_cycle, buyer, seller, due_at)
			VALUES ('TRY', $1, 'PF-2026-000002', 'MSR000000002', 'ai_credits', 'partially_paid', false, '[{}]', 59000, 2000, 11800, 70800, 70000, NULL, NULL, '{}', '{}',
				now() - interval '1 day') RETURNING id),
		lira AS (INSERT INTO billing_payments (currency, tenant_id, proforma_id, source, amount_kurus, received_on)
			SELECT 'TRY', $1, id, 'transfer', 70000, current_date - 2 FROM old)
		INSERT INTO billing_payments (currency, tenant_id, proforma_id, source, amount_kurus, received_on)
		SELECT 'USD', $1, id, v.source, v.cents, current_date - v.ago FROM p, (VALUES ('card', 154800, 3), ('transfer', 100000, 45)) v(source, cents, ago)`,
		h.tenantID); err != nil {
		t.Fatal(err)
	}

	r = h.adminDo(call{method: "GET", path: "/overview"})
	h.expect(r, 200, "")
	if now, before := metric(r, "messages"); now != 7 || before != 4 {
		t.Fatalf("messages: %v, before %v", now, before)
	}
	if now, before := metric(r, "failed_messages"); now != 1 || before != 0 {
		t.Fatalf("failed: %v, before %v", now, before)
	}
	if now, before := metric(r, "companies_with_messages"); now != 1 || before != 1 {
		t.Fatalf("companies: %v, before %v", now, before)
	}
	m := r.data()["metrics"].(map[string]any)
	if m["revenue"] != "1548.00" || m["previous_revenue"] != "1000.00" {
		t.Fatalf("revenue: %v, before %v", m["revenue"], m["previous_revenue"])
	}
	// Lira is never added to dollars.
	if m["revenue_try"] != "700.00" || m["previous_revenue_try"] != "0.00" {
		t.Fatalf("lira revenue: %v, before %v", m["revenue_try"], m["previous_revenue_try"])
	}
	a := attentionOf(t, r)
	if a["failed_cards"]["amount"] != "1200.00" || a["failed_cards"]["amount_try"] != nil || a["overdue_proformas"]["count"] != 2.0 ||
		a["overdue_proformas"]["amount"] != "1200.00" || a["overdue_proformas"]["amount_try"] != "8.00" {
		t.Fatalf("payments that wait: %s", r.raw)
	}
	if a["trials_ending"]["count"] != 1.0 || a["trials_ending"]["at"] == nil || a["open_tickets"]["count"] != 2.0 || a["overdue_tickets"]["level"] != "critical" {
		t.Fatalf("attention: %s", r.raw)
	}
	if _, ok := a["my_tickets"]; ok {
		t.Fatalf("my_tickets with no ticket of the admin: %s", r.raw)
	}
	if a["mobile_errors"]["count"] != 1.0 || a["mobile_errors"]["level"] != "warning" || a["mobile_errors"]["at"] == nil {
		t.Fatalf("mobile errors: %s", r.raw)
	}
	// The overdue ticket assigned to the signed-in admin: critical, before
	// every other row; the colleague's is still not counted.
	if _, err := h.owner.Exec(ctx, `UPDATE support_tickets SET assignee_id = (SELECT id FROM users WHERE email = 'platform-admin@messora.test') WHERE id = $1`,
		ticket.data()["id"]); err != nil {
		t.Fatal(err)
	}
	r = h.adminDo(call{method: "GET", path: "/overview"})
	h.expect(r, 200, "")
	first := r.data()["attention"].([]any)[0].(map[string]any)
	if first["kind"] != "my_tickets" || first["level"] != "critical" || first["count"] != 1.0 {
		t.Fatalf("my tickets: %s", r.raw)
	}
	var kinds []string
	for _, e := range r.data()["recent"].([]any) {
		ev := e.(map[string]any)
		kinds = append(kinds, ev["kind"].(string))
		if want := map[any]string{"1548.00": "USD", "1000.00": "USD", "1200.00": "USD", "700.00": "TRY"}[ev["amount"]]; ev["amount"] != nil && ev["currency"] != want {
			t.Fatalf("event: %v", ev)
		}
	}
	if s := strings.Join(kinds, " "); !strings.Contains(s, "ticket") || !strings.Contains(s, "payment") || !strings.Contains(s, "company_created") {
		t.Fatalf("recent: %s", s)
	}

	// The parts the page reads one by one, for a chosen range.
	r = h.adminDo(call{method: "GET", path: "/overview/attention"})
	h.expect(r, 200, "")
	if k := r.list()[0].(map[string]any)["kind"]; k != "my_tickets" {
		t.Fatalf("attention: %s", r.raw)
	}
	r = h.adminDo(call{method: "GET", path: "/overview/recent"})
	h.expect(r, 200, "")
	if len(r.list()) != len(kinds) {
		t.Fatalf("recent: %s", r.raw)
	}
	date := func(ago int) string { return time.Now().AddDate(0, 0, -ago).Format(time.DateOnly) }
	r = h.adminDo(call{method: "GET", path: "/overview/activity?from=" + date(50) + "&to=" + date(20)})
	h.expect(r, 200, "")
	if d := r.data(); len(d["series"].([]any)) != 31 || len(d["previous_series"].([]any)) != 31 || d["previous_from"] != date(81) || d["previous_to"] != date(51) {
		t.Fatalf("range: %s", r.raw)
	}
	if now, before := metric(r, "messages"); now != 4 || before != 0 {
		t.Fatalf("messages of the range: %v, before %v", now, before)
	}
	if v := r.data()["metrics"].(map[string]any)["revenue"]; v != "1000.00" {
		t.Fatalf("revenue of the range: %v", v)
	}
	r = h.adminDo(call{method: "GET", path: "/overview/top-companies"})
	h.expect(r, 200, "")
	if l := r.list(); len(l) != 1 || l[0].(map[string]any)["tenant"].(map[string]any)["slug"] != "firma" || l[0].(map[string]any)["messages"].(map[string]any)["value"] != 7.0 {
		t.Fatalf("top companies: %s", r.raw)
	}

	// Revenue: a card payment in test mode and the platform's own payments
	// do not count; a refund is told apart; the currencies never add up.
	if _, err := h.owner.Exec(ctx, `WITH c AS (SELECT id, tenant_id, proforma_id FROM card_payments WHERE merchant_oid = 'OID0000011'),
		refund AS (INSERT INTO card_refunds (tenant_id, card_payment_id, amount_kurus, reason, status, reference_no)
			SELECT tenant_id, id, 4800, 'goodwill', v.status, v.ref FROM c, (VALUES ('succeeded', 'R1'), ('failed', 'R2')) v(status, ref)),
		test AS (INSERT INTO card_payments (currency, tenant_id, proforma_id, merchant_oid, kind, status, amount_kurus, attempt, test_mode)
			SELECT 'USD', tenant_id, proforma_id, 'OID0000012', 'recurring', 'failed', 99900, 2, true FROM c RETURNING id, tenant_id, proforma_id)
		INSERT INTO billing_payments (currency, tenant_id, proforma_id, source, amount_kurus, received_on, card_payment_id)
		SELECT 'USD', tenant_id, proforma_id, 'card', 99900, current_date - 1, id FROM test`); err != nil {
		t.Fatal(err)
	}
	r = h.adminDo(call{method: "GET", path: "/billing/revenue"})
	h.expect(r, 200, "")
	cur := r.data()["currencies"].([]any)
	if len(cur) != 2 {
		t.Fatalf("currencies: %s", r.raw)
	}
	usd, lira := cur[0].(map[string]any), cur[1].(map[string]any)
	if usd["currency"] != "USD" || usd["collected"] != "1548.00" || usd["previous_collected"] != "1000.00" || usd["refunded"] != "48.00" ||
		len(usd["sources"].([]any)) != 2 || usd["sources"].([]any)[0].(map[string]any)["key"] != "card" || usd["companies"].(map[string]any)["value"] != 1.0 {
		t.Fatalf("dollars: %s", r.raw)
	}
	if lira["currency"] != "TRY" || lira["collected"] != "700.00" || lira["kinds"].([]any)[0].(map[string]any)["key"] != "ai_credits" ||
		len(lira["top_companies"].([]any)) != 1 {
		t.Fatalf("lira: %s", r.raw)
	}
	for _, q := range []string{"?from=" + date(1) + "&to=" + date(5), "?from=2020-01-01"} {
		h.expect(h.adminDo(call{method: "GET", path: "/billing/revenue" + q}), 422, "VALIDATION_ERROR")
		h.expect(h.adminDo(call{method: "GET", path: "/overview/activity" + q}), 422, "VALIDATION_ERROR")
	}

	// The company's page.
	r = h.adminDo(call{method: "GET", path: "/tenants/" + h.tenantID.String() + "/insight"})
	h.expect(r, 200, "")
	d := r.data()
	if v := d["messages"].(map[string]any); v["value"] != 7.0 || v["previous"] != 4.0 {
		t.Fatalf("messages: %v", v)
	}
	acc := d["accounts"].([]any)
	if len(acc) != 1 || len(acc[0].(map[string]any)["numbers"].([]any)) != 1 || len(d["people"].([]any)) != 1 {
		t.Fatalf("accounts or people: %s", r.raw)
	}
	// Nobody knows the number's limit: the page gets what applies.
	number := acc[0].(map[string]any)["numbers"].([]any)[0].(map[string]any)
	h.wantLimit("company page", number["campaign_limit"].(map[string]any), "", 250, true)
	if f := d["failures"].([]any); len(f) != 1 || f[0].(map[string]any)["code"] != "131026" {
		t.Fatalf("failures: %v", f)
	}
	for _, secret := range []string{"gizli", "Gizli", "905550000001", testToken, testAppSecret} {
		if strings.Contains(string(r.raw), secret) {
			t.Fatalf("the insight names %q", secret)
		}
	}

	// Another company sees none of it, nor does it see another's.
	other := h.tenant("baska")
	r = h.adminDo(call{method: "GET", path: "/tenants/" + other.tenantID.String() + "/insight"})
	h.expect(r, 200, "")
	if d := r.data(); len(d["accounts"].([]any)) != 0 || len(d["people"].([]any)) != 0 || d["messages"].(map[string]any)["value"] != 0.0 || d["last_message_on"] != nil {
		t.Fatalf("another company's data: %s", r.raw)
	}
	h.expect(h.adminDo(call{method: "GET", path: "/tenants/" + uuid.NewString() + "/insight"}), 404, "")
	// A company's session is not the platform's.
	if r := h.do(call{method: "GET", path: "/api/v1/platform/tenants/" + h.tenantID.String() + "/insight", token: token}); r.status < 400 || r.status >= 500 {
		t.Fatalf("a company read the insight: %d", r.status)
	}
	// The company itself cannot change its counts.
	if _, err := h.pool.Exec(tenant.WithID(ctx, h.tenantID), `UPDATE tenant_activity_daily SET inbound = 0`); err == nil {
		t.Fatal("the application role wrote the counts")
	}
}
