package partners

import (
	"context"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// Warnings for the provider's own team (docs/PARTNERS.md "Warnings"), in the
// panel and by e-mail, next to the webhooks its software receives: a
// customer's credits fall below their threshold, and too many sends fail.
// Both go to the people who may change something (partner.manage), who can
// switch them off for themselves in their notification settings.

// MaxFailedThreshold bounds the failed-sends threshold.
const MaxFailedThreshold = 1_000_000

// FailedWindow is the time failed sends are counted over, and the least
// time between two warnings about them.
const FailedWindow = 24 * time.Hour

// warnLowCredit tells the team, in tx, that a customer's credits fell below
// its threshold: at most once per customer and day, however often the
// balance goes up and down around it.
func (s *Service) warnLowCredit(ctx context.Context, tx pgx.Tx, c db.PartnerCustomer, available, threshold int64) error {
	id := c.ID.String()
	return notify.Send(ctx, tx, notify.Event{Kind: notify.PartnerCreditLow, Permission: PermissionManage,
		Key: "partner_credit:" + id + ":" + s.now().UTC().Format(time.DateOnly), GroupKey: id, Link: "/partner/customers/" + id,
		Params: map[string]string{"customer": c.Name, "available": strconv.FormatInt(available, 10), "threshold": strconv.FormatInt(threshold, 10)},
		Data:   map[string]string{"customer_id": id}})
}

// warnFailed is told, in tx, that a send failed (its row says so already):
// it warns the team once the sends of the last FailedWindow that failed
// reach the threshold, at most once per FailedWindow.
func (s *Service) warnFailed(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
	set, err := q.GetPartnerSettings(ctx)
	if noRows(err) || (err == nil && set.FailedAlertThreshold == nil) {
		return nil
	}
	if err != nil {
		return err
	}
	now := s.now()
	since := now.Add(-FailedWindow)
	if set.FailedAlertedAt != nil && set.FailedAlertedAt.After(since) {
		return nil
	}
	n, err := q.CountFailedPartnerSends(ctx, since)
	if err != nil || n < *set.FailedAlertThreshold {
		return err
	}
	claimed, err := q.ClaimPartnerFailedAlert(ctx, db.ClaimPartnerFailedAlertParams{Now: &now, Before: &since})
	if err != nil || claimed == 0 {
		return err
	}
	return notify.Send(ctx, tx, notify.Event{Kind: notify.PartnerSendsFailed, Permission: PermissionManage,
		Key: "partner_failed:" + strconv.FormatInt(now.Unix(), 10), Link: "/partner/usage",
		Params: map[string]string{"failed": strconv.FormatInt(n, 10)}})
}

// Warnings is what the provider panel shows now.
func (s *Service) Warnings(ctx context.Context) (api.PartnerWarnings, error) {
	var out api.PartnerWarnings
	set, err := s.Settings(ctx)
	if err != nil {
		return out, err
	}
	if out.LowCreditCustomers, err = s.q.CountLowPartnerCustomers(ctx); err != nil {
		return out, err
	}
	if out.FailedMessages, err = s.q.CountFailedPartnerSends(ctx, s.now().Add(-FailedWindow)); err != nil {
		return out, err
	}
	out.FailedOverThreshold = set.FailedAlertThreshold != nil && out.FailedMessages >= *set.FailedAlertThreshold
	return out, nil
}
