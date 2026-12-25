package conversations

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ReplyInput maps a reply request (POST /conversations/{id}/messages) onto
// messaging's input, for other modules that send in a conversation
// (tickets).
func ReplyInput(req api.ReplyRequest) (messaging.SendInput, *campaigns.Params, error) {
	return replyInput(req)
}

// SendToContact writes to a contact from one of the company's numbers: in
// their conversation on that number (Reply, with its access rules) or,
// when there is none, as the first message of a new one. A new
// conversation goes to department (when given) and, for a member, to the
// sender. It returns the message and its conversation.
func (s *Service) SendToContact(ctx context.Context, p *principal.Principal, contactID, phoneNumberID uuid.UUID, department *uuid.UUID,
	in messaging.SendInput, params *campaigns.Params) (db.Message, uuid.UUID, error) {
	c, err := s.q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: contactID, PhoneNumberID: phoneNumberID})
	if err == nil {
		m, err := s.Reply(ctx, p, c.ID, in, params)
		return m, c.ID, err
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return db.Message{}, uuid.Nil, err
	}
	if _, err := s.q.GetPhoneNumber(ctx, phoneNumberID); errors.Is(err, pgx.ErrNoRows) {
		return db.Message{}, uuid.Nil, apperr.Validation("phone_number_id", "Choose a phone number of the workspace.")
	} else if err != nil {
		return db.Message{}, uuid.Nil, err
	}
	ct, err := s.q.GetContact(ctx, contactID)
	if err != nil {
		return db.Message{}, uuid.Nil, err
	}
	if err := s.renderParams(ctx, ct, phoneNumberID, &in, params); err != nil {
		return db.Message{}, uuid.Nil, err
	}
	in.ContactID, in.PhoneNumberID, in.CreatedBy = &ct.ID, &phoneNumberID, &p.ID
	in.Source, in.SentBy = "api", string(p.Kind)
	in.IncludeUnknownConsent = in.IncludeUnknownConsent || p.InPerson()
	if p.Kind == principal.KindUser {
		in.Source = "panel"
	}
	m, err := s.msg.Queue(ctx, in)
	if err != nil {
		return m, uuid.Nil, err
	}
	c, err = s.q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: contactID, PhoneNumberID: phoneNumberID})
	if err != nil {
		return m, uuid.Nil, err
	}
	if department != nil && c.DepartmentID == nil {
		reason := "manual"
		if c, err = s.q.SetConversationDepartment(ctx, db.SetConversationDepartmentParams{ID: c.ID, DepartmentID: department,
			RoutingState: "placed", RoutingReason: &reason}); err != nil {
			return m, c.ID, err
		}
	}
	if p.Kind == principal.KindUser && c.AssigneeID == nil {
		if _, err := s.q.SetConversationAssignee(ctx, db.SetConversationAssigneeParams{ID: c.ID, AssigneeID: &p.ID}); err != nil {
			return m, c.ID, err
		}
	}
	return m, c.ID, nil
}

// MessageToAPI is a message as POST /conversations/{id}/messages answers
// it.
func MessageToAPI(m db.Message) api.InboxMessage { return messageToAPI(m, nil, nil, nil, nil) }
