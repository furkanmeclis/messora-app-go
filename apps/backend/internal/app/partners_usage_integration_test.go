//go:build integration

package app

import (
	"encoding/csv"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/partners"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Phase 20 P3 (docs/PARTNERS.md "Usage", "Scopes", "Settlement"): the usage
// report against the sends and the ledger, its CSV, the partner.send
// scope, the seven-day release of unsettled sends, reply.received on
// notification numbers only and the platform panel's provider report.

// rawGet calls GET path without decoding the body (CSV).
func (h *harness) rawGet(path, token string, headers map[string]string) (int, http.Header, []byte) {
	h.t.Helper()
	req, _ := http.NewRequest(http.MethodGet, h.srv.URL+path, nil)
	req.Host = h.host
	req.Header.Set(httpx.BFFHeader, bffSecret)
	req.Header.Set(tenant.HostHeader, h.host)
	req.Header.Set("Authorization", "Bearer "+token)
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	return res.StatusCode, res.Header, raw
}

// usageCustomer finds a customer's row in a usage report.
func usageCustomer(t *testing.T, data map[string]any, ext string) map[string]any {
	t.Helper()
	for _, c := range data["customers"].([]any) {
		c := c.(map[string]any)
		if c["customer"].(map[string]any)["external_id"] == ext {
			return c
		}
	}
	t.Fatalf("no usage row for %s", ext)
	return nil
}

func unum(m map[string]any, path ...string) float64 {
	var v any = m
	for _, p := range path {
		v = v.(map[string]any)[p]
	}
	return v.(float64)
}

// The usage report's numbers are the sends' and the ledger's: messages by
// status, credits by kind, balances, Meta's cost per currency; the
// customer filter, the periods, the CSV and the list of sends agree.
func TestPartnerUsage(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	now := time.Now()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}}), 200, "")
	a := h.partnerCustomer("acc-a", partnerGrant{20, now.Add(90 * 24 * time.Hour)})
	b := h.partnerCustomer("acc-b", partnerGrant{10, now.Add(10 * 24 * time.Hour)})
	h.partnerCustomer("acc-c")

	send := func(ext, idem, to string) string {
		r := h.partnerSend(key, idem, invoice(map[string]any{"external_id": ext}, to))
		h.expect(r, 202, "")
		return r.data()["id"].(string)
	}
	// acc-a: one delivered, one Meta refused (released); acc-b: one read.
	s1 := send("acc-a", "usage-send-01", "+"+testCustomer)
	if err := h.deliver(s1); err != nil {
		t.Fatal(err)
	}
	h.metaStatus(h.wamidOf(s1), "sent", 0)
	h.metaStatus(h.wamidOf(s1), "delivered", 0)
	h.meta.Script(whatsapptest.Behavior{ErrorCode: 132000})
	s2 := send("acc-a", "usage-send-02", "+905550000201")
	_ = h.deliver(s2)
	h.meta.Script(whatsapptest.Behavior{})
	s3 := send("acc-b", "usage-send-03", "+905550000202")
	if err := h.deliver(s3); err != nil {
		t.Fatal(err)
	}
	h.metaStatus(h.wamidOf(s3), "read", 0)
	// Meta's cost as the rate card priced it.
	for id, cost := range map[string]string{s1: "0.012300", s3: "0.020000"} {
		if _, err := h.pool.Exec(h.ctx(), `UPDATE messages SET cost_amount = $2::numeric, cost_currency = 'USD', cost_source = 'rate_card' WHERE id = $1`,
			id, cost); err != nil {
			t.Fatal(err)
		}
	}

	r := h.do(call{method: "GET", path: "/api/v1/partner/usage", token: key})
	h.expect(r, 200, "")
	d := r.data()
	if d["customers_total"] != float64(3) || d["customers_active"] != float64(2) || d["group_by"] != "day" || len(d["periods"].([]any)) != 30 {
		t.Fatalf("usage: %s", r.raw)
	}
	tot := d["totals"].(map[string]any)
	if unum(tot, "messages", "total") != 3 || unum(tot, "messages", "delivered") != 1 || unum(tot, "messages", "read") != 1 ||
		unum(tot, "messages", "failed") != 1 || unum(tot, "messages", "queued") != 0 {
		t.Fatalf("messages: %v", tot["messages"])
	}
	// The ledger: every entry of the range, by kind.
	for kind, field := range map[string]string{"grant": "granted", "reserve": "reserved", "consume": "consumed", "release": "released"} {
		want := h.count(`SELECT coalesce(sum(amount), 0)::int FROM partner_credit_entries WHERE kind = $1`, kind)
		if got := unum(tot, "credits", field); got != float64(want) {
			t.Fatalf("credits.%s = %v, the ledger has %d", field, got, want)
		}
	}
	if unum(tot, "credits", "reserved") != 6 || unum(tot, "credits", "consumed") != 4 || unum(tot, "credits", "released") != 2 ||
		unum(tot, "credits", "granted") != 30 {
		t.Fatalf("credits: %v", tot["credits"])
	}
	if n := h.count(`SELECT count(*) FROM partner_messages`); float64(n) != unum(tot, "messages", "total") {
		t.Fatalf("sends %d, report %v", n, unum(tot, "messages", "total"))
	}
	mc := tot["meta_cost"].(map[string]any)
	amounts := mc["amounts"].([]any)
	if mc["estimated"] != true || mc["priced"] != float64(2) || len(amounts) != 1 || amounts[0].(map[string]any)["currency"] != "USD" ||
		amounts[0].(map[string]any)["amount"] != "0.032300" {
		t.Fatalf("meta cost: %v", mc)
	}
	// The periods add up to the totals.
	var periodSends float64
	for _, p := range d["periods"].([]any) {
		periodSends += unum(p.(map[string]any), "messages", "total")
	}
	if periodSends != 3 {
		t.Fatalf("periods add up to %v sends", periodSends)
	}
	// Per customer, with the balance now.
	ra, rb, rc := usageCustomer(t, d, "acc-a"), usageCustomer(t, d, "acc-b"), usageCustomer(t, d, "acc-c")
	if unum(ra, "messages", "total") != 2 || unum(ra, "credits", "consumed") != 2 || unum(ra, "credits", "released") != 2 ||
		unum(ra, "balance", "available") != 18 || unum(ra, "balance", "expiring_soon") != 0 || ra["last_sent_at"] == nil {
		t.Fatalf("acc-a: %v", ra)
	}
	if b := h.balance(a); float64(b.Available) != unum(ra, "balance", "available") {
		t.Fatalf("acc-a balance %d", b.Available)
	}
	if unum(rb, "messages", "read") != 1 || unum(rb, "balance", "available") != 8 || unum(rb, "balance", "expiring_soon") != 8 ||
		rb["meta_cost"].(map[string]any)["amounts"].([]any)[0].(map[string]any)["amount"] != "0.020000" {
		t.Fatalf("acc-b: %v", rb)
	}
	if unum(rc, "messages", "total") != 0 || rc["last_sent_at"] != nil || len(rc["meta_cost"].(map[string]any)["amounts"].([]any)) != 0 {
		t.Fatalf("acc-c: %v", rc)
	}

	// One customer: by external_id or id; the totals are that customer's.
	r = h.do(call{method: "GET", path: "/api/v1/partner/usage?external_id=acc-b&group_by=month", token: key})
	h.expect(r, 200, "")
	if d := r.data(); len(d["customers"].([]any)) != 1 || unum(d["totals"].(map[string]any), "messages", "total") != 1 || d["customers_total"] != float64(1) {
		t.Fatalf("acc-b only: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/usage?customer_id=" + b.String() + "&group_by=week", token: key})
	h.expect(r, 200, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/usage?external_id=nobody", token: key}), 404, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/usage?from=2026-12-02&to=2026-12-01", token: key}), 422, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/usage?from=2024-01-01&to=2026-01-01", token: key}), 422, "")
	// Paging: newest customer first.
	r = h.do(call{method: "GET", path: "/api/v1/partner/usage?limit=2", token: key})
	h.expect(r, 200, "")
	next, _ := r.body["meta"].(map[string]any)["next_cursor"].(string)
	if len(r.data()["customers"].([]any)) != 2 || next == "" || unum(r.data()["totals"].(map[string]any), "messages", "total") != 3 {
		t.Fatalf("page 1: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/usage?limit=2&cursor=" + next, token: key})
	if len(r.data()["customers"].([]any)) != 1 || r.data()["customers"].([]any)[0].(map[string]any)["customer"].(map[string]any)["external_id"] != "acc-a" {
		t.Fatalf("page 2: %s", r.raw)
	}

	// CSV: format=csv or Accept: text/csv; one row per customer and the totals.
	for _, c := range []struct {
		path    string
		headers map[string]string
	}{{"/api/v1/partner/usage?format=csv", nil}, {"/api/v1/partner/usage", map[string]string{"Accept": "text/csv"}}} {
		status, hdr, raw := h.rawGet(c.path, key, c.headers)
		if status != 200 || !strings.HasPrefix(hdr.Get("Content-Type"), "text/csv") || !strings.Contains(hdr.Get("Content-Disposition"), "partner-usage-") {
			t.Fatalf("csv %s: %d %v %s", c.path, status, hdr, raw)
		}
		rows, err := csv.NewReader(strings.NewReader(string(raw))).ReadAll()
		if err != nil {
			t.Fatal(err)
		}
		if len(rows) != 5 || rows[0][0] != "customer_id" || rows[4][0] != "total" || rows[4][7] != "3" || rows[4][25] != "0.032300" || rows[4][26] != "USD" {
			t.Fatalf("csv rows: %v", rows)
		}
		var sum int
		for _, row := range rows[1:4] {
			if row[1] == "acc-a" && (row[7] != "2" || row[15] != "2" || row[20] != "18") {
				t.Fatalf("acc-a row: %v", row)
			}
			if row[7] == "1" {
				sum++
			}
		}
		if sum != 1 {
			t.Fatalf("csv customers: %v", rows)
		}
	}
	if status, _, _ := h.rawGet("/api/v1/partner/usage?format=json", key, map[string]string{"Accept": "text/csv"}); status != 200 {
		t.Fatalf("format=json wins: %d", status)
	}

	// The list of sends: per customer and by status.
	r = h.do(call{method: "GET", path: "/api/v1/partner/messages?external_id=acc-a", token: key})
	h.expect(r, 200, "")
	if l := r.list(); len(l) != 2 || l[0].(map[string]any)["id"] != s2 || l[1].(map[string]any)["id"] != s1 {
		t.Fatalf("acc-a sends: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/messages?status=failed", token: key})
	if l := r.list(); len(l) != 1 || l[0].(map[string]any)["id"] != s2 || l[0].(map[string]any)["credits"].(map[string]any)["state"] != "released" {
		t.Fatalf("failed sends: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/messages?limit=1", token: key})
	if next, _ := r.body["meta"].(map[string]any)["next_cursor"].(string); len(r.list()) != 1 || next == "" || r.list()[0].(map[string]any)["id"] != s3 {
		t.Fatalf("paged sends: %s", r.raw)
	}
}

// partner.send allows sending, a send's status and the templates, nothing
// else; partner.manage allows everything.
func TestPartnerSendScope(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.partnerSetup()
	h.partnerCustomer("acc-s", partnerGrant{10, time.Now().Add(time.Hour)})
	sendKey := h.apiKey(owner, partners.PermissionSend)
	manageKey := h.apiKey(owner, partners.PermissionManage)

	r := h.partnerSend(sendKey, "scope-send-01", invoice(map[string]any{"external_id": "acc-s"}, "+"+testCustomer))
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/messages/" + id, token: sendKey}), 200, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/partner/templates", token: sendKey}), 200, "")
	for _, c := range []call{
		{method: "GET", path: "/api/v1/partner/messages"},
		{method: "GET", path: "/api/v1/partner/customers"},
		{method: "POST", path: "/api/v1/partner/customers", body: map[string]any{"external_id": "x", "name": "x"}},
		{method: "GET", path: "/api/v1/partner/usage"},
		{method: "GET", path: "/api/v1/partner/opt-outs"},
		{method: "GET", path: "/api/v1/partner/settings"},
		{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", body: map[string]any{"credits": 3}},
	} {
		c.token = sendKey
		h.expect(h.do(c), 403, "FORBIDDEN")
	}
	// partner.manage alone reads too.
	for _, path := range []string{"/api/v1/partner/customers", "/api/v1/partner/usage", "/api/v1/partner/messages", "/api/v1/partner/messages/" + id,
		"/api/v1/partner/templates"} {
		h.expect(h.do(call{method: "GET", path: path, token: manageKey}), 200, "")
	}
	h.expect(h.partnerSend(manageKey, "scope-send-02", invoice(map[string]any{"external_id": "acc-s"}, "+"+testCustomer)), 202, "")
	// Owners and admins have it; the key shows it.
	r = h.do(call{method: "GET", path: "/api/v1/api-keys/whoami", token: sendKey})
	h.expect(r, 200, "")
	if !strings.Contains(string(r.raw), partners.PermissionSend) {
		t.Fatalf("whoami: %s", r.raw)
	}
}

// A send whose outcome stays unknown for seven days gets its credits
// released (message.unknown) once; a later report from Meta charges
// nothing.
func TestPartnerUnsettledRelease(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	h.partnerHooks(key, newHookReceiver(t))
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/templates/invoice_ready/cost", token: key, body: map[string]any{"credits": 2}}), 200, "")
	now := time.Now()
	c := h.partnerCustomer("acc-u", partnerGrant{10, now.Add(30 * 24 * time.Hour)})
	ps := h.svc.partners
	defer ps.SetClock(time.Now)

	// One send Meta never reports on, one it reports sent.
	r := h.partnerSend(key, "unsettled-01", invoice(map[string]any{"external_id": "acc-u"}, "+"+testCustomer))
	h.expect(r, 202, "")
	lost := r.data()["id"].(string)
	if err := h.deliver(lost); err != nil {
		t.Fatal(err)
	}
	r = h.partnerSend(key, "unsettled-02", invoice(map[string]any{"external_id": "acc-u"}, "+905550000301"))
	h.expect(r, 202, "")
	ok := r.data()["id"].(string)
	if err := h.deliver(ok); err != nil {
		t.Fatal(err)
	}
	h.metaStatus(h.wamidOf(ok), "sent", 0)
	if b := h.balance(c); b.Available != 6 || b.Reserved != 2 {
		t.Fatalf("before: %+v", b)
	}

	// Six days: nothing yet.
	ps.SetClock(func() time.Time { return now.Add(6 * 24 * time.Hour) })
	if res, err := ps.ReleaseUnsettled(h.ctx()); err != nil || res.Sends != 0 {
		t.Fatalf("6 days: %+v %v", res, err)
	}
	// Seven days: released, once.
	ps.SetClock(func() time.Time { return now.Add(partners.UnsettledAfter + time.Minute) })
	res, err := ps.ReleaseUnsettled(h.ctx())
	if err != nil || res.Sends != 1 || res.Credits != 2 {
		t.Fatalf("7 days: %+v %v", res, err)
	}
	if res, err := ps.ReleaseUnsettled(h.ctx()); err != nil || res.Sends != 0 {
		t.Fatalf("again: %+v %v", res, err)
	}
	if b := h.balance(c); b.Available != 8 || b.Reserved != 0 || h.entryCount(c, "release") != 1 || h.entryCount(c, "consume") != 1 {
		t.Fatalf("after: %+v", b)
	}
	h.ledgerConsistent(c)
	evs := h.partnerEvents("message.unknown")
	if len(evs) != 1 || evs[0]["id"] != lost || evs[0]["credits"].(map[string]any)["state"] != "released" ||
		evs[0]["customer"].(map[string]any)["external_id"] != "acc-u" {
		t.Fatalf("message.unknown: %v", evs)
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/messages/" + lost, token: key})
	if r.data()["credits"].(map[string]any)["state"] != "released" {
		t.Fatalf("send: %s", r.raw)
	}
	// Meta reports it after all: still nothing charged, the provider hears
	// of the delivery.
	h.metaStatus(h.wamidOf(lost), "delivered", 0)
	if b := h.balance(c); b.Available != 8 || b.Reserved != 0 || h.entryCount(c, "consume") != 1 {
		t.Fatalf("late report charged: %+v", b)
	}
	if d := h.partnerEvents("message.delivered"); len(d) != 1 || d[0]["credits"].(map[string]any)["state"] != "released" {
		t.Fatalf("late delivery: %v", d)
	}
	// The usage report counts the release.
	ps.SetClock(time.Now)
	r = h.do(call{method: "GET", path: "/api/v1/partner/usage?external_id=acc-u", token: key})
	if tot := r.data()["totals"].(map[string]any); unum(tot, "credits", "released") != 2 || unum(tot, "credits", "consumed") != 2 {
		t.Fatalf("usage: %v", tot["credits"])
	}
}

// reply.received is for numbers in notification mode only; other numbers
// keep the workspace's message.received.
func TestPartnerReplyOnlyNotificationNumbers(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	h.allowLocalReceivers()
	rc := newHookReceiver(t)
	h.expect(h.do(call{method: "POST", path: "/api/v1/partner/webhook-endpoints", token: key, body: map[string]any{
		"url": rc.srv.URL + "/hooks", "event_types": []string{"reply.received"}, "standard_event_types": []string{"message.received"}}}), 201, "")
	now := time.Now()
	h.partnerCustomer("acc-r", partnerGrant{10, now.Add(time.Hour)})
	r := h.partnerSend(key, "reply-mode-01", invoice(map[string]any{"external_id": "acc-r"}, "+"+testCustomer))
	h.expect(r, 202, "")
	if err := h.deliver(r.data()["id"].(string)); err != nil {
		t.Fatal(err)
	}

	// A normal number: the inbox's message.received, no reply.received.
	h.inbound(testCustomer, "wamid.mode1", "Merhaba", now)
	if n := len(h.partnerEvents("reply.received")); n != 0 {
		t.Fatalf("reply.received on a normal number: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM outgoing_webhook_events WHERE type = 'message.received'`); n != 1 {
		t.Fatalf("message.received: %d", n)
	}
	// Notification mode: reply.received with the customer.
	numbers := h.do(call{method: "GET", path: "/api/v1/partner/numbers", token: key}).list()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/partner/numbers/" + numbers[0].(map[string]any)["id"].(string) + "/notification-mode", token: key,
		body: map[string]any{"enabled": true}}), 200, "")
	h.inbound(testCustomer, "wamid.mode2", "Teşekkürler", now.Add(time.Second))
	evs := h.partnerEvents("reply.received")
	if len(evs) != 1 || evs[0]["customer"].(map[string]any)["external_id"] != "acc-r" || evs[0]["text"] != "Teşekkürler" {
		t.Fatalf("reply.received: %v", evs)
	}
}

// Two providers see only their own usage; the platform panel's report
// lists both with their own numbers, names the top customers and refuses
// a workspace that is not a provider.
func TestPartnerUsageIsolationAndPlatformReport(t *testing.T) {
	h := newHarness(t)
	_, key := h.partnerSetup()
	hb := h.tenant("beta")
	betaOwner := hb.ownerSession("beta@example.com", "Beta Owner")
	h.planFor(map[uuid.UUID]entitlements.Plan{h.tenantID: partnerPlan(), hb.tenantID: partnerPlan()})
	betaKey := hb.apiKey(betaOwner, partners.PermissionRead, partners.PermissionManage)
	now := time.Now()
	h.partnerCustomer("acc-alpha", partnerGrant{10, now.Add(time.Hour)})
	r := h.partnerSend(key, "iso-send-001", invoice(map[string]any{"external_id": "acc-alpha"}, "+"+testCustomer))
	h.expect(r, 202, "")
	h.expect(hb.do(call{method: "POST", path: "/api/v1/partner/customers", token: betaKey, body: map[string]any{"external_id": "acc-beta", "name": "Beta's"}}),
		201, "")

	r = hb.do(call{method: "GET", path: "/api/v1/partner/usage", token: betaKey})
	h.expect(r, 200, "")
	if d := r.data(); d["customers_total"] != float64(1) || unum(d["totals"].(map[string]any), "messages", "total") != 0 ||
		d["customers"].([]any)[0].(map[string]any)["customer"].(map[string]any)["external_id"] != "acc-beta" {
		t.Fatalf("beta usage: %s", r.raw)
	}
	h.expect(hb.do(call{method: "GET", path: "/api/v1/partner/usage?external_id=acc-alpha", token: betaKey}), 404, "")
	if l := hb.do(call{method: "GET", path: "/api/v1/partner/messages", token: betaKey}).list(); len(l) != 0 {
		t.Fatalf("beta sees %d sends", len(l))
	}
	r = h.do(call{method: "GET", path: "/api/v1/partner/usage", token: key})
	if d := r.data(); d["customers_total"] != float64(1) || unum(d["totals"].(map[string]any), "messages", "total") != 1 {
		t.Fatalf("alpha usage: %s", r.raw)
	}

	// The platform panel.
	r = h.adminDo(call{method: "GET", path: "/partners/report?group_by=week"})
	h.expect(r, 200, "")
	byID := map[string]map[string]any{}
	for _, p := range r.data()["providers"].([]any) {
		p := p.(map[string]any)
		byID[p["tenant_id"].(string)] = p
	}
	pa, pb := byID[h.tenantID.String()], byID[hb.tenantID.String()]
	if pa == nil || pb == nil || unum(pa, "messages", "total") != 1 || pa["customers_total"] != float64(1) || pa["last_sent_at"] == nil ||
		unum(pb, "messages", "total") != 0 || pb["customers_total"] != float64(1) || unum(r.data()["totals"].(map[string]any), "messages", "total") < 1 {
		t.Fatalf("platform report: %s", r.raw)
	}
	r = h.adminDo(call{method: "GET", path: "/partners/" + h.tenantID.String() + "/report"})
	h.expect(r, 200, "")
	top := r.data()["top_customers"].([]any)
	if len(top) != 1 || top[0].(map[string]any)["customer"].(map[string]any)["external_id"] != "acc-alpha" ||
		r.data()["provider"].(map[string]any)["tenant_id"] != h.tenantID.String() {
		t.Fatalf("provider report: %s", r.raw)
	}
	gamma := h.tenant("gamma")
	h.expect(h.adminDo(call{method: "GET", path: "/partners/" + gamma.tenantID.String() + "/report"}), 404, "")
	// A workspace cannot read the platform report.
	h.expect(h.do(call{method: "GET", path: "/api/v1/platform/partners/report", token: key}), 404, "")
}
