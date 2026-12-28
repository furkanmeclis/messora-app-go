package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// When a campaign writes again to the people Meta put off (131049).
const (
	// ResendAuto: a day after Meta put the person off.
	ResendAuto = "auto"
	// ResendAt: at a chosen moment, and never within that day.
	ResendAt = "at"
	// ResendOff: not at all.
	ResendOff = "off"
)

const (
	// maxResends bounds the new messages a recipient gets after Meta
	// withheld one: three attempts in all.
	maxResends = 2
	// resendHorizon is how far ahead a try and the last date may be.
	resendHorizon = 30 * 24 * time.Hour
	// planSlack forgives the moment between choosing a time and saving it.
	// Nobody is written to early for it: each person's day is kept apart.
	planSlack = time.Minute
	// settleWait is how long a campaign that wrote to everybody waits for
	// Meta's word on its last messages before it is completed: a finished
	// campaign tries nobody again.
	settleWait = 2 * time.Minute
)

// EndReasonLastDate is the end_reason of a campaign whose last date came
// before everybody got their first message.
const EndReasonLastDate = "last_date_passed"

// ResendPlan is a campaign's plan for the people Meta put off.
type ResendPlan struct {
	Mode string `json:"mode"`
	// At is the chosen moment (ResendAt).
	At *time.Time `json:"at,omitempty"`
	// Attempts is how many more messages a person may get: 1 or 2
	// (0: the default, 2).
	Attempts int32 `json:"attempts,omitempty"`
	// Until is the last date: from then on nobody gets a message of the
	// campaign, whoever still waits for the first one included.
	Until *time.Time `json:"until,omitempty"`
}

func planOf(c db.Campaign) ResendPlan {
	return ResendPlan{Mode: c.ResendMode, At: c.ResendAt, Attempts: c.ResendAttempts, Until: c.ResendUntil}
}

func (p ResendPlan) equal(o ResendPlan) bool {
	same := func(a, b *time.Time) bool { return (a == nil) == (b == nil) && (a == nil || a.Equal(*b)) }
	return p.Mode == o.Mode && p.Attempts == o.Attempts && same(p.At, o.At) && same(p.Until, o.Until)
}

// normal checks what does not depend on the time and fills the defaults.
func (p ResendPlan) normal() (ResendPlan, error) {
	if p.Attempts == 0 {
		p.Attempts = maxResends
	}
	// PostgreSQL keeps microseconds.
	for _, t := range []**time.Time{&p.At, &p.Until} {
		if *t != nil {
			v := (*t).UTC().Truncate(time.Microsecond)
			*t = &v
		}
	}
	switch p.Mode {
	case ResendAuto, ResendAt, ResendOff:
	default:
		return p, apperr.Validation("resend_plan.mode", "Trying again is automatic (auto), at a chosen time (at) or off.")
	}
	if p.Attempts < 1 || p.Attempts > maxResends {
		return p, apperr.Validation("resend_plan.attempts", "Choose one or two more tries.")
	}
	if (p.Mode == ResendAt) != (p.At != nil) {
		return p, apperr.Validation("resend_plan.at", "Choose the date and time of the next try; only a chosen time (at) has one.")
	}
	if p.Mode == ResendOff && p.Until != nil {
		return p, apperr.Validation("resend_plan.until", "There is no last date when nobody is tried again.")
	}
	return p, nil
}

// check compares the plan with the earliest moment a next try is possible.
func (p ResendPlan) check(earliest time.Time) error {
	limit := earliest.Add(resendHorizon)
	first := earliest
	if p.At != nil {
		if p.At.Before(earliest.Add(-planSlack)) {
			return apperr.Validation("resend_plan.at", "The next try is at least 24 hours after Meta put the message off; choose a later time.")
		}
		if p.At.After(limit) {
			return apperr.Validation("resend_plan.at", "The next try is at most 30 days away.")
		}
		first = *p.At
	}
	if p.Until != nil {
		if !p.Until.After(first) {
			return apperr.Validation("resend_plan.until", "The last date is after the next try.")
		}
		if p.Until.After(limit.Add(24 * time.Hour)) {
			return apperr.Validation("resend_plan.until", "The last date is at most 31 days away.")
		}
	}
	return nil
}

// allows reports whether a person put off now still gets another message.
func (p ResendPlan) allows(now time.Time) bool {
	return p.Mode != ResendOff && (p.Until == nil || p.Until.After(now.Add(whatsapp.EcosystemRetryAfter)))
}

// checkStart checks the plan against the campaign's start.
func (p ResendPlan) checkStart(start time.Time) error {
	return p.check(start.Add(whatsapp.EcosystemRetryAfter))
}

// lastDatePassed reports whether nobody may get a message of c any more.
func lastDatePassed(c db.Campaign, now time.Time) bool {
	return c.ResendUntil != nil && !c.ResendUntil.After(now)
}

// tryAt is when a person of c who may be written to again at t is.
func tryAt(c db.Campaign, t *time.Time) *time.Time {
	if t == nil || c.ResendAt == nil || !c.ResendAt.After(*t) {
		return t
	}
	return c.ResendAt
}

func storePlan(ctx context.Context, q *db.Queries, id uuid.UUID, p ResendPlan) (db.Campaign, error) {
	return q.SetCampaignResendPlan(ctx, db.SetCampaignResendPlanParams{ID: id, Mode: p.Mode, At: p.At, Attempts: p.Attempts, Until: p.Until})
}

// setPlan stores the plan of a campaign that has not started, when in has
// one. Start checks it against the start, which may move with this save.
func setPlan(ctx context.Context, q *db.Queries, c db.Campaign, in Input) (db.Campaign, error) {
	if in.ResendPlan == nil {
		return c, nil
	}
	p, err := in.ResendPlan.normal()
	if err != nil {
		return c, err
	}
	if err := p.checkStart(time.Now()); err != nil {
		return c, err
	}
	return storePlan(ctx, q, c.ID, p)
}

// startOf is when a campaign that has not started does, as far as known.
func startOf(c db.Campaign) time.Time {
	now := time.Now()
	if c.Status == "scheduled" && c.ScheduledAt != nil && c.ScheduledAt.After(now) {
		return *c.ScheduledAt
	}
	return now
}

// SetResendPlan changes a campaign's plan until it has ended, also after its
// sending is over and only the people Meta put off are left. Whoever has no
// try left under the new plan is given up; with nobody else to write to the
// campaign ends at once.
func (s *Service) SetResendPlan(ctx context.Context, id uuid.UUID, plan ResendPlan, actor *uuid.UUID) (db.Campaign, error) {
	plan, err := plan.normal()
	if err != nil {
		return db.Campaign{}, err
	}
	var c db.Campaign
	change := func(tx pgx.Tx, q *db.Queries) error {
		cur, err := q.LockCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Campaign not found.")
		}
		if err != nil {
			return err
		}
		sending := false
		switch cur.Status {
		case "completed", "cancelled", "failed":
			return apperr.Conflict("CAMPAIGN_FINISHED", "A finished campaign cannot be changed.")
		case "draft", "scheduled", "preparing":
		default:
			sending = true
		}
		c = cur
		if sending {
			if _, err := q.AdoptDeferredMessages(ctx, &id); err != nil {
				return err
			}
		}
		if plan.equal(planOf(cur)) {
			return nil
		}
		earliest, err := s.earliestTry(ctx, q, cur)
		if err != nil {
			return err
		}
		if err := plan.check(earliest); err != nil {
			return err
		}
		if c, err = storePlan(ctx, q, id, plan); err != nil {
			return err
		}
		detail := map[string]any{"mode": plan.Mode, "attempts": plan.Attempts, "at": plan.At, "until": plan.Until}
		if sending {
			n, err := q.GiveUpResends(ctx, db.GiveUpResendsParams{CampaignID: id, AllWaiting: plan.Mode == ResendOff, MaxResends: plan.Attempts})
			if err != nil {
				return err
			}
			detail["given_up"] = n
		}
		dj, _ := json.Marshal(detail)
		if err := q.InsertCampaignEvent(ctx, db.InsertCampaignEventParams{CampaignID: id, Kind: "resend_plan", Detail: dj, ActorID: actor}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "campaign.resend_plan", EntityType: "campaign", EntityID: &id, Changes: detail}); err != nil {
			return err
		}
		if sending && plan.Mode == ResendOff {
			if over, err := s.sendingOver(ctx, q, id); err != nil {
				return err
			} else if over {
				c, err = s.transition(ctx, q, tx, id, "completed", append([]string{"running"}, PausedStatuses...), "completed", nil, actor, nil)
				return err
			}
		}
		return s.publish(ctx, tx, q, c)
	}
	err = database.RetryDeadlock(ctx, s.log, "campaign resend plan", func() error { return s.tx(ctx, change) })
	return c, err
}

// earliestTry is the earliest moment the plan of c may choose: a day after
// the last person was put off once the sending is over; before that a day
// from now (or from the start), since somebody may still be put off.
func (s *Service) earliestTry(ctx context.Context, q *db.Queries, c db.Campaign) (time.Time, error) {
	day := startOf(c).Add(whatsapp.EcosystemRetryAfter)
	if c.Status != "running" && !IsPaused(c.Status) {
		return day, nil
	}
	counts, err := stats(ctx, q, c.ID)
	if err != nil {
		return day, err
	}
	p, err := progress(ctx, q, c, counts)
	if err != nil || !p.ResendsOnly || p.RetryReadyAt == nil {
		return day, err
	}
	if now := time.Now(); p.RetryReadyAt.Before(now) {
		return now, nil
	}
	return *p.RetryReadyAt, nil
}

// sendingOver reports whether nobody is left to write to and no message is
// on its way.
func (s *Service) sendingOver(ctx context.Context, q *db.Queries, id uuid.UUID) (bool, error) {
	collected, err := q.CampaignCollected(ctx, id)
	if err != nil || !collected {
		return false, err
	}
	left, err := q.CountUnsentRecipients(ctx, id)
	if err != nil || left > 0 {
		return false, err
	}
	n, err := q.CountInFlight(ctx, &id)
	return n == 0, err
}

// ScheduleResend is called when Meta withheld a campaign message for
// ecosystem health (131049): in its answer to the request, or in a status
// webhook after it accepted the message. While the campaign is running or
// paused and its plan allows it, the recipient waits a day and then gets a
// new message (linked by messages.retry_of), sent by the dispatcher under
// the same rules as the first one. Otherwise the message stays failed: the
// "previous campaign's unreached customers" audience can target it.
//
// It decides with the campaign's row locked, so neither the plan nor the
// campaign's end can change underneath; the recipient's row is held already.
func (s *Service) ScheduleResend(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error {
	if m.CampaignID == nil {
		return nil
	}
	return messaging.TellCampaign(ctx, tx, q, *m.CampaignID, func(ctx context.Context, _ pgx.Tx, q *db.Queries) error {
		c, err := q.LockCampaign(ctx, *m.CampaignID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if (c.Status != "running" && !IsPaused(c.Status)) || !planOf(c).allows(time.Now()) {
			return nil
		}
		_, err = q.ScheduleRecipientResend(ctx, db.ScheduleRecipientResendParams{MessageID: &m.ID,
			AfterSeconds: whatsapp.EcosystemRetryAfter.Seconds(), MaxResends: c.ResendAttempts})
		return err
	})
}

// endAtLastDate ends a campaign whose last date passed. Who waited for
// another try keeps the withheld message; who waited for the first one is a
// cancelled recipient (the not-sent list).
func (s *Service) endAtLastDate(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign) error {
	if _, err := q.AdoptDeferredMessages(ctx, &c.ID); err != nil {
		return err
	}
	given, err := q.GiveUpResends(ctx, db.GiveUpResendsParams{CampaignID: c.ID, AllWaiting: true})
	if err != nil {
		return err
	}
	if _, err := q.CancelPendingRecipients(ctx, c.ID); err != nil {
		return err
	}
	if _, err := q.CancelUnsentMessages(ctx, &c.ID); err != nil {
		return err
	}
	// With the queued messages the send path cancelled since the date.
	left, err := q.CountNotSentRecipients(ctx, c.ID)
	if err != nil {
		return err
	}
	detail := map[string]any{"reason": EndReasonLastDate, "until": c.ResendUntil, "given_up": given, "not_sent": left}
	if left > 0 {
		if err := q.SetCampaignEndReason(ctx, db.SetCampaignEndReasonParams{ID: c.ID, EndReason: ptr(EndReasonLastDate)}); err != nil {
			return err
		}
	}
	_, err = s.transition(ctx, q, tx, c.ID, "completed", []string{"running"}, "completed", detail, nil, nil)
	return err
}

// resendStatuses asks İYS again about the people whose next try is due: the
// first message's answer is a day old or more. It runs before the
// dispatcher's transaction; missing: İYS could not be asked.
func (s *Service) resendStatuses(ctx context.Context, id uuid.UUID) (map[string]consent.IYSStatus, bool, error) {
	due, err := s.q.DueRetryContacts(ctx, db.DueRetryContactsParams{CampaignID: id, Lim: maxTick})
	if err != nil || len(due) == 0 {
		return nil, false, err
	}
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	var a Audience
	_ = json.Unmarshal(c.Audience, &a)
	rules, err := rulesOf(ctx, s.q, c.PhoneNumberID, c.TemplateName, c.TemplateLanguage, a)
	if err != nil {
		return nil, false, err
	}
	page := make([]db.Contact, len(due))
	for i, d := range due {
		page[i] = d.Contact
	}
	return rules.iysStatuses(ctx, s.q, page)
}

func planToAPI(c db.Campaign) *api.CampaignResendPlan {
	return &api.CampaignResendPlan{Mode: api.CampaignResendPlanMode(c.ResendMode), At: c.ResendAt, Attempts: ptr(int(c.ResendAttempts)), Until: c.ResendUntil}
}
