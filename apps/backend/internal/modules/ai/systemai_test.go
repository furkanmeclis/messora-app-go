package ai

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestHideSystemError(t *testing.T) {
	for _, kind := range []ErrorKind{KindRateLimited, KindQuotaExceeded, KindAuth, KindOverloaded, KindBadRequest, KindRefusal,
		KindUnavailable, KindInvalidOutput, KindNotConfigured} {
		in := &Error{Kind: kind, Provider: KindOpenAI, Status: 429, Code: "insufficient_quota", Message: "gpt-secret of org-123", RetryAfter: time.Second}
		out := hideSystemError(fmt.Errorf("wrapped: %w", in))
		var e *Error
		if !errors.As(out, &e) || e.Kind != kind || e.RetryAfter != time.Second || !errors.Is(out, &Error{Kind: kind}) || IsRetryable(out) != in.Retryable() {
			t.Fatalf("%s: %#v", kind, out)
		}
		for _, s := range []string{out.Error(), apiError(e).Message} {
			if strings.Contains(s, "openai") || strings.Contains(s, "gpt-secret") || strings.Contains(s, "org-123") || strings.Contains(s, "429") {
				t.Errorf("%s leaks: %s", kind, s)
			}
		}
	}
	id := uuid.New()
	out := hideSystemError(fmt.Errorf("ai: open the key of platform provider %s: %w", id, context.Canceled))
	if strings.Contains(out.Error(), id.String()) || !errors.Is(out, context.Canceled) || KindOf(out) != "" {
		t.Fatalf("internal error: %v", out)
	}
	if hideSystemError(nil) != nil || !errors.Is(hideSystemError(errCreditsExhausted), errCreditsExhausted) {
		t.Fatal("nil and the credits refusal stay")
	}
}

func TestHideStoredError(t *testing.T) {
	const named = "Failed after 2 retries: AI request failed: ai openai: rate_limited (429): gpt-secret is busy"
	for _, c := range []struct {
		text string
		want string
	}{
		{named, "Failed after 2 retries: AI request failed: ai: rate_limited: Messora AI is busy, try again in a moment"},
		{"AI is not set up: ai gemini: not_configured: Messora's key for this provider is switched off",
			"AI is not set up: ai: not_configured: Messora AI is not available right now"},
		{"AI is not set up: ai: not_configured: Messora has no AI key for openai (own AI keys need a plan with byo_ai_keys)",
			"AI is not set up: ai: not_configured: Messora AI is not available right now"},
		{"The contact has no name.", "The contact has no name."},
		{"AI request failed: ai: refusal: Messora AI declined to answer", "AI request failed: ai: refusal: Messora AI declined to answer"},
	} {
		if got := HideStoredError(c.text); got != c.want {
			t.Errorf("%q\n got %q\nwant %q", c.text, got, c.want)
		}
	}
	if got := TrimStoredError(named); got != "Failed after 2 retries: AI request failed: ai: rate_limited" {
		t.Errorf("trimmed: %q", got)
	}
}
