package campaigns

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
)

// Automatic greeting and away messages (docs/AUTO_REPLIES.md): with the
// company's setting they do not count as a campaign's reply. They are
// counted on their own (a_auto_replied), from the decisions themselves, so
// the campaign's counters stay what they are.

// autoRepliedCounts adds a_auto_replied to the counts of campaigns.
func autoRepliedCounts(ctx context.Context, q *db.Queries, counts map[uuid.UUID]map[string]int64) error {
	ids := make([]uuid.UUID, 0, len(counts))
	for id, c := range counts {
		c["a_auto_replied"] = 0
		ids = append(ids, id)
	}
	rows, err := q.CampaignAutoReplies(ctx, ids)
	if err != nil {
		return err
	}
	for _, r := range rows {
		counts[r.CampaignID]["a_auto_replied"] = r.Recipients
	}
	return nil
}

// creditedTo is the recipient a reply would count for (nil: none).
func creditedTo(ctx context.Context, q *db.Queries, m db.Message) (*attribution, error) {
	a, _, err := latestReached(ctx, q, m.ContactID, m.OccurredAt)
	if err != nil || a == nil {
		return nil, err
	}
	st, err := CachedAnalyticsSettings(ctx, q)
	if err != nil || !attributable(*a, m.OccurredAt, &m.PhoneNumberID, st.AttributionWindow()) {
		return nil, err
	}
	return a, nil
}

// CreditOf names the campaign and recipient a customer message would count
// for as a reply.
func (s *Service) CreditOf(ctx context.Context, q *db.Queries, m db.Message) (campaign, recipient *uuid.UUID, err error) {
	a, err := creditedTo(ctx, q, m)
	if err != nil || a == nil {
		return nil, nil, err
	}
	return &a.CampaignID, &a.RecipientID, nil
}

// Answered is the campaign message a customer message answers (nil: none).
func (s *Service) Answered(ctx context.Context, q *db.Queries, m db.Message) (*webhooks.CampaignAnswer, error) {
	a, err := creditedTo(ctx, q, m)
	if err != nil || a == nil {
		return nil, err
	}
	r, err := q.CampaignMessageOf(ctx, a.RecipientID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &webhooks.CampaignAnswer{ID: a.CampaignID, Name: r.Name, MessageID: r.MessageID, SentAt: a.SentAt.UTC(), Text: r.Body}, err
}

// CountReply counts a reply that had been left out as automatic. It starts
// nothing: no automation, no classification, no notification.
func (s *Service) CountReply(ctx context.Context, q *db.Queries, m db.Message) error {
	a, err := creditedTo(ctx, q, m)
	if err != nil || a == nil {
		return err
	}
	_, err = q.SetRecipientReplied(ctx, db.SetRecipientRepliedParams{ID: a.RecipientID, At: &m.OccurredAt, MessageID: &m.ID})
	return err
}

// UncountReply takes a reply back that turned out to be automatic. The
// contact's next message within the attribution window becomes the
// recipient's reply; live lets it start the campaign reply automations it
// did not start when it came.
func (s *Service) UncountReply(ctx context.Context, tx pgx.Tx, q *db.Queries, campaign, recipient uuid.UUID, m db.Message, live bool) error {
	n, err := q.UndoRecipientReplied(ctx, db.UndoRecipientRepliedParams{ID: recipient, MessageID: &m.ID})
	if err != nil || n == 0 {
		return err
	}
	if err := q.DropReplyClassification(ctx, db.DropReplyClassificationParams{CampaignID: campaign, MessageID: &m.ID}); err != nil {
		return err
	}
	next, err := q.NextCountedReply(ctx, db.NextCountedReplyParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID, MessageID: m.ID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	a, err := creditedTo(ctx, q, next)
	if err != nil || a == nil || a.RecipientID != recipient {
		return err
	}
	n, err = q.SetRecipientReplied(ctx, db.SetRecipientRepliedParams{ID: recipient, At: &next.OccurredAt, MessageID: &next.ID})
	if err != nil || n == 0 || !live {
		return err
	}
	return emitCampaignReply(ctx, tx, q, *a, next)
}
