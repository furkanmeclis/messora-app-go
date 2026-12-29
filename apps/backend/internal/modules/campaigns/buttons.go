package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Automations of template buttons in campaigns (docs/AUTOMATIONS.md
// "Template buttons"). Starting or scheduling a campaign keeps a copy of
// its template's quick reply buttons with the automations assigned to them
// and the answer to "run them for this campaign?". A tap counts once per
// person and button, and starts that button's automation once.

// campaignButton is one button in campaigns.button_automations.
type campaignButton struct {
	Text           string     `json:"text"`
	AutomationID   *uuid.UUID `json:"automation_id,omitempty"`
	AutomationName string     `json:"automation_name,omitempty"`
}

// ButtonRunner starts the automation of a tapped button inside the
// webhook's transaction (automation.Service.StartForButton).
type ButtonRunner func(ctx context.Context, tx pgx.Tx, q *db.Queries, automation uuid.UUID, e trigger.Event) (run *uuid.UUID, writes bool, err error)

// SetButtonRunner connects the automation engine.
func (s *Service) SetButtonRunner(r ButtonRunner) { s.buttons = r }

func isTrue(b *bool) bool { return b != nil && *b }

// liveButtons are the buttons of the campaign's template now.
func liveButtons(ctx context.Context, q *db.Queries, c db.Campaign) ([]channels.TemplateButton, error) {
	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	t, err := q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: c.TemplateName, Language: c.TemplateLanguage})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return channels.TemplateButtons(ctx, q, t)
}

// freezeButtons keeps the buttons and the answer with a campaign that is
// started or scheduled. Without an answer none run; a scheduled campaign
// keeps what it was scheduled with.
func freezeButtons(ctx context.Context, q *db.Queries, c db.Campaign, run *bool) (bool, error) {
	if run == nil && c.Status == "scheduled" && c.ButtonAutomations != nil {
		return isTrue(c.RunButtonAutomations), nil
	}
	live, err := liveButtons(ctx, q, c)
	if err != nil {
		return false, err
	}
	keep := []campaignButton{}
	for _, b := range live {
		if b.State != api.ButtonMissing {
			keep = append(keep, campaignButton{Text: b.Text, AutomationID: b.AutomationID, AutomationName: b.AutomationName})
		}
	}
	raw, err := json.Marshal(keep)
	if err != nil {
		return false, err
	}
	_, err = q.SetCampaignButtons(ctx, db.SetCampaignButtonsParams{ID: c.ID, Buttons: raw, Run: run})
	return isTrue(run), err
}

// tappedButton is the text of the template button a message is a tap on,
// and the message it was under.
func tappedButton(m db.Message) (text, wamid string) {
	if m.Type != "button" || m.ReplyToWamid == nil {
		return "", ""
	}
	var in whatsapp.InboundMessage
	if json.Unmarshal(m.Payload, &in) != nil || in.Button == nil {
		return "", ""
	}
	return strings.TrimSpace(in.Button.Text), *m.ReplyToWamid
}

// RecordButton is told, inside the webhook transaction, about a tap on a
// template button, before any automation or the AI sees the message. The
// campaign is that of the message the button was under, whenever it was
// sent. start is false when nothing may start now: a number in
// notification mode, or a conversation that waits for its department (the
// message comes here again when it goes on).
func (s *Service) RecordButton(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, start bool) (messaging.ButtonTap, error) {
	var none messaging.ButtonTap
	text, wamid := tappedButton(m)
	if text == "" || wamid == "" {
		return none, nil
	}
	sent, err := q.GetMessageByWAMID(ctx, &wamid)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (sent.CampaignID == nil || sent.Direction != "outbound" || sent.PhoneNumberID != m.PhoneNumberID)) {
		return none, nil
	}
	if err != nil {
		return none, err
	}
	r, err := q.ButtonRecipient(ctx, db.ButtonRecipientParams{CampaignID: *sent.CampaignID, ContactID: &m.ContactID})
	if errors.Is(err, pgx.ErrNoRows) {
		return none, nil
	}
	if err != nil {
		return none, err
	}
	var kept []campaignButton
	_ = json.Unmarshal(r.ButtonAutomations, &kept)
	i := slices.IndexFunc(kept, func(b campaignButton) bool { return b.Text == text })
	if i < 0 {
		return none, nil
	}
	first, err := q.InsertButtonPress(ctx, db.InsertButtonPressParams{CampaignID: *sent.CampaignID, RecipientID: r.ID, ButtonText: text,
		MessageID: m.ID, PressedAt: m.OccurredAt})
	if err != nil {
		return none, err
	}
	if first == 0 {
		// Tapped before; only a message that waited goes on.
		p, err := q.GetButtonPress(ctx, db.GetButtonPressParams{RecipientID: r.ID, ButtonText: text})
		if err != nil || p.MessageID != m.ID || p.RunID != nil {
			return none, err
		}
	}
	id := kept[i].AutomationID
	if !r.Run || id == nil || s.buttons == nil {
		return none, nil
	}
	if !start {
		return messaging.ButtonTap{Automation: id}, nil
	}
	run, writes, err := s.buttons(ctx, tx, q, *id, trigger.Event{Type: trigger.TemplateButton, Key: "button:" + r.ID.String() + ":" + text,
		ContactID: m.ContactID, ConversationID: &conv.ID, PhoneNumberID: &m.PhoneNumberID, MessageID: &m.ID, MessageType: m.Type,
		Body: m.Body, CampaignID: sent.CampaignID})
	if err != nil || run == nil {
		return none, err
	}
	return messaging.ButtonTap{Automation: id, Writes: writes},
		q.SetButtonPressRun(ctx, db.SetButtonPressRunParams{RecipientID: r.ID, ButtonText: text, RunID: *run})
}

// Buttons are a campaign's template buttons: the copy it keeps, else those
// of its template now.
func (s *Service) Buttons(ctx context.Context, id uuid.UUID) (api.CampaignButtons, error) {
	out := api.CampaignButtons{Buttons: []api.CampaignButton{}}
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return out, err
	}
	out.Run = isTrue(c.RunButtonAutomations)
	if c.ButtonAutomations == nil {
		// Campaigns from before buttons were kept have none to show.
		if c.Status != "draft" && c.Status != "scheduled" {
			return out, nil
		}
		live, err := liveButtons(ctx, s.q, c)
		for _, b := range live {
			out.Buttons = append(out.Buttons, api.CampaignButton{ButtonText: b.Text, State: b.State, AutomationId: b.AutomationID, AutomationName: nonEmptyStr(b.AutomationName)})
		}
		return out, err
	}
	out.Frozen = true
	var kept []campaignButton
	if err := json.Unmarshal(c.ButtonAutomations, &kept); err != nil {
		return out, err
	}
	ids := []uuid.UUID{}
	for _, b := range kept {
		if b.AutomationID != nil {
			ids = append(ids, *b.AutomationID)
		}
	}
	states, err := s.q.AutomationStates(ctx, ids)
	if err != nil {
		return out, err
	}
	taps, err := s.q.CampaignButtonPresses(ctx, id)
	if err != nil {
		return out, err
	}
	for _, b := range kept {
		x := api.CampaignButton{ButtonText: b.Text, State: api.ButtonUnassigned, AutomationId: b.AutomationID, AutomationName: nonEmptyStr(b.AutomationName)}
		if b.AutomationID != nil {
			x.State = api.ButtonDeleted
			for _, a := range states {
				if a.ID == *b.AutomationID {
					x.State, x.AutomationName = channels.ButtonState(&a.ID, a.Active), &a.Name
				}
			}
		} else if b.AutomationName != "" {
			x.State = api.ButtonDeleted
		}
		for _, t := range taps {
			if t.ButtonText == b.Text {
				x.Pressed, x.Started = t.Pressed, t.Started
			}
		}
		out.Buttons = append(out.Buttons, x)
	}
	return out, nil
}

// GetCampaignButtonAutomations implements api.ServerInterface.
func (h *Handler) GetCampaignButtonAutomations(w http.ResponseWriter, r *http.Request, id api.CampaignId) {
	out, err := h.svc.Buttons(r.Context(), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
