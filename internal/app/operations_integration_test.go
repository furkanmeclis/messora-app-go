//go:build integration

package app

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/errtrack"
	"github.com/furkanmeclis/messora-app-go/internal/modules/status"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// fakeProbes are probes whose results a test sets.
type fakeProbes struct {
	mu     sync.Mutex
	levels map[string]status.Result
}

func newFakeProbes(keys ...string) *fakeProbes {
	f := &fakeProbes{levels: map[string]status.Result{}}
	for _, k := range keys {
		f.levels[k] = status.Result{Level: status.OK}
	}
	return f
}

func (f *fakeProbes) set(key string, r status.Result) { f.mu.Lock(); f.levels[key] = r; f.mu.Unlock() }

func (f *fakeProbes) probes(alerts.Monitor) []status.Probe {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []status.Probe
	for k := range f.levels {
		out = append(out, status.Probe{Key: k, Run: func(context.Context) status.Result {
			f.mu.Lock()
			defer f.mu.Unlock()
			return f.levels[k]
		}})
	}
	return out
}

// monitor is the harness's monitor with fake probes.
func (h *harness) monitor(f *fakeProbes) *status.Monitor {
	m := status.NewMonitor(h.svc.status, status.Deps{}, h.svc.hosts, h.svc.alerts, testutil.DiscardLogger())
	m.SetProbes(f.probes)
	return m
}

func (h *harness) runMonitor(m *status.Monitor) status.Report {
	h.t.Helper()
	rep, err := m.Run(context.Background())
	if err != nil || rep.Skipped {
		h.t.Fatalf("monitor run: %v skipped=%v", err, rep.Skipped)
	}
	return rep
}

// alertSettings stores alert recipients through the admin API.
func (h *harness) alertSettings(mutate func(s map[string]any)) map[string]any {
	h.t.Helper()
	r := h.adminDo(call{method: "GET", path: "/alerts"})
	h.expect(r, 200, "")
	s := r.data()
	for _, k := range []string{"defaults", "sender_configured"} {
		delete(s, k)
	}
	mutate(s)
	r = h.adminDo(call{method: "PUT", path: "/alerts", body: s})
	h.expect(r, 200, "")
	return r.data()
}

// leaks are words of the installation's internals that must never reach
// the public status.
var leaks = []string{"postgres", "redis", "centrifugo", "10.0.3.7", "messora-api", "messora-worker", "asynq", "critical",
	"campaigns", "dial tcp", "smtp", "probe", "version", "saas.test", "goroutine"}

func assertNoLeak(t *testing.T, what string, raw []byte) {
	t.Helper()
	low := strings.ToLower(string(raw))
	for _, w := range leaks {
		if strings.Contains(low, w) {
			t.Errorf("%s leaks %q: %s", what, w, raw)
		}
	}
}

func publicState(r resp, key string) string {
	for _, c := range r.body["components"].([]any) {
		if m := c.(map[string]any); m["key"] == key {
			return m["status"].(string)
		}
	}
	return ""
}

// The public status is anonymous on every host, cacheable, coarse, and
// never names an internal component, host, version or error — even while
// a probe fails with an internal address in its detail.
func TestPublicStatusAnonymousEveryHost(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	h.svc.status.SetCacheTTL(0)
	f := newFakeProbes("postgres", "redis", "http_app")
	m := h.monitor(f)
	h.runMonitor(m)
	f.set("redis", status.Result{Level: status.Fail, Detail: "dial tcp 10.0.3.7:6379: connect: connection refused"})
	h.runMonitor(m)
	h.runMonitor(m)

	for i, host := range []string{"messora.test", adminHost, sharedHost, testBaseDomain, "unknown.example.org", "127.0.0.1"} {
		ip := fmt.Sprintf("203.0.113.%d", i+1)
		for _, path := range []string{"/api/v1/status", "/api/v1/status/history"} {
			r := h.do(call{host: host, method: "GET", path: path, noBFF: true, headers: map[string]string{"X-Forwarded-For": ip}})
			h.expect(r, 200, "")
			if r.header.Get("Access-Control-Allow-Origin") != "*" || !strings.HasPrefix(r.header.Get("Cache-Control"), "public, max-age=") ||
				r.header.Get("ETag") == "" {
				t.Fatalf("%s %s headers: %v", host, path, r.header)
			}
			assertNoLeak(t, host+path, r.raw)
			again := h.do(call{host: host, method: "GET", path: path, noBFF: true,
				headers: map[string]string{"If-None-Match": r.header.Get("ETag"), "X-Forwarded-For": ip}})
			h.expect(again, 304, "")
		}
	}
	r := h.do(call{host: "unknown.example.org", method: "GET", path: "/api/v1/status", noBFF: true})
	var keys []string
	for k := range r.body {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	if strings.Join(keys, ",") != "components,incidents,maintenances,status,updated_at" {
		t.Fatalf("top-level fields %v", keys)
	}
	if r.body["status"] != "major_outage" || publicState(r, "app") != "major_outage" || publicState(r, "realtime") != "partial_outage" ||
		publicState(r, "email") != "operational" || len(r.body["components"].([]any)) != 6 {
		t.Fatalf("states: %s", r.raw)
	}
	for _, c := range r.body["components"].([]any) {
		if len(c.(map[string]any)) != 3 {
			t.Fatalf("component fields: %v", c)
		}
	}
	// The draft incident the monitor opened is not public.
	if len(r.body["incidents"].([]any)) != 0 {
		t.Fatalf("draft incident is public: %s", r.raw)
	}
	hist := h.do(call{method: "GET", path: "/api/v1/status/history", noBFF: true})
	app := hist.body["components"].([]any)[0].(map[string]any)
	days := app["days"].([]any)
	if len(days) != status.HistoryDays || days[len(days)-1].(map[string]any)["status"] != "major_outage" ||
		days[0].(map[string]any)["status"] != "no_data" {
		t.Fatalf("history: %s", hist.raw)
	}
	if up := app["uptime"].(float64); up <= 0 || up >= 100 {
		t.Fatalf("uptime %v", up)
	}
	// 60 per minute and client address; the panel's own reads (BFF) are
	// not limited.
	limited := false
	for range 2 * publicPerMinute {
		if h.do(call{method: "GET", path: "/api/v1/status", noBFF: true, headers: map[string]string{"X-Forwarded-For": "198.51.100.7"}}).status == 429 {
			limited = true
			break
		}
	}
	if !limited {
		t.Fatal("public status never rate limited")
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/status", headers: map[string]string{"X-Forwarded-For": "198.51.100.7"}}), 200, "")
}

// The monitor derives states with hysteresis, opens a draft incident and
// resolves it, and alerts on the change and the recovery once.
func TestMonitorHysteresisIncidentsAndAlerts(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	h.svc.status.SetCacheTTL(0)
	h.alertSettings(func(s map[string]any) { s["recipients"] = []string{"ops@messora.test"} })
	f := newFakeProbes("postgres", "redis", "centrifugo", "http_app")
	m := h.monitor(f)
	sent := func() int { return h.countMailTo("ops@messora.test", "") }

	rep := h.runMonitor(m) // first results: no transition, no alert
	if rep.States["app"] != status.Operational || len(rep.Transitions) != 0 {
		t.Fatalf("first run: %+v", rep)
	}
	f.set("redis", status.Result{Level: status.Fail, Detail: "connection refused"})
	rep = h.runMonitor(m) // one failure is no outage yet
	if rep.Levels["redis"] != status.OK || rep.States["app"] != status.Operational || sent() != 0 {
		t.Fatalf("one failure: %+v", rep)
	}
	rep = h.runMonitor(m)
	if rep.Levels["redis"] != status.Fail || rep.States["app"] != status.MajorOutage || rep.States["webhooks"] != status.PartialOutage ||
		len(rep.Alerts) != 1 || rep.Alerts[0].Kind != alerts.ComponentDown || rep.Alerts[0].Outcome != alerts.Sent || sent() != 1 {
		t.Fatalf("confirmed failure: %+v", rep)
	}
	if msg := h.mail.last(); !strings.Contains(msg.Subject, "Redis") || !strings.Contains(msg.Subject, "[KRİTİK]") {
		t.Fatalf("alert e-mail subject %q", msg.Subject)
	}
	rep = h.runMonitor(m) // still failing: no new alert
	if len(rep.Transitions) != 0 || sent() != 1 {
		t.Fatalf("still failing: %+v", rep)
	}
	inc := h.adminDo(call{method: "GET", path: "/status/incidents?open=true"})
	h.expect(inc, 200, "")
	if len(inc.list()) != 1 {
		t.Fatalf("auto incident: %s", inc.raw)
	}
	auto := inc.list()[0].(map[string]any)
	if auto["auto"] != true || auto["published"] != false || auto["impact"] != "major_outage" || auto["status"] != "investigating" {
		t.Fatalf("auto incident: %v", auto)
	}
	// A degraded probe on top widens the open incident instead of opening another.
	f.set("centrifugo", status.Result{Level: status.Warn})
	h.runMonitor(m)
	h.runMonitor(m)
	inc = h.adminDo(call{method: "GET", path: "/status/incidents"})
	if len(inc.list()) != 1 || !slices.Contains(inc.list()[0].(map[string]any)["components"].([]any), any("realtime")) {
		t.Fatalf("widened incident: %s", inc.raw)
	}
	f.set("centrifugo", status.Result{Level: status.OK})
	f.set("redis", status.Result{Level: status.OK})
	rep = h.runMonitor(m) // one success is no recovery yet
	if rep.Levels["redis"] != status.Fail {
		t.Fatalf("one success: %+v", rep)
	}
	rep = h.runMonitor(m)
	if rep.States["app"] != status.Operational || rep.Levels["redis"] != status.OK {
		t.Fatalf("recovered: %+v", rep)
	}
	var recovered bool
	for _, ev := range rep.Alerts {
		if ev.Kind == alerts.ComponentRecovered && ev.Recovered && ev.Outcome == alerts.Sent {
			recovered = true
		}
	}
	if !recovered || !strings.Contains(h.mail.last().Subject, "[DÜZELDİ]") {
		t.Fatalf("recovery alert: %+v", rep.Alerts)
	}
	inc = h.adminDo(call{method: "GET", path: "/status/incidents"})
	resolved := inc.list()[0].(map[string]any)
	if resolved["status"] != "resolved" || resolved["resolved_at"] == nil || len(resolved["updates"].([]any)) != 2 {
		t.Fatalf("resolved incident: %v", resolved)
	}
	// The system health page shows the probes with their internal detail.
	r := h.adminDo(call{method: "GET", path: "/system/health"})
	h.expect(r, 200, "")
	if len(r.data()["probes"].([]any)) != 4 || r.data()["status"].(map[string]any)["status"] != "operational" {
		t.Fatalf("system health: %s", r.raw)
	}
	ev := h.adminDo(call{method: "GET", path: "/alerts/events"})
	h.expect(ev, 200, "")
	if len(ev.list()) < 3 {
		t.Fatalf("alert log: %s", ev.raw)
	}
}

// Admins open, publish, update, resolve and delete incidents and
// maintenance windows; only published ones are public and they set the
// components' public state.
func TestStatusIncidentLifecycle(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	h.svc.status.SetCacheTTL(0)
	text := map[string]any{"tr": "İnceliyoruz.", "en": "We are investigating."}
	title := map[string]any{"tr": "API yavaş", "en": "Slow API"}
	h.expect(h.adminDo(call{method: "POST", path: "/status/incidents", body: map[string]any{"kind": "incident", "title": title,
		"impact": "degraded", "status": "scheduled", "components": []string{"api"}, "message": text}}), 422, "VALIDATION_ERROR")
	r := h.adminDo(call{method: "POST", path: "/status/incidents", body: map[string]any{"kind": "incident", "title": title,
		"impact": "degraded", "components": []string{"api"}, "message": text}})
	h.expect(r, 201, "")
	incID := r.data()["id"].(string)
	pub := func() resp { return h.do(call{method: "GET", path: "/api/v1/status", noBFF: true}) }
	if p := pub(); len(p.body["incidents"].([]any)) != 0 || publicState(p, "api") != "operational" {
		t.Fatalf("draft is public: %s", p.raw)
	}
	h.expect(h.adminDo(call{method: "PATCH", path: "/status/incidents/" + incID, body: map[string]any{"published": true}}), 200, "")
	p := pub()
	if len(p.body["incidents"].([]any)) != 1 || publicState(p, "api") != "degraded" || p.body["status"] != "degraded" {
		t.Fatalf("published incident: %s", p.raw)
	}
	start := time.Now().Add(-time.Minute).UTC().Format(time.RFC3339)
	end := time.Now().Add(time.Hour).UTC().Format(time.RFC3339)
	r = h.adminDo(call{method: "POST", path: "/status/incidents", body: map[string]any{"kind": "maintenance",
		"title": map[string]any{"tr": "Veritabanı bakımı", "en": "Database maintenance"}, "impact": "maintenance",
		"components": []string{"app", "api"}, "starts_at": start, "ends_at": end, "message": text, "published": true}})
	h.expect(r, 201, "")
	mntID := r.data()["id"].(string)
	if r.data()["status"] != "scheduled" {
		t.Fatalf("maintenance: %s", r.raw)
	}
	p = pub()
	if len(p.body["maintenances"].([]any)) != 1 || publicState(p, "app") != "maintenance" || publicState(p, "api") != "maintenance" {
		t.Fatalf("maintenance in effect: %s", p.raw)
	}
	// The monitor moves a started maintenance window to in progress.
	h.runMonitor(h.monitor(newFakeProbes("postgres")))
	r = h.adminDo(call{method: "GET", path: "/status/incidents?open=true"})
	for _, it := range r.list() {
		if m := it.(map[string]any); m["id"] == mntID && m["status"] != "in_progress" {
			t.Fatalf("maintenance after the monitor: %v", m)
		}
	}
	r = h.adminDo(call{method: "POST", path: "/status/incidents/" + incID + "/updates", body: map[string]any{"status": "resolved",
		"message": map[string]any{"tr": "Düzeldi.", "en": "Fixed."}}})
	h.expect(r, 201, "")
	if r.data()["status"] != "resolved" || len(r.data()["updates"].([]any)) != 2 {
		t.Fatalf("resolved: %s", r.raw)
	}
	h.expect(h.adminDo(call{method: "POST", path: "/status/incidents/" + incID + "/updates", body: map[string]any{"status": "completed",
		"message": text}}), 422, "VALIDATION_ERROR")
	h.expect(h.adminDo(call{method: "PATCH", path: "/status/incidents/" + mntID, body: map[string]any{"published": false}}), 200, "")
	p = pub()
	if len(p.body["incidents"].([]any))+len(p.body["maintenances"].([]any)) != 0 || p.body["status"] != "operational" {
		t.Fatalf("after resolving and hiding: %s", p.raw)
	}
	hist := h.do(call{method: "GET", path: "/api/v1/status/history", noBFF: true})
	if n := len(hist.body["incidents"].([]any)); n != 1 {
		t.Fatalf("history incidents %d: %s", n, hist.raw)
	}
	h.expect(h.adminDo(call{method: "DELETE", path: "/status/incidents/" + incID}), 204, "")
	h.expect(h.adminDo(call{method: "DELETE", path: "/status/incidents/" + incID}), 404, "NOT_FOUND")
	var audited int
	if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM platform_audit_logs WHERE action LIKE 'status.incident.%'`).
		Scan(&audited); err != nil || audited < 5 {
		t.Fatalf("audit entries %d (%v)", audited, err)
	}
}

// Alerts: rules, quiet hours, cooldown per dedup key, recipients, the test
// alert, validation. Not parallel: it sets the package-level alert service
// (alerts.SetDefault), which every other harness's mountAPI replaces.
func TestAlertsDedupCooldownQuietHours(t *testing.T) {
	h := newHarness(t)
	svc := h.svc.alerts
	now := time.Date(2026, 11, 28, 12, 0, 0, 0, time.UTC)
	svc.SetClock(func() time.Time { return now })
	ctx := context.Background()
	raise := func(kind alerts.Kind, key string) alerts.Event {
		t.Helper()
		ev, err := svc.Raise(ctx, alerts.Alert{Kind: kind, Key: key, Title: "Redis: failing",
			Fields: []alerts.Field{{Label: "Check", Value: "redis", Mono: true}}})
		if err != nil {
			t.Fatal(err)
		}
		return ev
	}
	if ev := raise(alerts.ComponentDown, "probe:redis"); ev.Outcome != alerts.NoRecipients {
		t.Fatalf("no recipients: %+v", ev)
	}
	h.expect(h.adminDo(call{method: "PUT", path: "/alerts", body: map[string]any{"recipients": []string{"not-an-address"},
		"cooldown_minutes": 30, "quiet_hours": map[string]any{"enabled": false, "start": "23:00", "end": "08:00", "timezone": "Europe/Istanbul"},
		"rules": []any{}, "monitor": map[string]any{}}}), 422, "VALIDATION_ERROR")
	h.alertSettings(func(s map[string]any) {
		s["recipients"] = []string{"ops@messora.test", "platform-admin@messora.test"}
		s["cooldown_minutes"] = 30
		rules := s["rules"].([]any)
		for _, r := range rules {
			if m := r.(map[string]any); m["event"] == "disk_low" {
				m["enabled"] = false
			}
		}
	})
	if ev := raise(alerts.ComponentDown, "probe:redis"); ev.Outcome != alerts.Sent || ev.Recipients != 2 || ev.Severity != alerts.Critical {
		t.Fatalf("first: %+v", ev)
	}
	// platform-admin@ is an admin with English as language; ops@ gets Turkish.
	if h.countMailTo("platform-admin@messora.test", "[CRITICAL]") != 1 || h.countMailTo("ops@messora.test", "[KRİTİK]") != 1 {
		t.Fatal("alert e-mails in each recipient's language")
	}
	if ev := raise(alerts.ComponentDown, "probe:redis"); ev.Outcome != alerts.Cooldown {
		t.Fatalf("within cooldown: %+v", ev)
	}
	if ev := raise(alerts.ComponentDown, "probe:postgres"); ev.Outcome != alerts.Sent {
		t.Fatalf("another key: %+v", ev)
	}
	now = now.Add(31 * time.Minute)
	if ev := raise(alerts.ComponentDown, "probe:redis"); ev.Outcome != alerts.Sent {
		t.Fatalf("after the cooldown: %+v", ev)
	}
	if ev := raise(alerts.DiskLow, "probe:disk"); ev.Outcome != alerts.Disabled {
		t.Fatalf("rule off: %+v", ev)
	}
	// 12:31 UTC is 15:31 in Istanbul: quiet from 15:00 to 16:00 there.
	h.alertSettings(func(s map[string]any) {
		s["quiet_hours"] = map[string]any{"enabled": true, "start": "15:00", "end": "16:00", "timezone": "Europe/Istanbul"}
	})
	if ev := raise(alerts.ComponentDegraded, "probe:centrifugo"); ev.Outcome != alerts.QuietHour {
		t.Fatalf("warning in quiet hours: %+v", ev)
	}
	if ev := raise(alerts.ComponentDown, "probe:centrifugo"); ev.Outcome != alerts.Sent {
		t.Fatalf("critical in quiet hours: %+v", ev)
	}
	// The generic API P1 uses (package-level, once a process set it).
	alerts.SetDefault(svc)
	t.Cleanup(func() { alerts.SetDefault(nil) })
	if ev, err := alerts.Raise(ctx, alerts.Alert{Kind: alerts.PaymentCallbackFailed, Key: "paytr:callback", Title: "PayTR callback failed"}); err != nil ||
		ev.Outcome != alerts.Sent || ev.Severity != alerts.Critical {
		t.Fatalf("package-level raise: %+v %v", ev, err)
	}
	r := h.adminDo(call{method: "POST", path: "/alerts/test", body: map[string]any{"to": "oncall@messora.test"}})
	h.expect(r, 200, "")
	if r.data()["outcome"] != "sent" || r.data()["recipients"] != float64(1) || h.countMailTo("oncall@messora.test", "[TEST]") != 1 {
		t.Fatalf("test alert: %s", r.raw)
	}
	r = h.adminDo(call{method: "GET", path: "/alerts"})
	if r.data()["sender_configured"] != true || r.data()["quiet_hours"].(map[string]any)["enabled"] != true {
		t.Fatalf("settings: %s", r.raw)
	}
	// Tenants never reach the alert settings.
	owner, _ := h.setupOwner()
	if r := h.do(call{method: "GET", path: "/api/v1/platform/alerts", token: owner}); r.status == 200 {
		t.Fatalf("tenant reads alert settings: %s", r.raw)
	}
}

// Error tracking: grouping by fingerprint, scrubbing, the BFF-only browser
// endpoint, new-group alerts, triage.
func TestErrorTrackingGroupsAndScrubs(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	rec := h.svc.errors.Synchronous()
	h.alertSettings(func(s map[string]any) { s["recipients"] = []string{"ops@messora.test"} })
	ctx := context.Background()
	stack := "goroutine 7 [running]:\ngithub.com/furkanmeclis/messora-app-go/internal/modules/contacts.(*Service).Get(0xc000123400)\n\t/src/internal/modules/contacts/contacts.go:120 +0x1a4\n"
	for _, id := range []string{"0193a5a0-0000-7000-8000-000000000001", "0193a5a0-0000-7000-8000-000000000002"} {
		if _, _, err := rec.Store(ctx, errtrack.Event{Source: errtrack.SourceServer, Kind: errtrack.KindError,
			Message: "load contact " + id + ": password=hunter2 for ayse@example.com token Bearer abcdefghijklmnop +90 532 123 45 67",
			Stack:   stack + "authorization: Bearer secret-token-value", Route: "GET /api/v1/contacts/{contactId}", RequestID: "req-" + id[len(id)-1:]}); err != nil {
			t.Fatal(err)
		}
	}
	// The API's 500 answers arrive through the request's reporter.
	h.svc.errors.Reporter()(ctx, httpx.ErrorReport{Kind: "panic", Message: "runtime error: index out of range [3] with length 2",
		Stack: stack, Method: "POST", Route: "/api/v1/campaigns"})
	// The panel's browser errors come only through the BFF.
	body := map[string]any{"kind": "unhandled", "message": "TypeError: cannot read properties of undefined (reading 'name')",
		"stack": "TypeError: x\n    at Inbox (https://app.saas.test/_next/static/chunks/inbox-3f9a1c2b7d4e5f60.js:1:200)", "path": "/inbox/0193a5a0-0000-7000-8000-000000000009"}
	h.expect(h.do(call{method: "POST", path: errtrack.ClientErrorsPath, body: body}), 204, "")
	h.expect(h.do(call{method: "POST", path: errtrack.ClientErrorsPath, body: body}), 204, "")
	h.expect(h.do(call{method: "POST", path: errtrack.ClientErrorsPath, body: body, noBFF: true}), 403, "FORBIDDEN")

	r := h.adminDo(call{method: "GET", path: "/errors"})
	h.expect(r, 200, "")
	if len(r.list()) != 3 {
		t.Fatalf("groups: %s", r.raw)
	}
	assertNoSecret := func(raw []byte) {
		for _, s := range []string{"hunter2", "ayse@example.com", "abcdefghijklmnop", "secret-token-value", "532 123"} {
			if strings.Contains(string(raw), s) {
				t.Errorf("stored error keeps %q: %s", s, raw)
			}
		}
	}
	assertNoSecret(r.raw)
	byRoute := map[string]map[string]any{}
	for _, g := range r.list() {
		m := g.(map[string]any)
		byRoute[m["route"].(string)] = m
	}
	server := byRoute["GET /api/v1/contacts/{contactId}"]
	web := byRoute["/inbox/:id"]
	if server == nil || server["count"] != float64(2) || web == nil || web["count"] != float64(2) || web["source"] != "web" ||
		byRoute["POST /api/v1/campaigns"]["kind"] != "panic" {
		t.Fatalf("grouping: %s", r.raw)
	}
	d := h.adminDo(call{method: "GET", path: "/errors/" + server["id"].(string)})
	h.expect(d, 200, "")
	assertNoSecret(d.raw)
	if !strings.Contains(d.data()["sample_stack"].(string), "contacts.(*Service).Get") {
		t.Fatalf("detail: %s", d.raw)
	}
	if n := h.countMailTo("ops@messora.test", ""); n != 3 {
		t.Fatalf("new-group alerts: %d", n)
	}
	// Resolved, then back: reopened and alerted again (another key's
	// cooldown does not apply; the same key's does not either after 30 min,
	// but here the group's key was alerted just now: held back).
	h.expect(h.adminDo(call{method: "PATCH", path: "/errors/" + server["id"].(string), body: map[string]any{"status": "resolved"}}), 200, "")
	if _, fresh, err := rec.Store(ctx, errtrack.Event{Source: errtrack.SourceServer, Kind: errtrack.KindError,
		Message: "load contact 0193a5a0-0000-7000-8000-000000000003: password=x for b@example.com token Bearer abcdefghijklmnop +90 532 123 45 67",
		Stack:   stack, Route: "GET /api/v1/contacts/{contactId}"}); err != nil || !fresh {
		t.Fatalf("regression: fresh=%v %v", fresh, err)
	}
	d = h.adminDo(call{method: "GET", path: "/errors/" + server["id"].(string)})
	if d.data()["status"] != "open" || d.data()["count"] != float64(3) {
		t.Fatalf("reopened: %s", d.raw)
	}
	if r := h.adminDo(call{method: "GET", path: "/errors?status=open&source=web&q=TypeError"}); len(r.list()) != 1 {
		t.Fatalf("filters: %s", r.raw)
	}
	var events int
	if err := h.owner.QueryRow(ctx, `SELECT count(*) FROM alert_events WHERE kind = 'error_new'`).Scan(&events); err != nil || events != 4 {
		t.Fatalf("error_new alerts %d (%v)", events, err)
	}
	// Retention removes groups not seen for 30 days.
	rec.SetClock(func() time.Time { return time.Now().Add(31 * 24 * time.Hour) })
	if err := rec.Prune(ctx); err != nil {
		t.Fatal(err)
	}
	if r := h.adminDo(call{method: "GET", path: "/errors"}); len(r.list()) != 0 {
		t.Fatalf("after retention: %s", r.raw)
	}
}

// The installation's internals left the company panel: the old system
// status operation is gone for everyone, and the platform's system health
// page answers only platform admins.
func TestSystemHealthIsPlatformOnly(t *testing.T) {
	t.Parallel()
	h := newHarness(t)
	owner, _ := h.setupOwner()
	h.expect(h.do(call{method: "GET", path: "/api/v1/system/status", token: owner}), 404, "")
	h.expect(h.do(call{method: "GET", path: "/api/v1/system/status"}), 404, "")
	if r := h.do(call{method: "GET", path: "/api/v1/platform/system/health", token: owner}); r.status == 200 {
		t.Fatalf("tenant session reads system health: %s", r.raw)
	}
	if r := h.do(call{host: adminHost, method: "GET", path: "/api/v1/platform/system/health", token: owner}); r.status == 200 {
		t.Fatalf("tenant session at the admin host: %s", r.raw)
	}
	r := h.adminDo(call{method: "GET", path: "/system/health"})
	h.expect(r, 200, "")
	comps := r.data()["components"].(map[string]any)
	if comps["postgres"].(map[string]any)["status"] != "ok" || comps["centrifugo"].(map[string]any)["status"] != "fail" ||
		comps["storage"] == nil {
		t.Fatalf("components: %s", r.raw)
	}
	v := r.data()["versions"].(map[string]any)
	if v["postgres"] == nil || v["redis"] == nil || v["app"] == nil {
		t.Fatalf("versions: %v", v)
	}
	raw, _ := json.Marshal(r.data()["failed_jobs"])
	if !strings.Contains(string(raw), "by_queue") {
		t.Fatalf("failed jobs: %s", raw)
	}
}
