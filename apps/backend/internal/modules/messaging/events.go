package messaging

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// What the webhooks of a message say beyond its row (docs/WEBHOOKS.md,
// docs/CLICKFIX.md §5), and the check for an answer in between.

// AuthorOf is who wrote a message to a customer. The names of automations
// and of the AI stay empty; an API key's is the key's.
func AuthorOf(ctx context.Context, q *db.Queries, m db.Message) (webhooks.Author, error) {
	a := webhooks.Author{System: webhooks.SystemMessora, Kind: webhooks.KindAutomation}
	switch {
	case m.ConnectionID != nil:
		return webhooks.Author{System: webhooks.SystemClickfix, Kind: deref(m.SenderKind), ID: m.SenderID, Name: deref(m.SenderName)}, nil
	case m.Source == SourcePhone:
		return webhooks.Author{System: webhooks.SystemPhone, Kind: webhooks.KindAgent}, nil
	case m.Source == "ai" || deref(m.SentBy) == "ai":
		a.Kind = webhooks.KindAI
		return a, nil
	case m.CreatedBy == nil || (m.Source != "panel" && m.Source != SourceAPI):
		return a, nil
	case m.Source == "panel" || deref(m.SentBy) == "user":
		a.Kind = webhooks.KindAgent
	}
	id := m.CreatedBy.String()
	a.ID = &id
	var err error
	a.Name, err = q.MessageAuthorName(ctx, *m.CreatedBy)
	return a, err
}

// sentExtras is what message.sent says beyond the message's row.
func sentExtras(ctx context.Context, q *db.Queries, m db.Message) (webhooks.SentExtras, error) {
	var x webhooks.SentExtras
	var err error
	if x.Author, err = AuthorOf(ctx, q, m); err != nil {
		return x, err
	}
	if t := ParseTemplateSnapshot(m.TemplateSnapshot); t != nil {
		x.Template = &webhooks.TemplateRef{Name: t.Name, Language: t.Language}
	}
	if x.Media, err = fileOf(ctx, q, m.ID); err != nil || x.Media != nil {
		return x, err
	}
	if id, ok := MediaAssetOf(m); ok {
		a, err := q.GetMediaAssetAny(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return x, nil
		}
		x.Media = &webhooks.Media{ID: a.ID, MimeType: a.MimeType, Filename: a.Name, SizeBytes: &a.SizeBytes, Status: "stored"}
		return x, err
	}
	return x, nil
}

// fileOf describes a message's file (nil: none).
func fileOf(ctx context.Context, q *db.Queries, message uuid.UUID) (*webhooks.Media, error) {
	files, err := q.ListMediaForMessage(ctx, &message)
	if err != nil || len(files) == 0 {
		return nil, err
	}
	return webhooks.MediaOf(files[0]), nil
}

// receivedExtras is what message.received says beyond the message's row.
func (s *Service) receivedExtras(ctx context.Context, q *db.Queries, conv db.Conversation, m db.Message) (webhooks.ReceivedExtras, error) {
	x := webhooks.ReceivedExtras{WindowExpiresAt: WindowExpiresAt(conv.LastInboundAt)}
	var err error
	if x.Media, err = fileOf(ctx, q, m.ID); err != nil || s.hooks.Answered == nil {
		return x, err
	}
	x.Campaign, err = s.hooks.Answered(ctx, q, m)
	return x, err
}

// mediaFailed records that a message's file could not be fetched.
func (s *Service) mediaFailed(ctx context.Context, m db.Message, id uuid.UUID, reason string) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.MarkMediaFailed(ctx, db.MarkMediaFailedParams{ID: id, LastError: &reason}); err != nil || m.Source == SourceHistory {
			return err
		}
		return tellMediaStored(ctx, tx, q, m, id)
	})
}

// tellMediaStored emits message.media_stored.
func tellMediaStored(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, id uuid.UUID) error {
	f, err := q.GetMediaFile(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // deleted meanwhile
	}
	if err != nil {
		return err
	}
	return webhooks.MediaStored(ctx, tx, m, f)
}

// Advanced is the message that came in between (error.advanced of a
// CONVERSATION_ADVANCED refusal).
type Advanced struct {
	MessageID  uuid.UUID       `json:"message_id"`
	Author     webhooks.Author `json:"author"`
	OccurredAt time.Time       `json:"occurred_at"`
}

// checkSeen refuses a message when somebody else wrote to the customer after
// the message its writer saw last. The conversation stays locked until the
// message is queued, so of two who write at once one is told.
func checkSeen(ctx context.Context, q *db.Queries, in SendInput, contact, number uuid.UUID) error {
	if _, err := q.LockConversationByThread(ctx, db.LockConversationByThreadParams{ContactID: contact, PhoneNumberID: number}); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	seen, err := q.GetMessage(ctx, *in.Seen)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (seen.ContactID != contact || seen.PhoneNumberID != number)) {
		return apperr.Validation("if_last_message_id", "This message is not in the conversation.")
	}
	if err != nil {
		return err
	}
	p := db.AnswerAfterParams{ContactID: contact, PhoneNumberID: number, SeenAt: seen.CreatedAt, SeenID: seen.ID, CreatedBy: in.CreatedBy}
	if by := in.Sender; by != nil {
		p.ConnectionID, p.SenderKind, p.SenderID = &by.Connection, &by.Kind, by.ID
	}
	m, err := q.AnswerAfter(ctx, p)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	author, err := AuthorOf(ctx, q, m)
	if err != nil {
		return err
	}
	return &apperr.Error{Status: 409, Code: "CONVERSATION_ADVANCED", Message: "Somebody else wrote to the customer in the meantime.",
		Advanced: Advanced{MessageID: m.ID, Author: author, OccurredAt: m.CreatedAt.UTC()}}
}

// checkOpen refuses what the key of a ClickFix connection may not use: a
// number that is not open to it (it always names one), and a contact it does
// not know from an open number.
func (s *Service) checkOpen(ctx context.Context, p *principal.Principal, number, contact *uuid.UUID) error {
	if p == nil || p.Connection == nil {
		return nil
	}
	if number == nil {
		return apperr.Validation("phone_number_id", "Name the phone number to send from.")
	}
	if !p.Sees(*number) {
		return apperr.NotFound("Phone number not found.")
	}
	if contact == nil {
		return nil
	}
	return contacts.Seen(ctx, s.q, *contact)
}
