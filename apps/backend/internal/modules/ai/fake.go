package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"
)

// FakeScript answers a request of the fake provider. Tests install
// one with Service.SetFakeScript to drive conversations deterministically.
type FakeScript func(ctx context.Context, req Request) (Response, error)

// FakeClient is the scriptable provider of kind "fake". It is only
// available when AI_FAKE_PROVIDER is on (development and test).
//
// Without a script it answers deterministically: the text is
// "Fake reply to: <last user message>"; with an output schema it returns
// an object built from the schema (strings get that text, numbers 0.9,
// booleans false, enums their first value, arrays empty). A last user
// message starting with "fake:error:<kind>" fails with that error kind.
type FakeClient struct {
	Script FakeScript
}

// Generate implements Client.
func (f *FakeClient) Generate(ctx context.Context, req Request) (Response, error) {
	start := time.Now()
	if f.Script != nil {
		r, err := f.Script(ctx, req)
		if r.Model == "" {
			r.Model = req.Model
		}
		r.Latency = time.Since(start)
		return r, err
	}
	last := ""
	for _, m := range req.Messages {
		if m.Role == RoleUser {
			last = m.Text
		}
	}
	if r, ok := fakeToolTurn(req, last); ok {
		return r, nil
	}
	in := int64(len(strings.Fields(req.System)))
	for _, m := range req.Messages {
		in += int64(len(strings.Fields(m.Text)))
	}
	r := Response{Model: req.Model, StopReason: StopEnd, Usage: Usage{InputTokens: max(in, 1)}}
	if kind, ok := strings.CutPrefix(strings.TrimSpace(last), "fake:error:"); ok {
		r.StopReason = StopOther
		return r, &Error{Kind: ErrorKind(strings.Fields(kind + " x")[0]), Provider: KindFake, Message: "scripted failure"}
	}
	r.Text = "Fake reply to: " + last
	n := 0
	for _, m := range req.Messages {
		n += len(m.Images)
	}
	if n > 0 {
		r.Text += fmt.Sprintf(" (pictures seen: %d)", n)
	}
	if req.Output != nil {
		v := fakeValue(req.Output.Schema, r.Text)
		if req.Output.Name == "messora_chat_look" {
			v = map[string]any{"names": []string{"December orders", "Orders over 1,000", "Supplier offer", "January contacts"}, "icon": "bag", "color": "teal"}
		}
		b, _ := json.Marshal(v)
		r.Structured = b
		r.Text = string(b)
	}
	r.Usage.OutputTokens = int64(len(strings.Fields(r.Text)))
	return r, nil
}

// Stream implements Streamer: the answer of Generate, handed over word by
// word.
func (f *FakeClient) Stream(ctx context.Context, req Request, onText func(string)) (Response, error) {
	r, err := f.Generate(ctx, req)
	if onText != nil && r.Text != "" {
		words := strings.SplitAfter(r.Text, " ")
		for _, w := range words {
			if ctx.Err() != nil {
				return r, &Error{Kind: KindUnavailable, Provider: KindFake, Message: "the request timed out or was cancelled"}
			}
			onText(w)
		}
	}
	return r, err
}

// fakeToolTurn drives a tool-calling loop without a script (the in-panel
// assistant's end-to-end tests): with tools offered, a user message
// "fake:tool:<name> <json arguments>" calls that tool; once the results
// are back, the answer quotes them (in the output schema when asked). Other messages answer as usual.
func fakeToolTurn(req Request, lastUser string) (Response, bool) {
	if len(req.Tools) == 0 || len(req.Messages) == 0 {
		return Response{}, false
	}
	in := int64(len(strings.Fields(req.System)) + len(req.Tools))
	tail := req.Messages[len(req.Messages)-1]
	if tail.Role == RoleTool {
		var parts []string
		for _, res := range tail.ToolResults {
			c := res.Content
			if len([]rune(c)) > 300 {
				c = string([]rune(c)[:300]) + "…"
			}
			status := "result"
			if res.IsError {
				status = "error"
			}
			parts = append(parts, "**"+res.Name+"** "+status+": `"+c+"`")
		}
		text := "Fake answer from the tools. " + strings.Join(parts, " ")
		r := Response{Model: req.Model, StopReason: StopEnd, Text: text,
			Usage: Usage{InputTokens: max(in, 1), OutputTokens: int64(len(strings.Fields(text)))}}
		if req.Output != nil {
			r.Structured, _ = json.Marshal(fakeValue(req.Output.Schema, text))
			r.Text = string(r.Structured)
		}
		return r, true
	}
	rest, ok := strings.CutPrefix(strings.TrimSpace(lastUser), "fake:tool:")
	if !ok || tail.Role != RoleUser || req.NoToolCalls {
		return Response{}, false
	}
	name, args, _ := strings.Cut(rest, " ")
	args = strings.TrimSpace(args)
	if args == "" || !json.Valid([]byte(args)) {
		args = "{}"
	}
	return Response{Model: req.Model, StopReason: StopToolUse, Text: "Let me check that.",
		ToolCalls: []ToolCall{{ID: "fake_call_" + strconv.Itoa(len(req.Messages)), Name: name, Arguments: json.RawMessage(args)}},
		Usage:     Usage{InputTokens: max(in, 1), OutputTokens: 4}}, true
}

func fakeValue(s map[string]any, text string) any {
	if enum, ok := s["enum"].([]any); ok && len(enum) > 0 {
		return enum[0]
	}
	types := schemaTypes(s["type"])
	t := ""
	for _, x := range types {
		if x != "null" {
			t = x
			break
		}
	}
	switch t {
	case "object":
		props, _ := s["properties"].(map[string]any)
		keys := make([]string, 0, len(props))
		for k := range props {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		out := map[string]any{}
		for _, k := range keys {
			ps, _ := props[k].(map[string]any)
			out[k] = fakeValue(ps, text)
		}
		return out
	case "array":
		return []any{}
	case "number":
		return 0.9
	case "integer":
		return 1
	case "boolean":
		return false
	case "string":
		return text
	}
	return nil
}

func fakeModels(ProviderConfig) ([]ModelInfo, error) {
	yes := ptr(true)
	return []ModelInfo{
		{ID: "fake-small", DisplayName: "Fake small", ContextWindow: ptr(int64(32000)), MaxOutput: ptr(int64(4096)),
			Capabilities: Capabilities{Tools: yes, StructuredOutput: yes, Vision: ptr(false)}, Lifecycle: ptr("active")},
		{ID: "fake-large", DisplayName: "Fake large", ContextWindow: ptr(int64(200000)), MaxOutput: ptr(int64(16000)),
			Capabilities: Capabilities{Tools: yes, StructuredOutput: yes, Vision: yes, Thinking: yes}, Lifecycle: ptr("active")},
	}, nil
}
