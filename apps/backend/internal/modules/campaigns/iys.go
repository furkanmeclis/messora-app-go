package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// PauseReasonIYSUnavailable: İYS could not be asked while collecting the
// recipients; resuming asks again.
const PauseReasonIYSUnavailable = "iys_unavailable"

// IYSGateTextVersion is the version of the İYS dialog text the panel and
// the app show; preflight returns it and the gate choice sends it back.
const IYSGateTextVersion = "iys-gate-2026-12"

// iysTemplates is optionally implemented by the marketing guard: what a
// template seems to lack for İYS (hints).
type iysTemplates interface {
	TemplateFindings(ctx context.Context, q *db.Queries, t db.MessageTemplate) ([]string, error)
}

// iysInstalled is optionally implemented by the marketing guard: whether
// the İYS extension is installed (for the suggestion).
type iysInstalled interface {
	ExtensionInstalled(ctx context.Context) (bool, error)
}

// iysStatuses asks İYS about the page's in-scope numbers that the other
// rules allow; missing: one of them could not be answered.
func (r sendRules) iysStatuses(ctx context.Context, q *db.Queries, page []db.Contact) (map[string]consent.IYSStatus, bool, error) {
	if !r.needsStatuses() {
		return nil, false, nil
	}
	var phones []string
	for _, c := range page {
		st := consent.StateOf(c)
		if !consent.InTurkeyScope(c, r.category) || !consent.Decide(st, r.category, r.policy).Allowed() {
			continue
		}
		if _, needs := r.turkeyBase(st, true); needs {
			phones = append(phones, *c.PhoneE164)
		}
	}
	if len(phones) == 0 {
		return map[string]consent.IYSStatus{}, false, nil
	}
	m, err := consent.Guard().Statuses(ctx, q, phones)
	if err != nil {
		return nil, false, err
	}
	for _, p := range phones {
		if _, ok := m[p]; !ok {
			return m, true, nil
		}
	}
	return m, false, nil
}

// pauseIYSUnavailable pauses a preparing campaign because İYS could not be
// asked.
func (s *Service) pauseIYSUnavailable(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		_, err := s.transition(ctx, q, tx, id, "paused", []string{"preparing"}, "paused", map[string]any{"reason": PauseReasonIYSUnavailable}, nil, nil)
		if e, ok := apperr.As(err); ok && e.Code == "INVALID_TRANSITION" {
			return nil
		}
		return err
	})
}

// IYSPreflight is the İYS part of a marketing preflight.
type IYSPreflight struct {
	Required, ExtensionActive, Suggested        bool
	InScope, Unconsented, Ret, Unknown, Unavail int64
	// TemplateFindings: with the extension, what the template seems to
	// lack (hints).
	TemplateFindings []string
}

// iysGroups counts the in-scope recipients of consent groups: +90 numbers
// the other rules allow, and those without recorded consent.
func (r sendRules) iysGroups(groups []contacts.ConsentGroup) (inScope, unconsented int64) {
	if r.category != consent.Marketing {
		return 0, 0
	}
	for _, g := range groups {
		if !g.TurkeyPhone || g.NoPhone || !consent.Decide(g.State, r.category, r.policy).Allowed() {
			continue
		}
		inScope += g.N
		if !consent.HasRecordedMarketingConsent(g.State) {
			unconsented += g.N
		}
	}
	return inScope, unconsented
}

// checkIYS refuses to start a marketing campaign with +90 recipients
// without recorded consent while the platform requires İYS and the
// extension is not set up (unless the audience is consented-only).
func (s *Service) checkIYS(ctx context.Context, tx db.DBTX, q *db.Queries, c db.Campaign) error {
	var a Audience
	if err := json.Unmarshal(c.Audience, &a); err != nil {
		return apperr.Validation("audience", "Invalid audience.")
	}
	rules, err := rulesOf(ctx, q, c.PhoneNumberID, c.TemplateName, c.TemplateLanguage, a)
	if err != nil {
		return err
	}
	if rules.category != consent.Marketing || !rules.turkey.Required || rules.turkey.ExtensionActive || a.ConsentedOnly {
		return nil
	}
	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	groups, err := s.groups(ctx, tx, q, a, pn)
	if err != nil {
		return err
	}
	inScope, unconsented := rules.iysGroups(groups)
	if unconsented == 0 {
		return nil
	}
	return &apperr.Error{Status: 409, Code: "IYS_EXTENSION_REQUIRED",
		Message: consent.Explain(consent.ReasonIYSRequired),
		Details: []apperr.Detail{
			{Field: "unconsented", Code: strconv.FormatInt(unconsented, 10), Message: "Turkish numbers without recorded marketing consent"},
			{Field: "in_scope", Code: strconv.FormatInt(inScope, 10), Message: "Turkish numbers in the audience"},
			{Field: "text_version", Code: IYSGateTextVersion, Message: "The İYS dialog text to show"},
		}}
}

// preflightLookups bounds the İYS lookups of one preflight; numbers beyond
// it that İYS was never asked about count as unavailable (they are asked
// when the campaign starts).
const preflightLookups = 200

// preflightPhones bounds the +90 numbers a preflight reads one by one.
const preflightPhones = 50000

// iysPreflight fills the İYS part of a marketing preflight and, with the
// extension, moves İYS's refusals to blocked and its unknowns to warned.
func (s *Service) iysPreflight(ctx context.Context, a Audience, rules sendRules, groups []contacts.ConsentGroup, tpl db.MessageTemplate,
	out *Preflight, blocked, warned map[string]*PreflightReason) error {
	if rules.category != consent.Marketing {
		return nil
	}
	p := &IYSPreflight{Required: rules.turkey.Required, ExtensionActive: rules.turkey.ExtensionActive}
	out.IYS = p
	p.InScope, p.Unconsented = rules.iysGroups(groups)
	if !p.ExtensionActive && p.InScope > 0 {
		if ins, ok := consent.Guard().(iysInstalled); ok {
			installed, err := ins.ExtensionInstalled(ctx)
			if err != nil {
				return err
			}
			p.Suggested = !installed
		}
	}
	if rules.turkey.ExtensionActive {
		if tc, ok := consent.Guard().(iysTemplates); ok {
			f, err := tc.TemplateFindings(ctx, s.q, tpl)
			if err != nil {
				return err
			}
			p.TemplateFindings = f
		}
	}
	if !rules.needsStatuses() || p.InScope == 0 {
		return nil
	}
	f, err := filter(ctx, s.q, a)
	if err != nil {
		return err
	}
	where, args, err := f.Where()
	if err != nil {
		return err
	}
	rows, err := s.pool.Query(ctx, `SELECT c.phone_e164, c.marketing_consent, c.service_consent, c.opted_out_at, c.meta_marketing_stopped_at,
			c.undeliverable_at FROM contacts c WHERE (`+where+`) AND c.phone_e164 LIKE '+90%' ORDER BY c.id LIMIT `+strconv.Itoa(preflightPhones), args...)
	if err != nil {
		return err
	}
	type entry struct {
		phone string
		state consent.State
		base  consent.Decision
	}
	var list []entry
	for rows.Next() {
		var c db.Contact
		var phone string
		if err := rows.Scan(&phone, &c.MarketingConsent, &c.ServiceConsent, &c.OptedOutAt, &c.MetaMarketingStoppedAt, &c.UndeliverableAt); err != nil {
			rows.Close()
			return err
		}
		st := consent.StateOf(c)
		base := consent.Decide(st, rules.category, rules.policy)
		if !base.Allowed() {
			continue
		}
		if _, needs := rules.turkeyBase(st, true); needs {
			list = append(list, entry{phone: phone, state: st, base: base})
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	phones := make([]string, len(list))
	for i, e := range list {
		phones[i] = e.phone
	}
	known := map[string]consent.IYSStatus{}
	g := consent.Guard()
	if cs, ok := g.(consent.CachedStatuses); ok {
		if known, err = cs.CachedStatuses(ctx, s.q, phones); err != nil {
			return err
		}
	}
	var ask []string
	for _, ph := range phones {
		if _, ok := known[ph]; !ok && len(ask) < preflightLookups {
			ask = append(ask, ph)
		}
	}
	if len(ask) > 0 {
		got, err := g.Statuses(ctx, s.q, ask)
		if err != nil {
			return err
		}
		for k, v := range got {
			known[k] = v
		}
	}
	for _, e := range list {
		st, ok := known[e.phone]
		if !ok {
			p.Unavail++
			continue
		}
		d := consent.DecideTurkey(e.state, st, rules.turkey)
		switch {
		case d.Verdict == consent.Block:
			p.Ret++
			out.Eligible--
			out.Blocked++
			if d.Hard {
				out.HardBlocked++
			}
			if e.base.Verdict == consent.Warn {
				out.Warned--
			}
			add(blocked, d, 1)
		case d.Verdict == consent.Warn:
			p.Unknown++
			if e.base.Verdict != consent.Warn {
				out.Warned++
			}
			add(warned, d, 1)
		}
	}
	return nil
}
