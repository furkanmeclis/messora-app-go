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
	o.ownerExec(`INSERT INTO assistant_messages (tenant_id, thread_id, role, status) VALUES ($1, $2, 'assistant', 'pending_approval')`, o.tenantID, thread)
	o.ownerExec(`INSERT INTO assistant_files (tenant_id, user_id, thread_id, kind, status, name, mime_type, size_bytes, expires_at, notify)
		VALUES ($1, $2, $3, 'export', 'ready', 'rapor.xlsx', 'application/x', 1, now() + interval '7 days', true)`, o.tenantID, o.agentID, thread)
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
	if x := greet(o.agent); len(x) != 0 {
		t.Fatalf("told twice a day: %v", x)
	}
	ask("Yeni vitrin ne zaman gelir?")
	if x := greet(o.agent); len(x) != 1 || x[0].(map[string]any)["count"] != float64(1) {
		t.Fatalf("only the new one: %v", x)
	}
	o.svc.memory.SetClock(func() time.Time { return time.Now().Add(24 * time.Hour) })
	if x := greet(o.agent); len(x) != 3 || x[0].(map[string]any)["count"] != float64(2) {
		t.Fatalf("the next day: %v", x)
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

// The start of a chat shows what is open as often as it is asked, whatever the
// greeting's switch says, and the chats list which ones wait.
func TestAssistantStart(t *testing.T) {
	o := openOwn(t)
	get := func(token, path string) resp {
		t.Helper()
		r := o.do(call{method: "GET", path: "/api/v1/assistant/" + path, token: token})
		o.expect(r, 200, "")
		return r
	}
	chat := func(token string) string {
		r := o.do(call{method: "POST", path: "/api/v1/assistant/threads", token: token, body: map[string]any{"title": "Yeni kişi"}})
		o.expect(r, 201, "")
		return r.data()["id"].(string)
	}
	if d := get(o.agent, "start").data(); len(d["items"].([]any)) != 0 || d["summary"] != nil {
		t.Fatalf("nothing is open: %v", d)
	}
	o.expect(o.do(call{method: "POST", path: "/api/v1/colleague-questions", token: o.env.owner, body: map[string]any{
		"colleague_id": o.agentID, "thread_id": chat(o.env.owner), "question": "Depoda kaç vitrin var?"}}), 201, "")
	approval, question, quiet := chat(o.agent), chat(o.agent), chat(o.agent)
	o.ownerExec(`INSERT INTO assistant_messages (tenant_id, thread_id, role, status, parts) VALUES ($1, $2, 'assistant', 'pending_approval',
		'[{"type":"tool","step":0,"id":"c1","name":"create_contact","write":true,"state":"pending","args":{"name":"Ayşe Örnek"}}]')`, o.tenantID, approval)
	ask := `[{"type":"tool","step":0,"id":"q1","name":"ask_member","state":"done","view":{"question":{"kind":"single","text":"Hangisi?","options":[],"state":"%s"}}}]`
	o.ownerExec(`INSERT INTO assistant_messages (tenant_id, thread_id, role, parts) VALUES ($1, $2, 'assistant', $3::jsonb)`, o.tenantID, question, strings.Replace(ask, "%s", "open", 1))
	o.ownerExec(`INSERT INTO assistant_messages (tenant_id, thread_id, role, parts) VALUES ($1, $2, 'assistant', $3::jsonb)`, o.tenantID, quiet, strings.Replace(ask, "%s", "closed", 1))
	for range 2 {
		items := get(o.agent, "start").data()["items"].([]any)
		if len(items) != 2 {
			t.Fatalf("open: %v", items)
		}
		if a := items[1].(map[string]any); a["kind"] != "approval" || a["tool"] != "create_contact" || a["name"] != "Ayşe Örnek" || a["thread_id"] != approval {
			t.Errorf("approval: %v", a)
		}
	}
	waits := map[string]any{}
	for _, x := range get(o.agent, "threads").list() {
		th := x.(map[string]any)
		waits[th["id"].(string)] = th["waiting"]
	}
	if waits[approval] != true || waits[question] != true || waits[quiet] != false {
		t.Errorf("waiting: %v", waits)
	}
	if d := get(o.manager, "start").data(); len(d["items"].([]any)) != 0 {
		t.Fatalf("the manager sees another member's: %v", d)
	}
	// A summary stays for a day, for its own member.
	o.added(o.manager, map[string]any{"kind": "summary"})
	o.ownerExec(`INSERT INTO assistant_routine_runs (tenant_id, routine_id, due_at, status, finished_at, result)
		SELECT tenant_id, id, now(), 'done', now(), '{"from":"2027-01-01T18:00:00Z","to":"2027-01-02T05:00:00Z","items":[{"key":"ai_replies","count":112,"link":"/inbox"}]}' FROM assistant_routines`)
	sum, _ := get(o.manager, "start").data()["summary"].(map[string]any)
	if sum == nil || sum["summary"].(map[string]any)["items"].([]any)[0].(map[string]any)["count"] != float64(112) {
		t.Fatalf("the summary: %v", sum)
	}
	if get(o.env.owner, "start").data()["summary"] != nil {
		t.Fatal("the owner sees the manager's summary")
	}
	o.ownerExec("UPDATE assistant_routine_runs SET finished_at = now() - interval '25 hours'")
	if get(o.manager, "start").data()["summary"] != nil {
		t.Fatal("yesterday's summary is still there")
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

// The icon and colour of a chat are the member's own once chosen, and a chat
// belongs to one member.
func TestAssistantThreadLook(t *testing.T) {
	o := openOwn(t)
	do := func(method, token, path string, body map[string]any, status int, code string) map[string]any {
		t.Helper()
		r := o.do(call{method: method, path: "/api/v1/assistant/threads" + path, token: token, body: body})
		o.expect(r, status, code)
		if status >= 300 {
			return nil
		}
		return r.data()
	}
	id := do("POST", o.agent, "", map[string]any{"title": "Siparişler"}, 201, "")["id"].(string)
	do("POST", o.agent, "/"+id+"/suggestions", map[string]any{}, 409, "ASSISTANT_NOTHING_TO_NAME")
	o.ownerExec(`UPDATE assistant_threads SET look = '{"icon":"bag","color":"#0f766e","names":["Aralık siparişleri"]}' WHERE id = $1`, id)
	look := func(d map[string]any, icon, color string, manual bool) {
		t.Helper()
		if d["icon"] != icon || d["color"] != color || d["look_manual"] != manual || d["title"] != "Siparişler" {
			t.Errorf("look: %v", d)
		}
	}
	look(do("POST", o.agent, "/"+id+"/suggestions", map[string]any{}, 200, ""), "bag", "#0f766e", false)
	look(do("PATCH", o.agent, "/"+id, map[string]any{"icon": "star", "color": "#8A5A2B"}, 200, ""), "star", "#8a5a2b", true)
	look(do("PATCH", o.agent, "/"+id, map[string]any{"title": "Siparişler"}, 200, ""), "star", "#8a5a2b", true)
	look(do("PATCH", o.agent, "/"+id, map[string]any{"auto_look": true}, 200, ""), "bag", "#0f766e", false)
	do("PATCH", o.agent, "/"+id, map[string]any{"color": "red"}, 422, "")
	do("PATCH", o.agent, "/"+id, map[string]any{"auto_look": true, "icon": "star"}, 422, "")
	do("PATCH", o.manager, "/"+id, map[string]any{"icon": "star"}, 404, "")
	do("POST", o.manager, "/"+id+"/suggestions", map[string]any{}, 404, "")
}
