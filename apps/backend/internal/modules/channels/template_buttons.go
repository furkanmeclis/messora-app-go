package channels

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Automations of a template's quick reply buttons (docs/AUTOMATIONS.md
// "Template buttons"): an assignment starts nothing by itself, a campaign
// takes a copy when it is started (campaigns/buttons.go).

// QuickReplies are the texts of a template's quick reply buttons, those of
// its cards included, each once: a button is known by its text, which is
// what Meta reports for a tap.
func QuickReplies(components []byte) []string {
	type component struct {
		Buttons []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"buttons"`
		Cards []struct {
			Components json.RawMessage `json:"components"`
		} `json:"cards"`
	}
	var comps []component
	_ = json.Unmarshal(components, &comps)
	var out []string
	add := func(text string) {
		if text = strings.TrimSpace(text); text != "" && !slices.Contains(out, text) {
			out = append(out, text)
		}
	}
	for _, c := range comps {
		for _, b := range c.Buttons {
			if strings.EqualFold(b.Type, "QUICK_REPLY") {
				add(b.Text)
			}
		}
		for _, card := range c.Cards {
			for _, text := range QuickReplies(card.Components) {
				add(text)
			}
		}
	}
	return out
}

// TemplateButton is a quick reply button with its automation.
type TemplateButton struct {
	Text           string
	State          api.TemplateButtonState
	AutomationID   *uuid.UUID
	AutomationName string
}

// ButtonState says whether an assigned automation can start.
func ButtonState(automation *uuid.UUID, active bool) api.TemplateButtonState {
	switch {
	case automation == nil:
		return api.ButtonDeleted
	case !active:
		return api.ButtonInactive
	}
	return api.ButtonReady
}

// TemplateButtons are the quick reply buttons of a template in its order,
// then the assignments whose button the template no longer has.
func TemplateButtons(ctx context.Context, q *db.Queries, t db.MessageTemplate) ([]TemplateButton, error) {
	rows, err := q.TemplateButtonAutomations(ctx, db.TemplateButtonAutomationsParams{AccountID: t.AccountID, TemplateName: t.Name, TemplateLanguage: t.Language})
	if err != nil {
		return nil, err
	}
	texts := QuickReplies(t.Components)
	out := make([]TemplateButton, len(texts))
	for i, text := range texts {
		out[i] = TemplateButton{Text: text, State: api.ButtonUnassigned}
	}
	for _, r := range rows {
		b := TemplateButton{Text: r.ButtonText, State: ButtonState(r.AutomationID, r.Active), AutomationID: r.AutomationID, AutomationName: r.AutomationName}
		if i := slices.Index(texts, r.ButtonText); i >= 0 {
			out[i] = b
			continue
		}
		b.State = api.ButtonMissing
		out = append(out, b)
	}
	return out, nil
}

func (s *Service) template(ctx context.Context, q *db.Queries, id uuid.UUID) (db.MessageTemplate, error) {
	t, err := q.GetTemplate(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return t, apperr.NotFound("Template not found.")
	}
	return t, err
}

// buttonChange assigns an automation to a button, or removes it (nil).
type buttonChange struct {
	text       string
	automation *uuid.UUID
}

func (s *Service) setTemplateButtons(ctx context.Context, id uuid.UUID, changes []buttonChange) error {
	return s.tx(ctx, func(q *db.Queries) error {
		t, err := s.template(ctx, q, id)
		if err != nil {
			return err
		}
		texts := QuickReplies(t.Components)
		done := make([]map[string]any, 0, len(changes))
		for i, c := range changes {
			c.text = strings.TrimSpace(c.text)
			if c.automation == nil {
				if err := q.UnsetTemplateButtonAutomation(ctx, db.UnsetTemplateButtonAutomationParams{AccountID: t.AccountID, TemplateName: t.Name,
					TemplateLanguage: t.Language, ButtonText: c.text}); err != nil {
					return err
				}
				done = append(done, map[string]any{"button": c.text, "automation": nil})
				continue
			}
			if !slices.Contains(texts, c.text) {
				return apperr.Validation(fmt.Sprintf("assignments.%d.button_text", i), "The template has no quick reply button with this text.")
			}
			a, err := q.GetAutomation(ctx, *c.automation)
			if errors.Is(err, pgx.ErrNoRows) {
				return apperr.Validation(fmt.Sprintf("assignments.%d.automation_id", i), "Unknown automation.")
			}
			if err != nil {
				return err
			}
			if err := q.SetTemplateButtonAutomation(ctx, db.SetTemplateButtonAutomationParams{AccountID: t.AccountID, TemplateName: t.Name,
				TemplateLanguage: t.Language, ButtonText: c.text, AutomationID: a.ID, AutomationName: a.Name}); err != nil {
				return err
			}
			done = append(done, map[string]any{"button": c.text, "automation": a.Name, "automation_id": a.ID})
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template.button_automations", EntityType: "message_template", EntityID: &id,
			Changes: map[string]any{"name": t.Name, "language": t.Language, "buttons": done}})
	})
}

// templateButtons are a template's buttons as the API shows them, with the
// automations to choose from for those who may assign them.
func (h *Handler) templateButtons(ctx context.Context, id uuid.UUID) (api.TemplateButtons, error) {
	q := h.svc.q
	t, err := h.svc.template(ctx, q, id)
	if err != nil {
		return api.TemplateButtons{}, err
	}
	buttons, err := TemplateButtons(ctx, q, t)
	if err != nil {
		return api.TemplateButtons{}, err
	}
	out := api.TemplateButtons{Buttons: make([]api.TemplateButton, len(buttons))}
	for i, b := range buttons {
		out.Buttons[i] = api.TemplateButton{ButtonText: b.Text, State: b.State, AutomationId: b.AutomationID, AutomationName: nonEmpty(b.AutomationName)}
	}
	if p := principal.From(ctx); p == nil || !p.Has("templates.manage") {
		return out, nil
	}
	rows, err := q.AutomationChoices(ctx)
	if err != nil {
		return out, err
	}
	choices := make([]api.TemplateButtonChoice, len(rows))
	for i, r := range rows {
		choices[i] = api.TemplateButtonChoice{Id: r.ID, Name: r.Name, Active: r.Active}
	}
	out.Automations = &choices
	return out, nil
}

// GetTemplateButtonAutomations implements api.ServerInterface.
func (h *Handler) GetTemplateButtonAutomations(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	out, err := h.templateButtons(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// SetTemplateButtonAutomations implements api.ServerInterface.
func (h *Handler) SetTemplateButtonAutomations(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	var req api.SetTemplateButtonsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	changes := make([]buttonChange, len(req.Assignments))
	for i, a := range req.Assignments {
		changes[i] = buttonChange{text: a.ButtonText, automation: a.AutomationId}
	}
	if err := h.svc.setTemplateButtons(r.Context(), id, changes); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.GetTemplateButtonAutomations(w, r, id)
}
