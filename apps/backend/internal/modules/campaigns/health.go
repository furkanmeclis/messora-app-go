package campaigns

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"maps"
	"math"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Sending health: the signals of campaign protection for one campaign, each
// on its own, next to the company's earlier campaigns; and the preview of
// protection settings on the campaigns already sent. Everything here only
// reads (docs/CAMPAIGN_ANALYTICS.md "Sending health").

// Signal levels.
const (
	LevelOK      = "ok"
	LevelWarning = "warning"
	LevelDanger  = "danger"
	LevelUnknown = "unknown"
)

// Earlier campaigns a comparison is made of: at least historyMinCampaigns
// with historyMinAttempts attempts each, at most historyMax of the newest.
const (
	historyMinCampaigns = 2
	historyMinAttempts  = 50
	historyMax          = 10
	// previewMaxAttempts bounds the attempts replayed of one campaign.
	previewMaxAttempts = 200_000
)

// SignalRate is a signal among a number of attempts (RatePct nil: none yet).
type SignalRate struct {
	Attempts int64    `json:"attempts"`
	Count    int64    `json:"count"`
	RatePct  *float64 `json:"rate_pct"`
}

func signalRate(r Rate, n int64) SignalRate {
	out := SignalRate{Attempts: r.Attempts, Count: n}
	if r.Attempts > 0 {
		p := r.pct(n)
		out.RatePct = &p
	}
	return out
}

// SignalTotals are the signals of one campaign, or of several added up.
type SignalTotals struct {
	Attempts     int64      `json:"attempts"`
	Deferred     SignalRate `json:"deferred"`
	MarketingOff SignalRate `json:"marketing_off"`
	SpamLimited  SignalRate `json:"spam_limited"`
	OptedOut     SignalRate `json:"opted_out"`
}

func totalsOf(r Rate) SignalTotals {
	return SignalTotals{Attempts: r.Attempts, Deferred: signalRate(r, r.Deferred), MarketingOff: signalRate(r, r.MarketingOff),
		SpamLimited: signalRate(r, r.SpamLimited), OptedOut: signalRate(r, r.OptedOut)}
}

// SignalHistory is the company's earlier campaigns together. The rates are
// computed from the added numbers, never as an average of rates. Enough is
// false when there are too few to compare with; Totals is nil then.
type SignalHistory struct {
	Enough    bool          `json:"enough"`
	Campaigns int           `json:"campaigns"`
	Needed    int           `json:"needed"`
	Totals    *SignalTotals `json:"totals"`
}

func historyOf(rows []db.CampaignsWithSignalsRow) SignalHistory {
	out := SignalHistory{Needed: historyMinCampaigns}
	var sum Rate
	for _, r := range rows {
		if r.Attempts < historyMinAttempts || out.Campaigns == historyMax {
			continue
		}
		out.Campaigns++
		sum.Attempts += r.Attempts
		sum.Deferred += r.Deferred
		sum.MarketingOff += r.MarketingOff
		sum.SpamLimited += r.SpamLimited
		sum.OptedOut += r.OptedOut
	}
	if out.Enough = out.Campaigns >= historyMinCampaigns; out.Enough {
		t := totalsOf(sum)
		out.Totals = &t
	}
	return out
}

// HealthSignal is one signal of a campaign.
type HealthSignal struct {
	// Key: spam_limit, account_restriction, template_status, number_quality,
	// template_quality, opt_out, deferred or marketing_off.
	Key   string `json:"key"`
	Level string `json:"level"`
	// Stops: the settings pause a campaign for this signal.
	Stops bool `json:"stops"`
	// Rate is over the whole campaign; Judged the numbers the level came
	// from (the latest attempts, or the whole campaign), with the threshold.
	Rate         *SignalRate `json:"rate"`
	Judged       *SignalRate `json:"judged"`
	ThresholdPct *float64    `json:"threshold_pct"`
	// Value and StartValue are a state now (or when the campaign ended) and
	// when it started.
	Value      *string `json:"value"`
	StartValue *string `json:"start_value"`
}

// HealthPoint is one hour or day of the timeline.
type HealthPoint struct {
	At           time.Time `json:"at"`
	Attempts     int64     `json:"attempts"`
	Deferred     int64     `json:"deferred"`
	MarketingOff int64     `json:"marketing_off"`
	SpamLimited  int64     `json:"spam_limited"`
	OptedOut     int64     `json:"opted_out"`
}

// HealthStop is one pause by campaign protection.
type HealthStop struct {
	Rule      string         `json:"rule"`
	Severity  string         `json:"severity"`
	Detail    map[string]any `json:"detail"`
	PausedAt  time.Time      `json:"paused_at"`
	ResumedAt *time.Time     `json:"resumed_at"`
}

// Health is the sending health of a campaign.
type Health struct {
	Enabled     bool           `json:"enabled"`
	Window      int            `json:"window"`
	MinAttempts int            `json:"min_attempts"`
	Since       *time.Time     `json:"since"`
	Totals      SignalTotals   `json:"totals"`
	Signals     []HealthSignal `json:"signals"`
	History     SignalHistory  `json:"history"`
	Unit        string         `json:"timeline_unit"`
	Timeline    []HealthPoint  `json:"timeline"`
	Stops       []HealthStop   `json:"stops"`
}

var (
	endedStatuses   = []string{"completed", "cancelled"}
	startedStatuses = []string{"completed", "cancelled", "running", "preparing", "paused", "paused_limit"}
)

// Health computes the sending health of campaign id.
func (s *Service) Health(ctx context.Context, id uuid.UUID) (Health, error) {
	var out Health
	err := s.readTx(ctx, func(q *db.Queries) error {
		c, err := q.GetCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Campaign not found.")
		}
		if err != nil {
			return err
		}
		out, err = health(ctx, q, c)
		return err
	})
	return out, err
}

func health(ctx context.Context, q *db.Queries, c db.Campaign) (Health, error) {
	st, err := LoadAnalyticsSettings(ctx, q)
	if err != nil {
		return Health{}, err
	}
	out := Health{Enabled: st.Enabled, Window: st.Window, MinAttempts: st.MinAttempts, Unit: "hour",
		Timeline: []HealthPoint{}, Stops: []HealthStop{}}
	started, end := c.CreatedAt, time.Now()
	if c.StartedAt != nil {
		started = *c.StartedAt
		out.Since = c.StartedAt
	}
	if c.FinishedAt != nil {
		end = *c.FinishedAt
	}
	all, err := q.SpamTotals(ctx, db.SpamTotalsParams{CampaignID: c.ID})
	if err != nil {
		return out, err
	}
	total := Rate(all)
	out.Totals = totalsOf(total)

	// A campaign that may still send is judged by what the rules look at; a
	// finished one as a whole.
	sg := Signals{Total: total}
	if c.FinishedAt == nil {
		since := resumedAfterSpam(ctx, q, c.ID)
		if since != nil {
			out.Since = since
			t, err := q.SpamTotals(ctx, db.SpamTotalsParams{CampaignID: c.ID, Since: since})
			if err != nil {
				return out, err
			}
			sg.Total = Rate(t)
		}
		w, err := q.SpamWindow(ctx, db.SpamWindowParams{CampaignID: c.ID, N: int32(st.Window), Since: since}) //nolint:gosec // bounded setting
		if err != nil {
			return out, err
		}
		sg.Window = Rate(w)
	}

	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err != nil {
		return out, err
	}
	tpl, err := q.CampaignTemplate(ctx, c.ID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return out, err
	}
	ch, err := qualityChanges(ctx, q, c, pn.AccountID, started)
	if err != nil {
		return out, err
	}
	restriction := ""
	if c.StartedAt != nil {
		if restriction, err = restrictionDuring(ctx, q, c, pn.AccountID, started, end); err != nil {
			return out, err
		}
	}
	number, quality, status := ch.of(chNumberQuality), ch.of(chTemplateQuality), ch.of(chTemplateStatus)
	out.Signals = []HealthSignal{
		{Key: "spam_limit", Stops: st.StopOn131048, Level: levelIf(total.SpamLimited > 0, LevelDanger), Rate: &out.Totals.SpamLimited},
		{Key: "account_restriction", Stops: st.StopOnAccountRestriction, Level: levelIf(restriction != "", LevelDanger), Value: text(restriction)},
		statusSignal(st, status.at(end, tpl.Status), status.at(started, tpl.Status)),
		qualitySignal(st, "number_quality", number.at(end, pn.QualityRating), number.base(pn.QualityRating)),
		qualitySignal(st, "template_quality", quality.at(end, tpl.QualityScore), quality.base(tpl.QualityScore)),
		rateSignal("opt_out", st.OptOutRatePct, true, LevelDanger, sg, total, func(r Rate) int64 { return r.OptedOut },
			rateTrip(st, sg, RuleOptOutRate, st.OptOutRatePct, func(r Rate) int64 { return r.OptedOut })),
		rateSignal("deferred", st.EcosystemRatePct, st.StopOnDeferred, LevelWarning, sg, total, func(r Rate) int64 { return r.Deferred },
			deferredTrip(st, sg)),
		{Key: "marketing_off", Level: LevelOK, Rate: &out.Totals.MarketingOff},
	}
	if !st.Enabled {
		for i := range out.Signals {
			out.Signals[i].Stops = false
		}
	}

	before := started
	rows, err := q.CampaignsWithSignals(ctx, db.CampaignsWithSignalsParams{Statuses: endedStatuses, Before: &before, Category: tpl.Category, N: historyMax + 2})
	if err != nil {
		return out, err
	}
	out.History = historyOf(rows)

	if end.Sub(started) > 7*24*time.Hour {
		out.Unit = "day"
	}
	points, err := q.CampaignSignalTimeline(ctx, db.CampaignSignalTimelineParams{CampaignID: c.ID, Unit: out.Unit})
	if err != nil {
		return out, err
	}
	for _, p := range points {
		out.Timeline = append(out.Timeline, HealthPoint(p))
	}
	pauses, err := q.ListCampaignPauses(ctx, c.ID)
	if err != nil {
		return out, err
	}
	for _, p := range pauses {
		if p.CampaignPause.Reason != PauseReasonSpam {
			continue
		}
		d := map[string]any{}
		_ = json.Unmarshal(p.CampaignPause.Detail, &d)
		rule, _ := d["rule"].(string)
		out.Stops = append(out.Stops, HealthStop{Rule: rule, Severity: RuleSeverity(rule), Detail: d,
			PausedAt: p.CampaignPause.PausedAt, ResumedAt: p.CampaignPause.ResumedAt})
	}
	return out, nil
}

func levelIf(on bool, level string) string {
	if on {
		return level
	}
	return LevelOK
}

func text(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func rateSignal(key string, limit float64, stops bool, level string, sg Signals, total Rate, of func(Rate) int64, trip *Trip) HealthSignal {
	r := signalRate(total, of(total))
	out := HealthSignal{Key: key, Stops: stops, Level: levelIf(trip != nil, level), Rate: &r, ThresholdPct: &limit}
	judged := sg.Total
	if sg.Window.Attempts > 0 && (trip == nil || trip.Detail["scope"] == "window") {
		judged = sg.Window
	}
	j := signalRate(judged, of(judged))
	out.Judged = &j
	return out
}

func statusSignal(st AnalyticsSettings, now, start string) HealthSignal {
	out := HealthSignal{Key: "template_status", Stops: st.StopOnTemplatePaused, Level: LevelOK, Value: text(now), StartValue: text(start)}
	switch strings.ToUpper(now) {
	case "PAUSED", "DISABLED":
		out.Level = LevelDanger
	case "FLAGGED":
		out.Level = LevelWarning
	case "":
		out.Level = LevelUnknown
	}
	return out
}

func qualitySignal(st AnalyticsSettings, key, now, start string) HealthSignal {
	out := HealthSignal{Key: key, Stops: st.QualityStop != QualityStopOff, Level: LevelOK, Value: text(now), StartValue: text(start)}
	switch rank := qualityRank(now); {
	case rank == 0:
		out.Level = LevelUnknown
	case rank == 1, qualityRank(start) > rank, qualityAtOrBelow(now, st.QualityStop):
		out.Level = LevelDanger
	case rank == 2:
		out.Level = LevelWarning
	}
	return out
}

// restrictionDuring is the account restriction in force at the end of the
// period that arrived during it ("" for none).
func restrictionDuring(ctx context.Context, q *db.Queries, c db.Campaign, account uuid.UUID, from, to time.Time) (string, error) {
	// Meta gives whole seconds.
	evs, err := q.CampaignAccountEvents(ctx, db.CampaignAccountEventsParams{AccountID: account, FromAt: from.Truncate(time.Second), ToAt: to, PhoneNumberID: &c.PhoneNumberID})
	if err != nil {
		return "", err
	}
	out := ""
	for _, e := range evs {
		if on, off := restrictionEvent(e.Kind, e.Payload); on != "" {
			out = on
		} else if off {
			out = ""
		}
	}
	return out, nil
}

// restrictionEvent reads a stored account event: the restriction it reports
// ("" for none), and whether it lifts a ban.
func restrictionEvent(kind string, payload []byte) (event string, lifted bool) {
	event = strings.ToUpper(strings.TrimPrefix(kind, accountUpdateKind))
	if !strings.HasPrefix(kind, accountUpdateKind) || !accountRestrictions[event] {
		return "", false
	}
	var v whatsapp.AccountUpdateValue
	if json.Unmarshal(payload, &v) == nil {
		v.Event = event
		if !v.LimitsMessages() {
			return "", event == "DISABLED_UPDATE"
		}
	}
	return event, false
}

// readTx runs fn in a transaction that cannot change anything.
func (s *Service) readTx(ctx context.Context, fn func(*db.Queries) error) error {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	return fn(db.New(tx))
}

// CampaignSignals are the signal totals of one campaign of a comparison.
type CampaignSignals struct {
	CampaignID uuid.UUID `json:"campaign_id"`
	SignalTotals
}

// SignalTotals reads the signals of several campaigns, in the order asked;
// a campaign that sent nothing (or does not exist) has zeros.
func (s *Service) SignalTotals(ctx context.Context, ids []uuid.UUID) ([]CampaignSignals, error) {
	if len(ids) == 0 || len(ids) > 20 {
		return nil, apperr.Validation("ids", "Name 1–20 campaigns.")
	}
	rows, err := s.q.CampaignSignalTotals(ctx, ids)
	if err != nil {
		return nil, err
	}
	by := map[uuid.UUID]Rate{}
	for _, r := range rows {
		by[r.CampaignID] = Rate{Attempts: r.Attempts, Deferred: r.Deferred, MarketingOff: r.MarketingOff, SpamLimited: r.SpamLimited, OptedOut: r.OptedOut}
	}
	out := make([]CampaignSignals, len(ids))
	for i, id := range ids {
		out[i] = CampaignSignals{CampaignID: id, SignalTotals: totalsOf(by[id])}
	}
	return out, nil
}

// ── Preview ──────────────────────────────────────────────────────────────

// PreviewCampaign is what settings would have done to a campaign already
// sent.
type PreviewCampaign struct {
	CampaignID uuid.UUID  `json:"campaign_id"`
	Name       string     `json:"name"`
	Status     string     `json:"status"`
	StartedAt  *time.Time `json:"started_at"`
	Attempts   int64      `json:"attempts"`
	// WouldStop: a rule would have stopped it, first after AfterAttempts
	// attempts at StopAt. Otherwise WouldWarn tells whether the 131049
	// warning would have shown.
	WouldStop     bool           `json:"would_stop"`
	WouldWarn     bool           `json:"would_warn"`
	Rule          *string        `json:"rule"`
	Severity      *string        `json:"severity"`
	Detail        map[string]any `json:"detail"`
	StopAt        *time.Time     `json:"stop_at"`
	AfterAttempts *int64         `json:"after_attempts"`
	// The highest rates of its latest attempts at any moment.
	PeakDeferredPct float64 `json:"peak_deferred_pct"`
	PeakOptOutPct   float64 `json:"peak_opt_out_pct"`
	// RealStops: how often campaign protection really stopped it.
	RealStops int64 `json:"real_stops"`
	// Partial: only the first attempts of a very large campaign were read.
	Partial bool `json:"partial"`
}

// ProtectionPreview is the effect of settings on the latest campaigns.
type ProtectionPreview struct {
	Campaigns []PreviewCampaign `json:"campaigns"`
	History   SignalHistory     `json:"history"`
	// Suggested thresholds from those campaigns (nil: too few). Only
	// suggested: nothing changes until somebody saves them.
	SuggestedDeferredPct *float64 `json:"suggested_deferred_pct"`
	SuggestedOptOutPct   *float64 `json:"suggested_opt_out_pct"`
}

// PreviewProtection replays the company's latest campaigns with st. It runs
// in a read-only transaction.
func (s *Service) PreviewProtection(ctx context.Context, st AnalyticsSettings) (ProtectionPreview, error) {
	out := ProtectionPreview{Campaigns: []PreviewCampaign{}}
	if err := st.Validate(); err != nil {
		return out, err
	}
	err := s.readTx(ctx, func(q *db.Queries) error {
		rows, err := q.CampaignsWithSignals(ctx, db.CampaignsWithSignalsParams{Statuses: startedStatuses, Category: "MARKETING", N: historyMax + 2})
		if err != nil {
			return err
		}
		ids := make([]uuid.UUID, len(rows))
		for i, r := range rows {
			ids[i] = r.ID
		}
		stops, err := q.ProtectionStops(ctx, ids)
		if err != nil {
			return err
		}
		real := map[uuid.UUID]int64{}
		for _, r := range stops {
			real[r.CampaignID] = r.N
		}
		var ended []db.CampaignsWithSignalsRow
		var calm, unstopped []PreviewCampaign
		for _, r := range rows {
			if slices.Contains(endedStatuses, r.Status) {
				ended = append(ended, r)
			}
			if r.Attempts == 0 || len(out.Campaigns) == historyMax {
				continue
			}
			p, err := previewCampaign(ctx, q, st, r)
			if err != nil {
				return err
			}
			p.RealStops = real[r.ID]
			out.Campaigns = append(out.Campaigns, p)
			// What is normal is measured on ended campaigns that Meta did not
			// limit; for opt-outs, a danger sign, also only on campaigns
			// protection never stopped: a bad one must not raise its threshold.
			if r.Attempts >= historyMinAttempts && r.SpamLimited == 0 && slices.Contains(endedStatuses, r.Status) {
				calm = append(calm, p)
				if p.RealStops == 0 {
					unstopped = append(unstopped, p)
				}
			}
		}
		out.History = historyOf(ended)
		def := DefaultAnalyticsSettings()
		out.SuggestedDeferredPct = suggest(calm, def.EcosystemRatePct, 50, func(p PreviewCampaign) float64 { return p.PeakDeferredPct })
		out.SuggestedOptOutPct = suggest(unstopped, def.OptOutRatePct, 5, func(p PreviewCampaign) float64 { return p.PeakOptOutPct })
		return nil
	})
	return out, err
}

// suggest is a threshold a quarter above the highest peak, in halves,
// between the default and a ceiling; nil with too few campaigns.
func suggest(ps []PreviewCampaign, least, most float64, of func(PreviewCampaign) float64) *float64 {
	if len(ps) < historyMinCampaigns {
		return nil
	}
	peak := 0.0
	for _, p := range ps {
		peak = max(peak, of(p))
	}
	v := min(max(math.Ceil(peak*1.25*2)/2, least), most)
	return &v
}

func previewCampaign(ctx context.Context, q *db.Queries, st AnalyticsSettings, r db.CampaignsWithSignalsRow) (PreviewCampaign, error) {
	out := PreviewCampaign{CampaignID: r.ID, Name: r.Name, Status: r.Status, StartedAt: r.StartedAt, Attempts: r.Attempts}
	rows, err := q.CampaignAttempts(ctx, db.CampaignAttemptsParams{CampaignID: r.ID, N: previewMaxAttempts})
	if err != nil {
		return out, err
	}
	out.Partial = int64(len(rows)) < r.Attempts
	from, to := *r.StartedAt, time.Now()
	if r.FinishedAt != nil {
		to = *r.FinishedAt
	}
	c := db.Campaign{ID: r.ID, PhoneNumberID: r.PhoneNumberID, TemplateName: r.TemplateName, TemplateLanguage: r.TemplateLanguage}
	ch, err := qualityChanges(ctx, q, c, r.AccountID, from)
	if err != nil {
		return out, err
	}
	evs, err := q.CampaignAccountEvents(ctx, db.CampaignAccountEventsParams{AccountID: r.AccountID, FromAt: from.Truncate(time.Second), ToAt: to, PhoneNumberID: &r.PhoneNumberID})
	if err != nil {
		return out, err
	}
	var states []timedSignal
	for _, x := range ch {
		if x.At.After(to) {
			continue
		}
		t := timedSignal{At: x.At}
		switch x.Of {
		case chNumberQuality:
			t.NumberQuality, t.NumberQualityBase = x.To, ch.of(x.Of).base(x.To)
		case chTemplateQuality:
			t.TemplateQuality, t.TemplateQualityBase = x.To, ch.of(x.Of).base(x.To)
		case chTemplateStatus:
			t.TemplateStatus = x.To
		}
		states = append(states, t)
	}
	for _, e := range evs {
		if on, _ := restrictionEvent(e.Kind, e.Payload); on != "" {
			states = append(states, timedSignal{At: e.OccurredAt, Signals: Signals{AccountRestriction: on}})
		}
	}
	res := replay(st, rows, states)
	out.PeakDeferredPct, out.PeakOptOutPct, out.WouldWarn = res.PeakDeferred, res.PeakOptOut, res.Warned
	if res.Trip != nil {
		sev := RuleSeverity(res.Trip.Rule)
		out.WouldStop, out.Rule, out.Severity, out.Detail = true, &res.Trip.Rule, &sev, maps.Clone(res.Trip.Detail)
		out.StopAt, out.AfterAttempts = &res.At, &res.After
	}
	return out, nil
}

// timedSignal is a state signal (quality, template, account) at a moment.
type timedSignal struct {
	At time.Time
	Signals
}

type replayed struct {
	// Trip is the first rule that tripped, At when, After how many attempts.
	Trip                     *Trip
	At                       time.Time
	After                    int64
	Warned                   bool
	PeakDeferred, PeakOptOut float64
}

// replay runs the rules over a campaign's attempts and signals in the order
// they happened, as Protect saw (or would have seen) them.
func replay(st AnalyticsSettings, attempts []db.CampaignAttemptsRow, states []timedSignal) replayed {
	const (
		kindAttempt = iota
		kindState
		kindDeferred
		kindOptOut
		kindSpam
	)
	type event struct {
		ms   int64
		kind int
		i    int
	}
	evs := make([]event, 0, len(attempts)+len(states))
	for i, a := range attempts {
		evs = append(evs, event{a.Attempted, kindAttempt, i})
		for kind, ms := range map[int]int64{kindDeferred: a.Deferred, kindOptOut: a.OptedOut, kindSpam: a.SpamLimited} {
			if ms > 0 {
				evs = append(evs, event{max(ms, a.Attempted), kind, i})
			}
		}
	}
	for i, x := range states {
		evs = append(evs, event{x.At.UnixMilli(), kindState, i})
	}
	slices.SortFunc(evs, func(a, b event) int {
		return cmp.Or(cmp.Compare(a.ms, b.ms), cmp.Compare(a.kind, b.kind), cmp.Compare(a.i, b.i))
	})
	var out replayed
	var sg Signals
	deferred, optedOut := make([]bool, len(attempts)), make([]bool, len(attempts))
	low := 0 // first attempt inside the window
	for _, e := range evs {
		now := Signals{}
		switch e.kind {
		case kindAttempt:
			sg.Total.Attempts++
			sg.Window.Attempts++
			if sg.Window.Attempts > int64(st.Window) {
				sg.Window.Attempts--
				if deferred[low] {
					sg.Window.Deferred--
				}
				if optedOut[low] {
					sg.Window.OptedOut--
				}
				low++
			}
		case kindDeferred:
			deferred[e.i] = true
			sg.Total.Deferred++
			if e.i >= low {
				sg.Window.Deferred++
			}
		case kindOptOut:
			optedOut[e.i] = true
			sg.Total.OptedOut++
			if e.i >= low {
				sg.Window.OptedOut++
			}
		case kindSpam:
			now.Saw131048 = true
		case kindState:
			now = states[e.i].Signals
		}
		now.Window, now.Total = sg.Window, sg.Total
		for _, r := range []Rate{now.Window, now.Total} {
			if r.Attempts >= int64(st.MinAttempts) {
				out.PeakDeferred = max(out.PeakDeferred, r.pct(r.Deferred))
				out.PeakOptOut = max(out.PeakOptOut, r.pct(r.OptedOut))
			}
		}
		if out.Trip == nil {
			if t := Evaluate(st, now); t != nil {
				out.Trip, out.At, out.After = t, time.UnixMilli(e.ms).UTC(), now.Total.Attempts
			}
		}
	}
	out.Warned = out.PeakDeferred > st.EcosystemRatePct
	return out
}
