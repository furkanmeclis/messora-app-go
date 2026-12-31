package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Outcome is the answer of a tool call, the same for the MCP server and
// the in-panel assistant.
type Outcome struct {
	// Status is the operation's HTTP status (0: it did not run).
	Status int
	// Text is the answer as JSON text: {"data":…, "next_cursor":…,
	// "total":…}, {"ok":true} or {"error":{"code","message","details"}}.
	Text string
	// Structured is Text as an object (nil for errors and cut answers).
	Structured map[string]any
	// IsError marks a failed call; Code is the API's error code.
	IsError bool
	Code    string
}

func errorOutcome(status int, code, message string, details any) Outcome {
	body := map[string]any{"error": map[string]any{"code": code, "message": message}}
	if details != nil {
		body["error"].(map[string]any)["details"] = details
	}
	b, _ := json.Marshal(body)
	return Outcome{Status: status, Text: string(b), IsError: true, Code: code}
}

// Invoke runs t's API operation in-process through the API guard. ctx must
// carry the member (apiguard.WithDelegate with principal.With) and the
// request's tenant and host; the guard then applies the member's role, the
// plan, validation, rate limits, idempotency and the handlers' own audit.
func (s *Service) Invoke(ctx context.Context, t *Tool, args map[string]any) Outcome {
	if s.api == nil {
		return errorOutcome(0, "SERVICE_UNAVAILABLE", "The tools are starting", nil)
	}
	if t.FreeOnly {
		if prep := s.Prepare(ctx, t, args); prep.Refusal != nil {
			return *prep.Refusal
		}
	}
	path := t.Path
	for _, name := range t.pathParams {
		v, ok := args[name]
		str := fmt.Sprint(v)
		if !ok || str == "" {
			return errorOutcome(0, "VALIDATION_ERROR", "Missing argument "+name, nil)
		}
		path = strings.ReplaceAll(path, "{"+name+"}", url.PathEscape(str))
	}
	for _, name := range t.requiredQuery {
		if v, ok := args[name]; !ok || v == nil || fmt.Sprint(v) == "" {
			return errorOutcome(0, "VALIDATION_ERROR", "Missing argument "+name, nil)
		}
	}
	q := url.Values{}
	for _, name := range t.queryParams {
		arg := args[name]
		if arg == nil {
			arg = t.Default[name]
		}
		switch v := arg.(type) {
		case nil:
		case []any:
			list := make([]string, len(v))
			for i, e := range v {
				list[i] = fmt.Sprint(e)
			}
			if slices.Contains(t.commaParams, name) && len(list) > 0 {
				list = []string{strings.Join(list, ",")}
			}
			q[name] = list
		case float64:
			q.Set(name, strconv.FormatFloat(v, 'f', -1, 64))
		default:
			q.Set(name, fmt.Sprint(v))
		}
	}
	target := "/api/v1" + path
	if len(q) > 0 {
		target += "?" + q.Encode()
	}
	var body io.Reader
	if len(t.bodyProps) > 0 {
		b := map[string]any{}
		for _, name := range t.bodyProps {
			if v, ok := args[name]; ok {
				b[name] = v
			}
		}
		raw, err := json.Marshal(b)
		if err != nil {
			return errorOutcome(0, "VALIDATION_ERROR", "The arguments cannot be encoded", nil)
		}
		body = bytes.NewReader(raw)
	}
	// A fresh routing context: the caller's route must not steer the API router.
	req, err := http.NewRequestWithContext(context.WithValue(ctx, chi.RouteCtxKey, (*chi.Context)(nil)), t.Method, target, body)
	if err != nil {
		return errorOutcome(0, "VALIDATION_ERROR", err.Error(), nil)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	} else {
		req.Body = http.NoBody // handlers expect a body, as from the server
	}
	req.RemoteAddr = "127.0.0.1:0" // in-process; the client address is in the context
	req.Header.Set("Accept", "application/json")
	if key, ok := args[idempotencyArg].(string); ok && key != "" && t.idempotent {
		req.Header.Set("Idempotency-Key", key)
	}
	rec := &recorder{header: http.Header{}, status: http.StatusOK}
	s.api.ServeHTTP(rec, req)
	if rec.truncated {
		return errorOutcome(rec.status, "RESULT_TOO_LARGE", "The answer is too large: ask for fewer items (limit) or narrow the filters", nil)
	}

	var env struct {
		Data  json.RawMessage `json:"data"`
		Meta  map[string]any  `json:"meta"`
		Error *struct {
			Code    string `json:"code"`
			Message string `json:"message"`
			Details any    `json:"details"`
		} `json:"error"`
	}
	_ = json.Unmarshal(rec.body.Bytes(), &env)
	if rec.status >= 400 {
		if env.Error != nil {
			msg := env.Error.Message
			if rec.status == http.StatusTooManyRequests {
				msg += " (retry in " + rec.header.Get("Retry-After") + " s)"
			}
			return errorOutcome(rec.status, env.Error.Code, msg, env.Error.Details)
		}
		return errorOutcome(rec.status, "HTTP_"+strconv.Itoa(rec.status), http.StatusText(rec.status), nil)
	}
	if rec.status == http.StatusNoContent || len(env.Data) == 0 {
		return Outcome{Status: rec.status, Text: `{"ok":true}`, Structured: map[string]any{"ok": true}}
	}
	if r := s.unreadyPack(ctx, t, env.Data); r != nil {
		return *r
	}
	if p := principal.From(ctx); t.Category == "market" && p != nil && p.Assistant != nil {
		env.Data = withoutIcons(env.Data)
	}
	if len(t.Hide) > 0 {
		env.Data = without(env.Data, t.Hide)
	}
	out := map[string]any{"data": env.Data}
	if c, ok := env.Meta["next_cursor"].(string); ok && c != "" {
		out["next_cursor"] = c
	}
	if total, ok := env.Meta["total"]; ok {
		out["total"] = total
	}
	text, _ := json.Marshal(out)
	// The assistant cuts long answers itself and reads on in them
	// (internal/modules/assistant/more.go).
	if p := principal.From(ctx); len(text) > maxToolResultBytes && (p == nil || p.Assistant == nil) {
		text = append(text[:maxToolResultBytes:maxToolResultBytes], []byte("… (truncated: ask for fewer items with limit or filters)")...)
		return Outcome{Status: rec.status, Text: string(text)}
	}
	return Outcome{Status: rec.status, Text: string(text), Structured: out}
}

// without is data with the fields named hide left out, at any depth. An
// answer that cannot be read is left out whole.
func without(data json.RawMessage, hide []string) json.RawMessage {
	d := json.NewDecoder(bytes.NewReader(data))
	d.UseNumber()
	var v any
	if d.Decode(&v) != nil {
		return json.RawMessage("null")
	}
	var walk func(any)
	walk = func(v any) {
		switch x := v.(type) {
		case map[string]any:
			for _, k := range hide {
				delete(x, k)
			}
			for _, e := range x {
				walk(e)
			}
		case []any:
			for _, e := range x {
				walk(e)
			}
		}
	}
	walk(v)
	b, err := json.Marshal(v)
	if err != nil {
		return json.RawMessage("null")
	}
	return b
}
