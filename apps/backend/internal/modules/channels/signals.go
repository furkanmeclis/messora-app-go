package channels

import (
	"context"
	"errors"
	"fmt"
	"hash/fnv"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// Periodic and on-demand tasks of the account signals.
const (
	// TypeSignalSync refreshes every active account's currency and its
	// numbers' throughput, quality rating and messaging limit (payload
	// {"account_id": …} limits it to one account).
	TypeSignalSync = "channels:signal_sync"
	// TypeTemplateSync reads the templates of one account (payload
	// {"account_id": …}); without a payload (every hour) it queues that for
	// every active account, spread over most of the hour.
	TypeTemplateSync = "channels:template_sync"
	// TypeCostReconcile stores Meta's daily cost (pricing_analytics) of the
	// last ReconcileDays days.
	TypeCostReconcile = "channels:cost_reconcile"
)

// ReconcileDays is how many days back the daily cost is re-read; Meta's
// figures for recent days still change.
const ReconcileDays = 3

// SyncSignals refreshes one account (id) or every active one (nil). A
// failing account does not stop the others.
func (s *Service) SyncSignals(ctx context.Context, id *uuid.UUID) error {
	ids, err := s.accountIDs(ctx, id)
	if err != nil {
		return err
	}
	var errs []error
	for _, a := range ids {
		if err := s.syncAccountSignals(ctx, a); err != nil {
			errs = append(errs, fmt.Errorf("account %s: %w", a, err))
		}
	}
	return errors.Join(errs...)
}

// templateSyncSpread is the part of the hour the accounts' template syncs
// are spread over.
const templateSyncSpread = 50 * time.Minute

// SyncAccountTemplates reads one account's templates (id), or queues that
// for every active account (nil).
func (s *Service) SyncAccountTemplates(ctx context.Context, id *uuid.UUID) error {
	if id != nil {
		if err := s.countUse(ctx, *id); err != nil {
			s.log.WarnContext(ctx, "template use not counted", "account_id", *id, "error", err)
		}
		_, err := s.SyncTemplates(ctx, *id)
		return err
	}
	ids, err := s.accountIDs(ctx, nil)
	if err != nil {
		return err
	}
	return s.rawTx(ctx, func(tx pgx.Tx, _ *db.Queries) error {
		for _, a := range ids {
			if err := QueueTemplateSync(ctx, tx, a, templateSyncDelay(a)); err != nil {
				return err
			}
		}
		return nil
	})
}

// templateSyncDelay is an account's own place in the hour, always the same.
func templateSyncDelay(account uuid.UUID) time.Duration {
	h := fnv.New32a()
	_, _ = h.Write(account[:])
	return time.Duration(h.Sum32()%uint32(templateSyncSpread/time.Second)) * time.Second
}

func (s *Service) accountIDs(ctx context.Context, id *uuid.UUID) ([]uuid.UUID, error) {
	if id != nil {
		return []uuid.UUID{*id}, nil
	}
	accs, err := s.q.ListActiveWhatsAppAccounts(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]uuid.UUID, 0, len(accs))
	for _, a := range accs {
		if !justReconnected(a) {
			out = append(out, a.ID)
		}
	}
	return out, nil
}

func (s *Service) syncAccountSignals(ctx context.Context, id uuid.UUID) error {
	acc, token, err := s.accountToken(ctx, id)
	if err != nil {
		return err
	}
	list, err := s.wa.ListPhoneNumbers(ctx, acc.WabaID, token)
	if err != nil {
		s.flag(ctx, acc.ID, err)
		return err
	}
	if err := s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error { return s.upsertNumbers(ctx, tx, q, acc.ID, list) }); err != nil {
		return err
	}
	s.registerApprovedNames(ctx, acc, token)
	s.syncPortfolio(ctx, acc, token)
	return s.syncCurrency(ctx, acc, token)
}

// registerApprovedNames registers the account's numbers again whose display
// name Meta has approved: until then the approved name does not take effect.
// It needs the PIN Messora registered the number with; without one (an
// account of the company's own Meta app) the company does it. A failure is
// logged and tried again half a day later.
func (s *Service) registerApprovedNames(ctx context.Context, acc db.WhatsappAccount, token string) {
	due, err := s.q.DueNameRegistrations(ctx, acc.ID)
	if err != nil {
		s.log.WarnContext(ctx, "read the numbers with an approved name", "account_id", acc.ID, "error", err)
		return
	}
	for _, n := range due {
		if err := s.registerAgain(ctx, n, token); err != nil {
			s.log.WarnContext(ctx, "number not registered again for its approved name", "phone_number_id", n.ID, "error", err)
		}
	}
}

func (s *Service) registerAgain(ctx context.Context, n db.PhoneNumber, token string) error {
	last, err := s.q.LastMetaOnboardingOfNumber(ctx, n.PhoneNumberID)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		s.log.InfoContext(ctx, "approved name: the number's PIN is not known, the company registers it itself", "phone_number_id", n.ID)
		return s.q.ClearNameRegistration(ctx, n.ID)
	case err != nil:
		return err
	}
	pin, err := s.sealer.Open(last.PinEnc, onboardingPinAD(last.ID))
	if err != nil {
		return fmt.Errorf("read the PIN: %w", err)
	}
	if err := s.wa.RegisterPhoneNumber(ctx, n.PhoneNumberID, token, string(pin)); err != nil {
		return err
	}
	s.log.InfoContext(ctx, "number registered again for its approved name", "phone_number_id", n.ID)
	return s.q.ClearNameRegistration(ctx, n.ID)
}

// syncPortfolio records the business portfolio that owns the account's
// WABA, once: contacts' BSUIDs are scoped to it, and until it is known
// inbound messages are matched by phone and username only. A failure is
// logged; the next sync tries again.
func (s *Service) syncPortfolio(ctx context.Context, acc db.WhatsappAccount, token string) {
	if acc.BusinessPortfolioID != nil {
		return
	}
	id, err := s.wa.GetOwnerBusinessID(ctx, acc.WabaID, token)
	switch {
	case err != nil:
		s.log.WarnContext(ctx, "account business portfolio not read", "account_id", acc.ID, "error", err)
		return
	case !digits.MatchString(id):
		s.log.WarnContext(ctx, "account business portfolio unknown: Meta did not report the WABA's owner", "account_id", acc.ID)
		return
	}
	if err := s.q.SetWhatsAppAccountPortfolio(ctx, db.SetWhatsAppAccountPortfolioParams{ID: acc.ID, BusinessPortfolioID: &id}); err != nil {
		s.log.WarnContext(ctx, "store the account business portfolio", "account_id", acc.ID, "error", err)
	}
}

// syncCurrency stores the account's billing currency; rates and Meta's
// cost figures are in this currency.
func (s *Service) syncCurrency(ctx context.Context, acc db.WhatsappAccount, token string) error {
	cur, err := s.wa.GetAccountCurrency(ctx, acc.WabaID, token)
	if err != nil {
		return err
	}
	if cur == "" || (acc.Currency != nil && *acc.Currency == cur) {
		return nil
	}
	return s.q.SetWhatsAppAccountCurrency(ctx, db.SetWhatsAppAccountCurrencyParams{ID: acc.ID, Currency: &cur})
}

// ReconcileCosts stores Meta's daily cost and volume per number, country,
// pricing category and type for the last ReconcileDays days of every
// active account. Accounts on a partner's credit line get volumes without
// cost.
func (s *Service) ReconcileCosts(ctx context.Context, now time.Time) error {
	ids, err := s.accountIDs(ctx, nil)
	if err != nil {
		return err
	}
	now = now.UTC()
	start := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC).AddDate(0, 0, -(ReconcileDays - 1))
	var errs []error
	for _, id := range ids {
		if err := s.reconcileAccount(ctx, id, start, now); err != nil {
			errs = append(errs, fmt.Errorf("account %s: %w", id, err))
		}
	}
	return errors.Join(errs...)
}

func (s *Service) reconcileAccount(ctx context.Context, id uuid.UUID, start, end time.Time) error {
	acc, token, err := s.accountToken(ctx, id)
	if err != nil {
		return err
	}
	if acc.Currency == nil {
		if err := s.syncCurrency(ctx, acc, token); err != nil {
			s.log.WarnContext(ctx, "account currency unknown", "account_id", id, "error", err)
		} else if acc, err = s.q.GetWhatsAppAccount(ctx, id); err != nil {
			return err
		}
	}
	points, err := s.wa.PricingAnalytics(ctx, acc.WabaID, token, whatsapp.PricingQuery{Start: start, End: end, Granularity: "DAILY",
		Dimensions: []string{"PHONE", "COUNTRY", "PRICING_CATEGORY", "PRICING_TYPE"}, MetricTypes: []string{"COST", "VOLUME"}})
	if err != nil {
		s.flag(ctx, acc.ID, err)
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		for _, p := range points {
			day := time.Unix(p.Start, 0).UTC()
			params := db.UpsertMetaCostDailyParams{AccountID: acc.ID,
				Day:         pgtype.Date{Time: time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, time.UTC), Valid: true},
				PhoneNumber: p.PhoneNumber, Country: p.Country, PricingCategory: p.PricingCategory, PricingType: p.PricingType,
				Volume: p.Volume, Currency: acc.Currency}
			if p.Cost != nil {
				c := strconv.FormatFloat(*p.Cost, 'f', 6, 64)
				params.Cost = &c
			}
			if err := q.UpsertMetaCostDaily(ctx, params); err != nil {
				return err
			}
		}
		return nil
	})
}
