//go:build integration

package app

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// toolCall is a model answer that calls tools (name, arguments, …).
func toolCall(nameArgs ...string) ai.Response {
	r := ai.Response{StopReason: ai.StopToolUse, Usage: ai.Usage{InputTokens: 50, OutputTokens: 5}}
	for i := 0; i+1 < len(nameArgs); i += 2 {
		r.ToolCalls = append(r.ToolCalls, ai.ToolCall{ID: "call_" + nameArgs[i], Name: nameArgs[i], Arguments: json.RawMessage(nameArgs[i+1])})
	}
	return r
}

// lastResults are the tool results the model just got (nil in the first
// round).
func lastResults(req ai.Request) []ai.ToolResult {
	return req.Messages[len(req.Messages)-1].ToolResults
}

// useLookups switches lookup groups on in the profile of setupAI.
func (h *harness) useLookups(e aiEnv, groups ...string) {
	h.t.Helper()
	h.expect(h.do(call{method: "PUT", path: "/api/v1/ai/profiles/" + e.profileID, token: e.owner, body: map[string]any{"name": "Destek",
		"phone_number_id": e.phoneID, "auto_reply": true, "lookups": groups}}), 200, "")
}

// lookupItems are the timeline's lookups, oldest first.
func (h *harness) lookupItems(token, conv string) []map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/activity?limit=200", token: token})
	h.expect(r, 200, "")
	var out []map[string]any
	for _, a := range r.list() {
		if m := a.(map[string]any); m["kind"] == "ai_lookup" {
			out = append(out, m["data"].(map[string]any))
		}
	}
	slices.Reverse(out)
	return out
}

// TestAILookups drives the tool loop of the AI reply path with a test
// tool: scope, usage per round, the timeline, limits and failures.
func TestAILookups(t *testing.T) {
	h := newHarness(t)
	var scopes []ai.LookupScope
	var fail bool
	run := func(_ context.Context, sc ai.LookupScope, args json.RawMessage) (ai.LookupAnswer, error) {
		scopes = append(scopes, sc)
		if fail {
			return ai.LookupAnswer{}, errors.New("backend down")
		}
		return ai.LookupAnswer{Status: ai.LookupFound, Count: 2, Data: map[string]any{"answer": "SECRET-DATA", "args": string(args)}}, nil
	}
	sample := func(context.Context, ai.LookupScope, json.RawMessage) (ai.LookupAnswer, error) {
		return ai.LookupAnswer{Status: ai.LookupFound, Count: 1, Data: "SAMPLE-DATA"}, nil
	}
	e := h.setupAI(nil)
	if err := h.svc.ai.RegisterLookups(ai.LookupGroup{Key: "testing", Tools: []ai.LookupTool{{Name: "test_lookup", Description: "Looks up",
		Parameters: map[string]any{"type": "object", "additionalProperties": false, "required": []any{"q"},
			"properties": map[string]any{"q": map[string]any{"type": "string"}}}, Run: run, Sample: sample}}}); err != nil {
		t.Fatal(err)
	}
	h.useLookups(e, "testing")

	// Two rounds and an answer.
	e.script.answer(func(req ai.Request) (ai.Response, error) {
		switch len(req.Messages) {
		case 1:
			return toolCall("test_lookup", `{"q":"private words"}`), nil
		case 3:
			return toolCall("test_lookup", `{"q":"again"}`), nil
		}
		return aiReply("Buldum.", 0.9, "question")(req)
	})
	h.say("wamid.L1", "Bir şey soracağım")
	reqs := e.script.turns()
	if len(reqs) != 3 || len(reqs[0].Tools) != 1 || !strings.Contains(reqs[0].System, "Looking things up") {
		t.Fatalf("%d requests", len(reqs))
	}
	if got := lastResults(reqs[1]); len(got) != 1 || !strings.Contains(got[0].Content, "SECRET-DATA") {
		t.Fatalf("tool result = %+v", got)
	}
	if len(scopes) != 2 || scopes[0].Phone != "+"+testCustomer || scopes[0].ConversationID == nil || scopes[0].ContactID == nil {
		t.Fatalf("scope = %+v", scopes)
	}
	conv := scopes[0].ConversationID.String()
	items := h.lookupItems(e.owner, conv)
	if len(items) != 2 || items[0]["tool"] != "test_lookup" || items[0]["status"] != "found" || items[0]["count"] != 2.0 {
		t.Fatalf("timeline = %v", items)
	}
	if raw, _ := json.Marshal(items); strings.Contains(string(raw), "SECRET-DATA") || strings.Contains(string(raw), "private words") {
		t.Fatalf("the timeline shows data: %s", raw)
	}
	if n := h.count("SELECT count(*) FROM ai_usage WHERE purpose = 'reply' AND conversation_id = '" + conv + "' AND round IN (0, 1, 2)"); n != 3 {
		t.Fatalf("%d usage rows", n)
	}
	if n := h.count("SELECT count(*) FROM messages WHERE body LIKE '%Buldum.' AND source = 'ai'"); n != 1 {
		t.Fatalf("%d replies", n)
	}

	// A model that never stops asking is made to answer.
	n := len(e.script.turns())
	e.script.answer(func(req ai.Request) (ai.Response, error) {
		if req.NoToolCalls {
			return aiReply("Yeter.", 0.9, "question")(req)
		}
		return toolCall("test_lookup", `{"q":"`+strings.Repeat("x", len(req.Messages))+`"}`), nil
	})
	h.say("wamid.L2", "Bir daha")
	if got := len(e.script.turns()) - n; got != ai.MaxLookupRounds+1 {
		t.Fatalf("%d requests in an endless turn", got)
	}
	// The hourly limit counts turns, not rounds.
	if n := h.count("SELECT count(*) FROM ai_usage WHERE purpose = 'reply' AND round = 0"); n != 2 {
		t.Fatalf("%d turns counted", n)
	}

	// The test console uses samples only.
	seen := len(scopes)
	e.script.answer(func(req ai.Request) (ai.Response, error) {
		if r := lastResults(req); r != nil {
			return aiReply(r[0].Content, 0.9, "question")(req)
		}
		return toolCall("test_lookup", `{"q":"x"}`), nil
	})
	r := h.do(call{method: "POST", path: "/api/v1/ai/profiles/" + e.profileID + "/test", token: e.owner,
		body: map[string]any{"messages": []any{map[string]any{"role": "user", "text": "Merhaba"}}}})
	h.expect(r, 200, "")
	if d := r.data(); len(scopes) != seen || !strings.Contains(d["reply"].(map[string]any)["reply"].(string), "SAMPLE-DATA") ||
		len(d["lookups"].([]any)) != 1 {
		t.Fatalf("test console = %v", d)
	}

	// A provider error in the middle of the loop: a person takes over, and
	// what was looked up is on the timeline.
	e.script.answer(func(req ai.Request) (ai.Response, error) {
		if lastResults(req) != nil {
			return ai.Response{}, &ai.Error{Kind: ai.KindUnavailable, Provider: ai.KindFake, Message: "down"}
		}
		return toolCall("test_lookup", `{"q":"x"}`), nil
	})
	before := len(h.lookupItems(e.owner, conv))
	h.say("wamid.L3", "Peki ya bu?")
	if c := h.conversation(e.owner, conv); c["owner_type"] == "ai" {
		t.Fatalf("the AI still owns the conversation: %v", c)
	}
	if got := len(h.lookupItems(e.owner, conv)); got != before+1 {
		t.Fatalf("%d lookups on the timeline, want %d", got, before+1)
	}

	// A failed lookup: whatever the model says is not sent.
	fail = true
	e.script.answer(func(req ai.Request) (ai.Response, error) {
		if r := lastResults(req); r != nil {
			if !r[0].IsError || strings.Contains(r[0].Content, "backend down") {
				t.Errorf("failed lookup = %+v", r[0])
			}
			return aiReply("Kesinlikle yarın gelir.", 0.99, "question")(req)
		}
		return toolCall("test_lookup", `{"q":"x"}`), nil
	})
	h.expect(h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/handoff", token: e.owner, body: map[string]any{"to": "ai"}}), 200, "")
	h.say("wamid.L4", "Ne zaman gelir?")
	if n := h.count("SELECT count(*) FROM messages WHERE body LIKE '%Kesinlikle yarın%'"); n != 0 {
		t.Fatal("a guess was sent")
	}
	if n := h.count("SELECT count(*) FROM conversation_handoffs WHERE reason = 'no_answer' AND reason_detail = 'lookup_failed'"); n != 1 {
		t.Fatalf("%d handoffs", n)
	}

	// An update without lookups keeps them; unknown groups are refused.
	path := "/api/v1/ai/profiles/" + e.profileID
	r = h.do(call{method: "PUT", path: path, token: e.owner, body: map[string]any{"name": "Destek", "phone_number_id": e.phoneID}})
	h.expect(r, 200, "")
	if got := r.data()["lookups"].([]any); len(got) != 1 {
		t.Fatalf("lookups = %v", got)
	}
	h.expect(h.do(call{method: "PUT", path: path, token: e.owner, body: map[string]any{"name": "Destek", "lookups": []string{"nothing"}}}), 422, "")
}
