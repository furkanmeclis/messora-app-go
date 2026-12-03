package partners

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Notification mode (docs/PARTNERS.md "Notification mode"): a number that
// only sends notifications. Its conversations are left out of the inbox
// (and the operations center), the AI and automations never answer on it,
// no auto-reply or confirmation is sent; replies and statuses are stored
// and reach the webhooks.

// Numbers lists the provider's numbers with their mode.
func (s *Service) Numbers(ctx context.Context) ([]api.PartnerNumber, error) {
	rows, err := s.q.ListPhoneNumbers(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.PartnerNumber, len(rows))
	for i, n := range rows {
		out[i] = api.PartnerNumber{Id: n.ID, DisplayPhoneNumber: n.DisplayPhoneNumber, VerifiedName: n.VerifiedName, AccountId: n.AccountID, AccountName: n.AccountName,
			IsDefault: n.IsDefault, NotificationOnly: n.NotificationOnly}
	}
	return out, nil
}

// SetNotificationMode switches a number's notification mode.
func (s *Service) SetNotificationMode(ctx context.Context, id uuid.UUID, enabled bool) (api.PartnerNumber, error) {
	var out api.PartnerNumber
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		n, err := q.SetPhoneNumberNotificationOnly(ctx, db.SetPhoneNumberNotificationOnlyParams{ID: id, NotificationOnly: enabled})
		if noRows(err) {
			return apperr.NotFound("Phone number not found")
		}
		if err != nil {
			return err
		}
		rows, err := q.ListPhoneNumbers(ctx)
		if err != nil {
			return err
		}
		for _, r := range rows {
			if r.ID == n.ID {
				out = api.PartnerNumber{Id: r.ID, DisplayPhoneNumber: r.DisplayPhoneNumber, VerifiedName: r.VerifiedName, AccountId: r.AccountID, AccountName: r.AccountName,
					IsDefault: r.IsDefault, NotificationOnly: r.NotificationOnly}
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "phone_number.notification_mode", EntityType: "phone_number", EntityID: &id,
			Changes: map[string]any{"notification_only": enabled}})
	})
	return out, err
}
