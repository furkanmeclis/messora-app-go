//go:build integration

package app

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// classifierStub is the company's classifier: it records what it got and
// answers with answer (or status, or after a delay).
type classifierStub struct {
	srv    *httptest.Server
	hits   atomic.Int32
	secret atomic.Value
	valid  atomic.Bool
	body   atomic.Value
	answer string
	status int
	delay  time.Duration
}

func newClassifierStub(t *testing.T, answer string) *classifierStub {
	s := &classifierStub{answer: answer, status: http.StatusOK}
	s.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.hits.Add(1)
		body, _ := io.ReadAll(r.Body)
		s.body.Store(body)
		if secret, ok := s.secret.Load().(string); ok {
			s.valid.Store(webhooks.Verify(secret, r.Header.Get(webhooks.HeaderSignature), body, 5*time.Minute, time.Now()))
		}
		if s.delay > 0 {
			select {
			case <-time.After(s.delay):
			case <-r.Context().Done():
				return
			}
		}
		w.WriteHeader(s.status)
		_, _ = w.Write([]byte(s.answer))
	}))
	t.Cleanup(s.srv.Close)
	return s
}

// useClassifier points the workspace's classifier at stub, first in the
// routing chain, with a fresh secret the stub verifies.
func (h *harness) useClassifier(owner string, stub *classifierStub, settings map[string]any) {
	h.t.Helper()
	h.svc.classifier.SetClient(safehttp.New(safehttp.Options{AllowPrivate: true, AllowHTTP: true, MaxResponseBytes: 64 << 10}))
	body := map[string]any{"url": stub.srv.URL, "mode": "direct"}
	for k, v := range settings {
		body[k] = v
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/classifier", token: owner, body: body}), 200, "")
	r := h.do(call{method: "POST", path: "/api/v1/departments/classifier/rotate-secret", token: owner})
	h.expect(r, 200, "")
	secret := r.data()["secret"].(string)
	if c := r.data()["classifier"].(map[string]any); c["secret_set"] != true || c["secret_preview"] != secret[len(secret)-4:] {
		h.t.Fatalf("rotate: %s", r.raw)
	}
	stub.secret.Store(secret)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/routing", token: owner, body: map[string]any{
		"methods": []map[string]any{{"method": "external", "enabled": true}}, "number_rules": []any{}, "tag_rules": []any{}}}), 200, "")
}

func TestClassifierPlacesConversation(t *testing.T) {
	h, owner, _, support, _ := routingMode(t)
	agentTok, agentID := h.invite(owner, "agent@example.com", "agent")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + support + "/members", token: owner, body: map[string]any{
		"members": []map[string]any{{"user_id": agentID, "role": "member"}}}}), 200, "")
	// The classifier's assignee gets it while available (pool mode).
	h.expect(h.do(call{method: "PUT", path: "/api/v1/me/status", token: agentTok, body: map[string]any{"status": "available"}}), 200, "")
	stub := newClassifierStub(t, `{"department":"support","assignee":"agent@example.com","note":"refund"}`)
	h.useClassifier(owner, stub, map[string]any{"send_phone": false})
	r := h.do(call{method: "GET", path: "/api/v1/departments/classifier", token: owner})
	h.expect(r, 200, "")
	if strings.Contains(string(r.raw), "mcls_") || r.data()["send_phone"] != false {
		t.Fatalf("classifier: %s", r.raw)
	}

	h.inbound(testCustomer, "wamid.cls1", "iade istiyorum", time.Now())
	conv := h.conversationOf(testCustomer)
	h.pump(h.ctx(), 2)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed' AND routing_reason = 'external'
		AND department_id = $2 AND assignee_id = $3`, conv, support, agentID); n != 1 {
		t.Fatal("not placed by the classifier")
	}
	if !stub.valid.Load() {
		t.Fatal("the signature did not verify")
	}
	var req map[string]any
	_ = json.Unmarshal(stub.body.Load().([]byte), &req)
	contact := req["contact"].(map[string]any)
	if _, ok := contact["phone"]; ok || len(req["departments"].([]any)) != 2 || req["messages"].([]any)[0].(map[string]any)["text"] != "iade istiyorum" {
		t.Fatalf("request: %v", req)
	}
	r = h.do(call{method: "GET", path: "/api/v1/departments/classifier/calls", token: owner})
	h.expect(r, 200, "")
	calls := r.list()
	if len(calls) != 1 {
		t.Fatalf("calls: %s", r.raw)
	}
	if c := calls[0].(map[string]any); c["outcome"] != "ok" || c["department_id"] != support || c["test"] != false {
		t.Fatalf("calls: %s", r.raw)
	}
}

func TestClassifierTimeoutFallsThroughChain(t *testing.T) {
	h, owner, _, _, _ := routingMode(t)
	stub := newClassifierStub(t, `{"department":"support"}`)
	stub.delay = 2 * time.Second
	h.useClassifier(owner, stub, map[string]any{"timeout_ms": 500})
	h.inbound(testCustomer, "wamid.cls2", "merhaba", time.Now())
	conv := h.conversationOf(testCustomer)
	h.pump(h.ctx(), 2)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed' AND routing_reason = 'default'`, conv); n != 1 {
		t.Fatal("not placed in the default department")
	}
	if n := h.count(`SELECT count(*) FROM department_classifier_calls WHERE outcome = 'timeout' AND conversation_id = $1`, conv); n != 1 {
		t.Fatal("the timeout is not logged")
	}
}

func TestBreakerOpensAfterFive(t *testing.T) {
	h, owner, _, _, _ := routingMode(t)
	stub := newClassifierStub(t, `oops`)
	stub.status = http.StatusInternalServerError
	h.useClassifier(owner, stub, nil)
	for i := range 6 {
		from := "90555111220" + string(rune('0'+i))
		h.inbound(from, "wamid.brk"+string(rune('0'+i)), "merhaba", time.Now())
		h.pump(h.ctx(), 2)
	}
	if n := stub.hits.Load(); n != 5 {
		t.Fatalf("classifier called %d times, want 5", n)
	}
	if n := h.count(`SELECT count(*) FROM department_classifier WHERE breaker_open_until > now()`); n != 1 {
		t.Fatal("the breaker is not open")
	}
	if n := h.count(`SELECT count(*) FROM department_classifier_calls WHERE outcome = 'breaker_open'`); n != 1 {
		t.Fatalf("breaker_open calls: %d", n)
	}
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->>'kind' = 'classifier.unavailable'`); n != 1 {
		t.Fatalf("notifications: %d", n)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE routing_state = 'placed' AND routing_reason = 'default'`); n != 6 {
		t.Fatalf("placed in default: %d", n)
	}
	r := h.do(call{method: "GET", path: "/api/v1/departments/classifier", token: owner})
	if r.data()["breaker_open_until"] == nil {
		t.Fatalf("classifier: %s", r.raw)
	}
}

// webhookModeConversation sets the classifier to webhook mode, subscribes
// a receiver to conversation.routing_requested and has a customer write.
func webhookModeConversation(t *testing.T) (h *harness, owner, support, conv string) {
	h, owner, _, support, _ = routingMode(t)
	h.allowLocalReceivers()
	h.createEndpoint(owner, newHookReceiver(t), "conversation.routing_requested")
	h.useClassifier(owner, newClassifierStub(t, `{}`), map[string]any{"mode": "webhook", "wait_seconds": 30})
	h.inbound(testCustomer, "wamid.wh1", "faturam yanlış", time.Now())
	conv = h.conversationOf(testCustomer)
	h.pump(h.ctx(), 2)
	return h, owner, support, conv
}

func TestWebhookModeAnswerPlaces(t *testing.T) {
	h, owner, support, conv := webhookModeConversation(t)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'pending'`, conv); n != 1 {
		t.Fatal("not waiting for the answer")
	}
	var payload []byte
	if err := h.pool.QueryRow(h.ctx(), `SELECT payload FROM outgoing_webhook_events WHERE type = 'conversation.routing_requested'`).Scan(&payload); err != nil {
		t.Fatal(err)
	}
	var env struct {
		Data map[string]any `json:"data"`
	}
	_ = json.Unmarshal(payload, &env)
	if env.Data["answer_before"] == nil || env.Data["conversation"].(map[string]any)["id"] != conv {
		t.Fatalf("event: %s", payload)
	}
	if n := h.countRows(`SELECT count(*) FROM outbox_events WHERE topic = 'task:departments:route_resume' AND published_at IS NULL
		AND available_at > now() + interval '20 seconds'`); n != 1 {
		t.Fatal("no resume scheduled after the wait")
	}
	r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/route", token: owner, body: map[string]any{"department": "nope"}})
	h.expect(r, 422, "VALIDATION_ERROR")
	r = h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/route", token: owner, body: map[string]any{"department": "support", "note": "fatura"}})
	h.expect(r, 200, "")
	if r.data()["routing_reason"] != "external" || r.data()["conversation"].(map[string]any)["id"] != conv {
		t.Fatalf("route: %s", r.raw)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed' AND routing_reason = 'external' AND department_id = $2`,
		conv, support); n != 1 {
		t.Fatal("not placed by the answer")
	}
	if n := h.count(`SELECT count(*) FROM department_classifier_calls WHERE mode = 'webhook' AND outcome IN ('ok', 'unknown_department')`); n != 2 {
		t.Fatalf("calls: %d", n)
	}
}

func TestWebhookModeLateAnswerConflicts(t *testing.T) {
	h, owner, _, conv := webhookModeConversation(t)
	if _, err := h.pool.Exec(h.ctx(), `UPDATE outbox_events SET available_at = now() WHERE topic = 'task:departments:route_resume'`); err != nil {
		t.Fatal(err)
	}
	h.pump(h.ctx(), 2)
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_state = 'placed' AND routing_reason = 'default'`, conv); n != 1 {
		t.Fatal("the resume did not place it in the default department")
	}
	if n := h.count(`SELECT count(*) FROM department_classifier_calls WHERE outcome = 'timeout' AND mode = 'webhook'`); n != 1 {
		t.Fatal("the timeout is not logged")
	}
	r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/route", token: owner, body: map[string]any{"department": "support"}})
	h.expect(r, 409, "ROUTING_NOT_PENDING")
	if n := h.count(`SELECT count(*) FROM department_classifier_calls WHERE outcome = 'late'`); n != 1 {
		t.Fatal("the late answer is not logged")
	}
}

func TestWebhookModeNeedsWebhookExtension(t *testing.T) {
	h, owner, _, _, _ := routingMode(t)
	h.useClassifier(owner, newClassifierStub(t, `{}`), map[string]any{"mode": "webhook"})
	h.uninstall("webhooks")
	h.inbound(testCustomer, "wamid.wh3", "merhaba", time.Now())
	conv := h.conversationOf(testCustomer)
	h.pump(h.ctx(), 2)
	var detail string
	if err := h.pool.QueryRow(h.ctx(), `SELECT detail::text FROM conversation_transfers WHERE conversation_id = $1 AND kind = 'route'`, conv).Scan(&detail); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(detail, `"reason": "extension_inactive"`) || !strings.Contains(detail, `"outcome": "skipped"`) {
		t.Fatalf("detail: %s", detail)
	}
	if n := h.count(`SELECT count(*) FROM conversations WHERE id = $1 AND routing_reason = 'default'`, conv); n != 1 {
		t.Fatal("not placed in the default department")
	}
}

func TestClassifierTestDoesNotTripBreaker(t *testing.T) {
	h, owner, _, _, number := routingMode(t)
	stub := newClassifierStub(t, `oops`)
	stub.status = http.StatusBadGateway
	h.useClassifier(owner, stub, nil)
	for range 6 {
		r := h.do(call{method: "POST", path: "/api/v1/departments/classifier/test", token: owner, body: map[string]any{"text": "fatura", "phone_number_id": number}})
		h.expect(r, 200, "")
		if r.data()["outcome"] != "http_error" || r.data()["http_status"] != float64(502) || r.data()["department"] != nil {
			t.Fatalf("test: %s", r.raw)
		}
		if r.data()["response_body"] != "oops" {
			t.Fatalf("response body: %s", r.raw)
		}
	}
	if n := stub.hits.Load(); n != 6 {
		t.Fatalf("hits %d", n)
	}
	if n := h.count(`SELECT count(*) FROM department_classifier WHERE breaker_failures = 0 AND breaker_open_until IS NULL`); n != 1 {
		t.Fatal("the test calls touched the breaker")
	}
	if n := h.count(`SELECT count(*) FROM department_classifier_calls WHERE test AND conversation_id IS NULL`); n != 6 {
		t.Fatalf("test calls logged: %d", n)
	}
	stub.status, stub.answer = http.StatusOK, `{"department":"sales"}`
	r := h.do(call{method: "POST", path: "/api/v1/departments/classifier/test", token: owner, body: map[string]any{"text": "fiyat"}})
	h.expect(r, 200, "")
	if d, _ := r.data()["department"].(map[string]any); d == nil || d["code"] != "sales" || r.data()["answer"].(map[string]any)["department"] != "sales" {
		t.Fatalf("test: %s", r.raw)
	}
	// The panel shows exactly what was sent, with its signature, and what
	// came back.
	sent, _ := r.data()["request_body"].(string)
	signature, _ := r.data()["request_signature"].(string)
	if sent != string(stub.body.Load().([]byte)) || r.data()["response_body"] != stub.answer {
		t.Fatalf("shown request or response: %s", r.raw)
	}
	if !webhooks.Verify(stub.secret.Load().(string), signature, []byte(sent), 5*time.Minute, time.Now()) {
		t.Fatalf("shown signature: %s", signature)
	}
	var req map[string]any
	_ = json.Unmarshal(stub.body.Load().([]byte), &req)
	if req["contact"].(map[string]any)["name"] != "Test" {
		t.Fatalf("request: %v", req)
	}
}
