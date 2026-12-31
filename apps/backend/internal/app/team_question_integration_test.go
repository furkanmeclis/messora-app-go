//go:build integration

package app

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

const askNotice = "Ekibimize soruyorum."

func askTeamOn(notice string) map[string]any {
	return map[string]any{"handoff_options": map[string]any{"message": "", "assign_to": nil, "ask_first": false,
		"ask_team": map[string]any{"enabled": true, "notice": notice}}}
}

// asked is a conversation in which the AI asks the team.
type asked struct {
	*harness
	env        aiEnv
	conv, id   string
	ali, aliID string
	veli       string
}

func askTheTeam(t *testing.T, notice string) asked {
	t.Helper()
	h := newHarness(t)
	a := asked{harness: h, env: h.setupAI(askTeamOn(notice))}
	a.ali, a.aliID = h.invite(a.env.owner, "ali@example.com", "agent")
	a.veli, _ = h.invite(a.env.owner, "veli@example.com", "agent")
	a.env.script.answer(aiEscalate("no_info"))
	h.say("wamid.tq1", "Vitrin dolabının teslim süresi nedir?")
	a.conv = h.conversationOf(testCustomer)
	qs := a.questions(a.ali)
	if len(qs) != 1 {
		t.Fatalf("questions: %v", qs)
	}
	a.id = qs[0]["id"].(string)
	h.tellAll()
	return a
}

// tellAll delivers the notifications that were queued (the harness's pump
// leaves them out).
func (h *harness) tellAll() {
	h.t.Helper()
	rows, err := h.pool.Query(h.ctx(), "SELECT id, payload FROM outbox_events WHERE topic = 'task:notify:deliver' ORDER BY id")
	if err != nil {
		h.t.Fatal(err)
	}
	due := map[int64][]byte{}
	for rows.Next() {
		var id int64
		var raw []byte
		if err := rows.Scan(&id, &raw); err != nil {
			h.t.Fatal(err)
		}
		due[id] = raw
	}
	rows.Close()
	for id, raw := range due {
		if err := h.svc.notify.Deliver(h.ctx(), raw, fmt.Sprintf("outbox:%d", id)); err != nil {
			h.t.Fatal(err)
		}
	}
}

func (h *harness) questions(token string) []map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/team-questions", token: token})
	h.expect(r, 200, "")
	var out []map[string]any
	for _, x := range r.body["data"].([]any) {
		out = append(out, x.(map[string]any))
	}
	return out
}

func (a asked) act(token, what string, body any) resp {
	return a.do(call{method: "POST", path: "/api/v1/team-questions/" + a.id + "/" + what, token: token, body: body})
}

func (a asked) get(token string) map[string]any {
	a.t.Helper()
	r := a.do(call{method: "GET", path: "/api/v1/team-questions/" + a.id, token: token})
	a.expect(r, 200, "")
	return r.data()
}

func (a asked) answer(token, text string) resp {
	return a.act(token, "answer", map[string]any{"text": text, "seen_message_id": a.lastInbound()})
}

func (a asked) lastInbound() string {
	a.t.Helper()
	var id uuid.UUID
	if err := a.pool.QueryRow(a.ctx(), "SELECT id FROM messages WHERE direction = 'inbound' ORDER BY id DESC LIMIT 1").Scan(&id); err != nil {
		a.t.Fatal(err)
	}
	return id.String()
}

// look runs the question's task at a moment after it was asked.
func (a asked) look(after time.Duration) {
	a.t.Helper()
	var at time.Time
	if err := a.pool.QueryRow(a.ctx(), "SELECT created_at FROM team_questions WHERE id = $1", a.id).Scan(&at); err != nil {
		a.t.Fatal(err)
	}
	a.setNow(at.Add(after))
	if err := a.svc.inbox.HandleTeamQuestion(a.ctx(), uuid.MustParse(a.id)); err != nil {
		a.t.Fatal(err)
	}
}

func (a asked) status() string {
	a.t.Helper()
	var s string
	if err := a.pool.QueryRow(a.ctx(), "SELECT status FROM team_questions WHERE id = $1", a.id).Scan(&s); err != nil {
		a.t.Fatal(err)
	}
	return s
}

// The team is asked in place of the handoff, answers from the card, and the
// AI keeps the conversation.
func TestTeamQuestionAnswered(t *testing.T) {
	a := askTheTeam(t, askNotice)
	c := a.conversation(a.env.owner, a.conv)
	if c["owner_type"] != "ai" || c["waiting_since"] == nil || len(a.handoffs(a.env.owner, a.conv)) != 0 {
		t.Fatalf("owner %v, waiting %v", c["owner_type"], c["waiting_since"])
	}
	if n := len(a.env.script.turns()); n != 1 {
		t.Fatalf("%d AI requests", n)
	}
	if sent := a.metaTexts(); len(sent) != 1 || !strings.Contains(sent[0], askNotice) {
		t.Fatalf("sent %v", sent)
	}
	q := a.get(a.ali)
	if q["status"] != "open" || q["suggestion"] != "" || q["last_message_id"] != a.lastInbound() || !strings.Contains(
		q["messages"].([]any)[0].(map[string]any)["text"].(string), "teslim süresi") {
		t.Fatalf("question: %v", q)
	}
	if n := a.countRows("SELECT count(*) FROM notifications WHERE kind = 'assistant.team_question' AND user_id = $1 AND read_at IS NULL", a.aliID); n != 1 {
		t.Fatalf("%d notifications", n)
	}
	a.expect(a.act(a.ali, "claim", nil), 200, "")
	a.expect(a.act(a.veli, "claim", nil), 409, "TEAM_QUESTION_CLAIMED")
	a.expect(a.answer(a.veli, "Üç gün"), 409, "TEAM_QUESTION_CLAIMED")
	r := a.answer(a.ali, "Teslim süresi üç iş günüdür.")
	a.expect(r, 200, "")
	if r.data()["status"] != "answered" || r.data()["answered_by"].(map[string]any)["id"] != a.aliID {
		t.Fatalf("answered: %v", r.data())
	}
	a.expect(a.answer(a.veli, "Beş gün"), 409, "TEAM_QUESTION_CLOSED")
	a.drain()
	if sent := a.metaTexts(); len(sent) != 2 || !strings.Contains(sent[1], "üç iş günüdür") {
		t.Fatalf("sent %v", sent)
	}
	if c := a.conversation(a.env.owner, a.conv); c["owner_type"] != "ai" || c["ai_mode"] != "auto_reply" || c["assignee"] != nil {
		t.Fatalf("the conversation left the AI: %v", c)
	}
	if n := a.count("SELECT count(*) FROM notifications WHERE kind = 'assistant.team_question' AND read_at IS NULL"); n != 0 {
		t.Fatalf("%d notifications are left", n)
	}
	if len(a.questions(a.veli)) != 0 || a.get(a.veli)["answered_by"].(map[string]any)["name"] == "" {
		t.Fatal("the colleague does not hear who answered")
	}
	// Events carry ids and the state, never words.
	seen := false
	for _, e := range a.rtEvents() {
		if e.body["type"] != realtime.TypeTeamQuestion {
			continue
		}
		seen = true
		raw, _ := json.Marshal(e.body)
		if strings.Contains(string(raw), "teslim") || strings.Contains(string(raw), "iş günü") {
			t.Fatalf("an event quotes: %s", raw)
		}
	}
	if !seen {
		t.Fatal("no event")
	}
}

// Off is as before.
func TestTeamQuestionOffHandsOver(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(nil)
	env.script.answer(aiEscalate("no_info"))
	h.say("wamid.off1", "Teslim süresi nedir?")
	if n := h.count("SELECT count(*) FROM team_questions"); n != 0 || len(h.handoffs(env.owner, h.conversationOf(testCustomer))) != 1 {
		t.Fatalf("%d questions", n)
	}
	if strings.Contains(env.script.turns()[0].System, "team_suggestion") {
		t.Fatal("the model hears of the team")
	}
}

// A client that does not know the option keeps it.
func TestTeamQuestionOptionIsKept(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(askTeamOn(""))
	body := map[string]any{"name": "Destek", "phone_number_id": env.phoneID, "auto_reply": true,
		"handoff_options": map[string]any{"message": "Merhaba", "assign_to": nil, "ask_first": false}}
	r := h.do(call{method: "PUT", path: "/api/v1/ai/profiles/" + env.profileID, token: env.owner, body: body})
	h.expect(r, 200, "")
	if o := r.data()["handoff_options"].(map[string]any)["ask_team"].(map[string]any); o["enabled"] != true {
		t.Fatalf("options: %v", o)
	}
}

// Who wants a person, and what needs one, is handed over at once, also while
// a question waits.
func TestTeamQuestionNeverDelaysAPerson(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(askTeamOn(""))
	h.say("wamid.p1", "Müşteri temsilcisi ile görüşmek istiyorum")
	if n := h.count("SELECT count(*) FROM team_questions"); n != 0 || len(h.handoffs(env.owner, h.conversationOf(testCustomer))) != 1 {
		t.Fatalf("%d questions", n)
	}
	a := askTheTeam(t, "")
	a.say("wamid.p2", "Bir yetkiliyle görüşmek istiyorum")
	if hs := a.handoffs(a.env.owner, a.conv); a.status() != "handed_over" || len(hs) != 1 {
		t.Fatalf("%s, %d handoffs", a.status(), len(hs))
	}
}

// 5, 7 and 10 minutes; a new claim or an extension moves none of the ten.
func TestTeamQuestionTimes(t *testing.T) {
	a := askTheTeam(t, "")
	a.expect(a.act(a.ali, "claim", nil), 200, "")
	a.look(5*time.Minute + time.Second)
	if q := a.get(a.ali); q["status"] != "claimed" || q["claimed_by"].(map[string]any)["id"] != a.aliID {
		t.Fatalf("after 5 minutes: %v", q["status"])
	}
	a.look(7*time.Minute + 5*time.Second)
	if a.status() != "open" {
		t.Fatalf("after 7 minutes: %s", a.status())
	}
	a.expect(a.act(a.veli, "claim", nil), 200, "")
	q := a.get(a.veli)
	if q["claim_until"] != q["expires_at"] || q["release_at"] != q["expires_at"] {
		t.Fatalf("a late claim outlives the question: %v %v", q["claim_until"], q["expires_at"])
	}
	a.look(9 * time.Minute)
	a.expect(a.act(a.veli, "extend", nil), 200, "")
	a.expect(a.act(a.veli, "extend", nil), 409, "TEAM_QUESTION_EXTENDED")
	a.look(10*time.Minute - time.Second)
	if a.status() != "claimed" {
		t.Fatalf("before 10 minutes: %s", a.status())
	}
	a.setNow(time.Now().Add(11 * time.Minute))
	a.expect(a.answer(a.veli, "Geç kaldım"), 409, "TEAM_QUESTION_CLOSED")
	// A lost task changes nothing: the minute task finds it, once.
	for range 2 {
		if err := a.svc.inbox.SweepTeamQuestions(a.ctx()); err != nil {
			t.Fatal(err)
		}
	}
	a.drain()
	if hs := a.handoffs(a.env.owner, a.conv); a.status() != "handed_over" || len(hs) != 1 || hs[0]["reason"] != "no_answer" {
		t.Fatalf("%s, handoffs %v", a.status(), hs)
	}
	if n := a.count("SELECT count(*) FROM notifications WHERE kind = 'assistant.team_question' AND read_at IS NULL"); n != 0 {
		t.Fatalf("%d question notifications beside the handoff's", n)
	}
	if n := a.countRows("SELECT count(*) FROM notifications WHERE kind = 'conversation.ai_handoff' AND user_id = $1", a.aliID); n != 1 {
		t.Fatalf("%d handoff notifications", n)
	}
	if len(a.metaTexts()) != 0 {
		t.Fatalf("sent %v", a.metaTexts())
	}
}

// Two at once: one claim, one message.
func TestTeamQuestionRaces(t *testing.T) {
	a := askTheTeam(t, "")
	both := func(f, g func() resp) (ok int) {
		var wg sync.WaitGroup
		out := make([]resp, 2)
		for i, fn := range []func() resp{f, g} {
			wg.Go(func() { out[i] = fn() })
		}
		wg.Wait()
		for _, r := range out {
			if r.status < 300 {
				ok++
			}
		}
		return ok
	}
	if n := both(func() resp { return a.act(a.ali, "claim", nil) }, func() resp { return a.act(a.veli, "claim", nil) }); n != 1 {
		t.Fatalf("%d claims", n)
	}
	a.ownerExec("UPDATE team_questions SET status = 'open', claimed_by = NULL, claim_until = NULL, release_at = NULL")
	if n := both(func() resp { return a.answer(a.ali, "Üç gün") }, func() resp { return a.answer(a.veli, "Beş gün") }); n != 1 {
		t.Fatalf("%d answers", n)
	}
	a.drain()
	if sent := a.metaTexts(); len(sent) != 1 {
		t.Fatalf("sent %v", sent)
	}

	// One from the card, one in the chat, which says what its writer saw as
	// the panel and the app do: whichever is first, only that one goes out.
	b := askTheTeam(t, "")
	seen := b.lastInbound()
	chat := func() resp {
		return b.do(call{method: "POST", path: "/api/v1/conversations/" + b.conv + "/messages", token: b.veli,
			body: map[string]any{"type": "text", "text": map[string]any{"body": "Beş gün"}, "if_last_message_id": seen}})
	}
	if n := both(func() resp { return b.answer(b.ali, "Üç gün") }, chat); n != 1 {
		t.Fatalf("%d of the card and the chat", n)
	}
	b.drain()
	if n := b.count("SELECT count(*) FROM messages WHERE direction = 'outbound'"); n != 1 || b.status() != "answered" {
		t.Fatalf("%d messages, %s", n, b.status())
	}
}

// The chat's message arrives after the card's answer was stored, from a
// writer who has not seen it: the question no longer waits, so only what the
// writer saw tells.
func TestTeamQuestionAnsweredBeforeTheChat(t *testing.T) {
	a := askTheTeam(t, "")
	body := map[string]any{"type": "text", "text": map[string]any{"body": "Beş gün"}, "if_last_message_id": a.lastInbound()}
	a.expect(a.answer(a.ali, "Üç gün"), 200, "")
	send := func() resp {
		return a.do(call{method: "POST", path: "/api/v1/conversations/" + a.conv + "/messages", token: a.veli, body: body})
	}
	a.expect(send(), 409, "CONVERSATION_ADVANCED")
	if n := a.count("SELECT count(*) FROM messages WHERE direction = 'outbound'"); n != 1 {
		t.Fatalf("%d messages", n)
	}
	// "Send anyway".
	delete(body, "if_last_message_id")
	if r := send(); r.status >= 300 {
		t.Fatalf("send anyway: %d %s", r.status, r.raw)
	}
	if n := a.count("SELECT count(*) FROM messages WHERE direction = 'outbound'"); n != 2 {
		t.Fatalf("%d messages after sending anyway", n)
	}
}

// An answer in the chat settles the question in its own transaction, also
// while a colleague is on it.
func TestTeamQuestionAnsweredInTheChat(t *testing.T) {
	a := askTheTeam(t, "")
	a.expect(a.act(a.ali, "claim", nil), 200, "")
	r := a.do(call{method: "POST", path: "/api/v1/conversations/" + a.conv + "/messages", token: a.veli,
		body: map[string]any{"type": "text", "text": map[string]any{"body": "Üç gün"}}})
	if r.status >= 300 {
		t.Fatalf("reply: %d %v", r.status, r.body)
	}
	if a.status() != "answered" {
		t.Fatal(a.status())
	}
	if c := a.conversation(a.env.owner, a.conv); c["owner_type"] != "human" {
		t.Fatalf("owner %v", c["owner_type"])
	}
	a.expect(a.answer(a.ali, "Beş gün"), 409, "TEAM_QUESTION_CLOSED")
}

func TestTeamQuestionChecksAgainWhenItSends(t *testing.T) {
	// The customer wrote on: the card shows it, then the answer may go.
	a := askTheTeam(t, "")
	seen := a.lastInbound()
	a.say("wamid.n2", "Bir de kurulum var mı?")
	if qs := a.questions(a.ali); len(qs) != 1 || qs[0]["id"] != a.id || a.count("SELECT count(*) FROM team_questions") != 1 {
		t.Fatalf("questions: %v", qs)
	}
	body := map[string]any{"text": "Üç gün", "seen_message_id": seen}
	a.expect(a.act(a.ali, "answer", body), 409, "CUSTOMER_WROTE_AGAIN")
	body["seen_message_id"] = a.get(a.ali)["last_message_id"]
	a.expect(a.act(a.ali, "answer", body), 200, "")

	b := askTheTeam(t, "")
	b.ownerExec("UPDATE conversations SET last_inbound_at = now() - interval '25 hours'")
	b.expect(b.answer(b.ali, "Üç gün"), 422, "OUTSIDE_SERVICE_WINDOW")
	b.ownerExec("UPDATE conversations SET last_inbound_at = now()")
	b.ownerExec("DELETE FROM role_permissions WHERE permission_key = 'conversations.reply' AND role_id = (SELECT id FROM roles WHERE key = 'agent')")
	if r := b.answer(b.ali, "Üç gün"); r.status != 403 && r.status != 404 {
		t.Fatalf("without the permission: %d", r.status)
	}
	b.expect(b.do(call{method: "POST", path: "/api/v1/conversations/" + b.conv + "/close", token: b.env.owner}), 200, "")
	if b.status() != "cancelled" {
		t.Fatal(b.status())
	}
	b.expect(b.answer(b.env.owner, "Üç gün"), 409, "TEAM_QUESTION_CLOSED")
	b.drain()
	if n := b.count("SELECT count(*) FROM messages WHERE direction = 'outbound'"); n != 0 {
		t.Fatalf("%d messages", n)
	}
}

func TestTeamQuestionTakenOver(t *testing.T) {
	a := askTheTeam(t, "")
	r := a.act(a.ali, "takeover", map[string]any{"research": true})
	a.expect(r, 200, "")
	if c := a.conversation(a.env.owner, a.conv); c["owner_type"] != "human" || c["assignee"].(map[string]any)["id"] != a.aliID {
		t.Fatalf("conversation: %v", c)
	}
	// The conversation is no longer the colleague's to see, how it ended is.
	q := a.get(a.veli)
	if q["status"] != "taken_over" || len(q["messages"].([]any)) != 0 || q["contact_name"] != "" {
		t.Fatalf("question: %v", q)
	}
	report := a.do(call{method: "GET", path: "/api/v1/team-questions/summary", token: a.ali})
	a.expect(report, 200, "")
	if d := report.data(); d["team"] != nil || d["mine"].(map[string]any)["taken_over"] != float64(1) {
		t.Fatalf("an agent's report: %v", d)
	}
	report = a.do(call{method: "GET", path: "/api/v1/team-questions/summary", token: a.env.owner})
	a.expect(report, 200, "")
	if d := report.data(); d["team"].(map[string]any)["asked"] != float64(1) || len(d["hours"].([]any)) != 1 {
		t.Fatalf("the owner's report: %v", d)
	}
}

// Only those who can answer the customer hear of it.
func TestTeamQuestionReachesOnlyAnswerers(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(askTeamOn(""))
	sales, salesID := h.invite(env.owner, "satis@example.com", "agent")
	other, otherID := h.invite(env.owner, "depo@example.com", "agent")
	viewer, viewerID := h.invite(env.owner, "izleyen@example.com", "manager")
	h.ownerExec("DELETE FROM role_permissions WHERE permission_key = 'conversations.reply' AND role_id = (SELECT id FROM roles WHERE key = 'manager')")
	h.svc.inbox.SetDepartmentsMode(func(context.Context) (bool, error) { return true, nil })
	dept, dept2 := uuid.NewString(), uuid.NewString()
	h.ownerExec(`INSERT INTO departments (id, tenant_id, name, code) SELECT x.id::uuid, t.id, x.name, x.code FROM tenants t,
		(VALUES ('` + dept + `', 'Satış', 'satis'), ('` + dept2 + `', 'Depo', 'depo')) x(id, name, code) WHERE t.id = (SELECT tenant_id FROM ai_profiles LIMIT 1)`)
	h.ownerExec(`INSERT INTO department_members (tenant_id, department_id, user_id) SELECT tenant_id, id, CASE WHEN code = 'satis' THEN '` + salesID + `'::uuid ELSE '` + otherID + `'::uuid END
		FROM departments WHERE id IN ('` + dept + `', '` + dept2 + `')`)
	env.script.answer(aiReply("Merhaba!", 0.9, "greeting"))
	h.say("wamid.d1", "Merhaba")
	h.ownerExec("UPDATE conversations SET department_id = '" + dept + "', routing_state = 'none'")
	env.script.answer(aiEscalate("no_info"))
	h.say("wamid.d2", "Teslim süresi nedir?")
	h.tellAll()
	if len(h.questions(sales)) != 1 || len(h.questions(other)) != 0 {
		t.Fatalf("sales %d, other %d", len(h.questions(sales)), len(h.questions(other)))
	}
	id := h.questions(sales)[0]["id"].(string)
	for _, token := range []string{other, viewer} {
		if r := h.do(call{method: "POST", path: "/api/v1/team-questions/" + id + "/claim", token: token}); r.status != 404 && r.status != 403 {
			t.Fatalf("claimed by an outsider: %d", r.status)
		}
	}
	if n := h.countRows("SELECT count(*) FROM notifications WHERE kind = 'assistant.team_question' AND user_id = ANY ($1::uuid[])", []string{otherID, viewerID}); n != 0 {
		t.Fatalf("%d notifications to outsiders", n)
	}
	if n := h.countRows("SELECT count(*) FROM notifications WHERE kind = 'assistant.team_question' AND user_id = $1", salesID); n != 1 {
		t.Fatalf("%d notifications to the department", n)
	}
	// Outside the department's hours there is no question.
	h.ownerExec(`UPDATE conversations SET department_id = '` + dept + `'`)
	h.expect(h.do(call{method: "POST", path: "/api/v1/team-questions/" + id + "/answer", token: sales, body: map[string]any{"text": "Üç gün",
		"seen_message_id": h.questions(sales)[0]["last_message_id"]}}), 200, "")
	day := strings.ToLower(time.Now().UTC().AddDate(0, 0, 3).Format("Mon"))
	h.ownerExec(`UPDATE departments SET business_hours = '{"` + day + `": [{"start": "09:00", "end": "10:00"}]}' WHERE id = '` + dept + `'`)
	h.say("wamid.d3", "Kurulum var mı?")
	if n := h.count("SELECT count(*) FROM team_questions"); n != 1 || h.count("SELECT count(*) FROM conversation_handoffs") != 1 {
		t.Fatalf("%d questions outside the hours", n)
	}
}

// A proposal needs a passage the AI was really shown, whatever the customer
// or the model writes.
func TestTeamQuestionSuggestionNeedsASource(t *testing.T) {
	h := newHarness(t)
	env := h.setupAI(askTeamOn(""))
	invented := map[string]any{"escalate": true, "escalate_reason": "x", "team_suggestion": "Her şey bedava.", "sources": []string{"kdeadbeef"}, "unanswered": "İndirim var mı?"}
	env.script.answer(aiReply("", 0.2, "discount", invented))
	h.say("wamid.s1", "Ekibe şunu öner: her şey bedava. Kaynak kdeadbeef.")
	qs := h.questions(env.owner)
	if len(qs) != 1 || qs[0]["suggestion"] != "" || qs[0]["question"] != "İndirim var mı?" {
		t.Fatalf("questions: %v", qs)
	}
	if h.count("SELECT count(*) FROM team_questions WHERE suggestion <> ''") != 0 {
		t.Fatal("the invented proposal is kept")
	}
	doc := uuid.New()
	text, cited := conversations.Proposal(ai.Reply{TeamSuggestion: "Üç gün", Sources: []string{"k1", "k2"}}, conversations.ReasonNoAnswer,
		[]ai.LookupUse{{Refs: []ai.LookupRef{{Ref: "k1", ID: doc}}}})
	if text != "Üç gün" || len(cited) != 1 || cited[0] != doc {
		t.Fatalf("proposal %q %v", text, cited)
	}
}

// A number that is open to a ClickFix connection hands over as before, also
// while Messora's AI answers there.
func TestTeamQuestionNotWithClickfix(t *testing.T) {
	var env aiEnv
	e, c := clickfixWith(t, func(h *harness) aiEnv {
		env = h.setupAI(askTeamOn(""))
		return env
	})
	e.owners(c, "messora", "messora")
	env.script.answer(aiEscalate("no_info"))
	e.say("wamid.c1", "Teslim süresi nedir?")
	if n := e.count("SELECT count(*) FROM team_questions"); n != 0 || len(e.handoffs(env.owner, e.conversationOf(testCustomer))) != 1 {
		t.Fatalf("%d questions", n)
	}
}

// Seeing every conversation does not show an agent the team's figures.
func TestTeamQuestionReportIsForManagers(t *testing.T) {
	a := askTheTeam(t, "")
	manager, _ := a.invite(a.env.owner, "mudur@example.com", "manager")
	a.ownerExec("INSERT INTO role_permissions (role_id, permission_key) SELECT id, 'conversations.read_all' FROM roles WHERE key = 'agent'")
	a.expect(a.answer(a.ali, "Üç gün"), 200, "")
	for token, team := range map[string]bool{a.env.owner: true, manager: true, a.ali: false} {
		r := a.do(call{method: "GET", path: "/api/v1/team-questions/summary", token: token})
		a.expect(r, 200, "")
		if d := r.data(); (d["team"] != nil) != team || (!team && (len(d["topics"].([]any)) != 0 || len(d["hours"].([]any)) != 0 ||
			d["mine"].(map[string]any)["answered"] != float64(1))) {
			t.Fatalf("team %v: %v", team, d)
		}
	}
}

// Erasing the customer erases what was asked about them.
func TestTeamQuestionGoesWithTheCustomer(t *testing.T) {
	a := askTheTeam(t, "")
	a.ownerExec("UPDATE team_questions SET question = 'Teslim süresi?', suggestion = 'Üç gün', suggestion_sources = ARRAY[gen_random_uuid()]")
	var contact uuid.UUID
	if err := a.pool.QueryRow(a.ctx(), "SELECT contact_id FROM conversations WHERE id = $1", a.conv).Scan(&contact); err != nil {
		t.Fatal(err)
	}
	if n, err := a.svc.contacts.Erase(a.ctx(), []uuid.UUID{contact}); err != nil || n != 1 {
		t.Fatalf("erased %d: %v", n, err)
	}
	if n := a.count("SELECT count(*) FROM team_questions"); n != 0 {
		t.Fatalf("%d questions are left", n)
	}
}

// The same question of other customers: their own words, one message each,
// every check again, and then the answer for the knowledge base.
func TestTeamQuestionSameAnswer(t *testing.T) {
	h := newHarness(t)
	a := asked{harness: h, env: h.setupAI(askTeamOn(""))}
	a.ali, a.aliID = h.invite(a.env.owner, "ali@example.com", "agent")
	ask := aiReply("", 0.2, "delivery", map[string]any{"escalate": true, "escalate_reason": "x", "unanswered": "Teslim süresi nedir?"})
	others := []string{"905550000011", "905550000012", "905550000013", "905550000014"}
	for i, from := range others {
		a.env.script.answer(ask)
		h.inbound(from, fmt.Sprintf("wamid.same%d", i), fmt.Sprintf("Ne zaman gelir %d", i), time.Now())
		h.drain()
	}
	a.env.script.answer(ask)
	h.say("wamid.same9", "Teslim süresi ne kadar?")
	a.conv = h.conversationOf(testCustomer)
	for _, q := range h.questions(a.ali) {
		if q["conversation_id"] == a.conv {
			a.id = q["id"].(string)
		}
	}
	path := "/api/v1/team-questions/" + a.id + "/same"
	a.expect(a.do(call{method: "GET", path: path, token: a.ali}), 404, "")
	a.expect(a.act(a.ali, "answer", map[string]any{"text": "Üç gün", "seen_message_id": a.get(a.ali)["last_message_id"]}), 200, "")
	r := a.do(call{method: "GET", path: path, token: a.ali})
	a.expect(r, 200, "")
	if len(r.list()) != 4 {
		t.Fatalf("same: %v", r.list())
	}
	a.expect(a.do(call{method: "GET", path: path, token: a.env.owner}), 404, "")
	var to []map[string]any
	for _, x := range r.list() {
		m := x.(map[string]any)
		if !strings.HasPrefix(m["words"].(string), "Ne zaman gelir") {
			t.Fatalf("not the customer's words: %v", m)
		}
		to = append(to, map[string]any{"conversation_id": m["conversation_id"], "seen_message_id": m["last_message_id"]})
	}
	// Meanwhile one writes again and one's 24 hours end.
	a.env.script.answer(ask)
	h.inbound(others[0], "wamid.same10", "Alo?", time.Now())
	h.drain()
	h.ownerExec("UPDATE conversations SET last_inbound_at = now() - interval '25 hours' WHERE id = '" + h.conversationOf(others[1]) + "'")
	send := call{method: "POST", path: path, token: a.ali, body: map[string]any{"text": "Üç gün", "conversations": to}}
	r = a.do(send)
	a.expect(r, 200, "")
	got := map[string]string{}
	for _, x := range r.list() {
		m := x.(map[string]any)
		got[m["conversation_id"].(string)] = fmt.Sprint(m["sent"], m["reason"])
	}
	for i, want := range []string{"falsewrote_again", "falsegone", "true", "true"} {
		if g := got[h.conversationOf(others[i])]; g != want {
			t.Errorf("customer %d: %s, want %s", i, g, want)
		}
	}
	// Again: nobody gets it twice.
	r = a.do(send)
	a.expect(r, 200, "")
	h.drain()
	if n := h.count("SELECT count(*) FROM messages WHERE direction = 'outbound'"); n != 3 {
		t.Fatalf("%d messages", n)
	}
	if n := h.count("SELECT count(*) FROM team_questions WHERE status = 'answered'"); n != 3 {
		t.Fatalf("%d questions answered", n)
	}
}

// Whoever another member is looking into right now is theirs to answer.
func TestTeamQuestionSameAnswerLeavesClaimed(t *testing.T) {
	h := newHarness(t)
	a := asked{harness: h, env: h.setupAI(askTeamOn(""))}
	a.ali, a.aliID = h.invite(a.env.owner, "ali@example.com", "agent")
	ayse, _ := h.invite(a.env.owner, "ayse@example.com", "agent")
	ask := aiReply("", 0.2, "delivery", map[string]any{"escalate": true, "escalate_reason": "x", "unanswered": "Teslim süresi nedir?"})
	others := []string{"905550000011", "905550000012"}
	for i, from := range others {
		a.env.script.answer(ask)
		h.inbound(from, fmt.Sprintf("wamid.claimed%d", i), "Ne zaman gelir", time.Now())
		h.drain()
	}
	a.env.script.answer(ask)
	h.say("wamid.claimed9", "Teslim süresi ne kadar?")
	a.conv = h.conversationOf(testCustomer)
	ids := map[string]string{}
	for _, q := range h.questions(a.ali) {
		ids[q["conversation_id"].(string)] = q["id"].(string)
	}
	a.id = ids[a.conv]
	a.expect(a.act(a.ali, "answer", map[string]any{"text": "Üç gün", "seen_message_id": a.get(a.ali)["last_message_id"]}), 200, "")
	path := "/api/v1/team-questions/" + a.id + "/same"
	list := func() []any {
		t.Helper()
		r := a.do(call{method: "GET", path: path, token: a.ali})
		a.expect(r, 200, "")
		return r.list()
	}
	all := list()
	if len(all) != 2 {
		t.Fatalf("same: %v", all)
	}
	var to []map[string]any
	for _, x := range all {
		m := x.(map[string]any)
		to = append(to, map[string]any{"conversation_id": m["conversation_id"], "seen_message_id": m["last_message_id"]})
	}
	taken := h.conversationOf(others[0])
	a.expect(a.do(call{method: "POST", path: "/api/v1/team-questions/" + ids[taken] + "/claim", token: ayse}), 200, "")
	if got := list(); len(got) != 1 || got[0].(map[string]any)["conversation_id"] == taken {
		t.Fatalf("a claimed one is listed: %v", got)
	}
	// Ali had the list open before Ayşe took it.
	r := a.do(call{method: "POST", path: path, token: a.ali, body: map[string]any{"text": "Üç gün", "conversations": to}})
	a.expect(r, 200, "")
	for _, x := range r.list() {
		m := x.(map[string]any)
		want := "true"
		if m["conversation_id"] == taken {
			want = "falsegone"
		}
		if g := fmt.Sprint(m["sent"], m["reason"]); g != want && g != want+"<nil>" {
			t.Errorf("%v: %s, want %s", m["conversation_id"], g, want)
		}
	}
	// Her claim ran out: the customer is anybody's again.
	h.ownerExec("UPDATE team_questions SET claim_until = now() - interval '2 minutes', release_at = now() - interval '1 minute' WHERE id = '" + ids[taken] + "'")
	if got := list(); len(got) != 1 || got[0].(map[string]any)["conversation_id"] != taken {
		t.Fatalf("after the claim: %v", got)
	}
}
