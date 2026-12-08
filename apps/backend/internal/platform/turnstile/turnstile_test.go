package turnstile

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func TestDisabledAcceptsEverything(t *testing.T) {
	v := New("", nil)
	if v.Enabled() {
		t.Fatal("empty secret must be disabled")
	}
	if err := v.Verify(context.Background(), ""); err != nil {
		t.Fatalf("disabled verifier must accept, got %v", err)
	}
	// A nil verifier is also safe and disabled.
	var nilV *Verifier
	if err := nilV.Verify(context.Background(), "anything"); err != nil {
		t.Fatalf("nil verifier must accept, got %v", err)
	}
}

func TestMissingTokenRejected(t *testing.T) {
	v := New("secret", nil)
	err := v.Verify(context.Background(), "   ")
	if code, ok := apperr.As(err); !ok || code.Code != "CAPTCHA_FAILED" {
		t.Fatalf("missing token must be CAPTCHA_FAILED, got %v", err)
	}
}

func newServer(t *testing.T, success bool) *Verifier {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseForm(); err != nil {
			t.Errorf("parse form: %v", err)
		}
		if r.PostForm.Get("secret") != "secret" || r.PostForm.Get("response") == "" {
			t.Errorf("unexpected form: %v", r.PostForm)
		}
		if success {
			_, _ = w.Write([]byte(`{"success":true}`))
		} else {
			_, _ = w.Write([]byte(`{"success":false,"error-codes":["invalid-input-response"]}`))
		}
	}))
	t.Cleanup(srv.Close)
	v := New("secret", nil)
	v.url = srv.URL
	return v
}

func TestValidTokenAccepted(t *testing.T) {
	v := newServer(t, true)
	if err := v.Verify(context.Background(), "token"); err != nil {
		t.Fatalf("valid token must pass, got %v", err)
	}
}

func TestInvalidTokenRejected(t *testing.T) {
	v := newServer(t, false)
	err := v.Verify(context.Background(), "token")
	if code, ok := apperr.As(err); !ok || code.Code != "CAPTCHA_FAILED" {
		t.Fatalf("invalid token must be CAPTCHA_FAILED, got %v", err)
	}
}

func TestUnreachableFailsOpen(t *testing.T) {
	v := New("secret", nil)
	// A port nothing listens on: Cloudflare is "unreachable".
	v.url = "http://127.0.0.1:0/siteverify"
	if err := v.Verify(context.Background(), "token"); err != nil {
		t.Fatalf("unreachable Cloudflare must fail open, got %v", err)
	}
}
