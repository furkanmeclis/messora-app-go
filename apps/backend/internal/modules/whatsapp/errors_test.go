package whatsapp

import (
	"encoding/json"
	"errors"
	"testing"
	"time"
)

func TestClassifyConsentRelatedCodes(t *testing.T) {
	cases := []struct {
		code     int
		outcome  Outcome
		deferred bool
		class    string
	}{
		// Ecosystem limit: at least a day later, deferred (no window slot).
		{131049, Retryable, true, FailureEcosystemLimit},
		// The customer stopped marketing in WhatsApp / undeliverable: final.
		{131050, Permanent, false, FailureUserStoppedMarketing},
		{131026, Permanent, false, FailureUndeliverable},
		// Ordinary temporary and rejected errors.
		{130429, Retryable, false, FailureTemporary},
		{131056, Retryable, false, FailureTemporary},
		{131047, Permanent, false, FailureRejectedByMeta},
		{132000, Permanent, false, FailureRejectedByMeta},
	}
	for _, tc := range cases {
		se := Classify(&APIError{Code: tc.code, HTTPStatus: 400}, 1)
		if se.Outcome != tc.outcome || se.Deferred != tc.deferred {
			t.Errorf("%d: outcome %s deferred %v, want %s %v", tc.code, se.Outcome, se.Deferred, tc.outcome, tc.deferred)
		}
		if got := se.FailureClass(); got != tc.class {
			t.Errorf("%d: failure class %q, want %q", tc.code, got, tc.class)
		}
		if got := FailureClassOf(tc.code); got != tc.class {
			t.Errorf("%d: FailureClassOf %q, want %q", tc.code, got, tc.class)
		}
	}
	if se := Classify(&APIError{Code: 131049}, 0); se.RetryAfter < 24*time.Hour {
		t.Fatalf("131049 retried after %s; Meta asks for at least 24 hours", se.RetryAfter)
	}
	transport := &SendError{Outcome: Ambiguous, Err: errors.New("eof")}
	if got := transport.FailureClass(); got != FailurePermanent {
		t.Fatalf("transport failure class %q", got)
	}
}

// The token is gone with 190, 0, 10 and 200–299; another account problem, a
// rate limit or one recipient's refusal says nothing about it.
func TestTokenGone(t *testing.T) {
	for _, c := range []struct {
		code int
		want bool
	}{{0, true}, {10, true}, {190, true}, {200, true}, {299, true},
		{4, false}, {100, false}, {199, false}, {300, false}, {368, false}, {131005, false}, {131026, false}, {131031, false}, {131045, false}, {131062, false}} {
		if got := Classify(&APIError{Code: c.code, Message: "x"}, 400).TokenGone(); got != c.want {
			t.Errorf("%d: token gone %v, want %v", c.code, got, c.want)
		}
	}
}

// Meta's error without a code is not code 0 (authentication): it says
// nothing about the token or the account.
func TestErrorWithoutCode(t *testing.T) {
	decode := func(body string) *APIError {
		t.Helper()
		var e APIError
		if err := json.Unmarshal([]byte(body), &e); err != nil {
			t.Fatal(err)
		}
		return &e
	}
	se := Classify(decode(`{"message":"AuthException","code":0,"error_data":{"details":"d"}}`), 0)
	if !se.TokenGone() || se.Code() != "0" || se.API.Data.Details != "d" {
		t.Errorf("code 0: %+v", se)
	}
	for _, body := range []string{`{"message":"Something is wrong"}`, `{"message":"x","code":null}`} {
		se := Classify(decode(body), 0)
		if se.TokenGone() || se.AccountProblem || se.Outcome != Permanent || se.Code() != "" || se.API.TokenGone() {
			t.Errorf("%s: %+v", body, se)
		}
		if x := Explain(se.API, ""); x.Key != "unknown" {
			t.Errorf("%s: explained as %s", body, x.Key)
		}
	}
}
