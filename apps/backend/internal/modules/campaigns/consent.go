package campaigns

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"sort"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// sendRules is what the consent check needs for one campaign: the message
// category of its template and the company policy.
type sendRules struct {
	category string
	policy   consent.Policy // with the audience's choice about unknown consent
	company  consent.Policy
	// account is the sending account; needsPhone: the template goes to
	// phone numbers only.
	account    uuid.UUID
	needsPhone bool
	// turkey is the İYS rule for marketing to +90 numbers (docs/IYS.md);
	// consentedOnly: the audience sends only to recorded consent there.
	turkey        consent.TurkeyRule
	consentedOnly bool
}

// rulesFor reads the template category and the consent policy. A template
// that is gone counts as marketing (the strictest).
func rulesFor(ctx context.Context, q *db.Queries, phoneNumberID uuid.UUID, name, language string) (sendRules, error) {
	r := sendRules{category: consent.Marketing}
	pn, err := q.GetPhoneNumber(ctx, phoneNumberID)
	if err == nil {
		r.account = pn.AccountID
		t, terr := q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: name, Language: language})
		switch {
		case terr == nil:
			r.category, r.needsPhone = consent.MessageCategory(t.Category), messaging.NeedsPhone(t.Category)
		case !errors.Is(terr, pgx.ErrNoRows):
			return r, terr
		}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return r, err
	}
	st, err := consent.CachedSettings(ctx, q)
	if err != nil {
		return r, err
	}
	r.company = st.Policy()
	r.policy = r.company
	if r.category == consent.Marketing {
		if r.turkey, err = consent.Guard().Rule(ctx, q); err != nil {
			return r, err
		}
	}
	return r, nil
}

// rulesOf is rulesFor with the audience's choices: marketing goes only to
// recorded consent unless it deliberately includes unknown consent.
func rulesOf(ctx context.Context, q *db.Queries, phoneNumberID uuid.UUID, name, language string, a Audience) (sendRules, error) {
	r, err := rulesFor(ctx, q, phoneNumberID, name, language)
	r.consentedOnly = a.ConsentedOnly
	r.policy = r.company.ForSending(a.IncludeUnknownConsent)
	return r, err
}

// rulesAs are the rules of a campaign sent from account in category.
func rulesAs(ctx context.Context, q *db.Queries, account uuid.UUID, category string, a Audience) (sendRules, error) {
	r := sendRules{category: consent.MessageCategory(category), needsPhone: messaging.NeedsPhone(category), account: account, consentedOnly: a.ConsentedOnly}
	st, err := consent.CachedSettings(ctx, q)
	if err != nil {
		return r, err
	}
	r.company = st.Policy()
	r.policy = r.company.ForSending(a.IncludeUnknownConsent)
	if r.category == consent.Marketing {
		r.turkey, err = consent.Guard().Rule(ctx, q)
	}
	return r, err
}

// rulesOfCampaign is rulesOf for c, whose messages Meta may charge in a
// dearer category than its template says.
func rulesOfCampaign(ctx context.Context, q *db.Queries, c db.Campaign, a Audience) (sendRules, error) {
	r, err := rulesOf(ctx, q, c.PhoneNumberID, c.TemplateName, c.TemplateLanguage, a)
	if b := deref(c.BilledCategory); err != nil || b == "" || categoryRank(b) <= categoryRank(r.category) {
		return r, err
	}
	return rulesAs(ctx, q, r.account, *c.BilledCategory, a)
}

// turkeyBase is the part of the İYS rule that needs no answer from İYS, for
// a contact Decide allowed; needsStatus: İYS's answer decides the rest.
func (r sendRules) turkeyBase(st consent.State, turkey bool) (d consent.Decision, needsStatus bool) {
	d = consent.Decision{Verdict: consent.Allow}
	if !turkey || r.category != consent.Marketing {
		return d, false
	}
	if r.consentedOnly && !consent.HasRecordedMarketingConsent(st) {
		return consent.Decision{Verdict: consent.Block, Reason: consent.ReasonIYSNoConsent}, false
	}
	if r.turkey.ExtensionActive {
		return d, true
	}
	return consent.DecideTurkey(st, "", r.turkey), false
}

// needsStatuses: İYS's answers decide for the +90 recipients.
func (r sendRules) needsStatuses() bool {
	return r.category == consent.Marketing && r.turkey.ExtensionActive
}

// decide is what the rules say for one contact, and where its message goes:
// consent first (with the İYS rule for +90 numbers), then whether WhatsApp
// lets the number write to it. statuses are İYS's answers; nil when they
// were not looked up (the send path checks again right before Meta).
func (r sendRules) decide(ctx context.Context, q *db.Queries, c db.Contact, statuses map[string]consent.IYSStatus) (consent.Decision, messaging.Address, error) {
	st := consent.StateOf(c)
	d := consent.Decide(st, r.category, r.policy)
	if !d.Allowed() {
		return d, messaging.Address{}, nil
	}
	td, needs := r.turkeyBase(st, consent.InTurkeyScope(c, r.category))
	if needs && statuses != nil {
		td = consent.DecideTurkey(st, statuses[*c.PhoneE164], r.turkey)
	}
	if d = consent.Combine(d, td); !d.Allowed() {
		return d, messaging.Address{}, nil
	}
	a, reason, err := messaging.AddressOf(ctx, q, c, r.account, r.needsPhone)
	if reason != "" {
		d = unaddressable(reason)
	}
	return d, a, err
}

// decideGroup is decide for contacts counted together; with the İYS
// extension İYS's answers are counted apart (iysCounts).
func (r sendRules) decideGroup(st consent.State, noPhone, noUserID, turkey bool) consent.Decision {
	d := consent.Decide(st, r.category, r.policy)
	if !d.Allowed() {
		return d
	}
	td, _ := r.turkeyBase(st, turkey && !noPhone)
	if d = consent.Combine(d, td); !d.Allowed() {
		return d
	}
	if reason := messaging.Unaddressable(!noPhone, !noUserID, r.needsPhone); reason != "" {
		return unaddressable(reason)
	}
	return d
}

// unknownConsent reports whether only the unknown marketing consent of a
// group stands between it and the campaign.
func (r sendRules) unknownConsent(g contacts.ConsentGroup) bool {
	d := consent.Decide(g.State, r.category, consent.Policy{})
	return d.Allowed() && d.Reason == consent.ReasonConsentUnknown && messaging.Unaddressable(!g.NoPhone, !g.NoUserID, r.needsPhone) == ""
}

func unaddressable(reason string) consent.Decision {
	return consent.Decision{Verdict: consent.Block, Reason: reason, Hard: true}
}

// PreflightReason counts one reason.
type PreflightReason struct {
	Reason string
	Count  int64
	Hard   bool
}

// Preflight is what the consent rules decide for an audience.
type Preflight struct {
	Category         string
	UnknownMarketing string
	Total            int64
	Eligible         int64 // allowed, including warned
	Warned           int64
	Blocked          int64
	HardBlocked      int64
	BlockedReasons   []PreflightReason
	WarnedReasons    []PreflightReason
	// UnknownConsent are the people whose marketing consent is unknown and
	// whom nothing else keeps out: they get a marketing campaign only when
	// its audience includes them (0 for other categories).
	UnknownConsent int64
	// ByFailureClass: for a previous-campaign audience, the source
	// campaign's customers by why they were not reached.
	ByFailureClass map[string]int64
	// ThroughputCapMPS is the sending number's fixed limit (20 messages per
	// second for one that stays in the WhatsApp Business app), nil without.
	ThroughputCapMPS *int
	// NewContacts of the eligible do not count towards the plan's contacts
	// yet; Room is the plan's contact limit.
	NewContacts int64
	Room        entitlements.CampaignRoom
	// NameProblem is why Meta does not send from the number because of its
	// display name (whatsapp.NameProblem), "" without one.
	NameProblem string
	// IYS is the İYS rule for a marketing template (nil otherwise).
	IYS *IYSPreflight
}

// capOf is the number's fixed throughput limit, nil without one.
func capOf(pn db.PhoneNumber) *int {
	return channels.ThroughputCap(pn.ThroughputCapMps, pn.IsOnBizApp)
}

// Preflight counts an audience by consent class for a template, before a
// campaign is created or started. Nothing is stored.
func (s *Service) Preflight(ctx context.Context, a Audience, phoneNumberID *uuid.UUID, name, language string) (Preflight, error) {
	if err := s.validate(ctx, Input{Audience: &a, PhoneNumberID: phoneNumberID}); err != nil {
		return Preflight{}, err
	}
	var pn db.PhoneNumber
	var err error
	if phoneNumberID != nil {
		pn, err = s.q.GetPhoneNumber(ctx, *phoneNumberID)
	} else {
		pn, err = s.q.GetDefaultPhoneNumber(ctx)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return Preflight{}, apperr.Conflict("NO_PHONE_NUMBER", "Connect a WhatsApp account before creating campaigns.")
	}
	if err != nil {
		return Preflight{}, err
	}
	tpl, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: name, Language: language})
	if errors.Is(err, pgx.ErrNoRows) {
		return Preflight{}, apperr.Validation("template_name", "The template does not exist on the sender's account; sync templates first.")
	} else if err != nil {
		return Preflight{}, err
	}
	rules, err := rulesOf(ctx, s.q, pn.ID, name, language, a)
	if err != nil {
		return Preflight{}, err
	}
	groups, err := s.groups(ctx, s.pool, s.q, a, pn)
	if err != nil {
		return Preflight{}, err
	}
	out := Preflight{Category: rules.category, UnknownMarketing: consent.UnknownAllow, ThroughputCapMPS: capOf(pn), NameProblem: whatsapp.NameProblem(pn.NameStatus)}
	if rules.company.BlockUnknownMarketing {
		out.UnknownMarketing = consent.UnknownBlock
	}
	blocked := map[string]*PreflightReason{}
	warned := map[string]*PreflightReason{}
	out.NewContacts = newContacts(groups, rules)
	if out.Room, err = s.contacts.CampaignRoom(ctx, s.q); err != nil {
		return out, err
	}
	for _, g := range groups {
		out.Total += g.N
		if rules.unknownConsent(g) {
			out.UnknownConsent += g.N
		}
		d := rules.decideGroup(g.State, g.NoPhone, g.NoUserID, g.TurkeyPhone)
		switch d.Verdict {
		case consent.Block:
			out.Blocked += g.N
			if d.Hard {
				out.HardBlocked += g.N
			}
			add(blocked, d, g.N)
		case consent.Warn:
			out.Eligible += g.N
			out.Warned += g.N
			add(warned, d, g.N)
		default:
			out.Eligible += g.N
		}
	}
	if err := s.iysPreflight(ctx, a, rules, groups, tpl, &out, blocked, warned); err != nil {
		return out, err
	}
	out.BlockedReasons, out.WarnedReasons = sorted(blocked), sorted(warned)
	if a.PreviousCampaign != nil {
		if out.ByFailureClass, err = classCounts(ctx, s.q, a.PreviousCampaign.CampaignID); err != nil {
			return out, err
		}
	}
	return out, nil
}

// groups are the consent groups of an audience for a sending number.
func (s *Service) groups(ctx context.Context, tx db.DBTX, q *db.Queries, a Audience, pn db.PhoneNumber) ([]contacts.ConsentGroup, error) {
	f, err := filter(ctx, q, a)
	if err != nil {
		return nil, err
	}
	return s.contacts.ConsentGroups(ctx, tx, f, pn.AccountID)
}

// newContacts counts the people a campaign would write to who do not count
// towards the plan's contacts yet.
func newContacts(groups []contacts.ConsentGroup, rules sendRules) (n int64) {
	for _, g := range groups {
		if g.New && rules.decideGroup(g.State, g.NoPhone, g.NoUserID, g.TurkeyPhone).Allowed() {
			n += g.N
		}
	}
	return n
}

// checkRoom refuses a campaign whose audience does not fit in the plan's
// contacts: 409 PLAN_LIMIT_REACHED, with how many of them are new. The
// audience is only counted when somebody in the workspace can be new.
func (s *Service) checkRoom(ctx context.Context, tx db.DBTX, q *db.Queries, c db.Campaign) error {
	room, err := s.contacts.CampaignRoom(ctx, q)
	if err != nil || !room.Limited {
		return err
	}
	if uncounted, err := q.HasUncountedContacts(ctx); err != nil || !uncounted {
		return cmp.Or(err, room.Err(0))
	}
	var a Audience
	if err := json.Unmarshal(c.Audience, &a); err != nil {
		return apperr.Validation("audience", "Invalid audience.")
	}
	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err != nil {
		return err
	}
	rules, err := rulesOf(ctx, q, pn.ID, c.TemplateName, c.TemplateLanguage, a)
	if err != nil {
		return err
	}
	groups, err := s.groups(ctx, tx, q, a, pn)
	if err != nil {
		return err
	}
	return room.Err(newContacts(groups, rules))
}

func add(m map[string]*PreflightReason, d consent.Decision, n int64) {
	r, ok := m[d.Reason]
	if !ok {
		r = &PreflightReason{Reason: d.Reason, Hard: d.Hard}
		m[d.Reason] = r
	}
	r.Count += n
}

// sorted lists the reasons, largest first.
func sorted(m map[string]*PreflightReason) []PreflightReason {
	out := make([]PreflightReason, 0, len(m))
	for _, r := range m {
		out = append(out, *r)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Count != out[j].Count {
			return out[i].Count > out[j].Count
		}
		return out[i].Reason < out[j].Reason
	})
	return out
}
