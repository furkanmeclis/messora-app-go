package departments

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

func testClassifier() *Classifier {
	return &Classifier{client: safehttp.New(safehttp.Options{AllowHTTP: true, AllowPrivate: true, MaxResponseBytes: maxAnswerBytes}), now: time.Now}
}

var (
	depts    = []db.Department{{ID: salesID, Code: "sales", Name: "Sales"}, {ID: supportID, Code: "support", Name: "Support"}}
	member   = uuid.MustParse("0193f1c2-5d6e-7a8b-9c0d-1e2f3a4b5c03")
	outsider = uuid.MustParse("0193f1c2-5d6e-7a8b-9c0d-1e2f3a4b5c04")
)

func members(id uuid.UUID) []ClassifierMember {
	if id == salesID {
		return []ClassifierMember{{UserID: member, Email: "ayse@example.com"}}
	}
	return nil
}

// A classifier slower than the timeout is a timeout: the chain goes on.
func TestClassifierTimeoutFallsThrough(t *testing.T) {
	slow := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-time.After(2 * time.Second):
		case <-r.Context().Done():
		}
		_, _ = w.Write([]byte(`{"department":"sales"}`))
	}))
	defer slow.Close()
	res := testClassifier().post(context.Background(), slow.URL, 200*time.Millisecond, "s", nil, []byte(`{}`))
	if res.outcome != OutcomeTimeout {
		t.Fatalf("outcome %q, want timeout", res.outcome)
	}
	if !failed(res.outcome) {
		t.Fatal("a timeout counts against the breaker")
	}
	broken := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusBadGateway) }))
	defer broken.Close()
	res = testClassifier().post(context.Background(), broken.URL, time.Second, "s", nil, []byte(`{}`))
	if res.outcome != OutcomeHTTPError || res.status == nil || *res.status != http.StatusBadGateway {
		t.Fatalf("outcome %q status %v, want http_error 502", res.outcome, res.status)
	}
}

func TestClassifierBadJSONAndUnknownDepartment(t *testing.T) {
	if _, outcome, err := ParseAnswer([]byte(`not json`), depts, members); err == nil || outcome != OutcomeInvalidJSON {
		t.Fatalf("outcome %q err %v, want invalid_json", outcome, err)
	}
	if _, outcome, err := ParseAnswer([]byte(`{"department":"billing"}`), depts, members); err == nil || outcome != OutcomeUnknownDepartment {
		t.Fatalf("outcome %q err %v, want unknown_department", outcome, err)
	}
	if failed(OutcomeUnknownDepartment) {
		t.Fatal("an unknown department is an answer, not a failure")
	}
	d, outcome, err := ParseAnswer([]byte(`{"department":"SUPPORT","note":"refund"}`), depts, members)
	if err != nil || outcome != OutcomeOK || d.DepartmentID != supportID || d.Note != "refund" || d.Reason != MethodExternal {
		t.Fatalf("code: %+v %q %v", d, outcome, err)
	}
	d, _, err = ParseAnswer([]byte(`{"department":"`+salesID.String()+`"}`), depts, members)
	if err != nil || d.DepartmentID != salesID {
		t.Fatalf("id: %+v %v", d, err)
	}
}

func TestClassifierAssigneeMustBeMember(t *testing.T) {
	d, _, err := ParseAnswer([]byte(`{"department":"sales","assignee":"AYSE@example.com"}`), depts, members)
	if err != nil || d.Assignee == nil || *d.Assignee != member {
		t.Fatalf("member by e-mail: %+v %v", d, err)
	}
	d, _, err = ParseAnswer([]byte(`{"department":"sales","assignee":"`+outsider.String()+`"}`), depts, members)
	if err != nil || d.Assignee != nil || d.Detail["assignee_ignored"] != true {
		t.Fatalf("outsider: %+v %v", d, err)
	}
	d, _, _ = ParseAnswer([]byte(`{"department":"support","assignee":"`+member.String()+`"}`), depts, members)
	if d.Assignee != nil {
		t.Fatal("a member of another department is not assigned")
	}
}

// The request is signed like outgoing webhooks, with the previous secret
// as well during the overlap.
func TestClassifierSignatureVerifies(t *testing.T) {
	var header string
	var body []byte
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header = r.Header.Get(webhooks.HeaderSignature)
		body, _ = io.ReadAll(r.Body)
		_, _ = w.Write([]byte(`{"department":"sales"}`))
	}))
	defer srv.Close()
	res := testClassifier().post(context.Background(), srv.URL, time.Second, "mcls_new", []string{"mcls_old"}, []byte(`{"a":1}`))
	if res.outcome != OutcomeOK || string(res.body) != `{"department":"sales"}` {
		t.Fatalf("outcome %q body %s", res.outcome, res.body)
	}
	for _, secret := range []string{"mcls_new", "mcls_old"} {
		if !webhooks.Verify(secret, header, body, 5*time.Minute, time.Now()) {
			t.Fatalf("%s does not verify %q", secret, header)
		}
	}
	if webhooks.Verify("other", header, body, 5*time.Minute, time.Now()) {
		t.Fatal("another secret verifies")
	}
}

func TestPhoneOmittedWhenSwitchedOff(t *testing.T) {
	phone := "+905321234567"
	in := RouteInput{Contact: db.Contact{ID: uuid.New(), Name: "Ayşe", PhoneE164: &phone, Attributes: []byte(`{"customer_no":"C-7","secret":"x","language":"tr"}`)},
		Departments: depts, Messages: []db.RoutingMessagesRow{{ID: uuid.New(), Type: "text", Body: "fatura"}}}
	off := buildRequest(in, "+908501234567", false, []string{"customer_no"}, nil, nil)
	raw, _ := json.Marshal(off)
	var m map[string]any
	_ = json.Unmarshal(raw, &m)
	contact := m["contact"].(map[string]any)
	if _, ok := contact["phone"]; ok {
		t.Fatalf("phone sent: %s", raw)
	}
	fields := contact["custom_fields"].(map[string]any)
	if fields["customer_no"] != "C-7" || fields["secret"] != nil || len(fields) != 1 {
		t.Fatalf("custom fields %v", fields)
	}
	if contact["language"] != "tr" || len(m["departments"].([]any)) != 2 || len(m["messages"].([]any)) != 1 {
		t.Fatalf("request %s", raw)
	}
	on := buildRequest(in, "", true, nil, nil, nil)
	if on.Contact.Phone == nil || *on.Contact.Phone != phone {
		t.Fatal("phone missing when switched on")
	}
}
