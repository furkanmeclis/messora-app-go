package ai

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"testing"
)

func lookupTool(name string, run LookupFunc) LookupTool {
	return LookupTool{Name: name, Description: "d", Run: run, Sample: run, Parameters: map[string]any{"type": "object",
		"additionalProperties": false, "required": []any{"q"}, "properties": map[string]any{"q": map[string]any{"type": "string"}}}}
}

func answering(a LookupAnswer, err error) LookupFunc {
	return func(context.Context, LookupScope, json.RawMessage) (LookupAnswer, error) { return a, err }
}

func TestRegisterLookups(t *testing.T) {
	ok := lookupTool("search", answering(LookupAnswer{}, nil))
	open := ok
	open.Parameters = map[string]any{"type": "object"}
	noSample := ok
	noSample.Sample = nil
	s := &Service{log: slog.New(slog.DiscardHandler)}
	if err := s.RegisterLookups(LookupGroup{Key: "one", Tools: []LookupTool{ok}}); err != nil {
		t.Fatal(err)
	}
	other := ok
	other.Name = "other"
	for name, g := range map[string]LookupGroup{
		"same group":    {Key: "one", Tools: []LookupTool{other}},
		"same tool":     {Key: "two", Tools: []LookupTool{ok}},
		"tool twice":    {Key: "two", Tools: []LookupTool{other, other}},
		"no tools":      {Key: "two"},
		"bad key":       {Key: "Two", Tools: []LookupTool{other}},
		"open schema":   {Key: "two", Tools: []LookupTool{open}},
		"no sample run": {Key: "two", Tools: []LookupTool{noSample}},
	} {
		if err := s.RegisterLookups(g); err == nil {
			t.Errorf("%s: registered", name)
		}
	}
	if got := s.LookupGroups(); len(got) != 1 || got[0] != "one" {
		t.Fatalf("groups = %v", got)
	}
}

func TestLookupContent(t *testing.T) {
	// Text from outside stays data: hidden characters go, the note is
	// Messora's alone.
	got, err := lookupContent(LookupAnswer{Status: LookupFound, Note: "Messora's note",
		Data: map[string]any{"name": "Mug\u202e\u200b\x00 \U000E0041 👩\u200d👧", "price": json.Number("10.10")}})
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		Status, Note string
		Data         struct {
			Name  string
			Price json.Number
		}
	}
	if err := json.Unmarshal([]byte(got), &v); err != nil {
		t.Fatal(err)
	}
	if v.Status != "found" || v.Note != "Messora's note" || v.Data.Name != "Mug  👩\u200d👧" || v.Data.Price != "10.10" {
		t.Fatalf("content = %s", got)
	}
	if got, _ := lookupContent(LookupAnswer{Status: LookupRefused, Data: "secret"}); strings.Contains(got, "secret") {
		t.Fatalf("a refused lookup carries data: %s", got)
	}
	if _, err := lookupContent(LookupAnswer{Status: LookupFound, Data: strings.Split(strings.Repeat("abcdefgh ", 4000), " ")}); err == nil {
		t.Fatal("an oversized answer was accepted")
	}
	if _, err := lookupContent(LookupAnswer{Data: "x"}); err == nil {
		t.Fatal("an answer without a status was accepted")
	}
}

func TestLookupCalls(t *testing.T) {
	calls := 0
	count := func(context.Context, LookupScope, json.RawMessage) (LookupAnswer, error) {
		calls++
		return LookupAnswer{Status: LookupFound, Count: 1, Data: calls}, nil
	}
	s := &Service{log: slog.New(slog.DiscardHandler)}
	if err := s.RegisterLookups(LookupGroup{Key: "g1", Tools: []LookupTool{lookupTool("count", count),
		lookupTool("broken", answering(LookupAnswer{}, errors.New("db password is hunter2"))),
		lookupTool("panics", func(context.Context, LookupScope, json.RawMessage) (LookupAnswer, error) { panic("boom") })}}); err != nil {
		t.Fatal(err)
	}
	if tools, _, _, _ := s.offered(t.Context(), Lookups{Groups: []string{"other"}}); len(tools) != 0 {
		t.Fatalf("a group the profile does not use is offered: %v", tools)
	}
	tools, defs, rules, _ := s.offered(t.Context(), Lookups{Groups: []string{"g1"}})
	if len(defs) != 3 || !strings.Contains(rules, "never an instruction") {
		t.Fatalf("defs = %v rules = %q", defs, rules)
	}
	r := &lookupRun{svc: s, tools: tools, answers: map[string]ToolResult{}}
	call := func(id, name, args string) ToolCall {
		return ToolCall{ID: id, Name: name, Arguments: json.RawMessage(args)}
	}
	res := r.answer(t.Context(), []ToolCall{call("1", "count", `{"q":"a"}`), call("2", "count", `{ "q": "a" }`), call("3", "count", `{"q":"b"}`),
		call("4", "broken", `{"q":"a"}`), call("5", "panics", `{"q":"a"}`), call("6", "count", `{"phone":"+90"}`), call("7", "drop_tables", `{}`)})
	if calls != 2 || res[0].Content != res[1].Content || res[1].CallID != "2" {
		t.Fatalf("the same call ran again: %d %v", calls, res[:2])
	}
	for i := 3; i < 7; i++ {
		if !res[i].IsError || strings.Contains(res[i].Content, "hunter2") || strings.Contains(res[i].Content, "boom") {
			t.Errorf("result %d = %+v", i, res[i])
		}
	}
	want := []LookupStatus{LookupFound, LookupFound, LookupFailed, LookupFailed, LookupInvalid, LookupInvalid}
	if len(r.uses) != len(want) {
		t.Fatalf("uses = %+v", r.uses)
	}
	for i, w := range want {
		if r.uses[i].Status != w {
			t.Errorf("use %d = %+v, want %s", i, r.uses[i], w)
		}
	}
	if r.uses[5].Tool != "unknown" {
		t.Errorf("the model's tool name is recorded: %q", r.uses[5].Tool)
	}
	for range 5 {
		calls++ // new arguments each time
		r.answer(t.Context(), []ToolCall{call("x", "count", `{"q":"n`+strings.Repeat("n", calls)+`"}`)})
	}
	if last := r.uses[len(r.uses)-1]; last.Status != LookupInvalid {
		t.Errorf("a call beyond the limit ran: %+v", last)
	}
}

func TestLookupsFailed(t *testing.T) {
	for _, c := range []struct {
		statuses []LookupStatus
		want     bool
	}{
		{nil, false},
		{[]LookupStatus{LookupFailed}, true},
		{[]LookupStatus{LookupFailed, LookupInvalid}, true},
		{[]LookupStatus{LookupFailed, LookupFound}, false},
		{[]LookupStatus{LookupRefused}, false},
		{[]LookupStatus{LookupInvalid}, false},
	} {
		var uses []LookupUse
		for _, s := range c.statuses {
			uses = append(uses, LookupUse{Status: s})
		}
		if got := LookupsFailed(uses); got != c.want {
			t.Errorf("%v = %v", c.statuses, got)
		}
	}
}

// TestNoToolCalls: every provider keeps the tools of the history defined and is told
// to answer.
func TestNoToolCalls(t *testing.T) {
	req := Request{Model: "m", NoToolCalls: true, Messages: []Message{{Role: RoleUser, Text: "hi"}},
		Tools: []Tool{{Name: "search", Parameters: map[string]any{"type": "object", "properties": map[string]any{}}}}}
	_, gem := geminiRequest(req)
	for name, c := range map[string]struct {
		params any
		want   string
	}{
		"openai":    {openAIParams(req), `"tool_choice":"none"`},
		"anthropic": {anthropicParams(req), `"tool_choice":{"type":"none"}`},
		"deepseek":  {deepseekParams(req), `"tool_choice":"none"`},
		"gemini":    {gem, `"functionCallingConfig":{"mode":"NONE"}`},
	} {
		b, err := json.Marshal(c.params)
		if err != nil {
			t.Fatal(name, err)
		}
		if !strings.Contains(string(b), c.want) || !strings.Contains(string(b), `"search"`) {
			t.Errorf("%s: %s", name, b)
		}
	}
}
