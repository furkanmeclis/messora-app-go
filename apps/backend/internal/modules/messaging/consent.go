package messaging

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// checkConsent applies the consent rules to a message about to be queued.
func (s *Service) checkConsent(ctx context.Context, q *db.Queries, c db.Contact, category string, lastInbound *time.Time, in SendInput) error {
	set, err := consent.CachedSettings(ctx, q)
	if err != nil {
		return err
	}
	st := consent.StateOf(c)
	st.LastInboundAt = lastInbound
	d := consent.Decide(st, category, set.Policy().ForSending(in.IncludeUnknownConsent))
	if !d.Allowed() {
		return d.Err()
	}
	if in.DryRun {
		return dryTurkeyDecision(ctx, q, c, category, st)
	}
	td, err := turkeyDecision(ctx, q, consent.Guard(), c, category, st, false)
	if err != nil {
		return err
	}
	return td.Err()
}

// turkeyDecision applies the Turkish rule (docs/IYS.md) to a marketing
// message to a +90 number that Decide allowed. cachedOnly is the last check
// right before Meta: it reads the İYS status cache, whatever its age,
// because queueing looked the status up at most a day earlier and the hot
// path makes no integrator call; a RET recorded since (a refusal report or
// an integrator push) still blocks. A number missing from the cache is
// looked up.
func turkeyDecision(ctx context.Context, q *db.Queries, g consent.MarketingGuard, c db.Contact, category string, st consent.State,
	cachedOnly bool) (consent.Decision, error) {
	if !consent.InTurkeyScope(c, category) {
		return consent.Decision{Verdict: consent.Allow}, nil
	}
	r, err := g.Rule(ctx, q)
	if err != nil {
		return consent.Decision{}, err
	}
	if !r.Required && !r.ExtensionActive {
		return consent.Decision{Verdict: consent.Allow}, nil
	}
	var status consent.IYSStatus
	if r.ExtensionActive {
		phones := []string{*c.PhoneE164}
		var m map[string]consent.IYSStatus
		if cs, ok := g.(consent.CachedStatuses); ok && cachedOnly {
			m, err = cs.CachedStatuses(ctx, q, phones)
		}
		if _, cached := m[*c.PhoneE164]; err == nil && !cached {
			// Never looked up (queued before the extension was set up, or
			// a campaign recipient queued without asking): ask now.
			m, err = g.Statuses(ctx, q, phones)
		}
		if err != nil {
			return consent.Decision{}, err
		}
		status = m[*c.PhoneE164]
	}
	return consent.DecideTurkey(st, status, r), nil
}

// dryTurkeyDecision is the Turkish rule without asking İYS: a number İYS was
// never asked about passes (a real send asks first).
func dryTurkeyDecision(ctx context.Context, q *db.Queries, c db.Contact, category string, st consent.State) error {
	if !consent.InTurkeyScope(c, category) {
		return nil
	}
	g := consent.Guard()
	r, err := g.Rule(ctx, q)
	if err != nil {
		return err
	}
	if !r.ExtensionActive {
		return consent.DecideTurkey(st, "", r).Err()
	}
	cs, ok := g.(consent.CachedStatuses)
	if !ok {
		return nil
	}
	m, err := cs.CachedStatuses(ctx, q, []string{*c.PhoneE164})
	if err != nil {
		return err
	}
	if status, known := m[*c.PhoneE164]; known {
		return consent.DecideTurkey(st, status, r).Err()
	}
	return nil
}

// categoryOf returns the consent category a message was queued with. Rows
// queued before categories were stored derive it: a template from its
// record (marketing when gone), anything else is a reply.
func categoryOf(ctx context.Context, q *db.Queries, m db.Message) (string, error) {
	if m.ConsentCategory != nil && *m.ConsentCategory != "" {
		return *m.ConsentCategory, nil
	}
	if m.Type != "template" {
		return consent.Service, nil
	}
	var wm whatsapp.Message
	if json.Unmarshal(m.Payload, &wm) != nil || wm.Template == nil {
		return consent.Marketing, nil
	}
	pn, err := q.GetPhoneNumber(ctx, m.PhoneNumberID)
	if err != nil {
		return consent.Marketing, nil //nolint:nilerr // the number is gone: strictest category
	}
	t, err := q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: wm.Template.Name, Language: wm.Template.Language.Code})
	if errors.Is(err, pgx.ErrNoRows) {
		return consent.Marketing, nil
	}
	if err != nil {
		return "", err
	}
	return consent.MessageCategory(t.Category), nil
}

// recheckConsent is the last check right before Meta is called: a contact
// may have opted out after the message was queued (a campaign materialised
// hours ago, a delayed automation). It returns the blocking decision, or a
// zero decision when the message may go.
func (s *Service) recheckConsent(ctx context.Context, m db.Message) (consent.Decision, error) {
	c, err := s.q.GetContact(ctx, m.ContactID)
	if err != nil {
		return consent.Decision{}, err
	}
	category, err := categoryOf(ctx, s.q, m)
	if err != nil {
		return consent.Decision{}, err
	}
	set, err := consent.CachedSettings(ctx, s.q)
	if err != nil {
		return consent.Decision{}, err
	}
	st := consent.StateOf(c)
	if category == consent.Service {
		if st.LastInboundAt, err = threadLastInbound(ctx, s.q, m.ContactID, m.PhoneNumberID); err != nil {
			return consent.Decision{}, err
		}
	}
	policy := set.Policy()
	if category == consent.Marketing && m.CampaignID != nil {
		// Queued while the template still was in another category, it goes by
		// the audience's choices about marketing consent now.
		a, err := s.campaignAudience(ctx, *m.CampaignID)
		if err != nil {
			return consent.Decision{}, err
		}
		policy = policy.ForSending(a.IncludeUnknownConsent)
		if a.ConsentedOnly && consent.InTurkeyScope(c, category) && !consent.HasRecordedMarketingConsent(st) {
			return consent.Decision{Verdict: consent.Block, Reason: consent.ReasonIYSNoConsent}, nil
		}
	}
	d := consent.Decide(st, category, policy)
	if d.Allowed() {
		if d, err = turkeyDecision(ctx, s.q, consent.Guard(), c, category, st, true); err != nil {
			return consent.Decision{}, err
		}
	}
	if d.Allowed() {
		return consent.Decision{}, nil
	}
	return d, nil
}

// audienceConsent is what a campaign's audience says about marketing consent
// (campaigns.Audience).
type audienceConsent struct {
	ConsentedOnly         bool `json:"consented_only"`
	IncludeUnknownConsent bool `json:"include_unknown_consent"`
}

func (s *Service) campaignAudience(ctx context.Context, id uuid.UUID) (a audienceConsent, err error) {
	raw, err := s.q.CampaignAudience(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return a, nil
	}
	if err != nil {
		return a, err
	}
	return a, json.Unmarshal(raw, &a)
}

// applyMetaRefusal records what a Meta error says about the recipient, in
// the transaction that marks the message failed: 131050 (stopped marketing
// in WhatsApp) for a marketing message, 131026 (undeliverable).
func applyMetaRefusal(ctx context.Context, q *db.Queries, m db.Message, code string) error {
	n, err := strconv.Atoi(code)
	if err != nil {
		return nil //nolint:nilerr // not a Meta code
	}
	switch n {
	case whatsapp.CodeMarketingStopped:
		category, err := categoryOf(ctx, q, m)
		if err != nil {
			return err
		}
		if category != consent.Marketing {
			return nil
		}
		_, err = consent.SetMetaMarketingStopped(ctx, nil, q, m.ContactID, true, time.Now(), consent.SourceMetaError,
			"Meta refused a marketing message (131050).")
		return err
	case whatsapp.CodeUndeliverable:
		_, err := consent.SetUndeliverable(ctx, q, m.ContactID, code)
		return err
	}
	return nil
}
