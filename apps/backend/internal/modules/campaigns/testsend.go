package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Campaign tests: the campaign's message to one number before it starts. A
// test is an ordinary message without a campaign (campaign_tests says which
// messages are tests), so nothing that counts a campaign's messages or
// attributes replies can see it.

const (
	// maxTestsPerHour bounds the tests of one member or API key.
	maxTestsPerHour = 20
	// sampleSearch is how many people of the audience are looked at for a
	// sample recipient with every value.
	sampleSearch = 500
)

// SetMessages connects the messages campaign tests are sent with.
func (s *Service) SetMessages(m *messaging.Service) { s.messages = m }

// TestInput is a test: a stored campaign, or the fields of one that is not
// stored yet (given fields win over the stored ones).
type TestInput struct {
	To              string
	CampaignID      *uuid.UUID
	PhoneNumberID   *uuid.UUID
	TemplateName    string
	Language        string
	Params          *Params
	OfferID         *uuid.UUID
	Audience        *Audience
	SampleContactID *uuid.UUID
	// IncludeUnknownConsent as in messaging.SendInput.
	IncludeUnknownConsent bool
}

// testNumber reads a number the team typed.
func (s *Service) testNumber(ctx context.Context, to string) (string, error) {
	phone, err := s.contacts.LocalPhone(ctx, to)
	if e, ok := apperr.As(err); ok {
		return "", apperr.Validation("to", e.Message)
	}
	return phone, err
}

// SendTest sends the campaign's message to one number.
func (s *Service) SendTest(ctx context.Context, p *principal.Principal, in TestInput) (db.ListCampaignTestsRow, error) {
	var out db.ListCampaignTestsRow
	if s.messages == nil {
		return out, errors.New("campaigns: no messaging service")
	}
	to, err := s.testNumber(ctx, in.To)
	if err != nil {
		return out, err
	}
	c, audience, err := s.testedCampaign(ctx, in)
	if err != nil {
		return out, err
	}
	sh, params, err := s.resolveTemplate(ctx, s.q, c)
	if err != nil {
		return out, err
	}
	tpl, sample, err := s.testTemplate(ctx, c, audience, in.SampleContactID, sh, params)
	if err != nil {
		return out, err
	}
	send := messaging.SendInput{PhoneNumberID: &c.PhoneNumberID, To: to, Type: "template", Template: &tpl, Source: "api",
		CreatedBy: &p.ID, SentBy: string(p.Kind), Aside: true, IncludeUnknownConsent: in.IncludeUnknownConsent || p.InPerson()}
	if p.Kind == principal.KindUser {
		send.Source = "panel"
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.LockCampaignTests(ctx, p.ID); err != nil {
			return err
		}
		n, err := q.CountCampaignTestsSince(ctx, db.CountCampaignTestsSinceParams{SentBy: p.ID, Since: time.Now().Add(-time.Hour)})
		if err != nil {
			return err
		}
		if n >= maxTestsPerHour {
			return apperr.RateLimited("CAMPAIGN_TEST_LIMIT", fmt.Sprintf("You can send at most %d test messages an hour; try again later.", maxTestsPerHour), time.Hour)
		}
		m, err := s.messages.QueueTx(ctx, tx, send)
		if err != nil {
			return err
		}
		t, err := q.InsertCampaignTest(ctx, db.InsertCampaignTestParams{MessageID: m.ID, CampaignID: in.CampaignID, SampleContactID: sample, SentBy: p.ID})
		if err != nil {
			return err
		}
		out = db.ListCampaignTestsRow{MessageID: m.ID, CampaignID: t.CampaignID, CreatedAt: t.CreatedAt, Status: m.Status, Phone: to}
		if sample != nil {
			x, err := q.GetContact(ctx, *sample)
			if err != nil {
				return err
			}
			out.SampleName = value("name", x)
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign.test", EntityType: "campaign", EntityID: in.CampaignID,
			Changes: map[string]any{"message_id": m.ID, "template": c.TemplateName}})
	})
	s.messages.ReportRefusal(ctx, err)
	return out, err
}

// testedCampaign is the campaign a test is made of, stored or not.
func (s *Service) testedCampaign(ctx context.Context, in TestInput) (db.Campaign, *Audience, error) {
	var c db.Campaign
	audience := in.Audience
	if in.CampaignID != nil {
		var err error
		c, err = s.q.GetCampaign(ctx, *in.CampaignID)
		if errors.Is(err, pgx.ErrNoRows) {
			return c, nil, apperr.NotFound("Campaign not found.")
		}
		if err != nil {
			return c, nil, err
		}
		if audience == nil {
			audience = &Audience{}
			if err := json.Unmarshal(c.Audience, audience); err != nil {
				return c, nil, apperr.Validation("audience", "Invalid audience.")
			}
		}
	} else if in.TemplateName == "" || in.Language == "" {
		return c, nil, apperr.Validation("template_name", "Name a campaign, or a template and its language.")
	}
	if err := s.validate(ctx, Input{Audience: in.Audience, PhoneNumberID: in.PhoneNumberID, Params: in.Params, OfferID: in.OfferID}); err != nil {
		return c, nil, err
	}
	if in.CampaignID == nil || in.PhoneNumberID != nil {
		pn, err := s.sender(ctx, in.PhoneNumberID)
		if err != nil {
			return c, nil, err
		}
		c.PhoneNumberID = pn.ID
	}
	if in.TemplateName != "" {
		// The stored values belong to the stored template.
		c.TemplateName, c.TemplateParams, c.OfferID = in.TemplateName, nil, nil
	}
	if in.Language != "" {
		c.TemplateLanguage = in.Language
	}
	if in.Params != nil {
		c.TemplateParams, _ = json.Marshal(in.Params)
	}
	if in.OfferID != nil {
		c.OfferID = in.OfferID
	}
	return c, audience, nil
}

// testTemplate fills the template from a sample recipient: the contact
// asked for, else the first of the audience who would get the campaign and
// has every value. A template that needs no values needs no sample.
func (s *Service) testTemplate(ctx context.Context, c db.Campaign, a *Audience, sample *uuid.UUID, sh Shape, p Params) (whatsapp.Template, *uuid.UUID, error) {
	render := func(ct db.Contact) (whatsapp.Template, string) {
		return Render(sh, p, ct, c.TemplateName, c.TemplateLanguage)
	}
	if sample != nil {
		ct, err := s.q.GetContact(ctx, *sample)
		if errors.Is(err, pgx.ErrNoRows) {
			return whatsapp.Template{}, nil, apperr.Validation("sample_contact_id", "Unknown contact.")
		}
		if err != nil {
			return whatsapp.Template{}, nil, err
		}
		tpl, missing := render(ct)
		if missing != "" {
			return tpl, nil, missingValue("sample_contact_id", missing)
		}
		return tpl, &ct.ID, nil
	}
	missing := ""
	if a != nil {
		rules, err := rulesOf(ctx, s.q, c.PhoneNumberID, c.TemplateName, c.TemplateLanguage, *a)
		if err != nil {
			return whatsapp.Template{}, nil, err
		}
		f, err := filter(ctx, s.q, *a)
		if err != nil {
			return whatsapp.Template{}, nil, err
		}
		var page []db.Contact
		if err := s.contacts.Page(ctx, f, nil, sampleSearch, func(ct db.Contact) { page = append(page, ct) }); err != nil {
			return whatsapp.Template{}, nil, err
		}
		for _, ct := range page {
			tpl, miss := render(ct)
			if miss != "" {
				missing = miss
				continue
			}
			d, _, err := rules.decide(ctx, s.q, ct, nil)
			if err != nil {
				return tpl, nil, err
			}
			if d.Allowed() {
				return tpl, &ct.ID, nil
			}
		}
	}
	tpl, miss := render(db.Contact{})
	if miss == "" {
		return tpl, nil, nil
	}
	if missing == "" {
		missing = miss
	}
	return tpl, nil, missingValue("audience", missing)
}

func missingValue(field, name string) error {
	return apperr.Validation(field, fmt.Sprintf("Nobody to take the sample from has a value for {{%s}}: choose another sample or add a fallback.", name))
}

// Tests lists a campaign's tests (nil: the caller's own) and the number the
// caller's last test went to ("" without one).
func (s *Service) Tests(ctx context.Context, p *principal.Principal, campaign *uuid.UUID) ([]db.ListCampaignTestsRow, string, error) {
	if campaign != nil {
		if _, err := s.q.GetCampaign(ctx, *campaign); errors.Is(err, pgx.ErrNoRows) {
			return nil, "", apperr.NotFound("Campaign not found.")
		} else if err != nil {
			return nil, "", err
		}
	}
	rows, err := s.q.ListCampaignTests(ctx, db.ListCampaignTestsParams{CampaignID: campaign, SentBy: p.ID})
	if err != nil {
		return nil, "", err
	}
	last, err := s.q.LastCampaignTestNumber(ctx, p.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		err = nil
	}
	return rows, strings.TrimSpace(last), err
}
