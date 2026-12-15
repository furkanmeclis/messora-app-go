package campaigns

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
)

// PauseReasonDisconnected means the sender's WhatsApp account is disconnected.
// Only the engine sets it, so a campaign whose open pause has this reason
// was sending (or due to send) when the account went, and a pause made by a
// person never has it. The pause's detail says which account, why and since
// when, and the status or pause it replaced.
const PauseReasonDisconnected = channels.CodeDisconnected

// senderAccount is the WhatsApp account c sends through, nil when its
// number is gone.
func senderAccount(ctx context.Context, q *db.Queries, c db.Campaign) (*db.WhatsappAccount, error) {
	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err == nil {
		var acc db.WhatsappAccount
		if acc, err = q.GetWhatsAppAccount(ctx, pn.AccountID); err == nil {
			return &acc, nil
		}
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return nil, err
}

// disconnected is the pause detail of c when its account is disconnected.
func disconnected(ctx context.Context, q *db.Queries, c db.Campaign) (map[string]any, error) {
	acc, err := senderAccount(ctx, q, c)
	if err != nil || acc == nil || acc.Status != channels.StatusDisconnected {
		return nil, err
	}
	return disconnectedDetail(*acc, c.Status, c.PausedReason), nil
}

func disconnectedDetail(acc db.WhatsappAccount, status string, reason *string) map[string]any {
	d := map[string]any{"reason": PauseReasonDisconnected, "account_id": acc.ID, "disconnect_reason": acc.DisconnectReason,
		"disconnected_at": acc.DisconnectedAt, "previous_status": status}
	if reason != nil {
		d["previous_reason"] = *reason
	}
	return d
}

// AccountDisconnected pauses the campaigns that send through acc, in the
// transaction that disconnects it. Pauses made by people or for another
// reason stay. One that is still preparing goes on: it only writes
// recipients, and its first dispatch pauses it.
func (s *Service) AccountDisconnected(ctx context.Context, tx pgx.Tx, q *db.Queries, acc db.WhatsappAccount) error {
	cs, err := q.ActiveCampaignsOfAccount(ctx, acc.ID)
	if err != nil {
		return err
	}
	for _, c := range cs {
		if c.Status == "preparing" {
			continue
		}
		cur, err := q.LockCampaign(ctx, c.ID)
		if err != nil {
			return err
		}
		if cur.Status != "running" && cur.Status != "paused_limit" {
			continue // finished or paused just now
		}
		if _, err := s.pauseDisconnected(ctx, tx, q, cur, disconnectedDetail(acc, cur.Status, cur.PausedReason)); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) pauseDisconnected(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign, detail map[string]any) (db.Campaign, error) {
	return s.transition(ctx, q, tx, c.ID, "paused", []string{c.Status}, "paused", detail, nil, nil)
}

// checkConnected refuses to start c now while its account is disconnected.
func checkConnected(ctx context.Context, q *db.Queries, phoneNumberID uuid.UUID) error {
	pn, err := q.GetPhoneNumber(ctx, phoneNumberID)
	if err != nil {
		return err
	}
	return channels.CheckConnected(ctx, q, pn.AccountID)
}
