package ai

import (
	"context"
	"errors"
	"regexp"
	"strings"
)

// Messora AI is what a company sees of the platform's keys: every call goes
// to the platform's default provider and model, and the company never learns
// which those are. Every result and error that leaves this package is neutral; the real provider, model
// and error kind stay in ai_usage and the platform admin panel.

// SystemName stands for the provider and the model of calls with the
// platform's keys in everything a company reads (a stable value; the panel
// translates it).
const SystemName = "Messora AI"

// hideSystem removes the platform's provider and model from a recorded
// call with the platform's keys.
func (r *Result) hideSystem() {
	r.PlatformProviderID, r.ProviderKind = nil, ""
	r.ProviderName, r.Model = SystemName, SystemName
}

// systemMessages are the messages of failed calls with the platform's keys:
// the provider's own message may name it, the model or the account.
var systemMessages = map[ErrorKind]string{
	KindRateLimited:   "Messora AI is busy, try again in a moment",
	KindOverloaded:    "Messora AI is busy, try again in a moment",
	KindUnavailable:   "Messora AI could not be reached, try again in a moment",
	KindNotConfigured: "Messora AI is not available right now",
	KindRefusal:       "Messora AI declined to answer",
	KindInvalidOutput: "Messora AI answered in an unexpected format",
	KindBadRequest:    "Messora AI could not process the request",
}

func systemMessage(k ErrorKind) string {
	if m := systemMessages[k]; m != "" {
		return m
	}
	return "Messora AI is not available right now"
}

// systemError is an internal failure (no *Error) of such a call; it keeps
// the cause for errors.Is.
type systemError struct{ err error }

func (e *systemError) Error() string { return "ai: " + systemMessage(KindUnavailable) }
func (e *systemError) Unwrap() error { return e.err }

// hideSystemError is err without the platform's provider, status, code and
// message; the kind and the retry delay stay.
func hideSystemError(err error) error {
	var e *Error
	switch {
	case err == nil:
		return nil
	case !errors.As(err, &e):
		return &systemError{err}
	case e.Provider == "" && e.Status == 0 && e.Kind == KindCreditsExhausted:
		return err // Messora's own refusals name nothing
	}
	return &Error{Kind: e.Kind, Message: systemMessage(e.Kind), RetryAfter: e.RetryAfter}
}

// logSystemError keeps what hideSystemError removes for the operators.
func (s *Service) logSystemError(ctx context.Context, c Call, res Result, err error) {
	var e *Error
	if !errors.As(err, &e) {
		s.log.WarnContext(ctx, "messora ai call failed", "purpose", c.Purpose, "provider", res.ProviderKind, "err", err)
		return
	}
	if e.Kind == KindCreditsExhausted {
		return
	}
	s.log.WarnContext(ctx, "messora ai call failed", "purpose", c.Purpose, "provider", res.ProviderKind, "error_kind", e.Kind,
		"status", e.Status, "code", e.Code, "message", logMessage(e.Message, c.Request))
}

var (
	loggedQuote   = regexp.MustCompile("\"[^\"]*\"|`[^`]*`")
	loggedContact = regexp.MustCompile(`[^\s@]+@[^\s@]+\.[^\s@]+|\+?\d(?:[ .()-]?\d){6,}`)
)

// logMessage is a provider's error message as it may be logged: short, and
// without anything of the conversation it could repeat.
func logMessage(msg string, req Request) string {
	for _, m := range req.Messages {
		for _, line := range strings.Split(m.Text, "\n") {
			if line = strings.TrimSpace(line); len([]rune(line)) >= 4 {
				msg = strings.ReplaceAll(msg, line, redacted)
			}
		}
	}
	msg = loggedQuote.ReplaceAllStringFunc(msg, func(q string) string {
		if len(q) > 40 { // longer than a field's name: a value
			return redacted
		}
		return q
	})
	msg = loggedContact.ReplaceAllString(msg, redacted)
	if r := []rune(msg); len(r) > 200 {
		msg = string(r[:200]) + "…"
	}
	return msg
}

// SystemAvailable reports whether AI calls can work:
// the platform has a default model and its key is usable.
func (s *Service) SystemAvailable(ctx context.Context) (bool, error) {
	def, err := s.PlatformDefaults(ctx)
	if err != nil {
		return false, err
	}
	rt, err := s.systemKey(ctx, def.DefaultProviderID, def.DefaultModel)
	if errors.Is(err, ErrNotConfigured) {
		return false, nil
	}
	return err == nil && rt.platform != nil, err
}

// ── Records stored before errors were neutral ──────────────────────────────

var (
	// "ai openai: rate_limited (429): …" (Error.Error with a provider).
	storedError = regexp.MustCompile(`(?s)\bai (?:openai|anthropic|gemini|deepseek|fake): ([a-z_]+)(?: \(\d+\))?(?:: .*)?$`)
	// Messages about the platform's keys of earlier versions.
	storedPlatformError = regexp.MustCompile(`(?s)\bai(?: [a-z]+)?: ([a-z_]+): Messora(?:'s key| has no AI key) .*$`)
)

// HideStoredError is a stored error text without the provider's name and
// message.
func HideStoredError(text string) string {
	for _, re := range []*regexp.Regexp{storedPlatformError, storedError} {
		if m := re.FindStringSubmatchIndex(text); m != nil {
			kind := ErrorKind(text[m[2]:m[3]])
			return text[:m[0]] + (&Error{Kind: kind, Message: systemMessage(kind)}).Error()
		}
	}
	return text
}

// TrimStoredError is a stored error text down to its kind, for records that
// do not tell whose key the call used.
func TrimStoredError(text string) string {
	for _, re := range []*regexp.Regexp{storedPlatformError, storedError} {
		if m := re.FindStringSubmatchIndex(text); m != nil {
			return text[:m[0]] + "ai: " + text[m[2]:m[3]]
		}
	}
	return text
}

// RunError is a stored error of an automation run (Text may be nil).
type RunError struct {
	Text *string
}

// HideRunErrors neutralises the stored errors of automation runs in place.
func HideRunErrors(runs []RunError) {
	for _, r := range runs {
		if r.Text != nil {
			*r.Text = HideStoredError(*r.Text)
		}
	}
}

// HideStepModels replaces the model in the stored details of automation
// steps (records of earlier versions).
func HideStepModels(details []map[string]any) {
	for _, d := range details {
		if m, _ := d["model"].(string); m != "" {
			d["model"] = SystemName
		}
	}
}
