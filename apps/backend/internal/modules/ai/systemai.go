package ai

import (
	"context"
	"errors"
	"regexp"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// Messora AI is what a company sees of the platform's keys: calls without a
// usable own connection go to the platform's default provider and model,
// and the company never learns which those are. Every result and error that
// leaves this package for such a call is neutral; the real provider, model
// and error kind stay in ai_usage and the platform admin panel.

// SystemName stands for the provider and the model of calls with the
// platform's keys in everything a company reads (a stable value; the panel
// translates it).
const SystemName = "Messora AI"

// SystemKey is the group of those calls in the usage summary by model and
// by provider (queries/app/ai_intel.sql AIUsageSummary).
const SystemKey = "messora_ai"

// hideSystem removes the platform's provider and model from a recorded
// call with the platform's keys.
func (r *Result) hideSystem() {
	if r.KeySource == KeySourceTenant {
		return
	}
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
	case e.Provider == "" && e.Status == 0 && (e.Kind == KindCreditsExhausted || e.Kind == KindBudgetExceeded):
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
		"status", e.Status, "code", e.Code)
}

// SystemAvailable reports whether calls without an own connection can work:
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
// message, unless the failed call used the company's own key.
func HideStoredError(text string, ownKey bool) string {
	re := storedPlatformError
	if !ownKey && !re.MatchString(text) {
		re = storedError
	}
	m := re.FindStringSubmatchIndex(text)
	if m == nil {
		return text
	}
	kind := ErrorKind(text[m[2]:m[3]])
	return text[:m[0]] + (&Error{Kind: kind, Message: systemMessage(kind)}).Error()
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
	RunID uuid.UUID
	Text  *string
}

// startedAt is the time in a run's id (UUIDv7; zero for other ids). Its AI
// calls are later.
func startedAt(id uuid.UUID) time.Time {
	if id.Version() != 7 {
		return time.Time{}
	}
	return time.Unix(id.Time().UnixTime())
}

// HideRunErrors neutralises the stored errors of automation runs in place
// (runs whose AI calls all used the company's own keys keep theirs).
func HideRunErrors(ctx context.Context, q db.Querier, runs []RunError) error {
	var (
		ids   []uuid.UUID
		since = time.Now()
	)
	named := func(r RunError) bool {
		return r.Text != nil && (storedError.MatchString(*r.Text) || storedPlatformError.MatchString(*r.Text))
	}
	for _, r := range runs {
		if !named(r) {
			continue
		}
		ids = append(ids, r.RunID)
		if t := startedAt(r.RunID); t.Before(since) {
			since = t
		}
	}
	if len(ids) == 0 {
		return nil
	}
	rows, err := q.OwnKeyAIRuns(ctx, db.OwnKeyAIRunsParams{RunIds: ids, Since: since})
	if err != nil {
		return err
	}
	own := map[uuid.UUID]bool{}
	for _, id := range rows {
		own[id] = true
	}
	for _, r := range runs {
		if named(r) {
			*r.Text = HideStoredError(*r.Text, own[r.RunID])
		}
	}
	return nil
}

// HideStepModels replaces the model in the stored details of automation
// steps whose AI call used the platform's keys.
func HideStepModels(ctx context.Context, q db.Querier, details []map[string]any) error {
	usageOf := func(d map[string]any) uuid.UUID {
		v, _ := d["ai_usage_id"].(string)
		id, _ := uuid.Parse(v)
		return id
	}
	shown := func(d map[string]any) bool { m, _ := d["model"].(string); return m != "" && m != SystemName }
	var ids []uuid.UUID
	for _, d := range details {
		if shown(d) {
			ids = append(ids, usageOf(d))
		}
	}
	if len(ids) == 0 {
		return nil
	}
	rows, err := q.OwnKeyAIUsage(ctx, ids)
	if err != nil {
		return err
	}
	own := map[uuid.UUID]bool{}
	for _, id := range rows {
		own[id] = true
	}
	for _, d := range details {
		if shown(d) && !own[usageOf(d)] {
			d["model"] = SystemName
		}
	}
	return nil
}
