//go:build integration

package app

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

func (o *own) remember(token, text string) resp {
	return o.do(call{method: "POST", path: "/api/v1/assistant/memories", token: token, body: map[string]any{"text": text}})
}

func (o *own) personal(token string, set map[string]any) map[string]any {
	o.t.Helper()
	c := call{method: "GET", path: "/api/v1/assistant/personal", token: token}
	if set != nil {
		c.method, c.body = "PUT", set
	}
	r := o.do(c)
	o.expect(r, 200, "")
	return r.data()
}

// A member's memory is theirs: nobody else reads it, sensitive data is not
// kept, and it goes when they say so or leave.
func TestAssistantMemory(t *testing.T) {
	o := openOwn(t)
	if p := o.personal(o.agent, nil); p["memory"] != false || p["greeting"] != false {
		t.Fatalf("not off by default: %v", p)
	}
	o.expect(o.remember(o.agent, "Kısa cevap ver"), 409, "MEMORY_OFF")
	o.personal(o.agent, map[string]any{"memory": true})
	r := o.remember(o.agent, "  Kısa   cevap ver ")
	o.expect(r, 201, "")
	id := r.data()["id"].(string)
	if r.data()["text"] != "Kısa cevap ver" || o.remember(o.agent, "kısa cevap ver").data()["id"] != id {
		t.Fatalf("kept: %s", r.raw)
	}
	if r.data()["source"] != "member" || r.data()["created_at"] == nil {
		t.Errorf("where it came from: %s", r.raw)
	}
	// Lines stay, and hide nothing.
	r = o.remember(o.agent, " Önce özet yaz.\r\n\n  Sonra   tabloyu ver. ")
	o.expect(r, 201, "")
	if r.data()["text"] != "Önce özet yaz.\nSonra tabloyu ver." {
		t.Errorf("lines: %s", r.raw)
	}
	o.expect(o.do(call{method: "DELETE", path: "/api/v1/assistant/memories/" + r.data()["id"].(string), token: o.agent}), 204, "")
	o.expect(o.remember(o.agent, "Ara: 0532\n000\n00 00"), 422, "MEMORY_SENSITIVE")
	o.ownerExec("UPDATE assistant_memories SET source = NULL WHERE id = $1", id)
	if m := o.personal(o.agent, nil)["memories"].([]any)[0].(map[string]any); m["source"] != nil {
		t.Errorf("one of before: %v", m)
	}
	o.inbound(testCustomer, "wamid.mm1", "Merhaba", time.Now())
	o.ownerExec("UPDATE contacts SET name = 'Işıl Örnek'")
	for _, bad := range []string{"Parolam ornek", "Şifresi mavi", "ali@example.com adresine yaz", "+90 532 000 00 00 numarasını ara", "Kart 4111 1111 1111 1111",
		"Diyabet hastası, ona göre konuş", "I am pregnant", "Meine Krankheit ist geheim", "işil örnek, vitrin ister", "ISIL ORNEK'e indirim yap", "TR33 0006 1005 1978 6457 8413 26"} {
		o.expect(o.remember(o.agent, bad), 422, "MEMORY_SENSITIVE")
		o.expect(o.do(call{method: "PATCH", path: "/api/v1/assistant/memories/" + id, token: o.agent, body: map[string]any{"text": bad}}), 422, "MEMORY_SENSITIVE")
	}
	o.expect(o.remember(o.agent, strings.Repeat("a", 301)), 422, "")
	o.expect(o.remember(o.agent, "Raporları saat 10:00 gibi tablo olarak ver"), 201, "")
	// Not the owner, not another workspace, not the archive of the company.
	if p := o.personal(o.env.owner, map[string]any{"memory": true}); len(p["memories"].([]any)) != 0 {
		t.Fatalf("the owner reads it: %v", p)
	}
	for _, m := range []string{"PATCH", "DELETE"} {
		c := call{method: m, path: "/api/v1/assistant/memories/" + id, token: o.env.owner}
		if m == "PATCH" {
			c.body = map[string]any{"text": "Uzun cevap ver"}
		}
		o.expect(o.do(c), 404, "")
	}
	o.expect(o.do(call{method: "DELETE", path: "/api/v1/assistant/memories", token: o.env.owner}), 204, "")
	other := o.tenant("memoryother")
	other.ownerSession("owner@memoryother.test", "Other")
	if other.count("SELECT count(*) FROM assistant_memories") != 0 {
		t.Fatal("another workspace reads it")
	}
	if n := o.count("SELECT count(*) FROM audit_logs WHERE changes::text ILIKE '%cevap ver%'"); n != 0 {
		t.Fatal("the audit log holds it")
	}
	o.expect(o.do(call{method: "PATCH", path: "/api/v1/assistant/memories/" + id, token: o.agent, body: map[string]any{"text": "Uzun cevap ver"}}), 200, "")
	o.expect(o.do(call{method: "DELETE", path: "/api/v1/assistant/memories/" + id, token: o.agent}), 204, "")
	if p := o.personal(o.agent, nil); len(p["memories"].([]any)) != 1 {
		t.Fatalf("after one went: %v", p)
	}
	o.ownerExec("DELETE FROM users WHERE id = $1", o.agentID)
	if o.count("SELECT count(*) FROM assistant_memories")+o.countRows("SELECT count(*) FROM assistant_member_settings WHERE user_id = $1", o.agentID) != 0 {
		t.Fatal("it outlives its member")
	}
}

// The greeting names what is open once a day, and nothing when nothing is.
func TestAssistantGreeting(t *testing.T) {
	o := openOwn(t)
	greet := func(token string) []any {
		t.Helper()
		r := o.do(call{method: "POST", path: "/api/v1/assistant/greeting", token: token})
		o.expect(r, 200, "")
		return r.data()["items"].([]any)
	}
	chat := func(token string) string {
		r := o.do(call{method: "POST", path: "/api/v1/assistant/threads", token: token, body: map[string]any{}})
		o.expect(r, 201, "")
		return r.data()["id"].(string)
	}
	ask := func(q string) {
		t.Helper()
		o.expect(o.do(call{method: "POST", path: "/api/v1/colleague-questions", token: o.env.owner, body: map[string]any{
			"colleague_id": o.agentID, "thread_id": chat(o.env.owner), "question": q}}), 201, "")
	}
	ask("Depoda kaç vitrin var?")
	if x := greet(o.agent); len(x) != 0 {
		t.Fatalf("off by default: %v", x)
	}
	o.personal(o.agent, map[string]any{"greeting": true})
	thread := chat(o.agent)
	waits := func(tool string) {
		o.ownerExec(`UPDATE assistant_messages SET parts = jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Hazır'), jsonb_build_object('type', 'tool', 'state', 'pending',
			'name', $2::text, 'records', jsonb_build_array(jsonb_build_object('id', 'x', 'name', 'Ocak indirimi')), 'people', jsonb_build_object('count', 240)))
			WHERE thread_id = $1`, thread, tool)
	}
	o.ownerExec(`INSERT INTO assistant_messages (tenant_id, thread_id, role, status) VALUES ($1, $2, 'assistant', 'pending_approval')`, o.tenantID, thread)
	waits("close_conversation")
	o.ownerExec(`INSERT INTO assistant_files (tenant_id, user_id, thread_id, kind, status, name, mime_type, size_bytes, expires_at, notify, permission)
		VALUES ($1, $2, $3, 'export', 'ready', 'rapor.xlsx', 'application/x', 1, now() + interval '7 days', true, 'conversations.read')`, o.tenantID, o.agentID, thread)
	got := greet(o.agent)
	if len(got) != 3 {
		t.Fatalf("open: %v", got)
	}
	for i, kind := range []string{"question", "approval", "file"} {
		x := got[i].(map[string]any)
		if x["kind"] != kind || x["count"] != float64(1) || (kind != "question") != (x["thread_id"] == thread) {
			t.Errorf("%s: %v", kind, x)
		}
	}
	q, a, f := got[0].(map[string]any), got[1].(map[string]any), got[2].(map[string]any)
	if q["person"] == nil || q["text"] != "Depoda kaç vitrin var?" || a["tool"] != "close_conversation" || a["text"] != "Ocak indirimi" ||
		a["people"] != float64(240) || f["text"] != "rapor.xlsx" {
		t.Errorf("the newest ones: %v", got)
	}
	if x := greet(o.agent); len(x) != 0 {
		t.Fatalf("told twice a day: %v", x)
	}
	ask("Yeni vitrin ne zaman gelir?")
	if x := greet(o.agent); len(x) != 1 || x[0].(map[string]any)["count"] != float64(1) {
		t.Fatalf("only the new one: %v", x)
	}
	// What the member may not do or see any more is counted, not named.
	waits("schedule_campaign")
	o.ownerExec("UPDATE assistant_files SET permission = 'contacts.export'")
	o.svc.memory.SetClock(func() time.Time { return time.Now().Add(24 * time.Hour) })
	x := greet(o.agent)
	if len(x) != 3 || x[0].(map[string]any)["count"] != float64(2) || x[0].(map[string]any)["text"] != "Yeni vitrin ne zaman gelir?" {
		t.Fatalf("the next day: %v", x)
	}
	for _, y := range x[1:] {
		for _, k := range []string{"tool", "text", "people", "person"} {
			if v := y.(map[string]any)[k]; v != nil {
				t.Errorf("%s: %v", k, v)
			}
		}
	}
	o.personal(o.agent, map[string]any{"greeting": false})
	o.svc.memory.SetClock(func() time.Time { return time.Now().Add(48 * time.Hour) })
	if x := greet(o.agent); len(x) != 0 {
		t.Fatalf("switched off: %v", x)
	}
	// Nobody else hears of it, and nothing open says nothing.
	o.personal(o.manager, map[string]any{"greeting": true})
	if x := greet(o.manager); len(x) != 0 {
		t.Fatalf("the manager hears: %v", x)
	}
	if n := o.count("SELECT count(*) FROM ai_usage"); n != 0 {
		t.Fatal("the greeting cost credits")
	}
}

// A suggestion rests on what the team wrote, changes nothing by itself and can
// be taken back.
func TestAIProfileSuggestions(t *testing.T) {
	o := openOwn(t)
	id := o.added(o.env.owner, map[string]any{"kind": "suggestions"})
	profile := o.env.profileID
	prompt := func() string {
		r := o.do(call{method: "GET", path: "/api/v1/ai/profiles/" + profile, token: o.env.owner})
		o.expect(r, 200, "")
		return r.data()["system_prompt"].(string)
	}
	before := prompt()
	// Two customers ask, the AI does not know, the team answers.
	o.svc.ai.SetFakeScript(o.env.script.run)
	o.knowledge()
	for i, phone := range []string{"905559990000", "905559990001"} {
		o.ask(o.env, i, "wamid.ps"+string(rune('0'+i)), "Taksit var mı?")
		o.expect(o.do(call{method: "POST", path: "/api/v1/conversations/" + o.conversationOf(phone) + "/messages", token: o.env.owner,
			body: map[string]any{"type": "text", "text": map[string]any{"body": "Evet, 3 taksit yapıyoruz. Sorunuz için 0532 000 00 00"}}}), 202, "")
	}
	o.drain()
	additions := []string{}
	o.script(func(req ai.Request) (ai.Response, error) {
		var list []map[string]any
		for _, a := range additions {
			list = append(list, map[string]any{"number": 1, "addition": a})
		}
		b, _ := json.Marshal(map[string]any{"suggestions": list})
		return ai.Response{Structured: b, Text: string(b), StopReason: ai.StopEnd, Usage: ai.Usage{InputTokens: 1000, OutputTokens: 50}}, nil
	})
	list := func(token string) []any {
		t.Helper()
		r := o.do(call{method: "GET", path: "/api/v1/ai/profile-suggestions", token: token})
		o.expect(r, 200, "")
		return r.list()
	}
	// A figure or an address the team did not give is never shown.
	additions = []string{"12 taksit yapıyoruz.", "Sorular için bilgi@example.com adresine yazın."}
	o.due(id, 3*time.Second)
	if run := o.last(o.env.owner, id); run["status"] != "nothing" || len(list(o.env.owner)) != 0 {
		t.Fatalf("invented: %v %v", run, list(o.env.owner))
	}
	if facts := o.reqs[0].Messages[0].Text; !strings.Contains(facts, "3 taksit") || strings.Contains(facts, "0532") {
		t.Fatalf("what the model reads: %s", facts)
	}
	additions = []string{"Taksit soranlara 3 taksit yapabildiğimizi söyle."}
	o.due(id, 2*time.Second)
	got := list(o.env.owner)
	if len(got) != 1 {
		t.Fatalf("suggestions: %v, run %v", got, o.last(o.env.owner, id))
	}
	s := got[0].(map[string]any)
	if s["status"] != "open" || s["current_text"] != before || s["new_text"] != before+"\n\n"+additions[0] || s["asked"] != float64(2) || len(s["sources"].([]any)) != 2 {
		t.Fatalf("suggestion: %v", s)
	}
	if prompt() != before {
		t.Fatal("applied by itself")
	}
	if o.told(notify.RoutineSuggestions, o.ownerID) != 1 {
		t.Fatal("nobody knows")
	}
	// The same line is not proposed again.
	n := len(o.reqs)
	o.due(id, time.Second)
	if len(list(o.env.owner)) != 1 || len(o.reqs) != n {
		t.Fatal("proposed twice")
	}
	act := func(token, what string, body any) resp {
		return o.do(call{method: "POST", path: "/api/v1/ai/profile-suggestions/" + s["id"].(string) + "/" + what, token: token, body: body})
	}
	o.expect(o.do(call{method: "GET", path: "/api/v1/ai/profile-suggestions", token: o.agent}), 403, "")
	apply := map[string]any{"current_text": before, "new_text": before + " Düzenlendi."}
	o.expect(act(o.agent, "apply", apply), 403, "")
	// Somebody edits the profile while the person compares.
	o.ownerExec("UPDATE ai_profiles SET system_prompt = 'Başka' WHERE id = $1", profile)
	o.expect(act(o.env.owner, "apply", apply), 409, "AI_PROFILE_CHANGED")
	o.ownerExec("UPDATE ai_profiles SET system_prompt = $2 WHERE id = $1", profile, before)
	r := act(o.env.owner, "apply", apply)
	o.expect(r, 200, "")
	if prompt() != apply["new_text"] || r.data()["can_undo"] != true || r.data()["current_text"] != before {
		t.Fatalf("applied: %s", r.raw)
	}
	o.expect(act(o.env.owner, "apply", apply), 409, "SUGGESTION_DECIDED")
	o.expect(act(o.env.owner, "dismiss", nil), 409, "SUGGESTION_DECIDED")
	o.expect(act(o.env.owner, "undo", nil), 200, "")
	if prompt() != before {
		t.Fatal("not taken back")
	}
	if n := o.count("SELECT count(*) FROM audit_logs WHERE action = 'ai.profile.suggestion'"); n != 2 {
		t.Fatalf("%d audit entries", n)
	}
	// The customers' conversations go: so does the suggestion.
	o.ownerExec("DELETE FROM knowledge_questions")
	if len(list(o.env.owner)) != 0 {
		t.Fatal("it outlives the questions")
	}
}
