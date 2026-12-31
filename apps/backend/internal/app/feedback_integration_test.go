//go:build integration

package app

import (
	"context"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The feedback engine (docs/SUPPORT.md "Feedback engine").

// feedbackOn turns every part of the engine on.
func (h *harness) feedbackOn(admin string) {
	h.t.Helper()
	on := map[string]any{"enabled": true, "publish": true}
	h.expect(h.admin(admin, "PUT", "/feedback/settings", map[string]any{"enabled": true, "module": on, "periodic": on, "general": on, "listing": true}), 200, "")
}

func (h *harness) fb(token, method, path string, body any) resp {
	h.t.Helper()
	return h.do(call{method: method, path: "/api/v1/feedback" + path, token: token, body: body})
}

// oldAccount makes the account older than the first week.
func (h *harness) oldAccount(email string) uuid.UUID {
	h.t.Helper()
	h.ownerExec(`UPDATE users SET created_at = now() - interval '60 days', timezone = 'Europe/Istanbul', locale = 'en' WHERE email = $1`, email)
	return h.userID(email)
}

func partOfForm(kind, module string, score int, answers map[string]any) map[string]any {
	p := map[string]any{"score": score}
	if answers != nil {
		p["answers"] = answers
	}
	if module != "" {
		p["module"] = module
	}
	return map[string]any{"kind": kind, "version": 1, "parts": []any{p}}
}

func answerKeys(row map[string]any) string {
	keys := []string{}
	for _, a := range row["answers"].([]any) {
		keys = append(keys, a.(map[string]any)["key"].(string))
	}
	return strings.Join(keys, ",")
}

func TestFeedbackForms(t *testing.T) {
	h := newHarness(t)
	admin := h.platformAdmin("feedback@messora.test")
	owner, _ := h.setupOwner()
	h.oldAccount("owner@example.com")
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	agentID := h.oldAccount("agent@example.com")

	// Everything is off at first: nothing is asked, taken or counted.
	r := h.admin(admin, "GET", "/feedback/settings", nil)
	h.expect(r, 200, "")
	if s := string(r.raw); strings.Contains(s, "true") {
		t.Fatalf("on by default: %s", s)
	}
	r = h.fb(agent, "GET", "", nil)
	h.expect(r, 200, "")
	if r.data()["enabled"] != false || r.data()["invitation_due"] != false || r.data()["frequency"] != "monthly" {
		t.Fatalf("state while off: %s", r.raw)
	}
	r = h.fb(agent, "POST", "/invitation", nil)
	if h.expect(r, 200, ""); r.data()["form"] != nil {
		t.Fatalf("invited while off: %s", r.raw)
	}
	h.expect(h.fb(agent, "POST", "/responses", partOfForm("general", "", 7, nil)), 409, "FEEDBACK_OFF")
	h.expect(h.fb(agent, "POST", "/usage", map[string]any{"modules": map[string]any{"inbox": 3}}), 204, "")
	if n := h.countRows(`SELECT count(*) FROM member_module_usage`); n != 0 {
		t.Fatalf("%d openings counted while off", n)
	}

	h.feedbackOn(admin)

	// The modules are the ones the role may open.
	r = h.fb(agent, "GET", "", nil)
	modules := string(r.raw)
	if !strings.Contains(modules, `"inbox"`) || strings.Contains(modules, `"webhooks"`) || strings.Contains(modules, `"listing"`) {
		t.Fatalf("agent's modules: %s", modules)
	}
	h.expect(h.fb(agent, "GET", "/form?kind=module&module=webhooks", nil), 422, "VALIDATION_ERROR")
	h.expect(h.fb(agent, "POST", "/responses", partOfForm("module", "webhooks", 7, nil)), 422, "VALIDATION_ERROR")

	// The form in the requested language; the client names the module.
	r = h.fb(agent, "GET", "/form?kind=module&module=inbox&locale=tr", nil)
	h.expect(r, 200, "")
	q := r.data()["parts"].([]any)[0].(map[string]any)["questions"].([]any)
	if q[0].(map[string]any)["text"] != "{module} kullanırken işinizi ne kolaylaştırdı?" || q[2].(map[string]any)["below"] != float64(6) {
		t.Fatalf("form: %s", r.raw)
	}
	// A member without the right to speak for the company: anonymous only.
	if d := r.data()["publish"].(map[string]any)["displays"].([]any); len(d) != 1 || d[0].(map[string]any)["key"] != "anonymous" {
		t.Fatalf("agent's signatures: %s", r.raw)
	}

	// 5 asks what was hardest, 6 does not.
	all := map[string]any{"liked": "Quick replies", "struggle": "Too many clicks", "wish": "Dark mode"}
	h.expect(h.fb(agent, "POST", "/responses", partOfForm("module", "inbox", 5, all)), 201, "")
	h.expect(h.fb(agent, "POST", "/responses", partOfForm("module", "contacts", 6, all)), 201, "")
	for _, bad := range []map[string]any{partOfForm("module", "inbox", 0, nil), partOfForm("module", "inbox", 11, nil),
		partOfForm("module", "", 5, nil), partOfForm("general", "inbox", 5, nil), partOfForm("general", "", 5, map[string]any{"nope": "x"})} {
		h.expect(h.fb(agent, "POST", "/responses", bad), 422, "VALIDATION_ERROR")
	}
	r = h.admin(admin, "GET", "/feedback/responses?kind=module", nil)
	h.expect(r, 200, "")
	rows := r.list()
	if len(rows) != 2 || answerKeys(rows[1].(map[string]any)) != "liked,struggle,wish" || answerKeys(rows[0].(map[string]any)) != "liked,wish" {
		t.Fatalf("answers: %s", r.raw)
	}

	// A screenshot goes along, and only its owner and the platform see it.
	shot := h.supportUpload(agent, "screen.png", "image/png", pngShot)
	form := partOfForm("general", "", 9, map[string]any{"liked": "One inbox"})
	form["attachment_ids"] = []string{shot}
	h.expect(h.fb(owner, "POST", "/responses", form), 422, "VALIDATION_ERROR") // somebody else's upload
	h.expect(h.fb(agent, "POST", "/responses", form), 201, "")
	h.expect(h.fb(agent, "POST", "/responses", form), 422, "VALIDATION_ERROR") // sent already
	if code, _, _ := h.downloadAt(h.host, owner, "/api/v1/support/attachments/"+shot); code != 404 {
		t.Fatalf("the owner opens the agent's screenshot: %d", code)
	}
	if code, _, body := h.downloadAt(adminHost, admin, "/api/v1/platform/support/attachments/"+shot); code != 200 || string(body) != string(pngShot) {
		t.Fatalf("the platform's download: %d", code)
	}
	// An unsent upload goes after a day, one of an answer stays.
	h.supportUpload(agent, "unsent.png", "image/png", pngShot)
	h.ownerExec(`UPDATE support_attachments SET created_at = now() - interval '2 days'`)
	if n, err := h.svc.support.CleanUploads(h.ctx()); err != nil || n != 1 {
		t.Fatalf("cleaned %d uploads: %v", n, err)
	}

	// Filters and averages; the 1–5 faces are not among the 1–10 scores.
	h.expect(h.do(call{method: "POST", path: "/api/v1/support/feedback", token: agent, body: map[string]any{"rating": 1, "message": "Hızlı"}}), 201, "")
	for path, want := range map[string]int{"": 3, "?module=inbox": 1, "?score_max=5": 1, "?score_min=6": 2, "?locale=de": 0, "?tenant_id=" + h.tenantID.String(): 3,
		"?tenant_id=" + uuid.NewString(): 0, "?from=2099-01-01": 0, "?to=2020-01-01": 0, "?status=reviewed": 0} {
		r = h.admin(admin, "GET", "/feedback/responses"+path, nil)
		if h.expect(r, 200, ""); len(r.list()) != want {
			t.Errorf("%q: %d answers, want %d", path, len(r.list()), want)
		}
	}
	r = h.admin(admin, "GET", "/feedback/stats", nil)
	h.expect(r, 200, "")
	if r.data()["responses"] != float64(3) || r.data()["average"].(float64) < 6.66 || r.data()["average"].(float64) > 6.67 || len(r.data()["weeks"].([]any)) == 0 {
		t.Fatalf("stats: %s", r.raw)
	}
	r = h.admin(admin, "GET", "/support/feedback", nil)
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["rating"] != float64(1) {
		t.Fatalf("quick feedback: %s", r.raw)
	}

	// Reviewing is in the platform's log, without a word of the answer; the
	// company's log knows nothing of the forms.
	id := rows[1].(map[string]any)["id"].(string)
	r = h.admin(admin, "PATCH", "/feedback/responses/"+id, map[string]any{"status": "reviewed", "tags": []string{"Clicks", "clicks "}})
	h.expect(r, 200, "")
	if r.data()["status"] != "reviewed" || len(r.data()["tags"].([]any)) != 1 {
		t.Fatalf("reviewed: %s", r.raw)
	}
	if n := h.countRows(`SELECT count(*) FROM platform_audit_logs WHERE action = 'tenant.feedback_response_update' AND tenant_id = $1`, h.tenantID); n != 1 {
		t.Fatalf("%d platform audit entries", n)
	}
	if n := h.countRows(`SELECT count(*) FROM audit_logs WHERE changes::text ILIKE '%too many clicks%' OR entity_type = 'feedback_response'`) +
		h.countRows(`SELECT count(*) FROM platform_audit_logs WHERE changes::text ILIKE '%too many clicks%'`) +
		h.countRows(`SELECT count(*) FROM outbox_events WHERE payload::text ILIKE '%too many clicks%'`) +
		h.countRows(`SELECT count(*) FROM notifications WHERE to_jsonb(notifications)::text ILIKE '%too many clicks%'`); n != 0 {
		t.Fatalf("the answer is in %d log entries", n)
	}
	// The workspace's own database role cannot read a score or a text.
	for _, col := range []string{"score", "answers", "tags"} {
		if _, err := h.pool.Exec(h.ctx(), "SELECT "+col+" FROM feedback_responses"); err == nil || !strings.Contains(err.Error(), "permission denied") {
			t.Errorf("the workspace's role reads %s: %v", col, err)
		}
	}

	// An edit opens a version; what was answered keeps its question.
	r = h.admin(admin, "GET", "/feedback/question-sets", nil)
	h.expect(r, 200, "")
	set := r.list()[0].(map[string]any)
	texts := set["texts"].(map[string]any)
	texts["en"].(map[string]any)["wish"] = "What is missing?"
	h.expect(h.admin(admin, "PUT", "/feedback/question-sets/module", map[string]any{"base_version": 1, "texts": texts}), 200, "")
	h.expect(h.admin(admin, "PUT", "/feedback/question-sets/module", map[string]any{"base_version": 1, "texts": texts}), 409, "FEEDBACK_SET_CHANGED")
	r = h.fb(agent, "GET", "/form?kind=module&module=inbox", nil)
	if r.data()["version"] != float64(2) || !strings.Contains(string(r.raw), "What is missing?") {
		t.Fatalf("new version: %s", r.raw)
	}
	// A form opened before the edit still counts as asked then.
	h.expect(h.fb(agent, "POST", "/responses", partOfForm("module", "inbox", 8, map[string]any{"wish": "Labels"})), 201, "")
	r = h.admin(admin, "GET", "/feedback/responses?kind=module", nil)
	if s := string(r.raw); strings.Contains(s, "What is missing?") || strings.Count(s, "What would you like us to add to it?") != 3 {
		t.Fatalf("questions of earlier answers: %s", s)
	}

	// "Why?" is optional and is no answer about a module.
	h.expect(h.fb(agent, "PUT", "/frequency", map[string]any{"frequency": "never"}), 200, "")
	r = h.fb(agent, "PUT", "/frequency", map[string]any{"frequency": "never", "reason": "Too busy"})
	h.expect(r, 200, "")
	if r.data()["frequency"] != "never" || r.data()["invitation_due"] != false || r.data()["enabled"] != true {
		t.Fatalf("never: %s", r.raw)
	}
	if n := h.countRows(`SELECT count(*) FROM feedback_responses WHERE kind = 'opt_out' AND created_by = $1`, agentID); n != 1 {
		t.Fatalf("%d reasons", n)
	}
	h.expect(h.fb(agent, "GET", "/form?kind=general", nil), 200, "") // one's own accord

	// Another company sees none of it.
	other := h.tenant("other")
	otherOwner := other.ownerSession("other@example.com", "Other Owner")
	r = other.fb(otherOwner, "GET", "/permissions", nil)
	if other.expect(r, 200, ""); len(r.list()) != 0 {
		t.Fatalf("another company's permissions: %s", r.raw)
	}
	var n int
	if err := h.pool.QueryRow(tenant.WithID(context.Background(), other.tenantID), `SELECT count(*) FROM feedback_responses`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("another company sees %d answers (%v)", n, err)
	}
	h.expect(h.admin(owner, "GET", "/feedback/responses", nil), 401, "")
}

func TestFeedbackInvitations(t *testing.T) {
	h := newHarness(t)
	admin := h.platformAdmin("feedback@messora.test")
	owner, _ := h.setupOwner()
	agent, agentID := h.invite(owner, "agent@example.com", "agent")
	now := time.Date(2026, 6, 10, 9, 0, 0, 0, time.UTC)
	h.svc.feedback.SetClock(func() time.Time { return now })
	h.ownerExec(`UPDATE users SET created_at = $1, timezone = 'Europe/Istanbul', locale = 'en' WHERE id = $2`, now.AddDate(0, 0, -6), agentID)
	h.feedbackOn(admin)
	claim := func() map[string]any {
		t.Helper()
		r := h.fb(agent, "POST", "/invitation", nil)
		h.expect(r, 200, "")
		f, _ := r.data()["form"].(map[string]any)
		return f
	}

	// Not in the first seven days.
	if f := claim(); f != nil {
		t.Fatalf("asked on day six: %v", f)
	}
	now = now.AddDate(0, 0, 2)

	// What was opened: often the inbox, never the campaigns. A module the
	// member may not open and an unknown one are not counted.
	h.expect(h.fb(agent, "POST", "/usage", map[string]any{"modules": map[string]any{"inbox": 2, "webhooks": 5, "nonsense": 1}}), 204, "")
	h.expect(h.fb(agent, "POST", "/usage", map[string]any{"modules": map[string]any{"inbox": 1}}), 204, "")
	if n := h.countRows(`SELECT count(*) FROM member_module_usage WHERE module = 'inbox' AND uses = 3 AND day = '2026-06-12'`); n != 1 {
		t.Fatal("the openings of a day are one row")
	}
	if n := h.countRows(`SELECT count(*) FROM member_module_usage`); n != 1 {
		t.Fatalf("%d rows", n)
	}
	h.ownerExec(`INSERT INTO member_module_usage (tenant_id, user_id, module, day, uses)
		SELECT $1, $2, m, '2026-06-12'::date - d, 1 FROM generate_series(1, 20) d, unnest(ARRAY['inbox', 'contacts']) m WHERE m = 'inbox' OR d < 5`, h.tenantID, agentID)

	// Many devices at once: one gets the invitation.
	r := h.fb(agent, "GET", "", nil)
	if r.data()["invitation_due"] != true {
		t.Fatalf("due: %s", r.raw)
	}
	var wg sync.WaitGroup
	got := make(chan string, 8)
	for range 8 {
		wg.Go(func() {
			if s := string(h.fb(agent, "POST", "/invitation", nil).raw); !strings.Contains(s, `"form":null`) {
				got <- s
			}
		})
	}
	wg.Wait()
	close(got)
	forms := []string{}
	for s := range got {
		forms = append(forms, s)
	}
	if len(forms) != 1 || !strings.Contains(forms[0], `"kind":"module"`) || !strings.Contains(forms[0], `"module":"inbox"`) {
		t.Fatalf("%d invitations: %v", len(forms), forms)
	}

	// "Later" waits three days, then the next kind: one module that is used,
	// one that is not (never one the member cannot open).
	h.expect(h.fb(agent, "POST", "/invitation/later", nil), 200, "")
	now = now.Add(3*24*time.Hour - time.Minute)
	if f := claim(); f != nil {
		t.Fatalf("asked before three days: %v", f)
	}
	now = now.Add(time.Minute)
	f := claim()
	if f == nil || f["kind"] != "periodic" {
		t.Fatalf("after three days: %v", f)
	}
	parts := f["parts"].([]any)
	first, second := parts[0].(map[string]any), parts[1].(map[string]any)
	if len(parts) != 2 || first["module"] != "inbox" || first["unused"] != false || second["unused"] != true ||
		len(second["questions"].([]any)) != 1 {
		t.Fatalf("periodic form: %v", f)
	}
	unusedKey := second["module"].(string)
	h.expect(h.fb(agent, "POST", "/responses", map[string]any{"kind": "periodic", "version": 1, "invited": true, "parts": []any{
		map[string]any{"module": "inbox", "score": 8, "answers": map[string]any{"complaint": "Slow search"}},
		map[string]any{"module": unusedKey, "unused": true, "answers": map[string]any{"unused": "No need yet"}},
	}}), 201, "")
	if n := h.countRows(`SELECT count(DISTINCT submission_id) FROM feedback_responses WHERE invited AND (score IS NULL) = unused`); n != 1 {
		t.Fatal("two parts are one submission")
	}

	// Monthly by default; daily asks the next day and no sooner.
	now = now.AddDate(0, 0, 29)
	if f := claim(); f != nil {
		t.Fatalf("asked on day 29: %v", f)
	}
	h.expect(h.fb(agent, "PUT", "/frequency", map[string]any{"frequency": "daily"}), 200, "")
	if f := claim(); f == nil || f["kind"] != "general" {
		t.Fatalf("daily: %v", f)
	}
	now = time.Date(2026, 7, 14, 20, 59, 0, 0, time.UTC) // 23:59 in Istanbul, the same day
	if f := claim(); f != nil {
		t.Fatalf("twice a day: %v", f)
	}
	// The next one is a module form again, about one not asked about yet.
	now = now.Add(time.Minute)
	h.ownerExec(`INSERT INTO member_module_usage (tenant_id, user_id, module, day, uses) SELECT $1, $2, 'contacts', '2026-07-14'::date - d, 1
		FROM generate_series(1, 4) d ON CONFLICT DO NOTHING`, h.tenantID, agentID)
	if f := claim(); f == nil || f["kind"] != "module" || f["parts"].([]any)[0].(map[string]any)["module"] != "contacts" {
		t.Fatalf("the next day: %v", f)
	}
	// Never.
	h.expect(h.fb(agent, "PUT", "/frequency", map[string]any{"frequency": "never"}), 200, "")
	now = now.AddDate(1, 0, 0)
	if f := claim(); f != nil {
		t.Fatalf("asked after never: %v", f)
	}
	// 90 days of usage are kept.
	if _, err := h.svc.feedback.CleanUsage(h.ctx()); err != nil {
		t.Fatal(err)
	}
	if n := h.countRows(`SELECT count(*) FROM member_module_usage`); n != 0 {
		t.Fatalf("%d old rows left", n)
	}

	// A platform admin in the company's panel is not asked nor counted.
	r = h.admin(admin, "POST", "/tenants/"+h.tenantID.String()+"/support-sessions", map[string]any{"reason": "Fix the tag", "write": true})
	h.expect(r, 201, "")
	u, _ := url.Parse(r.data()["redirect_url"].(string))
	r = h.do(call{method: "POST", path: "/api/v1/auth/handoff", body: map[string]any{"token": u.Query().Get("token")}})
	h.expect(r, 200, "")
	support := r.data()["session_token"].(string)
	r = h.fb(support, "GET", "", nil)
	if h.expect(r, 200, ""); r.data()["enabled"] != false || r.data()["invitation_due"] != false {
		t.Fatalf("state in a support session: %s", r.raw)
	}
	h.expect(h.fb(support, "POST", "/invitation", nil), 403, "SUPPORT_SESSION_NOT_ALLOWED")
	h.expect(h.fb(support, "POST", "/usage", map[string]any{"modules": map[string]any{"inbox": 1}}), 204, "")
	if n := h.countRows(`SELECT count(*) FROM member_module_usage`); n != 0 {
		t.Fatal("a support session's use was counted")
	}
}

// An extension that is not installed is never asked about.
func TestFeedbackSkipsMissingExtensions(t *testing.T) {
	h := newHarness(t)
	admin := h.platformAdmin("feedback@messora.test")
	owner, _ := h.setupOwner()
	h.oldAccount("owner@example.com")
	h.feedbackOn(admin)
	h.expect(h.fb(owner, "GET", "/form?kind=module&module=webhooks", nil), 200, "")
	h.ownerExec(`DELETE FROM extension_installations WHERE tenant_id = $1 AND extension_key = 'webhooks'`, h.tenantID)
	h.svc.planDB.Invalidate(h.tenantID)
	r := h.fb(owner, "GET", "", nil)
	if strings.Contains(string(r.raw), `"webhooks"`) {
		t.Fatalf("modules: %s", r.raw)
	}
	h.expect(h.fb(owner, "GET", "/form?kind=module&module=webhooks", nil), 422, "VALIDATION_ERROR")
}

func TestFeedbackPublishing(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	admin := h.platformAdmin("feedback@messora.test")
	owner, _ := h.setupOwner()
	h.oldAccount("owner@example.com")
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: owner, body: map[string]any{"organization_name": "Example Shop"}}), 200, "")
	agent, agentID := h.invite(owner, "agent@example.com", "agent")
	h.oldAccount("agent@example.com")
	publish := func(display, text string) map[string]any {
		f := partOfForm("general", "", 9, map[string]any{"liked": "Everything in one place"})
		f["parts"].([]any)[0].(map[string]any)["publish"] = map[string]any{"version": 1, "display": display, "text": text}
		return f
	}

	// The question is off until an admin turns it on.
	on := map[string]any{"enabled": true, "publish": false}
	h.expect(h.admin(admin, "PUT", "/feedback/settings", map[string]any{"enabled": true, "module": on, "periodic": on, "general": on, "listing": false}), 200, "")
	if r := h.fb(owner, "GET", "/form?kind=general", nil); r.data()["publish"] != nil {
		t.Fatalf("asked to publish: %s", r.raw)
	}
	h.expect(h.fb(owner, "POST", "/responses", publish("anonymous", "Everything in one place")), 409, "FEEDBACK_OFF")
	h.expect(h.fb(owner, "GET", "/form?kind=listing", nil), 409, "FEEDBACK_OFF")
	h.feedbackOn(admin)

	// Word for word, and signed only as the member may.
	h.expect(h.fb(owner, "POST", "/responses", publish("company", "Everything")), 422, "VALIDATION_ERROR")
	h.expect(h.fb(agent, "POST", "/responses", publish("company", "Everything in one place")), 422, "VALIDATION_ERROR")
	h.expect(h.fb(agent, "POST", "/responses", publish("anonymous", "Everything in one place")), 201, "")
	h.expect(h.fb(owner, "POST", "/responses", publish("name_company", "Everything in one place")), 201, "")

	list := func(state string) []any {
		t.Helper()
		r := h.admin(admin, "GET", "/feedback/publications?state="+state, nil)
		h.expect(r, 200, "")
		return r.list()
	}
	ready := list("ready")
	if len(ready) != 2 || ready[0].(map[string]any)["shown_as"] != "Ayşe Owner · Example Shop" || ready[1].(map[string]any)["shown_as"] != "" ||
		ready[0].(map[string]any)["consent_text"] != "May we share your answer on our website?" {
		t.Fatalf("ready: %v", ready)
	}
	ownerQuote, agentQuote := ready[0].(map[string]any)["id"].(string), ready[1].(map[string]any)["id"].(string)
	mark := func(id, state string) resp {
		return h.admin(admin, "PATCH", "/feedback/publications/"+id, map[string]any{"state": state})
	}
	h.expect(mark(ownerQuote, "removed"), 409, "FEEDBACK_NOT_PUBLISHED")
	h.expect(mark(ownerQuote, "published"), 204, "")
	h.expect(mark(agentQuote, "published"), 204, "")

	// Each sees their own; the owner cannot take the agent's back.
	r := h.fb(owner, "GET", "/permissions", nil)
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["published"] != true {
		t.Fatalf("owner's permissions: %s", r.raw)
	}
	h.expect(h.fb(owner, "POST", "/permissions/"+agentQuote+"/withdraw", nil), 404, "")
	h.expect(h.fb(owner, "POST", "/permissions/"+ownerQuote+"/withdraw", nil), 200, "")
	if l := list("to_remove"); len(l) != 1 || l[0].(map[string]any)["id"] != ownerQuote {
		t.Fatalf("to remove: %v", l)
	}
	h.expect(mark(ownerQuote, "published"), 409, "FEEDBACK_PERMISSION_ENDED")
	h.expect(mark(ownerQuote, "removed"), 204, "")
	if len(list("to_remove")) != 0 || len(list("removed")) != 1 {
		t.Fatal("removed")
	}

	// The customers' list: the company's managers only, once, and any of
	// them may take it back.
	h.expect(h.fb(agent, "POST", "/listing", map[string]any{"version": 1, "logo": true}), 403, "FORBIDDEN")
	r = h.fb(owner, "GET", "/form?kind=listing", nil)
	h.expect(r, 200, "")
	if l := r.data()["listing"].(map[string]any); l["company"] != "Example Shop" || l["has_logo"] != false {
		t.Fatalf("listing form: %s", r.raw)
	}
	r = h.fb(owner, "POST", "/listing", map[string]any{"version": 1, "logo": true, "text": "Fewer tools"})
	h.expect(r, 201, "")
	if r.data()["logo"] != false { // there is none to show
		t.Fatalf("listing: %s", r.raw)
	}
	listing := r.data()["id"].(string)
	h.expect(h.fb(owner, "POST", "/listing", map[string]any{"version": 1, "logo": false}), 409, "FEEDBACK_LISTING_EXISTS")
	h.expect(mark(listing, "published"), 204, "")
	manager, _ := h.invite(owner, "second@example.com", "admin")
	r = h.fb(manager, "GET", "/permissions", nil)
	if len(r.list()) != 1 || r.list()[0].(map[string]any)["kind"] != "listing" {
		t.Fatalf("another manager's list: %s", r.raw)
	}
	h.expect(h.fb(manager, "POST", "/permissions/"+listing+"/withdraw", nil), 200, "")
	if len(list("to_remove")) != 1 {
		t.Fatal("the withdrawn listing is still on the website")
	}
	h.expect(mark(listing, "removed"), 204, "")
	if n := h.countRows(`SELECT count(*) FROM platform_audit_logs WHERE action IN ('tenant.feedback_publish', 'tenant.feedback_unpublish', 'platform.feedback_settings_update')`); n != 7 {
		t.Fatalf("%d platform audit entries", n)
	}

	// The account goes, its published text has to come off the website: the
	// platform keeps just that.
	h.expect(h.fb(agent, "POST", "/usage", map[string]any{"modules": map[string]any{"inbox": 1}}), 204, "")
	// Deleted as the platform does it, with the system role's own rights.
	if _, err := h.svc.privacy.Purge(context.Background(), privacy.PurgeRequest{Kind: privacy.PurgeAccount, Target: uuid.MustParse(agentID), Execute: true}); err != nil {
		t.Fatalf("the account's deletion: %v", err)
	}
	if n := h.countRows(`SELECT (SELECT count(*) FROM feedback_responses WHERE created_by = $1) + (SELECT count(*) FROM feedback_publications WHERE user_id = $1)
		+ (SELECT count(*) FROM member_module_usage WHERE user_id = $1) + (SELECT count(*) FROM feedback_preferences WHERE user_id = $1)`, agentID); n != 0 {
		t.Fatalf("%d rows of the deleted account", n)
	}
	gone := list("to_remove")
	if len(gone) != 1 || gone[0].(map[string]any)["id"] != agentQuote || gone[0].(map[string]any)["tenant"] != nil || gone[0].(map[string]any)["text"] != "Everything in one place" {
		t.Fatalf("after the account's deletion: %v", gone)
	}
	r = h.admin(admin, "GET", "/overview", nil)
	if !strings.Contains(string(r.raw), `"feedback_to_remove"`) {
		t.Fatalf("overview: %s", r.raw)
	}
	h.expect(mark(agentQuote, "published"), 404, "")
	h.expect(mark(agentQuote, "removed"), 204, "")
	h.expect(mark(agentQuote, "removed"), 404, "")
}
