package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Spam protection. Meta reports no individual blocks or spam complaints;
// what it gives are aggregate signals, and each is judged on its own (there
// is no combined score):
//
//   - danger: error 131048 (the number's sending is limited), account
//     restrictions, a paused or disabled template, the number's or the
//     template's quality at the stop level or fallen since the campaign
//     started, and people who opted out after the campaign;
//   - 131049 (Meta put the message off for this person): a warning, and a
//     stop only when the company turns that on;
//   - 131050 (the person had turned marketing off before): counted and
//     shown, never a reason to stop.
//
// Running campaigns are checked when one of these arrives (and every few
// minutes by the reconciler); a tripped rule pauses the campaign with reason
// spam_protection and the values that tripped it.

// PauseReasonSpam is the pause reason of spam protection.
const PauseReasonSpam = "spam_protection"

// Protection rules (the "rule" of a spam_protection pause).
const (
	RuleSpamRateLimit      = "error_131048"
	RuleAccountRestriction = "account_restriction"
	RuleDeferredRate       = "deferred_rate"
	RuleOptOutRate         = "opt_out_rate"
	RuleNumberQuality      = "number_quality"
	RuleTemplatePaused     = "template_paused"
	RuleTemplateQuality    = "template_quality"
	// RuleEcosystemRate is the former rule of 131049 and 131050 together:
	// only pauses made before 00330 carry it.
	RuleEcosystemRate = "ecosystem_rate"
)

// Severities of a stop: a danger needs a confirmation to go on after.
const (
	SeverityDanger  = "danger"
	SeverityWarning = "warning"
)

// RuleSeverity tells how serious a stop by rule is.
func RuleSeverity(rule string) string {
	if rule == RuleDeferredRate || rule == RuleEcosystemRate {
		return SeverityWarning
	}
	return SeverityDanger
}

// Quality stop levels.
const (
	QualityStopRed    = "red"
	QualityStopYellow = "yellow"
	QualityStopOff    = "off"
)

const analyticsSettingsKey = "campaign_protection"

// AnalyticsSettings is the company's "Kampanya koruması" configuration:
// spam thresholds and the attribution window.
type AnalyticsSettings struct {
	// Enabled turns the automatic pauses on (the thresholds below).
	Enabled bool `json:"enabled"`
	// StopOn131048: pause at once when Meta reports its spam rate limit.
	StopOn131048 bool `json:"stop_on_131048"`
	// StopOnAccountRestriction: pause when Meta restricts the account.
	StopOnAccountRestriction bool `json:"stop_on_account_restriction"`
	// Window is how many of the campaign's latest attempts the rates are
	// computed over; MinAttempts is how many it needs before a rate counts.
	Window      int `json:"window"`
	MinAttempts int `json:"min_attempts"`
	// EcosystemRatePct: warn when more than this share of the attempts was
	// put off by Meta (131049); StopOnDeferred makes it a stop.
	EcosystemRatePct float64 `json:"ecosystem_rate_pct"`
	StopOnDeferred   bool    `json:"stop_on_deferred"`
	// OptOutRatePct: pause when more than this share opted out after the
	// campaign.
	OptOutRatePct float64 `json:"opt_out_rate_pct"`
	// QualityStop: pause when the number's (or the template's) quality is
	// at this level or worse: red, yellow (yellow or red) or off.
	QualityStop string `json:"quality_stop"`
	// StopOnQualityDrop: also pause when a quality fell since the campaign
	// started (or was resumed), whatever its level. Off with QualityStop off.
	StopOnQualityDrop bool `json:"stop_on_quality_drop"`
	// StopOnTemplatePaused: pause when Meta pauses or disables the template.
	StopOnTemplatePaused bool `json:"stop_on_template_paused"`
	// AttributionDays bounds how long after a campaign reached a contact a
	// reply or opt-out is credited to it (the next campaign ends it sooner).
	AttributionDays int `json:"attribution_days"`
}

// defaultDeferredPct is the default of EcosystemRatePct.
const defaultDeferredPct = 10

// DefaultAnalyticsSettings returns the initial configuration.
func DefaultAnalyticsSettings() AnalyticsSettings {
	return AnalyticsSettings{Enabled: true, StopOn131048: true, StopOnAccountRestriction: true, Window: 200, MinAttempts: 50,
		EcosystemRatePct: defaultDeferredPct, OptOutRatePct: 2, QualityStop: QualityStopRed, StopOnQualityDrop: true, StopOnTemplatePaused: true, AttributionDays: 7}
}

// AttributionWindow is the attribution window.
func (s AnalyticsSettings) AttributionWindow() time.Duration {
	return time.Duration(s.AttributionDays) * 24 * time.Hour
}

// Validate checks s.
func (s *AnalyticsSettings) Validate() error {
	switch {
	case s.Window < 20 || s.Window > 10000:
		return apperr.Validation("window", "The window is 20–10000 sends.")
	case s.MinAttempts < 1 || s.MinAttempts > s.Window:
		return apperr.Validation("min_attempts", "The minimum is between 1 and the window.")
	case s.EcosystemRatePct <= 0 || s.EcosystemRatePct > 100 || math.IsNaN(s.EcosystemRatePct):
		return apperr.Validation("ecosystem_rate_pct", "The rate is a percentage above 0.")
	case s.OptOutRatePct <= 0 || s.OptOutRatePct > 100 || math.IsNaN(s.OptOutRatePct):
		return apperr.Validation("opt_out_rate_pct", "The rate is a percentage above 0.")
	case s.QualityStop != QualityStopRed && s.QualityStop != QualityStopYellow && s.QualityStop != QualityStopOff:
		return apperr.Validation("quality_stop", "Choose red, yellow or off.")
	case s.AttributionDays < 1 || s.AttributionDays > 30:
		return apperr.Validation("attribution_days", "The attribution window is 1–30 days.")
	}
	return nil
}

// LoadAnalyticsSettings reads the configuration (defaults when never saved).
func LoadAnalyticsSettings(ctx context.Context, q db.Querier) (AnalyticsSettings, error) {
	out := DefaultAnalyticsSettings()
	raw, err := q.GetSetting(ctx, analyticsSettingsKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	if out, err = decodeAnalyticsSettings(raw); err != nil {
		return DefaultAnalyticsSettings(), fmt.Errorf("campaign protection: corrupt settings: %w", err)
	}
	if out.Validate() != nil {
		return DefaultAnalyticsSettings(), nil
	}
	return out, nil
}

// decodeAnalyticsSettings reads stored settings over the defaults. Settings
// saved before stop_on_deferred existed always stopped at ecosystem_rate_pct:
// a rate the company set itself still stops, the old default of 10 % becomes
// the warning it is now.
func decodeAnalyticsSettings(raw []byte) (AnalyticsSettings, error) {
	out := DefaultAnalyticsSettings()
	if err := json.Unmarshal(raw, &out); err != nil {
		return out, err
	}
	var has struct {
		StopOnDeferred *bool `json:"stop_on_deferred"`
	}
	if err := json.Unmarshal(raw, &has); err != nil {
		return out, err
	}
	if has.StopOnDeferred == nil {
		out.StopOnDeferred = out.EcosystemRatePct != defaultDeferredPct
	}
	return out, nil
}

// SaveAnalyticsSettings validates and stores s (audited by the caller).
func SaveAnalyticsSettings(ctx context.Context, q db.Querier, s AnalyticsSettings, by *uuid.UUID) error {
	if err := s.Validate(); err != nil {
		return err
	}
	b, _ := json.Marshal(s)
	if err := q.UpsertSetting(ctx, db.UpsertSettingParams{Key: analyticsSettingsKey, Value: b, UpdatedBy: by}); err != nil {
		return err
	}
	invalidateAnalytics()
	return nil
}

var analyticsCache = tenant.NewCache[AnalyticsSettings](10 * time.Second)

// CachedAnalyticsSettings is LoadAnalyticsSettings with a 10 s cache per
// tenant (the webhook path reads it for every inbound message).
func CachedAnalyticsSettings(ctx context.Context, q db.Querier) (AnalyticsSettings, error) {
	if v, ok := analyticsCache.Get(ctx); ok {
		return v, nil
	}
	v, err := LoadAnalyticsSettings(ctx, q)
	if err != nil {
		return v, err
	}
	analyticsCache.Set(ctx, v)
	return v, nil
}

func invalidateAnalytics() { analyticsCache.Clear() }

// Rate counts attempts (people whose message reached Meta) and each signal
// among them.
type Rate struct {
	Attempts, Deferred, MarketingOff, SpamLimited, OptedOut int64
}

// pct is n as a percentage of the attempts, with two decimals.
func (r Rate) pct(n int64) float64 {
	if r.Attempts == 0 {
		return 0
	}
	return math.Round(float64(n)*10000/float64(r.Attempts)) / 100
}

// Signals is what the protection looks at for one campaign.
type Signals struct {
	// Window: the latest attempts. Total: every attempt since the campaign
	// started or was resumed, because an opt-out comes long after the send,
	// when a fast campaign's window has moved on (Attempts 0 = not read).
	Window, Total Rate
	// Saw131048: Meta's spam rate limit was just reported.
	Saw131048 bool
	// AccountRestriction is the account_update event just reported (e.g.
	// ACCOUNT_RESTRICTION) or the error of a refused send, "" for none.
	AccountRestriction string
	// NumberQuality is the number's quality rating (GREEN, YELLOW, RED,
	// UNKNOWN); TemplateStatus and TemplateQuality the template's. "" = not
	// looked at. The Base values are what they were when the campaign
	// started or was resumed.
	NumberQuality, TemplateStatus, TemplateQuality string
	NumberQualityBase, TemplateQualityBase         string
}

// Trip is a tripped threshold: which rule, and the values behind it.
type Trip struct {
	Rule   string
	Detail map[string]any
}

// Evaluate checks the signals against the thresholds; nil = keep going.
func Evaluate(st AnalyticsSettings, sg Signals) *Trip {
	if !st.Enabled {
		return nil
	}
	if st.StopOn131048 && sg.Saw131048 {
		return &Trip{Rule: RuleSpamRateLimit, Detail: map[string]any{"error_code": "131048"}}
	}
	if st.StopOnAccountRestriction && sg.AccountRestriction != "" {
		return &Trip{Rule: RuleAccountRestriction, Detail: map[string]any{"event": sg.AccountRestriction}}
	}
	if st.StopOnTemplatePaused {
		switch v := strings.ToUpper(sg.TemplateStatus); v {
		case "PAUSED", "DISABLED":
			return &Trip{Rule: RuleTemplatePaused, Detail: map[string]any{"status": v}}
		}
	}
	if t := qualityTrip(st, RuleNumberQuality, sg.NumberQuality, sg.NumberQualityBase); t != nil {
		return t
	}
	if t := qualityTrip(st, RuleTemplateQuality, sg.TemplateQuality, sg.TemplateQualityBase); t != nil {
		return t
	}
	if t := rateTrip(st, sg, RuleOptOutRate, st.OptOutRatePct, func(r Rate) int64 { return r.OptedOut }); t != nil {
		return t
	}
	if st.StopOnDeferred {
		return deferredTrip(st, sg)
	}
	return nil
}

// deferredTrip is the 131049 rule, whether it stops or only warns.
func deferredTrip(st AnalyticsSettings, sg Signals) *Trip {
	return rateTrip(st, sg, RuleDeferredRate, st.EcosystemRatePct, func(r Rate) int64 { return r.Deferred })
}

// rateTrip checks one rate over the window, then over the whole campaign.
func rateTrip(st AnalyticsSettings, sg Signals, rule string, limit float64, of func(Rate) int64) *Trip {
	for _, x := range []struct {
		scope string
		r     Rate
	}{{"window", sg.Window}, {"campaign", sg.Total}} {
		n := of(x.r)
		if n == 0 || x.r.Attempts < int64(st.MinAttempts) {
			continue
		}
		if p := x.r.pct(n); p > limit {
			return &Trip{Rule: rule, Detail: map[string]any{"rate_pct": p, "threshold_pct": limit, "count": n,
				"attempts": x.r.Attempts, "window": st.Window, "scope": x.scope}}
		}
	}
	return nil
}

// qualityTrip checks one quality: at the stop level or worse, or worse than
// at the campaign's start.
func qualityTrip(st AnalyticsSettings, rule, now, base string) *Trip {
	level := qualityAtOrBelow(now, st.QualityStop)
	fell := qualityRank(now) > 0 && qualityRank(base) > qualityRank(now)
	if !level && (!fell || !st.StopOnQualityDrop || st.QualityStop == QualityStopOff) {
		return nil
	}
	d := map[string]any{"quality": strings.ToUpper(now), "threshold": st.QualityStop}
	if fell {
		d["from"] = strings.ToUpper(base)
	}
	return &Trip{Rule: rule, Detail: d}
}

// qualityRank orders quality ratings: 3 green, 2 yellow, 1 red, 0 unknown.
func qualityRank(quality string) int {
	switch strings.ToUpper(strings.TrimSpace(quality)) {
	case "GREEN", "HIGH":
		return 3
	case "YELLOW", "MEDIUM":
		return 2
	case "RED", "LOW", "FLAGGED":
		return 1
	}
	return 0
}

// qualityAtOrBelow reports whether a quality rating is as bad as the stop
// level or worse (Meta's GREEN > YELLOW > RED; "LOW"/"FLAGGED" count as red).
func qualityAtOrBelow(quality, stop string) bool {
	r := qualityRank(quality)
	switch stop {
	case QualityStopRed:
		return r == 1
	case QualityStopYellow:
		return r == 1 || r == 2
	}
	return false
}

// ProtectEvent is what triggered an evaluation.
type ProtectEvent struct {
	// ErrorCode of a campaign message that just failed or was deferred.
	ErrorCode string
	// OptOut: an opt-out was just attributed.
	OptOut bool
	// AccountEvent: an account_update event (e.g. ACCOUNT_RESTRICTION).
	AccountEvent string
	// NumberQuality / TemplateStatus / TemplateQuality reported by a webhook
	// just now (they override what is stored, and re-enable the state rules).
	NumberQuality, TemplateStatus, TemplateQuality string
}

func (e ProtectEvent) stateEvent() bool {
	return e.NumberQuality != "" || e.TemplateStatus != "" || e.TemplateQuality != ""
}

// accountRestrictions are the account_update events that stop campaigns.
// The ones that end the connection pause them by disconnecting the account
// (AccountDisconnected).
var accountRestrictions = map[string]bool{"ACCOUNT_RESTRICTION": true, "ACCOUNT_VIOLATION": true, "DISABLED_UPDATE": true,
	"ACCOUNT_DELETED": true}

// Protect evaluates campaign id (when it is sending) after ev and pauses it
// with reason spam_protection if a threshold tripped. It runs in the
// caller's transaction.
func (s *Service) Protect(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, ev ProtectEvent) (*Trip, error) {
	c, err := q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if c.Status != "running" && c.Status != "preparing" && c.Status != "paused_limit" {
		return nil, nil
	}
	st, err := CachedAnalyticsSettings(ctx, q)
	if err != nil || !st.Enabled {
		return nil, err
	}
	since := resumedAfterSpam(ctx, q, id)
	sg, err := s.signals(ctx, q, c, st, ev, since)
	if err != nil {
		return nil, err
	}
	trip := Evaluate(st, sg)
	if trip == nil {
		return nil, nil
	}
	detail := map[string]any{"reason": PauseReasonSpam, "rule": trip.Rule, "severity": RuleSeverity(trip.Rule)}
	for k, v := range trip.Detail {
		detail[k] = v
	}
	// Every signal at the moment of the stop, over all attempts since the
	// campaign started or was resumed.
	if sg.Total.Attempts == 0 {
		t, err := q.SpamTotals(ctx, db.SpamTotalsParams{CampaignID: id, Since: since})
		if err != nil {
			return nil, err
		}
		sg.Total = Rate(t)
	}
	detail["totals"] = sg.Total.json()
	if _, err := s.transition(ctx, q, tx, id, "paused", []string{"running", "preparing", "paused_limit"}, "paused", detail, nil, nil); err != nil {
		if e, ok := apperr.As(err); ok && e.Code == "INVALID_TRANSITION" {
			return nil, nil
		}
		return nil, err
	}
	s.log.WarnContext(ctx, "campaign paused by spam protection", "campaign_id", id, "rule", trip.Rule)
	return trip, nil
}

func (r Rate) json() map[string]int64 {
	return map[string]int64{"attempts": r.Attempts, "deferred": r.Deferred, "marketing_off": r.MarketingOff,
		"spam_limited": r.SpamLimited, "opted_out": r.OptedOut}
}

// signals reads what ev can have moved; the periodic pass (no event) reads
// everything. Only reads: the rows sends and webhooks write are not locked.
func (s *Service) signals(ctx context.Context, q *db.Queries, c db.Campaign, st AnalyticsSettings, ev ProtectEvent, since *time.Time) (Signals, error) {
	sg := Signals{Saw131048: ev.ErrorCode == "131048", NumberQuality: ev.NumberQuality,
		TemplateStatus: ev.TemplateStatus, TemplateQuality: ev.TemplateQuality, AccountRestriction: refusedAccount[ev.ErrorCode]}
	if t := refusedTemplate[ev.ErrorCode]; t != "" {
		sg.TemplateStatus = t
	}
	if accountRestrictions[strings.ToUpper(ev.AccountEvent)] {
		sg.AccountRestriction = strings.ToUpper(ev.AccountEvent)
	}
	periodic := ev == ProtectEvent{}
	if periodic || ev.OptOut || ev.ErrorCode == "131049" && st.StopOnDeferred {
		w, err := q.SpamWindow(ctx, db.SpamWindowParams{CampaignID: c.ID, N: int32(st.Window), Since: since}) //nolint:gosec // bounded setting
		if err != nil {
			return sg, err
		}
		sg.Window = Rate(w)
	}
	// The whole campaign is counted for the rare opt-out and every few
	// minutes, not for each message Meta puts off.
	if periodic || ev.OptOut {
		t, err := q.SpamTotals(ctx, db.SpamTotalsParams{CampaignID: c.ID, Since: since})
		if err != nil {
			return sg, err
		}
		sg.Total = Rate(t)
	}
	if !periodic && !ev.stateEvent() {
		return sg, nil
	}
	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err != nil {
		return sg, err
	}
	from := c.CreatedAt
	if since != nil {
		from = *since
	} else if c.StartedAt != nil {
		from = *c.StartedAt
	}
	ch, err := qualityChanges(ctx, q, c, pn.AccountID, from)
	if err != nil {
		return sg, err
	}
	number, quality, status := ch.of(chNumberQuality), ch.of(chTemplateQuality), ch.of(chTemplateStatus)
	t, err := q.CampaignTemplate(ctx, c.ID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return sg, err
	}
	sg.NumberQualityBase, sg.TemplateQualityBase = number.base(pn.QualityRating), quality.base(t.QualityScore)
	if periodic {
		// After an operator resumed the campaign, an unchanged state does not
		// stop it again; a change since then does.
		if since == nil || len(number) > 0 {
			sg.NumberQuality = pn.QualityRating
		}
		if since == nil || len(status) > 0 {
			sg.TemplateStatus = t.Status
		}
		if since == nil || len(quality) > 0 {
			sg.TemplateQuality = t.QualityScore
		}
	}
	return sg, nil
}

// Errors of a refused send that say what the webhooks say: the account is
// restricted (368, 131031), the template paused or disabled for low quality.
var (
	refusedAccount  = map[string]string{"368": "ERROR_368", "131031": "ERROR_131031"}
	refusedTemplate = map[string]string{"132015": "PAUSED", "132016": "DISABLED"}
)

// change is one change of a quality or status.
type change struct {
	At       time.Time
	From, To string
}

type changes []change

// What a stateChange is about.
const (
	chNumberQuality   = "number_quality"
	chTemplateQuality = "template_quality"
	chTemplateStatus  = "template_status"
)

type stateChange struct {
	Of string
	change
}

type stateChanges []stateChange

func (cs stateChanges) of(what string) changes {
	var out changes
	for _, c := range cs {
		if c.Of == what {
			out = append(out, c.change)
		}
	}
	return out
}

// base is the first known value of the period: what the first change came
// from, or the present value when nothing changed.
func (cs changes) base(now string) string {
	for _, c := range cs {
		if qualityRank(c.From) > 0 {
			return c.From
		}
	}
	return now
}

// at is the value at a moment: what the first change after it came from.
func (cs changes) at(when time.Time, now string) string {
	for _, c := range cs {
		if c.At.After(when) {
			return c.From
		}
	}
	return now
}

// qualityChanges reads how the campaign's number and template changed since.
func qualityChanges(ctx context.Context, q *db.Queries, c db.Campaign, account uuid.UUID, since time.Time) (stateChanges, error) {
	rows, err := q.QualityChanges(ctx, db.QualityChangesParams{AccountID: account, Since: since, PhoneNumberID: c.PhoneNumberID,
		TemplateName: c.TemplateName, TemplateLanguage: c.TemplateLanguage})
	if err != nil {
		return nil, err
	}
	out := stateChanges{}
	for _, r := range rows {
		var p struct {
			From, To    string
			StatusFrom  string `json:"status_from"`
			StatusTo    string `json:"status_to"`
			QualityFrom string `json:"quality_from"`
			QualityTo   string `json:"quality_to"`
		}
		if json.Unmarshal(r.Payload, &p) != nil {
			continue
		}
		add := func(of, from, to string) {
			if from != to {
				out = append(out, stateChange{Of: of, change: change{At: r.OccurredAt, From: from, To: to}})
			}
		}
		add(chNumberQuality, p.From, p.To)
		add(chTemplateQuality, p.QualityFrom, p.QualityTo)
		add(chTemplateStatus, p.StatusFrom, p.StatusTo)
	}
	return out, nil
}

// resumedAfterSpam is when an operator last resumed the campaign from a
// spam_protection pause (nil = never): the rates count attempts after it.
func resumedAfterSpam(ctx context.Context, q *db.Queries, id uuid.UUID) *time.Time {
	t, err := q.LastSpamResume(ctx, id)
	if err != nil || t.Unix() <= 0 {
		return nil
	}
	return &t
}

// MessageSignal is told, inside the send or webhook transaction, that a
// campaign message ended with an error (send-time failures, deferrals and
// failed statuses): the ones that are a signal are evaluated.
func (s *Service) MessageSignal(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error {
	if m.CampaignID == nil || m.ErrorCode == nil {
		return nil
	}
	code := *m.ErrorCode
	if code != "131048" && code != "131049" && refusedAccount[code] == "" && refusedTemplate[code] == "" {
		return nil
	}
	// Put-off messages can be many, and only warn unless the company said so.
	if st, err := CachedAnalyticsSettings(ctx, q); err != nil || code == "131049" && !st.StopOnDeferred {
		return err
	}
	// A webhook may report late about a message sent before an operator
	// resumed the campaign: that stop is behind it.
	if m.SentAt != nil {
		if since := resumedAfterSpam(ctx, q, *m.CampaignID); since != nil && m.SentAt.Before(*since) {
			return nil
		}
	}
	_, err := s.Protect(ctx, tx, q, *m.CampaignID, ProtectEvent{ErrorCode: code})
	return err
}

// AccountSignal is told, inside the webhook transaction, about an account
// webhook: restrictions stop every sending campaign of the account,
// number quality the number's campaigns, template status and quality the
// template's campaigns.
func (s *Service) AccountSignal(ctx context.Context, tx pgx.Tx, q *db.Queries, sig AccountSignalInfo) error {
	cs, err := q.ActiveCampaignsOfAccount(ctx, sig.AccountID)
	if err != nil {
		return err
	}
	for _, c := range cs {
		ev := ProtectEvent{AccountEvent: sig.AccountEvent}
		if sig.PhoneNumberID == nil || *sig.PhoneNumberID == c.PhoneNumberID {
			ev.NumberQuality = sig.NumberQuality
		}
		if sig.TemplateName != "" && sig.TemplateName == c.TemplateName && (sig.TemplateLanguage == "" || sig.TemplateLanguage == c.TemplateLanguage) {
			ev.TemplateStatus, ev.TemplateQuality = sig.TemplateStatus, sig.TemplateQuality
		}
		if ev == (ProtectEvent{}) {
			continue
		}
		if _, err := s.Protect(ctx, tx, q, c.ID, ev); err != nil {
			return err
		}
	}
	return nil
}

// AccountSignalInfo describes an account webhook for AccountSignal.
type AccountSignalInfo struct {
	AccountID                       uuid.UUID
	PhoneNumberID                   *uuid.UUID
	AccountEvent                    string
	NumberQuality                   string
	TemplateName, TemplateLanguage  string
	TemplateStatus, TemplateQuality string
}

// ProtectAccount evaluates the sending campaigns of an account (after the
// numbers' signals were synced from Meta).
func (s *Service) ProtectAccount(ctx context.Context, accountID uuid.UUID) error {
	cs, err := s.q.ActiveCampaignsOfAccount(ctx, accountID)
	if err != nil {
		return err
	}
	for _, c := range cs {
		if err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			_, err := s.Protect(ctx, tx, q, c.ID, ProtectEvent{})
			return err
		}); err != nil {
			return err
		}
	}
	return nil
}
