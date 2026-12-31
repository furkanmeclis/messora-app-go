//go:build integration

package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// office is a workspace whose members ask each other: the asker (owner),
// Mehmet, who sees unassigned conversations, and Ayşe.
type office struct {
	*harness
	env                    aiEnv
	owner, mehmet, ayse    string
	mehmetID, ayseID, chat string
	ownerID, providerID    string
}

func openOffice(t *testing.T) office {
	t.Helper()
	h := newHarness(t)
	o := office{harness: h, env: h.setupAI(nil)}
	o.owner = o.env.owner
	o.mehmet, o.mehmetID = h.invite(o.owner, "mehmet@example.com", "agent")
	o.ayse, o.ayseID = h.invite(o.owner, "ayse@example.com", "agent")
	h.ownerExec("UPDATE users SET name = 'Mehmet Kaya' WHERE id = $1", o.mehmetID)
	h.ownerExec("UPDATE users SET name = 'Ayşe Demir' WHERE id = $1", o.ayseID)
	me := h.do(call{method: "GET", path: "/api/v1/me", token: o.owner})
	h.expect(me, 200, "")
	o.ownerID = me.data()["user"].(map[string]any)["id"].(string)
	if err := h.owner.QueryRow(h.ctx(), "SELECT id::text FROM platform_ai_providers LIMIT 1").Scan(&o.providerID); err != nil {
		t.Fatal(err)
	}
	r := h.do(call{method: "POST", path: "/api/v1/assistant/threads", token: o.owner, body: map[string]any{}})
	h.expect(r, 201, "")
	o.chat = r.data()["id"].(string)
	return o
}

func (o office) ask(body map[string]any) resp {
	o.t.Helper()
	b := map[string]any{"colleague_id": o.mehmetID, "thread_id": o.chat, "question": "Bu ürün ne zaman gelir?"}
	for k, v := range body {
		b[k] = v
	}
	return o.do(call{method: "POST", path: "/api/v1/colleague-questions", token: o.owner, body: b})
}

func (o office) asked(body map[string]any) string {
	o.t.Helper()
	r := o.ask(body)
	o.expect(r, 201, "")
	return r.data()["id"].(string)
}

func (o office) act(token, id, what string, body any) resp {
	return o.do(call{method: "POST", path: "/api/v1/colleague-questions/" + id + "/" + what, token: token, body: body})
}

func (o office) read(token, id string) map[string]any {
	o.t.Helper()
	r := o.do(call{method: "GET", path: "/api/v1/colleague-questions/" + id, token: token})
	o.expect(r, 200, "")
	return r.data()
}

func (o office) mine(token string) []any {
	o.t.Helper()
	r := o.do(call{method: "GET", path: "/api/v1/colleague-questions", token: token})
	o.expect(r, 200, "")
	return r.list()
}

// told counts what a member was notified of.
func (o office) told(kind notify.Kind, userID string) int {
	o.t.Helper()
	o.tellAll()
	return o.countRows("SELECT count(*) FROM notifications WHERE kind = $1 AND user_id = $2", string(kind), userID)
}

// look runs the question's task at a moment.
func (o office) look(id string, at time.Time) {
	o.t.Helper()
	o.svc.colleagues.SetClock(func() time.Time { return at })
	if err := o.svc.colleagues.Look(o.ctx(), uuid.MustParse(id)); err != nil {
		o.t.Fatal(err)
	}
}

func (o office) times(id string) (remind, end time.Time) {
	o.t.Helper()
	if err := o.pool.QueryRow(o.ctx(), "SELECT remind_at, expires_at FROM colleague_questions WHERE id = $1", id).Scan(&remind, &end); err != nil {
		o.t.Fatal(err)
	}
	return
}

func TestColleagueAnswers(t *testing.T) {
	o := openOffice(t)
	id := o.asked(nil)
	if again := o.asked(nil); again != id {
		t.Fatal("the same question went twice")
	}
	if n := o.told(notify.AssistantColleagueQuestion, o.mehmetID); n != 0 {
		t.Fatal("Mehmet is here: the card is enough")
	}
	got := o.mine(o.mehmet)
	if len(got) != 1 || got[0].(map[string]any)["mine"] != false || got[0].(map[string]any)["thread_id"] != nil {
		t.Fatalf("Mehmet's list: %v", got)
	}
	// Nobody else: not a third member, and the asker cannot answer.
	if l := o.mine(o.ayse); len(l) != 0 {
		t.Fatalf("Ayşe reads: %v", l)
	}
	o.expect(o.do(call{method: "GET", path: "/api/v1/colleague-questions/" + id, token: o.ayse}), 404, "")
	o.expect(o.act(o.ayse, id, "answer", map[string]any{"text": "Yarın"}), 404, "")
	o.expect(o.act(o.owner, id, "answer", map[string]any{"text": "Yarın"}), 404, "")
	o.expect(o.act(o.mehmet, id, "withdraw", nil), 404, "")
	o.expect(o.act(o.mehmet, id, "answer", map[string]any{"text": "  "}), 422, "")
	o.expect(o.act(o.mehmet, id, "answer", map[string]any{"text": "Salı günü gelir"}), 200, "")
	o.expect(o.act(o.mehmet, id, "answer", map[string]any{"text": "Çarşamba"}), 409, "COLLEAGUE_QUESTION_CLOSED")
	if n := o.told(notify.AssistantColleagueAnswer, o.ownerID); n != 0 {
		t.Fatal("the asker is here: the chat is enough")
	}
	if a := o.read(o.owner, id); a["answer"] != "Salı günü gelir" || a["status"] != "answered" || a["seen"] != false || a["thread_id"] != o.chat {
		t.Fatalf("answer: %v", a)
	}
	o.expect(o.do(call{method: "POST", path: "/api/v1/colleague-questions/seen", token: o.owner, body: map[string]any{"thread_id": o.chat}}), 204, "")
	if l := o.mine(o.owner); len(l) != 0 {
		t.Fatalf("read already: %v", l)
	}
	r := o.do(call{method: "GET", path: "/api/v1/colleague-questions?thread_id=" + o.chat, token: o.owner})
	if len(r.list()) != 1 {
		t.Fatalf("the chat keeps it: %s", r.raw)
	}
	// The audit log says that it was asked, never what.
	if n := o.count("SELECT count(*) FROM audit_logs WHERE changes::text LIKE '%ürün%' OR changes::text LIKE '%Salı%'"); n != 0 {
		t.Fatal("the audit log holds the words")
	}
}

func TestColleagueDoesNotKnow(t *testing.T) {
	o := openOffice(t)
	id := o.asked(nil)
	o.expect(o.act(o.owner, id, "forward", nil), 409, "COLLEAGUE_NOBODY_NAMED")
	o.expect(o.act(o.mehmet, id, "unknown", map[string]any{"suggested_id": o.mehmetID}), 422, "")
	o.expect(o.act(o.mehmet, id, "unknown", map[string]any{"suggested_id": uuid.NewString()}), 404, "")
	o.expect(o.act(o.mehmet, id, "unknown", map[string]any{"suggested_id": o.ayseID}), 200, "")
	if l := o.mine(o.ayse); len(l) != 0 {
		t.Fatal("nothing goes to Ayşe by itself")
	}
	if s := o.read(o.owner, id)["suggested"].(map[string]any); s["name"] != "Ayşe Demir" {
		t.Fatalf("suggested: %v", s)
	}
	o.expect(o.act(o.owner, id, "forward", nil), 201, "")
	if l := o.mine(o.ayse); len(l) != 1 || l[0].(map[string]any)["question"] != "Bu ürün ne zaman gelir?" {
		t.Fatalf("Ayşe's list: %v", l)
	}
	// Somebody who knows nobody else.
	id = o.asked(map[string]any{"question": "Fatura nerede?"})
	o.expect(o.act(o.mehmet, id, "unknown", map[string]any{}), 200, "")
	if q := o.read(o.owner, id); q["status"] != "unknown" || q["suggested"] != nil {
		t.Fatalf("unknown: %v", q)
	}
}

// Two people with one name are both found, with what tells them apart.
func TestColleaguesOfOneName(t *testing.T) {
	o := openOffice(t)
	_, second := o.invite(o.owner, "mehmet2@example.com", "manager")
	o.ownerExec("UPDATE users SET name = 'Mehmet Çelik' WHERE id = $1", second)
	find := func(q string) []any {
		t.Helper()
		r := o.do(call{method: "GET", path: "/api/v1/colleagues?q=" + q, token: o.owner})
		o.expect(r, 200, "")
		return r.list()
	}
	if l := find("mehmet"); len(l) != 2 || l[0].(map[string]any)["role"] == l[1].(map[string]any)["role"] {
		t.Fatalf("mehmet: %v", l)
	}
	if l := find("mehmet%20celik"); len(l) != 1 || l[0].(map[string]any)["id"] != second {
		t.Fatalf("mehmet celik: %v", l)
	}
	if strings.Contains(string(o.do(call{method: "GET", path: "/api/v1/colleagues", token: o.owner}).raw), "@example.com") {
		t.Fatal("the list holds e-mail addresses")
	}
	o.ownerExec("UPDATE tenant_memberships SET status = 'disabled' WHERE user_id = $1", second)
	if l := find("mehmet"); len(l) != 1 {
		t.Fatalf("a disabled member: %v", l)
	}
	o.expect(o.ask(map[string]any{"colleague_id": second}), 404, "")
}

func TestColleagueReminderAndEnd(t *testing.T) {
	o := openOffice(t)
	o.used(o.mehmetID, time.Hour)
	id := o.asked(nil)
	if n := o.told(notify.AssistantColleagueQuestion, o.mehmetID); n != 1 {
		t.Fatalf("Mehmet is away: %d notices", n)
	}
	if n := o.countRows("SELECT count(*) FROM notifications WHERE title LIKE '%ürün%' OR body LIKE '%ürün%'"); n != 0 {
		t.Fatal("the notice holds the question")
	}
	remind, end := o.times(id)
	if d := end.Sub(remind); d != 3*time.Hour {
		t.Fatalf("remind %v, end %v", remind, end)
	}
	o.look(id, remind.Add(-time.Second))
	if n := o.told(notify.AssistantColleagueQuestion, o.mehmetID); n != 1 {
		t.Fatal("reminded too early")
	}
	for range 2 { // the task and the sweep
		o.look(id, remind)
	}
	if n := o.told(notify.AssistantColleagueQuestion, o.mehmetID); n != 2 {
		t.Fatalf("reminded once: %d notices", n)
	}
	ownerID := o.ownerID
	o.used(ownerID, time.Hour)
	o.svc.colleagues.SetClock(func() time.Time { return end })
	if err := o.svc.colleagues.Sweep(o.ctx()); err != nil {
		t.Fatal(err)
	}
	if n := o.told(notify.AssistantColleagueAnswer, ownerID); n != 1 {
		t.Fatalf("the asker is away: %d notices", n)
	}
	if n := o.countRows("SELECT count(*) FROM notifications WHERE kind = 'assistant.colleague_question' AND read_at IS NULL"); n != 0 {
		t.Fatal("the notices of an ended question stay unread")
	}
	if q := o.read(o.owner, id); q["status"] != "expired" || q["reminded"] != true {
		t.Fatalf("ended: %v", q)
	}
	o.expect(o.act(o.mehmet, id, "answer", map[string]any{"text": "Geç kaldım"}), 409, "COLLEAGUE_QUESTION_CLOSED")
}

// Quiet hours hold the limits up: nobody is reminded at night, and the time
// to answer is time awake.
func TestColleagueQuietHours(t *testing.T) {
	o := openOffice(t)
	o.expect(o.do(call{method: "PUT", path: "/api/v1/me/notification-preferences", token: o.mehmet, body: map[string]any{
		"events": []any{}, "quiet_hours": map[string]any{"enabled": true, "start": "22:00", "end": "08:00"}}}), 200, "")
	o.ownerExec("UPDATE users SET timezone = 'Europe/Istanbul' WHERE id = $1", o.mehmetID)
	loc, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		t.Fatal(err)
	}
	at := time.Date(2027, 1, 5, 21, 30, 0, 0, loc)
	o.svc.colleagues.SetClock(func() time.Time { return at })
	remind, end := o.times(o.asked(nil))
	if want := time.Date(2027, 1, 6, 8, 30, 0, 0, loc); !remind.Equal(want) || !end.Equal(want.Add(3*time.Hour)) {
		t.Fatalf("remind %v, end %v", remind.In(loc), end.In(loc))
	}
}

func TestColleagueRefusesAndWithdraw(t *testing.T) {
	o := openOffice(t)
	set := func(on bool) {
		t.Helper()
		r := o.do(call{method: "PUT", path: "/api/v1/colleague-questions/settings", token: o.mehmet, body: map[string]any{"takes_questions": on}})
		o.expect(r, 200, "")
		if r.data()["takes_questions"] != on {
			t.Fatalf("setting: %s", r.raw)
		}
	}
	id := o.asked(nil)
	set(false)
	o.expect(o.ask(map[string]any{"question": "Başka soru"}), 409, "COLLEAGUE_TAKES_NO_QUESTIONS")
	if l := o.mine(o.mehmet); len(l) != 1 {
		t.Fatal("what waited before stays")
	}
	set(true)
	o.asked(map[string]any{"question": "Başka soru"})
	o.expect(o.act(o.owner, id, "withdraw", nil), 200, "")
	if l := o.mine(o.mehmet); len(l) != 1 {
		t.Fatalf("a withdrawn question is there: %v", l)
	}
	o.expect(o.act(o.mehmet, id, "answer", map[string]any{"text": "Salı"}), 409, "COLLEAGUE_QUESTION_CLOSED")
	// The chat is deleted: what waits goes with it.
	o.expect(o.do(call{method: "DELETE", path: "/api/v1/assistant/threads/" + o.chat, token: o.owner}), 204, "")
	if l := o.mine(o.mehmet); len(l) != 0 || o.count("SELECT count(*) FROM colleague_questions") != 0 {
		t.Fatalf("questions of a deleted chat: %v", l)
	}
	o.expect(o.ask(nil), 404, "")
	o.expect(o.ask(map[string]any{"colleague_id": o.ownerID}), 422, "")
}

// A colleague gets nothing of a customer they may not see: when it is asked,
// and when they lose the right in between.
func TestColleagueSeesCustomerOnlyWithRight(t *testing.T) {
	o := openOffice(t)
	o.inbound(testCustomer, "wamid.cq1", "Gizli sipariş notu", time.Now())
	conv := o.conversationOf(testCustomer)
	about := map[string]any{"conversation_id": conv}
	id := o.asked(about)
	q := o.read(o.mehmet, id)
	if q["customer"].(map[string]any)["conversation_id"] != conv || q["customer_hidden"] != false {
		t.Fatalf("Mehmet sees unassigned conversations: %v", q)
	}
	// It becomes Ayşe's: Mehmet's card keeps the question only.
	o.ownerExec("UPDATE conversations SET assignee_id = $2 WHERE id = $1", conv, o.ayseID)
	r := o.do(call{method: "GET", path: "/api/v1/colleague-questions", token: o.mehmet})
	o.expect(r, 200, "")
	for _, secret := range []string{conv, "Customer", testCustomer, "Gizli"} {
		if strings.Contains(string(r.raw), secret) {
			t.Fatalf("Mehmet's card holds %q: %s", secret, r.raw)
		}
	}
	if q := o.read(o.mehmet, id); q["customer"] != nil || q["customer_hidden"] != true || q["question"] != "Bu ürün ne zaman gelir?" {
		t.Fatalf("after the right went: %v", q)
	}
	o.expect(o.ask(map[string]any{"conversation_id": conv, "question": "Peki bu?"}), 409, "COLLEAGUE_CANNOT_SEE_CUSTOMER")
	r = o.do(call{method: "GET", path: "/api/v1/colleagues?conversation_id=" + conv, token: o.owner})
	o.expect(r, 200, "")
	for _, x := range r.list() {
		c := x.(map[string]any)
		if want := c["id"] == o.ayseID; c["sees_customer"] != want {
			t.Errorf("%v sees the customer: %v", c["name"], c["sees_customer"])
		}
	}
	// Named by Mehmet, asked by the owner: Ayşe may see the customer.
	o.expect(o.act(o.mehmet, id, "unknown", map[string]any{"suggested_id": o.ayseID}), 200, "")
	f := o.act(o.owner, id, "forward", nil)
	o.expect(f, 201, "")
	if q := o.read(o.ayse, f.data()["id"].(string)); q["customer"] == nil {
		t.Fatalf("Ayşe's card: %v", q)
	}
	// Somebody without the right cannot ask about them either.
	mr := o.do(call{method: "POST", path: "/api/v1/assistant/threads", token: o.mehmet, body: map[string]any{}})
	o.expect(o.do(call{method: "POST", path: "/api/v1/colleague-questions", token: o.mehmet, body: map[string]any{
		"colleague_id": o.ayseID, "thread_id": mr.data()["id"], "question": "Kim bu?", "conversation_id": conv}}), 404, "")
	// Another member's chat is not theirs to use.
	o.expect(o.do(call{method: "POST", path: "/api/v1/colleague-questions", token: o.mehmet, body: map[string]any{
		"colleague_id": o.ayseID, "thread_id": o.chat, "question": "Merhaba"}}), 404, "")
}

// Two contacts are one person: a question about the conversation that is folded
// goes on with the one that is kept.
func TestColleagueQuestionSurvivesMerge(t *testing.T) {
	o := openOffice(t)
	const other = "905550000021"
	o.inbound(testCustomer, "wamid.mq1", "Merhaba", time.Now())
	o.inbound(other, "wamid.mq2", "Merhaba yine", time.Now())
	kept, dropped := o.conversationOf(testCustomer), o.conversationOf(other)
	id := o.asked(map[string]any{"conversation_id": dropped})
	o.expect(o.act(o.mehmet, o.asked(map[string]any{"conversation_id": dropped, "question": "Biten soru"}), "answer", map[string]any{"text": "Salı"}), 200, "")
	contact := func(phone string) string {
		return o.str("SELECT id::text FROM contacts WHERE phone_e164 = $1", "+"+phone)
	}
	o.mergeContacts(contact(testCustomer), contact(other))
	if n := o.countRows("SELECT count(*) FROM conversations WHERE id = $1", dropped); n != 0 {
		t.Fatal("the conversation was not folded")
	}
	if n := o.countRows("SELECT count(*) FROM colleague_questions WHERE conversation_id = $1", kept); n != 2 {
		t.Fatalf("%d questions after the merge", n)
	}
	q := o.read(o.mehmet, id)
	if q["status"] != "waiting" || q["customer"].(map[string]any)["conversation_id"] != kept {
		t.Fatalf("Mehmet's card: %v", q)
	}
	o.expect(o.act(o.mehmet, id, "answer", map[string]any{"text": "Yarın"}), 200, "")
}

// The questions go with either of the two, and with the workspace alone.
func TestColleagueQuestionsGoWithAMember(t *testing.T) {
	o := openOffice(t)
	o.asked(nil)
	o.asked(map[string]any{"colleague_id": o.ayseID})
	other := o.tenant("colleagueother")
	other.ownerSession("owner@colleagueother.test", "Other")
	if n := other.count("SELECT count(*) FROM colleague_questions"); n != 0 {
		t.Fatal("another workspace reads them")
	}
	o.ownerExec("DELETE FROM users WHERE id = $1", o.mehmetID)
	if n := o.count("SELECT count(*) FROM colleague_questions"); n != 1 {
		t.Fatalf("%d questions after the colleague went", n)
	}
	o.ownerExec("DELETE FROM assistant_threads")
	if n := o.count("SELECT count(*) FROM colleague_questions"); n != 0 {
		t.Fatalf("%d questions after the asker's chat went", n)
	}
}

// Ora sends the member's own words after their approval, refuses others, and
// reads the answer in the same chat.
func TestOraAsksAColleague(t *testing.T) {
	o := openOffice(t)
	o.expect(o.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{
		"assistant": map[string]any{"provider_id": o.providerID, "model": "fake-small"}}}), 200, "")
	question := "bu ürün ne zaman gelir"
	var last ai.Request
	o.svc.ai.SetFakeScript(func(_ context.Context, req ai.Request) (ai.Response, error) {
		last = req
		usage := ai.Usage{InputTokens: 10, OutputTokens: 10}
		if tail := req.Messages[len(req.Messages)-1]; tail.Role == ai.RoleTool || !strings.HasPrefix(tail.Text, "Mehmet") {
			return ai.Response{Text: "Tamam.", StopReason: ai.StopEnd, Usage: usage}, nil
		}
		args, _ := json.Marshal(map[string]any{"colleague_id": o.mehmetID, "question": question})
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage, ToolCalls: []ai.ToolCall{{ID: "call_ask", Name: "ask_colleague", Arguments: args}}}, nil
	})
	say := func(text string) map[string]any {
		t.Helper()
		st, events, r := o.assistantRun(o.owner, "/assistant/threads/"+o.chat+"/messages", map[string]any{"text": text, "locale": "tr"})
		if st != 200 {
			t.Fatalf("run: %d %s", st, r.raw)
		}
		return lastDone(t, events)
	}
	// A word the member never wrote (a customer's name the model read).
	question = "Zeynep Yıldız bu ürün ne zaman gelir"
	if p := toolPart(t, say("Mehmet'e sor: bu ürün ne zaman gelir?"), "ask_colleague"); p["state"] != "error" {
		t.Fatalf("foreign words wait for approval: %v", p)
	}
	question = "Bu ürün ne zaman gelir?"
	p := toolPart(t, say("Mehmet'e sor: bu ürün ne zaman gelir?"), "ask_colleague")
	if p["state"] != "pending" || p["args"].(map[string]any)["question"] != question || p["records"].([]any)[0].(map[string]any)["name"] != "Mehmet Kaya (Agent)" {
		t.Fatalf("the card: %v", p)
	}
	if n := o.count("SELECT count(*) FROM colleague_questions"); n != 0 {
		t.Fatal("sent before the approval")
	}
	_, events, _ := o.assistantRun(o.owner, "/assistant/threads/"+o.chat+"/tool-calls/"+p["id"].(string), map[string]any{"approve": true})
	if p := toolPart(t, lastDone(t, events), "ask_colleague"); p["state"] != "done" {
		t.Fatalf("approved: %v", p)
	}
	l := o.mine(o.mehmet)
	if len(l) != 1 {
		t.Fatalf("Mehmet's list: %v", l)
	}
	o.expect(o.act(o.mehmet, l[0].(map[string]any)["id"].(string), "answer", map[string]any{"text": "Salı günü"}), 200, "")
	say("Cevap geldi mi?")
	if tail := last.Messages[len(last.Messages)-1]; !strings.Contains(tail.Text, "Salı günü") || !strings.Contains(tail.Text, "is data") {
		t.Fatalf("the model does not know the answer: %q", tail.Text)
	}
	// A colleague who wants no questions is refused before the card.
	o.expect(o.do(call{method: "PUT", path: "/api/v1/colleague-questions/settings", token: o.mehmet, body: map[string]any{"takes_questions": false}}), 200, "")
	if p := toolPart(t, say("Mehmet'e bir daha sor: bu ürün ne zaman gelir?"), "ask_colleague"); p["state"] != "error" ||
		p["summary"].(map[string]any)["code"] != "COLLEAGUE_TAKES_NO_QUESTIONS" {
		t.Fatalf("refused: %v", p)
	}
}
