//go:build integration

package app

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// mobileAssistantRun is assistantRun from the phone: no panel in between,
// and an X-App-Version header only when version is set (the app's
// assistant stream sent none before 1.0.2).
func (h *harness) mobileAssistantRun(token, path string, body any, version string) (int, []sseEvent, resp) {
	h.t.Helper()
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", h.srv.URL+"/api/v1"+path, bytes.NewReader(b))
	req.Host = h.host
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set(tenant.HostHeader, h.host)
	req.Header.Set("Authorization", "Bearer "+token)
	if version != "" {
		req.Header.Set(httpx.AppVersionHeader, version)
	}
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

// The store app 1.0.1 shows no privacy declaration on its approval card
// and its assistant stream sends no app version: approving an install from
// it is refused with UPDATE_REQUIRED, from the version its device last
// reported. A device on 1.0.2 approves, and the extension is installed.
func TestAssistantInstallFromAnOldApp(t *testing.T) {
	h := newHarness(t)
	h.useAIEmulator()
	owner := h.ownerSession("owner@example.com", "Ayşe Owner")
	h.publishMarket()
	r := h.adminDo(call{method: "POST", path: "/ai-providers", body: map[string]any{"kind": "fake", "name": "Messora fake", "api_key": aiKey}})
	h.expect(r, 201, "")
	h.enableAI(owner, "", "")
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{
		"assistant": map[string]any{"provider_id": r.data()["id"], "model": "fake-small"}}}), 200, "")

	var key string
	var version float64
	for _, x := range h.do(call{method: "GET", path: "/api/v1/extensions", token: owner}).list() {
		e := x.(map[string]any)
		if e["free"] == true && e["kind"] == "content" && len(e["offer"].(map[string]any)["requires"].([]any)) == 0 {
			key = e["key"].(string)
			break
		}
	}
	if key == "" {
		t.Fatal("no free extension")
	}
	ext := h.do(call{method: "GET", path: "/api/v1/extensions/" + key, token: owner}).data()
	version = ext["privacy"].(map[string]any)["version"].(float64)
	h.svc.ai.SetFakeScript(func(_ context.Context, req ai.Request) (ai.Response, error) {
		usage := ai.Usage{InputTokens: 100, OutputTokens: 10}
		if tail := req.Messages[len(req.Messages)-1]; tail.Role == ai.RoleTool {
			return ai.Response{Text: "Tamam.", StopReason: ai.StopEnd, Usage: usage}, nil
		}
		args, _ := json.Marshal(map[string]any{"extensionKey": key, "accept_privacy": true, "privacy_version": version})
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage,
			ToolCalls: []ai.ToolCall{{ID: "call_install", Name: "install_extension", Arguments: args}}}, nil
	})

	phone := str(h.mobileSession(h.host, "owner@example.com", ownerPassword, "inst-assistant-0001", nil), "access_token")
	installed := func() int {
		return h.count("SELECT count(*) FROM extension_installations i JOIN extension_versions v ON v.key = i.extension_key AND v.version = i.version WHERE v.runtime <> 'builtin'")
	}
	propose := func() (thread, callID string) {
		t.Helper()
		th := h.mobile(call{method: "POST", path: "/api/v1/assistant/threads", token: phone, body: map[string]any{}})
		h.expect(th, 201, "")
		thread = th.data()["id"].(string)
		_, events, rr := h.mobileAssistantRun(phone, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "Karşılama paketini kur"}, "")
		if events == nil {
			t.Fatalf("message: %s", rr.raw)
		}
		part := toolPart(t, lastDone(t, events), "install_extension")
		if part["state"] != "pending" || part["extension"] == nil {
			t.Fatalf("card: %v", part)
		}
		return thread, part["id"].(string)
	}
	setDevice := func(v string) {
		if _, err := h.owner.Exec(context.Background(), `UPDATE mobile_devices SET app_version = $1`, v); err != nil {
			t.Fatal(err)
		}
	}

	setDevice("1.0.1")
	thread, callID := propose()
	st, _, rr := h.mobileAssistantRun(phone, "/assistant/threads/"+thread+"/tool-calls/"+callID, map[string]any{"approve": true}, "")
	if st != 409 || rr.errCode() != "UPDATE_REQUIRED" || !strings.Contains(string(rr.raw), "/market/"+key) || installed() != 0 {
		t.Fatalf("1.0.1: %d %s (installed %d)", st, rr.raw, installed())
	}

	// The call still waits; the same device, now on 1.0.2, approves it.
	setDevice("1.0.2")
	_, events, rr := h.mobileAssistantRun(phone, "/assistant/threads/"+thread+"/tool-calls/"+callID, map[string]any{"approve": true}, "")
	if events == nil {
		t.Fatalf("1.0.2: %s", rr.raw)
	}
	if p := toolPart(t, lastDone(t, events), "install_extension"); p["state"] != "done" || installed() != 1 {
		t.Fatalf("1.0.2: %v (installed %d)", p, installed())
	}
}
