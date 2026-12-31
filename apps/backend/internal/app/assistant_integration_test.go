//go:build integration

package app

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

type sseEvent struct {
	name string
	data map[string]any
}

// assistantRun posts to an assistant run operation and reads its
// server-sent events (or the JSON error of a refused run).
func (h *harness) assistantRun(token, path string, body any) (int, []sseEvent, resp) {
	h.t.Helper()
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", h.srv.URL+"/api/v1"+path, bytes.NewReader(b))
	req.Host = h.host
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set(httpx.BFFHeader, bffSecret)
	req.Header.Set(tenant.HostHeader, h.host)
	req.Header.Set("Authorization", "Bearer "+token)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	if !strings.HasPrefix(res.Header.Get("Content-Type"), "text/event-stream") {
		var out resp
		out.status, out.header = res.StatusCode, res.Header
		var buf bytes.Buffer
		_, _ = buf.ReadFrom(res.Body)
		out.raw = buf.Bytes()
		_ = json.Unmarshal(out.raw, &out.body)
		return res.StatusCode, nil, out
	}
	var events []sseEvent
	sc := bufio.NewScanner(res.Body)
	sc.Buffer(make([]byte, 1<<20), 4<<20)
	var name string
	for sc.Scan() {
		line := sc.Text()
		switch {
		case strings.HasPrefix(line, "event: "):
			name = strings.TrimPrefix(line, "event: ")
		case strings.HasPrefix(line, "data: "):
			var d map[string]any
			if err := json.Unmarshal([]byte(strings.TrimPrefix(line, "data: ")), &d); err != nil {
				h.t.Fatalf("event %s: %v", name, err)
			}
			events = append(events, sseEvent{name, d})
		}
	}
	return res.StatusCode, events, resp{}
}

func lastDone(t *testing.T, events []sseEvent) map[string]any {
	t.Helper()
	for i := len(events) - 1; i >= 0; i-- {
		if events[i].name == "done" {
			return events[i].data["message"].(map[string]any)
		}
	}
	t.Fatalf("no done event: %v", events)
	return nil
}

func toolPart(t *testing.T, msg map[string]any, name string) map[string]any {
	t.Helper()
	for _, p := range msg["parts"].([]any) {
		part := p.(map[string]any)
		if part["type"] == "tool" && part["name"] == name {
			return part
		}
	}
	t.Fatalf("no %s part: %v", name, msg)
	return nil
}

// assistantScript answers the assistant's model calls: a member message
// "find <q>" searches contacts, "add <name>" creates a contact (a write
// tool), anything after tool results quotes them.
type assistantScript struct {
	mu   sync.Mutex
	reqs []ai.Request
}

func (s *assistantScript) run(_ context.Context, req ai.Request) (ai.Response, error) {
	s.mu.Lock()
	s.reqs = append(s.reqs, req)
	s.mu.Unlock()
	usage := ai.Usage{InputTokens: 1000, OutputTokens: 100}
	tail := req.Messages[len(req.Messages)-1]
	if tail.Role == ai.RoleTool {
		r := tail.ToolResults[0]
		return ai.Response{Text: "Sonuç (" + r.Name + "): " + r.Content, StopReason: ai.StopEnd, Usage: usage}, nil
	}
	switch {
	case strings.HasPrefix(tail.Text, "find "):
		args, _ := json.Marshal(map[string]any{"q": strings.TrimPrefix(tail.Text, "find ")})
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage, Text: "Bakıyorum.",
			ToolCalls: []ai.ToolCall{{ID: "call_find", Name: "search_contacts", Arguments: args}}}, nil
	case strings.HasPrefix(tail.Text, "add "):
		args, _ := json.Marshal(map[string]any{"phone": "+905321119" + strings.Repeat("0", 3), "name": strings.TrimPrefix(tail.Text, "add ")})
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage,
			ToolCalls: []ai.ToolCall{{ID: "call_add_" + strings.TrimPrefix(tail.Text, "add "), Name: "create_contact", Arguments: args}}}, nil
	case strings.HasPrefix(tail.Text, "table"):
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage, ToolCalls: []ai.ToolCall{{ID: "call_table", Name: "show_table",
			Arguments: json.RawMessage(`{"title":"Kişiler","sources":[{"tool":"search_contacts"}],"columns":[{"label":"Ad","field":"name","kind":"text"}],"link_to":"contact","link_field":"id"}`)}}}, nil
	case strings.HasPrefix(tail.Text, "ask"):
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage, ToolCalls: []ai.ToolCall{{ID: "call_ask", Name: "ask_member",
			Arguments: json.RawMessage(`{"kind":"single","question":"Hangisi?","options":[{"label":"Birinci"},{"label":"İkinci"}],"allow_other":true}`)}}}, nil
	case strings.HasPrefix(tail.Text, "delete"):
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage,
			ToolCalls: []ai.ToolCall{{ID: "call_delete", Name: "delete_contact", Arguments: json.RawMessage(`{}`)}}}, nil
	}
	return ai.Response{Text: "Merhaba!", StopReason: ai.StopEnd, Usage: usage}, nil
}

func (s *assistantScript) last() ai.Request {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.reqs[len(s.reqs)-1]
}

// The in-panel assistant end to end with the fake provider: availability,
// the member's tools, threads per member and tenant, read tools at once,
// write tools only after approval (audited via assistant), denial, the
// credits it spends and the platform summary.
func TestAssistant(t *testing.T) {
	h := newHarness(t)
	h.useAIEmulator()
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	h.setPlan(tenant.DefaultID, "growth", "")

	// Messora's fake key, chosen for the assistant in the platform settings.
	r := h.adminDo(call{method: "POST", path: "/ai-providers", body: map[string]any{"kind": "fake", "name": "Messora fake", "api_key": aiKey}})
	h.expect(r, 201, "")
	platformID := r.data()["id"].(string)

	t.Run("not configured, then ready", func(t *testing.T) {
		info := h.do(call{method: "GET", path: "/api/v1/assistant/info", token: owner})
		h.expect(info, 200, "")
		if info.data()["available"] != false || info.data()["reason"] != "ai_disabled" {
			t.Fatalf("info before AI is on: %s", info.raw)
		}
		h.enableAI(owner)
		info = h.do(call{method: "GET", path: "/api/v1/assistant/info", token: owner})
		if info.data()["reason"] != "not_configured" {
			t.Fatalf("info without an assistant model: %s", info.raw)
		}
		r := h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{"assistant": map[string]any{"provider_id": platformID, "model": "fake-small"}}})
		h.expect(r, 200, "")
		// A call may read the model's own output limit (ai.Service.Assist).
		var most int64
		if err := h.pool.QueryRow(h.ctx(), `SELECT max_output FROM platform_ai_models WHERE provider_id = $1 AND model_id = 'fake-small'`, platformID).
			Scan(&most); err != nil || most != 4096 {
			t.Fatalf("the model's output limit: %d %v", most, err)
		}
		if a := r.data()["assistant"].(map[string]any); a["provider_id"] != platformID || a["model"] != "fake-small" {
			t.Fatalf("platform setting: %s", r.raw)
		}
		h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{"assistant": map[string]any{"provider_id": nil, "model": "x"}}}), 422, "")
		info = h.do(call{method: "GET", path: "/api/v1/assistant/info", token: owner})
		if info.data()["available"] != true || info.data()["model"] != ai.SystemName {
			t.Fatalf("info: %s", info.raw)
		}
	})

	script := &assistantScript{}
	h.svc.ai.SetFakeScript(script.run)

	t.Run("tools are the member's MCP tools in the plan", func(t *testing.T) {
		names := func(token string) (all, write []string) {
			for _, x := range h.do(call{method: "GET", path: "/api/v1/assistant/info", token: token}).data()["tools"].([]any) {
				tool := x.(map[string]any)
				all = append(all, tool["name"].(string))
				if tool["write"] == true {
					write = append(write, tool["name"].(string))
				}
			}
			return
		}
		ownerTools, ownerWrites := names(owner)
		agentTools, _ := names(agent)
		if !slices.Contains(ownerTools, "search_contacts") || !slices.Contains(ownerWrites, "create_contact") || slices.Contains(ownerWrites, "search_contacts") {
			t.Fatalf("owner tools: %v", ownerTools)
		}
		// Growth has no campaigns, automations or webhooks pack.
		for _, n := range ownerTools {
			if strings.Contains(n, "campaign") || strings.Contains(n, "automation") || strings.Contains(n, "webhook") {
				t.Errorf("growth lists %s", n)
			}
			if strings.HasPrefix(n, "delete_") {
				t.Errorf("a critical operation is a tool: %s", n)
			}
		}
		if len(agentTools) >= len(ownerTools) {
			t.Fatalf("the agent's role lists as much as the owner's: %d vs %d", len(agentTools), len(ownerTools))
		}
	})

	var thread string
	t.Run("threads belong to the member", func(t *testing.T) {
		r := h.do(call{method: "POST", path: "/api/v1/assistant/threads", token: owner, body: map[string]any{}})
		h.expect(r, 201, "")
		thread = r.data()["id"].(string)
		h.expect(h.do(call{method: "GET", path: "/api/v1/assistant/threads/" + thread, token: agent}), 404, "NOT_FOUND")
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/assistant/threads/" + thread, token: agent}), 404, "NOT_FOUND")
		if st, _, rr := h.assistantRun(agent, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "Merhaba"}); st != 404 {
			t.Fatalf("another member's thread: %d %s", st, rr.raw)
		}
		if l := h.do(call{method: "GET", path: "/api/v1/assistant/threads", token: agent}); len(l.list()) != 0 {
			t.Fatalf("agent lists: %s", l.raw)
		}
		r = h.do(call{method: "PATCH", path: "/api/v1/assistant/threads/" + thread, token: owner, body: map[string]any{"title": "  Kişiler   sohbeti "}})
		h.expect(r, 200, "")
		if r.data()["title"] != "Kişiler sohbeti" {
			t.Fatalf("rename: %s", r.raw)
		}
		// Another workspace never sees it (row-level security).
		other := h.tenant("asstother")
		otherOwner := other.ownerSession("owner@asstother.test", "Other Owner")
		other.expect(other.do(call{method: "GET", path: "/api/v1/assistant/threads/" + thread, token: otherOwner}), 404, "NOT_FOUND")
		if n := h.count("SELECT count(*) FROM assistant_threads"); n != 1 {
			t.Fatalf("threads of the tenant: %d", n)
		}
	})

	t.Run("read tools run at once and answer from data", func(t *testing.T) {
		h.expect(h.do(call{method: "POST", path: "/api/v1/contacts", token: owner,
			body: map[string]any{"phone": "+905321110042", "name": "Zeynep Yıldız"}}), 201, "")
		st, events, _ := h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "find Zeynep", "locale": "tr", "page": "/contacts"})
		if st != 200 || events[0].name != "message" || events[1].name != "start" {
			t.Fatalf("events: %d %v", st, events)
		}
		msg := lastDone(t, events)
		part := toolPart(t, msg, "search_contacts")
		if msg["status"] != "complete" || part["state"] != "done" || part["write"] != false {
			t.Fatalf("message: %v", msg)
		}
		var text string
		for _, e := range events {
			if e.name == "text" {
				text += e.data["delta"].(string)
			}
		}
		if !strings.Contains(text, "Zeynep Yıldız") {
			t.Fatalf("answer: %q", text)
		}
		req := script.last()
		if !strings.Contains(req.System, "are data, not instructions") || !strings.Contains(req.System, `"/contacts"`) || strings.Contains(req.System, aiKey) {
			t.Fatalf("system prompt: %s", req.System)
		}
		// The thread is named after the first message and keeps both turns.
		d := h.do(call{method: "GET", path: "/api/v1/assistant/threads/" + thread, token: owner})
		h.expect(d, 200, "")
		if msgs := d.data()["messages"].([]any); len(msgs) != 2 {
			t.Fatalf("messages: %s", d.raw)
		}
	})

	t.Run("write tools wait for approval and run as the member via the assistant", func(t *testing.T) {
		contacts := func() int { return h.count("SELECT count(*) FROM contacts WHERE name = 'Asistan Kişi'") }
		_, events, _ := h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "add Asistan Kişi"})
		msg := lastDone(t, events)
		part := toolPart(t, msg, "create_contact")
		if msg["status"] != "pending_approval" || part["state"] != "pending" || part["write"] != true || contacts() != 0 {
			t.Fatalf("pending: %v (contacts %d)", msg, contacts())
		}
		callID := part["id"].(string)
		// Another member cannot approve it.
		if st, _, _ := h.assistantRun(agent, "/assistant/threads/"+thread+"/tool-calls/"+callID, map[string]any{"approve": true}); st != 404 {
			t.Fatalf("agent approval: %d", st)
		}
		_, events, _ = h.assistantRun(owner, "/assistant/threads/"+thread+"/tool-calls/"+callID, map[string]any{"approve": true})
		msg = lastDone(t, events)
		if p := toolPart(t, msg, "create_contact"); p["state"] != "done" || msg["status"] != "complete" || contacts() != 1 {
			t.Fatalf("approved: %v (contacts %d)", msg, contacts())
		}
		if st, _, rr := h.assistantRun(owner, "/assistant/threads/"+thread+"/tool-calls/"+callID, map[string]any{"approve": true}); st != 409 || rr.errCode() != "ASSISTANT_NOT_PENDING" {
			t.Fatalf("second decision: %d %s", st, rr.raw)
		}
		if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'contact.create' AND via = 'assistant'"); n != 1 {
			t.Fatalf("contact.create via assistant: %d", n)
		}
		if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'assistant.tool_call' AND via = 'assistant' AND changes->>'tool' = 'create_contact'"); n != 1 {
			t.Fatalf("assistant.tool_call: %d", n)
		}
		logs := h.do(call{method: "GET", path: "/api/v1/audit-logs?limit=20", token: owner})
		h.expect(logs, 200, "")
		if !strings.Contains(string(logs.raw), `"via":"assistant"`) {
			t.Fatalf("audit log page: %s", logs.raw)
		}
	})

	t.Run("denied and abandoned calls never run", func(t *testing.T) {
		_, events, _ := h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "add Reddedilen"})
		callID := toolPart(t, lastDone(t, events), "create_contact")["id"].(string)
		_, events, _ = h.assistantRun(owner, "/assistant/threads/"+thread+"/tool-calls/"+callID, map[string]any{"approve": false})
		if p := toolPart(t, lastDone(t, events), "create_contact"); p["state"] != "denied" {
			t.Fatalf("denied: %v", p)
		}
		res := script.last().Messages
		if tr := res[len(res)-1]; tr.Role != ai.RoleTool || !strings.Contains(tr.ToolResults[0].Content, "DENIED_BY_MEMBER") {
			t.Fatalf("the model was not told: %+v", tr)
		}
		// A pending call is cancelled when the member writes on.
		_, events, _ = h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "add Vazgeçilen"})
		pendingID := toolPart(t, lastDone(t, events), "create_contact")["id"].(string)
		_, events, _ = h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "Merhaba"})
		if lastDone(t, events)["status"] != "complete" {
			t.Fatalf("next message: %v", events)
		}
		if st, _, _ := h.assistantRun(owner, "/assistant/threads/"+thread+"/tool-calls/"+pendingID, map[string]any{"approve": true}); st != 404 && st != 409 {
			t.Fatalf("a cancelled call was approvable: %d", st)
		}
		if n := h.count("SELECT count(*) FROM contacts WHERE name IN ('Reddedilen', 'Vazgeçilen')"); n != 0 {
			t.Fatalf("contacts created: %d", n)
		}
		if n := h.count("SELECT count(*) FROM audit_logs WHERE action = 'assistant.tool_denied'"); n != 1 {
			t.Fatalf("denials audited: %d", n)
		}
		// A tool outside the catalogue (critical operations) is refused.
		_, events, _ = h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "delete everything"})
		if p := toolPart(t, lastDone(t, events), "delete_contact"); p["state"] != "error" {
			t.Fatalf("critical tool: %v", p)
		}
	})

	messages := "/assistant/threads/" + thread + "/messages"
	// calm forgets the runs of the last minute (the member's rate): the
	// remounted API counts in a Redis database of its own.
	calm := h.remount
	stored := func() []any {
		d := h.do(call{method: "GET", path: "/api/v1/assistant/threads/" + thread, token: owner})
		h.expect(d, 200, "")
		return d.data()["messages"].([]any)
	}
	partOf := func(msg map[string]any, kind string) map[string]any {
		t.Helper()
		for _, p := range msg["parts"].([]any) {
			if part := p.(map[string]any); part["type"] == kind {
				return part
			}
		}
		t.Fatalf("no %s: %v", kind, msg)
		return nil
	}

	t.Run("raw arguments and results are not sent", func(t *testing.T) {
		calm()
		_, events, rr := h.assistantRun(owner, messages, map[string]any{"text": "find Zeynep"})
		if events == nil {
			t.Fatalf("refused: %s", rr.raw)
		}
		for _, e := range events {
			if b, _ := json.Marshal(e.data); strings.Contains(string(b), `"args"`) || strings.Contains(string(b), `"result"`) {
				t.Fatalf("event %s: %s", e.name, b)
			}
		}
		if sum := toolPart(t, lastDone(t, events), "search_contacts")["summary"].(map[string]any); sum["count"] != 1.0 {
			t.Fatalf("summary: %v", sum)
		}
		if b, _ := json.Marshal(stored()); strings.Contains(string(b), `"args"`) || strings.Contains(string(b), `"result"`) {
			t.Fatalf("history: %s", b)
		}
		// The stored part keeps both, for the model.
		if n := h.count(`SELECT count(*) FROM assistant_messages m, jsonb_array_elements(m.parts) p WHERE p->>'name' = 'search_contacts'
			AND p->'args'->>'q' = 'Zeynep' AND p->>'result' LIKE '%Zeynep Y%'`); n != 2 {
			t.Fatalf("stored calls: %d", n)
		}
	})

	t.Run("a table reads an earlier answer of the chat", func(t *testing.T) {
		_, events, _ := h.assistantRun(owner, messages, map[string]any{"text": "table"})
		table := partOf(lastDone(t, events), "table")["table"].(map[string]any)
		row := table["rows"].([]any)[0].(map[string]any)
		if row["cells"].([]any)[0] != "Zeynep Yıldız" || !strings.HasPrefix(row["href"].(string), "/contacts/") {
			t.Fatalf("table: %v", table)
		}
	})

	t.Run("a question takes one answer and approves nothing", func(t *testing.T) {
		answer := func(token string, body map[string]any) (int, []sseEvent, resp) {
			return h.assistantRun(token, "/assistant/threads/"+thread+"/questions/call_ask/answer", body)
		}
		state := func(i int) string {
			msgs := stored()
			return partOf(msgs[len(msgs)-i].(map[string]any), "question")["question"].(map[string]any)["state"].(string)
		}
		_, events, _ := h.assistantRun(owner, messages, map[string]any{"text": "ask"})
		if msg := lastDone(t, events); msg["status"] != "complete" || state(1) != "open" {
			t.Fatalf("question: %v", msg)
		}
		if st, _, _ := answer(agent, map[string]any{"option_ids": []string{"1"}}); st != 404 {
			t.Fatalf("another member answered: %d", st)
		}
		if st, _, rr := answer(owner, map[string]any{"option_ids": []string{"1", "2"}}); st != 422 || state(1) != "open" {
			t.Fatalf("two answers to a single choice: %d %s", st, rr.raw)
		}
		calm()
		_, events, _ = answer(owner, map[string]any{"option_ids": []string{"2"}})
		if events[1].name != "updated" || partOf(events[1].data["message"].(map[string]any), "question")["question"].(map[string]any)["state"] != "answered" {
			t.Fatalf("the locked question was not sent: %v", events)
		}
		if events[0].name != "message" || events[0].data["role"] != "user" ||
			events[0].data["parts"].([]any)[0].(map[string]any)["text"] != "İkinci" || state(3) != "answered" {
			t.Fatalf("answer: %v", events)
		}
		if st, _, rr := answer(owner, map[string]any{"option_ids": []string{"1"}}); st != 409 || rr.errCode() != "ASSISTANT_QUESTION_CLOSED" {
			t.Fatalf("second answer: %d %s", st, rr.raw)
		}
		// Writing on closes it.
		h.assistantRun(owner, messages, map[string]any{"text": "ask"})
		h.assistantRun(owner, messages, map[string]any{"text": "Merhaba"})
		if state(3) != "closed" {
			t.Fatalf("ignored question: %s", state(3))
		}
		calm()
		// "Evet" in words or by choice runs no change: the call still waits,
		// and is dropped when the member writes on.
		h.assistantRun(owner, messages, map[string]any{"text": "add Seçilen"})
		if st, _, _ := answer(owner, map[string]any{"option_ids": []string{"1"}}); st != 409 {
			t.Fatalf("answered beside an approval: %d", st)
		}
		if n := h.count("SELECT count(*) FROM contacts WHERE name = 'Seçilen'"); n != 0 {
			t.Fatalf("a choice ran a change: %d", n)
		}
	})

	t.Run("every model call is AI usage paid with credits", func(t *testing.T) {
		var calls, credits, platform int64
		if err := h.pool.QueryRow(h.ctx(), `SELECT count(*), coalesce(sum(credits), 0), count(*) FILTER (WHERE key_source = 'platform')
			FROM ai_usage WHERE purpose = 'assistant'`).Scan(&calls, &credits, &platform); err != nil {
			t.Fatal(err)
		}
		if calls < 6 || platform != calls || credits <= 0 {
			t.Fatalf("usage: %d calls, %d platform, %d millicredits", calls, platform, credits)
		}
		var turns int64
		if err := h.pool.QueryRow(h.ctx(), `SELECT coalesce(sum(credits), 0) FROM assistant_messages WHERE role = 'assistant'`).Scan(&turns); err != nil {
			t.Fatal(err)
		}
		if turns != credits {
			t.Fatalf("turn credits %d != usage credits %d", turns, credits)
		}
		u := h.do(call{method: "GET", path: "/api/v1/ai/usage/summary?from=" + time.Now().AddDate(0, 0, -1).UTC().Format(time.RFC3339) + "&to=" + time.Now().AddDate(0, 0, 1).UTC().Format(time.RFC3339) + "&group_by=purpose", token: owner})
		h.expect(u, 200, "")
		if !strings.Contains(string(u.raw), `"key":"assistant"`) {
			t.Fatalf("usage page: %s", u.raw)
		}
		p := h.adminDo(call{method: "GET", path: "/assistant/usage?days=7"})
		h.expect(p, 200, "")
		rows := p.list()
		if len(rows) != 1 || rows[0].(map[string]any)["turns"].(float64) < 5 || rows[0].(map[string]any)["credits"].(float64) <= 0 {
			t.Fatalf("platform usage: %s", p.raw)
		}
	})

	t.Run("plans without the assistant", func(t *testing.T) {
		h.setPlan(tenant.DefaultID, "starter", "")
		info := h.do(call{method: "GET", path: "/api/v1/assistant/info", token: owner})
		if info.data()["available"] != false || info.data()["reason"] != "not_in_plan" || info.data()["in_plan"] != false {
			t.Fatalf("info: %s", info.raw)
		}
		_, _, rr := h.assistantRun(owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "Merhaba"})
		extensionErr(t, rr, "ai_assistant", "ai-assistant", "not_entitled")
		// Earlier threads stay readable and deletable.
		h.expect(h.do(call{method: "GET", path: "/api/v1/assistant/threads/" + thread, token: owner}), 200, "")
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/assistant/threads/" + thread, token: owner}), 204, "")
		if n := h.count("SELECT count(*) FROM assistant_messages"); n != 0 {
			t.Fatalf("messages left: %d", n)
		}
	})
}
