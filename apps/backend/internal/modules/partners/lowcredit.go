package partners

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Low credit (docs/PARTNERS.md "Low credit"): credit.low fires once when a
// customer's available credits fall below its threshold (its own, else
// the provider's default); the customer's credit_low_notified remembers
// the crossing until the balance is back at or above the threshold, so a
// balance that stays low fires nothing more. Every ledger operation calls
// balanceChanged in its transaction, after locking the customer's row, so
// two operations never both see the crossing. A customer with unlimited
// credits is never low.

// MaxThreshold bounds a low-credit threshold.
const MaxThreshold = 1_000_000_000

// lowState decides what a balance means for the flag: fire (newly low)
// and the flag's new value.
func lowState(available int64, threshold *int64, notified bool) (fire, flag bool) {
	if threshold == nil {
		return false, false
	}
	low := available < *threshold
	return low && !notified, low
}

func (s *Service) threshold(ctx context.Context, q *db.Queries, c db.PartnerCustomer) (*int64, error) {
	if c.CreditLowThreshold != nil {
		return c.CreditLowThreshold, nil
	}
	set, err := q.GetPartnerSettings(ctx)
	if noRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return set.CreditLowThreshold, nil
}

// balanceChanged is told, in tx (the customer's row locked), that the
// customer's credits changed: it fires credit.low on a crossing and keeps
// the flag.
func (s *Service) balanceChanged(ctx context.Context, tx pgx.Tx, q *db.Queries, customerID uuid.UUID) error {
	c, err := q.GetPartnerCustomer(ctx, customerID)
	if err != nil {
		return err
	}
	th, err := s.threshold(ctx, q, c)
	if err != nil {
		return err
	}
	lots, err := q.ListOpenPartnerCreditLots(ctx, customerID)
	if err != nil {
		return err
	}
	bal := balanceOf(states(lots), s.now())
	if c.UnlimitedCredits {
		th = nil
	}
	fire, flag := lowState(bal.Available, th, c.CreditLowNotified)
	if flag != c.CreditLowNotified {
		if err := q.SetPartnerCustomerLowNotified(ctx, db.SetPartnerCustomerLowNotifiedParams{ID: c.ID, Notified: flag}); err != nil {
			return err
		}
	}
	if !fire {
		return nil
	}
	if err := s.warnLowCredit(ctx, tx, c, bal.Available, *th); err != nil {
		return err
	}
	return webhooks.Emit(ctx, tx, webhooks.TypeCreditLow, func(*db.Queries) (any, error) {
		return CreditLowData{Customer: refOf(c), Threshold: *th, Balance: balanceData(bal)}, nil
	})
}

// emitExpired fires credit.expired after an expiry wrote n credits off.
func (s *Service) emitExpired(ctx context.Context, tx pgx.Tx, q *db.Queries, customerID uuid.UUID, n int64) error {
	return webhooks.Emit(ctx, tx, webhooks.TypeCreditExpired, func(*db.Queries) (any, error) {
		c, err := q.GetPartnerCustomer(ctx, customerID)
		if err != nil {
			return nil, err
		}
		lots, err := q.ListOpenPartnerCreditLots(ctx, customerID)
		if err != nil {
			return nil, err
		}
		return CreditExpiredData{Customer: refOf(c), Expired: n, Balance: balanceData(balanceOf(states(lots), s.now()))}, nil
	})
}

// ── Provider settings ──────────────────────────────────────────────────────

// Settings returns the provider's defaults.
func (s *Service) Settings(ctx context.Context) (api.PartnerSettings, error) {
	set, err := s.q.GetPartnerSettings(ctx)
	if noRows(err) {
		return api.PartnerSettings{}, nil
	}
	return api.PartnerSettings{CreditLowThreshold: set.CreditLowThreshold, FailedAlertThreshold: set.FailedAlertThreshold}, err
}

// UpdateSettings stores the provider's defaults. A request without
// failed_alert_threshold (an integration of before it existed) keeps it; 0
// switches the warning off.
func (s *Service) UpdateSettings(ctx context.Context, in api.UpdatePartnerSettings) (api.PartnerSettings, error) {
	if t := in.CreditLowThreshold; t != nil && (*t < 1 || *t > MaxThreshold) {
		return api.PartnerSettings{}, apperr.Validation("credit_low_threshold", "Between 1 and 1,000,000,000 credits, or null")
	}
	if t := in.FailedAlertThreshold; t != nil && (*t < 0 || *t > MaxFailedThreshold) {
		return api.PartnerSettings{}, apperr.Validation("failed_alert_threshold", "Between 1 and 1,000,000 failed messages, or 0 for off")
	}
	var out api.PartnerSettings
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		failed := in.FailedAlertThreshold
		switch {
		case failed == nil:
			old, err := q.GetPartnerSettings(ctx)
			if err != nil && !noRows(err) {
				return err
			}
			failed = old.FailedAlertThreshold
		case *failed == 0:
			failed = nil
		}
		set, err := q.UpsertPartnerSettings(ctx, db.UpsertPartnerSettingsParams{CreditLowThreshold: in.CreditLowThreshold, FailedAlertThreshold: failed})
		if err != nil {
			return err
		}
		out.CreditLowThreshold, out.FailedAlertThreshold = set.CreditLowThreshold, set.FailedAlertThreshold
		return audit.Record(ctx, q, audit.Entry{Action: "partner_settings.update", EntityType: "partner_settings",
			Changes: map[string]any{"credit_low_threshold": set.CreditLowThreshold, "failed_alert_threshold": set.FailedAlertThreshold}})
	})
	return out, err
}
