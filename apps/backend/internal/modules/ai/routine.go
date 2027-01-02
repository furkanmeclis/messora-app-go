package ai

import (
	"context"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// Model calls nobody waits for: what Ora does by itself (docs/ASSISTANT.md
// "Ora's own work"). They go the assistant's way (Assist), stand on their own
// line of the usage (PurposeRoutine) and stop before the credits are used up:
// the last tenth is for the AI profiles that answer customers.

// PurposeRoutine is the usage of Ora's own work (ai_usage.purpose).
const PurposeRoutine = "routine"

// KindCreditsLow refuses a call of Ora's own work: what is left of the
// credits is kept for the customers.
const KindCreditsLow ErrorKind = "credits_low"

type unattendedKey struct{}

// Unattended marks the calls made with the context as Ora's own work.
func Unattended(ctx context.Context) context.Context {
	return context.WithValue(ctx, unattendedKey{}, true)
}

// IsUnattended reports whether nobody waits for the calls of ctx.
func IsUnattended(ctx context.Context) bool { return ctx.Value(unattendedKey{}) != nil }

type includedKey struct{}

// Included marks the calls made with the context as part of something the
// workspace has already paid for (the first name of a chat): they are recorded
// with their cost, but use no credits.
func Included(ctx context.Context) context.Context {
	return context.WithValue(ctx, includedKey{}, true)
}

func isIncluded(ctx context.Context) bool { return ctx.Value(includedKey{}) != nil }

func assistPurpose(ctx context.Context) string {
	if IsUnattended(ctx) {
		return PurposeRoutine
	}
	return PurposeAssistant
}

// sparer is the part of the credit meter that knows what may be spent on
// work nobody waits for (credits.Service).
type sparer interface {
	Spare(ctx context.Context) (bool, error)
}

// checkSpare refuses unattended calls once the credits run low.
func (s *Service) checkSpare(ctx context.Context) error {
	m, ok := s.meter.(sparer)
	if !ok || !IsUnattended(ctx) {
		return nil
	}
	spare, err := m.Spare(ctx)
	if err == nil && !spare {
		err = &Error{Kind: KindCreditsLow, Message: "the last AI credits are kept for the customers"}
	}
	return err
}

// EstimateCredits is about what assistant calls of this size cost in
// millicredits; nil when the assistant has no model.
func (s *Service) EstimateCredits(ctx context.Context, input, output int64) (*int64, error) {
	rt, err := s.assistRoute(ctx)
	if KindOf(err) != "" {
		return nil, nil // no model, no credits, AI off: nothing to estimate with
	}
	if err != nil || s.meter == nil {
		return nil, err
	}
	rows, err := s.q.ListAIPricesForKind(ctx, rt.platform.Kind)
	if err != nil {
		return nil, err
	}
	prices := make([]Price, len(rows))
	for i, r := range rows {
		prices[i] = priceFromRow(db.GetAIPriceRow(r))
	}
	now, amount := s.opts.Now(), ""
	if p, ok := SelectPrice(prices, Kind(rt.platform.Kind), rt.model, now); ok {
		cost, err := PriceUsage(p, Usage{InputTokens: input, OutputTokens: output}, now)
		if err != nil {
			return nil, err
		}
		amount = cost.String()
	}
	n := s.meter.Charge(ctx, amount, true)
	return &n, nil
}
