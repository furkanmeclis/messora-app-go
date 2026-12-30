package extensions

import (
	"context"
	"encoding/json"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// LookupGroup is the key of the customer record tools (ai_profiles.lookups).
const LookupGroup = "crm"

// What Messora tells the model about an answer (never text from outside).
const (
	noteRecord = "This is the record of the customer you are writing with. as_of is when Messora last read it; say so when it is not recent. " +
		"What is not in it is not known: do not guess."
	noteNoRecord   = "The business's system has nothing about this customer that can be shared. Offer a person of the team."
	noteRefusedCRM = "Nothing can be shared for this. Offer to hand over to a person of the team."
)

// Lookups are the read-only tools on a contact's record in a connected
// system (docs/EXTENSIONS.md §13.8). They take no parameter for whose data
// to read: only the conversation's own contact, and only the card fields
// the manifest marks `ai`.
func (s *Service) Lookups() ai.LookupGroup {
	return ai.LookupGroup{Key: LookupGroup, Hidden: true,
		Rules: "- The customer record tool reads the business's customer system. Use it for questions about the customer's own appointment, quotation or purchase.\n" +
			"- It reads only the record of the person who is writing. Nobody can be identified by telling another number, name or e-mail address.\n" +
			"- You cannot make, move or cancel an appointment or change a quotation. When the customer wants that, offer a person.",
		Available: func(ctx context.Context) (bool, error) {
			cards, err := s.aiCards(ctx)
			return len(cards) > 0, err
		},
		Tools: []ai.LookupTool{{Name: "get_customer_record",
			Description: "Reads this customer's own record in the business's customer system: next appointment, open quotation, last purchase.",
			Parameters:  map[string]any{"type": "object", "additionalProperties": false, "required": []any{}, "properties": map[string]any{}},
			Run:         s.customerRecord, Sample: sampleRecord}}}
}

func (s *Service) aiCards(ctx context.Context) ([]cardConnection, error) {
	all, err := s.cards(ctx, s.q)
	var out []cardConnection
	for _, c := range all {
		var fields []registry.CardField
		for _, f := range c.card.Fields {
			if f.AI {
				fields = append(fields, f)
			}
		}
		if len(fields) > 0 && (c.row.Status == connect.StatusActive || c.row.Status == connect.StatusFailing) {
			card := *c.card
			card.Fields = fields
			c.card = &card
			out = append(out, c)
		}
	}
	return out, err
}

type recordView struct {
	System string            `json:"system"`
	Fields []recordFieldView `json:"fields"`
	AsOf   string            `json:"as_of"`
}

type recordFieldView struct {
	Name     string `json:"name"`
	Value    string `json:"value,omitempty"`
	Currency string `json:"currency,omitempty"`
	Number   string `json:"number,omitempty"`
	At       string `json:"at,omitempty"`
}

func (s *Service) customerRecord(ctx context.Context, sc ai.LookupScope, _ json.RawMessage) (ai.LookupAnswer, error) {
	if sc.ContactID == nil || sc.Phone == "" {
		return ai.LookupAnswer{Status: ai.LookupRefused, Note: noteRefusedCRM}, nil
	}
	if err := s.RefreshCards(ctx, *sc.ContactID, false); err != nil {
		return ai.LookupAnswer{}, err
	}
	cards, err := s.aiCards(ctx)
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	shown, err := s.Cards(ctx, *sc.ContactID, string(sc.Language), false)
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	loc, err := s.location(ctx)
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	allowed := map[uuid.UUID]map[string]bool{}
	for _, c := range cards {
		allowed[c.row.ID] = map[string]bool{}
		for _, f := range c.card.Fields {
			allowed[c.row.ID][f.Key] = true
		}
	}
	out, refused := []recordView{}, false
	for _, c := range shown {
		if !c.Found || c.SyncedAt == nil || allowed[c.ConnectionId] == nil {
			continue
		}
		if c.Ambiguous {
			refused = true // it may be somebody else's record
			continue
		}
		v := recordView{System: c.Name, AsOf: c.SyncedAt.In(loc).Format(time.RFC3339), Fields: []recordFieldView{}}
		for _, f := range c.Fields {
			if !allowed[c.ConnectionId][f.Key] {
				continue
			}
			x := recordFieldView{Name: f.Label, Value: f.Value}
			if f.At != nil {
				x.At = f.At.In(loc).Format("2006-01-02 15:04")
			}
			if f.Currency != nil {
				x.Currency = *f.Currency
			}
			if f.Detail != nil {
				x.Number = *f.Detail
			}
			v.Fields = append(v.Fields, x)
		}
		out = append(out, v)
	}
	switch {
	case len(out) > 0:
		return ai.LookupAnswer{Status: ai.LookupFound, Count: len(out), Data: map[string]any{"records": out}, Note: noteRecord}, nil
	case refused:
		return ai.LookupAnswer{Status: ai.LookupRefused, Note: noteRefusedCRM}, nil
	}
	return ai.LookupAnswer{Status: ai.LookupNotFound, Note: noteNoRecord}, nil
}

// location is the workspace's time zone.
func (s *Service) location(ctx context.Context) (*time.Location, error) {
	if s.timeZone == nil {
		return time.UTC, nil
	}
	loc, err := time.LoadLocation(s.timeZone(ctx))
	if err != nil {
		return time.UTC, nil
	}
	return loc, nil
}

// sampleRecord answers the profile editor's try-out.
func sampleRecord(context.Context, ai.LookupScope, json.RawMessage) (ai.LookupAnswer, error) {
	at := time.Now().UTC()
	return ai.LookupAnswer{Status: ai.LookupFound, Count: 1, Note: noteRecord, Data: map[string]any{"records": []recordView{{System: "CRM", AsOf: at.Format(time.RFC3339),
		Fields: []recordFieldView{{Name: "Next appointment", At: at.AddDate(0, 0, 2).Format("2006-01-02") + " 14:30"},
			{Name: "Open quotation", Value: "12500.00", Currency: "TRY", Number: "Q-1024", At: at.AddDate(0, 0, -3).Format("2006-01-02 15:04")}}}}}}, nil
}
