package automation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Trying a flow: the steps run through the engine's own code (exec) in a
// transaction that is always rolled back, so the answer is what a real run
// would do while nothing is sent, stored or announced (messages, notices and
// webhooks leave through the outbox, which rolls back too). HTTP, e-mail and
// AI steps are never called; the one step a person asks for (Perform) is
// carried out outside that transaction, and the flow is then gone through
// again with what it answered.

// Outcomes and endings of a try besides the engine's own.
const (
	outcomeNotRun = "not_run"

	EndedCompleted  = "completed"
	EndedFailed     = "failed"
	EndedNotStarted = "not_started"

	NoticeMuted      = "muted"
	NoticeCooldown   = "cooldown"
	NoticeReadOnly   = "read_only"
	NoticeQuietHours = "quiet_hours"
)

// TryInput is a flow and what it is tried with.
type TryInput struct {
	AutomationID *uuid.UUID
	TriggerType  string
	Def          compiled
	ContactID    *uuid.UUID
	Sample       TrySample // without ContactID
	// Number is the company's number the event came to (nil: the
	// trigger's, else the default one).
	Number   *uuid.UUID
	Message  string
	Reaction string
	Reason   string
	Data     map[string]string
	// Results are the values steps carried out in earlier tries answered.
	Results map[string]map[string]string
	// Perform is the one step to really carry out ("" for none), for By.
	Perform string
	By      uuid.UUID
}

// TrySample is a made-up contact.
type TrySample struct {
	Name, Phone, Email string
	Vars               [5]string
	Tags               []string
	MarketingConsent   string // "" = opted_in
}

// TryStep is what one step would do.
type TryStep struct {
	StepID, Action, Outcome string
	Detail                  map[string]any
	Text                    string
	Uncertain               bool
	Performed, CanPerform   bool
	Vars                    map[string]string
}

// TryResult is the way through the flow.
type TryResult struct {
	Matched bool
	Notices []string
	Steps   []TryStep
	Visited []string
	Ended   string
}

// performed is a step that was really carried out, or (before it is) what
// it needs: the state of the flow when it is its turn.
type performed struct {
	id   string
	ok   bool // the step was reached and can be carried out
	step *Step
	rc   runCtx
	send messaging.SendInput
	res  *stepResult // nil: not carried out yet
	text string
}

// errTried rolls a try back.
var errTried = errors.New("automation: tried")

// Try goes through the flow.
func (s *Service) Try(ctx context.Context, in TryInput) (TryResult, error) {
	if in.Perform == "" {
		return s.try(ctx, in, nil)
	}
	if s.paused(ctx) {
		return TryResult{}, apperr.Forbidden("SUBSCRIPTION_READ_ONLY", "The workspace is read-only until its subscription is paid.")
	}
	p := &performed{id: in.Perform}
	if _, err := s.try(ctx, in, p); err != nil {
		return TryResult{}, err
	}
	if !p.ok {
		return TryResult{}, apperr.Validation("perform_step_id", "This step cannot be carried out here: the flow does not reach it, or it cannot run with this contact and data.")
	}
	res := s.perform(ctx, in, p)
	p.res = &res
	return s.try(ctx, in, p)
}

// perform really carries out one step, outside any transaction.
func (s *Service) perform(ctx context.Context, in TryInput, p *performed) stepResult {
	if external(Instr{Op: "action", Step: p.step}) {
		res := s.external(ctx, p.step, p.rc)
		res.apply = nil // an AI step's effects are shown, not made
		return res
	}
	p.send.CreatedBy = &in.By
	m, err := s.msg.Queue(ctx, p.send)
	if ae, ok := apperr.As(err); ok {
		return stepResult{outcome: "skipped", detail: map[string]any{"reason": ae.Code, "message": ae.Message}}
	}
	if err != nil {
		return stepResult{err: err}
	}
	p.text = messaging.TemplateText(m)
	if m.Type != "template" {
		p.text = m.Body
	}
	return stepResult{outcome: "ok", detail: map[string]any{"message_id": m.ID}}
}

func (s *Service) try(ctx context.Context, in TryInput, p *performed) (TryResult, error) {
	out := TryResult{Notices: []string{}, Steps: []TryStep{}, Visited: []string{}, Ended: EndedNotStarted}
	var t Trigger
	_ = json.Unmarshal(in.Def.trigger, &t)
	var prog []Instr
	if err := json.Unmarshal(in.Def.program, &prog); err != nil {
		return out, err
	}
	var steps []Step
	_ = json.Unmarshal(in.Def.steps, &steps)
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		rc, real, err := s.tryContext(ctx, tx, q, in, t)
		if err != nil {
			return err
		}
		if out.Matched = MatchTrigger(t, rc.ev); !out.Matched {
			return errTried
		}
		if out.Notices, err = s.tryNotices(ctx, q, in, t, rc); err != nil {
			return err
		}
		if err := s.tryRun(ctx, q, in, t, &rc); err != nil {
			return err
		}
		if err := s.tryWalk(ctx, tx, q, in, prog, steps, rc, real, p, &out); err != nil {
			return err
		}
		return errTried
	})
	if errors.Is(err, errTried) {
		err = nil
	}
	return out, err
}

// tryContext sets up the contact and the event of a try; real is the
// conversation that exists outside it (nil: none).
func (s *Service) tryContext(ctx context.Context, tx pgx.Tx, q *db.Queries, in TryInput, t Trigger) (rc runCtx, real *uuid.UUID, err error) {
	rc = runCtx{id: uuid.Must(uuid.NewV7()), vars: map[string]string{}, trial: true, sample: in.ContactID == nil}
	if in.ContactID != nil {
		rc.contact, err = q.GetContact(ctx, *in.ContactID)
		if errors.Is(err, pgx.ErrNoRows) {
			err = apperr.Validation("contact_id", "Unknown contact.")
		}
	} else {
		rc.contact, err = s.sampleContact(ctx, q, in.Sample)
	}
	if err != nil {
		return rc, nil, err
	}
	ev := trigger.Event{Type: in.TriggerType, Key: "try", ContactID: rc.contact.ID, CampaignID: t.CampaignID, Body: in.Message}
	number := in.Number
	if number == nil {
		number = t.PhoneNumberID
	}
	if number != nil {
		if _, err := q.GetPhoneNumber(ctx, *number); errors.Is(err, pgx.ErrNoRows) {
			return rc, nil, apperr.Validation("phone_number_id", "Unknown phone number.")
		} else if err != nil {
			return rc, nil, err
		}
	} else if pn, err := q.GetDefaultPhoneNumber(ctx); err == nil {
		number = &pn.ID
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return rc, nil, err
	}
	ev.PhoneNumberID = number
	switch in.TriggerType {
	case trigger.MessageReceived:
		if ev.MessageType = "text"; ev.Body == "" && t.Match != "" && t.Match != "any" && len(t.Keywords) > 0 {
			ev.Body = t.Keywords[0]
		}
	case trigger.NewContact, trigger.CampaignReply:
		ev.MessageType = "text"
	case trigger.TemplateButton:
		ev.MessageType = "button"
	case trigger.SubscriptionRequest:
		ev.MessageType, ev.Subscription = "text", orDefault(t.Subscription, consent.KindStop)
	case trigger.TagAdded:
		ev.Tag = t.Tag
		if err := addTag(ctx, q, rc.contact.ID, t.Tag); err != nil {
			return rc, nil, err
		}
	case trigger.MessageStatus:
		ev.Status = t.Status
	case trigger.Reaction:
		ev.Reaction, ev.Source = orDefault(in.Reaction, orDefault(t.Reaction, trigger.Positive)), "emoji"
	case trigger.AIEscalation:
		if ev.Reason = in.Reason; ev.Reason == "" {
			ev.Reason = append(slices.Clone(t.Reasons), EscalationReasons...)[0]
		}
	case trigger.ExtensionEvent:
		ev.Extension, ev.Event, ev.ConnectionID, ev.Data = t.Extension, t.Event, t.ConnectionID, map[string]string{}
		for k, v := range t.Params {
			if v = strings.TrimSpace(v); v != "" && v != "any" {
				ev.Data[k] = v
			}
		}
		for k, v := range in.Data {
			ev.Data[k] = v
		}
	}
	rc.ev = ev
	if number == nil {
		return rc, nil, nil
	}
	conv, err := q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: rc.contact.ID, PhoneNumberID: *number})
	switch {
	case err == nil:
		real = &conv.ID
		rc.ev.ConversationID = real
	case !errors.Is(err, pgx.ErrNoRows):
		return rc, nil, err
	default:
		err = nil // no conversation yet
	}
	if at, wrote := customerWrote(in.TriggerType, t, real != nil, s.now()); wrote {
		err = s.tryInbound(ctx, tx, q, &rc, at)
	}
	return rc, real, err
}

// customerWrote is when the customer wrote the message the event stands for
// (a flow for a closing window starts inside that window); wrote is false for
// events without one.
func customerWrote(typ string, t Trigger, known bool, now time.Time) (at time.Time, wrote bool) {
	switch typ {
	case trigger.MessageReceived, trigger.NewContact, trigger.SubscriptionRequest, trigger.CampaignReply, trigger.AIEscalation, trigger.TemplateButton:
		return now, true
	case trigger.WindowClosing:
		return now.Add(time.Duration(t.WindowMinutes())*time.Minute - messaging.ServiceWindow), true
	case trigger.NoReply:
		if t.NoReplyFrom == "agent" {
			return now.Add(-time.Duration(t.Minutes) * time.Minute), true
		}
	}
	// These happen in a conversation: one is needed when there is none.
	inConversation := typ == trigger.NoReply || typ == trigger.ConversationClosed || typ == trigger.Reaction
	return now, inConversation && !known
}

// tryInbound stores the customer's message of the event, as the webhook
// would: it opens the service window, and a consent word counts.
func (s *Service) tryInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, rc *runCtx, at time.Time) error {
	m, err := q.InsertInboundMessage(ctx, db.InsertInboundMessageParams{PhoneNumberID: *rc.ev.PhoneNumberID, ContactID: rc.contact.ID,
		Wamid: ptr("try." + rc.id.String()), Type: "text", Body: rc.ev.Body, Payload: []byte("{}"), OccurredAt: at})
	if err != nil {
		return err
	}
	conv, err := q.TouchConversation(ctx, db.TouchConversationParams{ContactID: rc.contact.ID, PhoneNumberID: *rc.ev.PhoneNumberID,
		MessageID: &m.ID, At: at, OpensWindow: true, Awaits: true, Inbound: true})
	if err != nil {
		return err
	}
	rc.ev.ConversationID = &conv.ID
	if rc.ev.MessageType != "" {
		rc.ev.MessageID = &m.ID
	}
	status, ok := map[string]consent.Status{consent.KindStop: consent.OptedOut, consent.KindRequest: consent.OptOutRequested,
		consent.KindResume: consent.Resubscribed}[rc.ev.Subscription]
	if !ok {
		return nil
	}
	_, err = consent.Apply(ctx, tx, q, consent.Change{ContactID: rc.contact.ID, Categories: []string{consent.CatMarketing}, Status: status,
		Source: consent.SourceKeyword, Reason: "Try"})
	return err
}

// sampleContact stores the made-up contact inside the try.
func (s *Service) sampleContact(ctx context.Context, q *db.Queries, x TrySample) (db.Contact, error) {
	country, err := q.GetTenantCountry(ctx)
	if err != nil {
		return db.Contact{}, err
	}
	var phone string
	if strings.TrimSpace(x.Phone) != "" {
		var ok bool
		if phone, ok = contacts.LocalPhone(x.Phone, country); !ok {
			return db.Contact{}, apperr.Validation("sample.phone", "Enter a valid phone number: as it is dialled in your country, or with the country code, e.g. +905551112233.")
		}
		if _, err := q.GetContactByPhone(ctx, phone); err == nil {
			return db.Contact{}, apperr.Validation("sample.phone", "This number belongs to one of your contacts: choose the contact instead.")
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return db.Contact{}, err
		}
		if err := contacts.CheckTrash(ctx, q, phone); err != nil {
			return db.Contact{}, err
		}
	} else if phone, err = freeSampleNumber(ctx, q, country); err != nil {
		return db.Contact{}, err
	}
	id := uuid.Must(uuid.NewV7())
	if err := q.InsertTryContact(ctx, db.InsertTryContactParams{ID: id, PhoneE164: phone, Name: strings.TrimSpace(x.Name), Email: nullIfEmpty(x.Email),
		Var1: nullIfEmpty(x.Vars[0]), Var2: nullIfEmpty(x.Vars[1]), Var3: nullIfEmpty(x.Vars[2]), Var4: nullIfEmpty(x.Vars[3]),
		Var5: nullIfEmpty(x.Vars[4]), MarketingConsent: orDefault(x.MarketingConsent, string(consent.OptedIn))}); err != nil {
		return db.Contact{}, err
	}
	for _, tag := range x.Tags {
		if err := addTag(ctx, q, id, tag); err != nil {
			return db.Contact{}, err
		}
	}
	return q.GetContact(ctx, id)
}

// freeSampleNumber is a number nobody of the company's contacts has, from
// the numbers of the country's plan that are never given out.
func freeSampleNumber(ctx context.Context, q *db.Queries, country string) (string, error) {
	format := "+120255501%02d"
	if country == "TR" {
		format = "+9055500000%02d"
	}
	for i := range 100 {
		phone := fmt.Sprintf(format, i)
		if _, err := q.GetContactByPhone(ctx, phone); err == nil {
			continue
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return "", err
		}
		err := contacts.CheckTrash(ctx, q, phone)
		if _, taken := apperr.As(err); taken {
			continue
		}
		return phone, err
	}
	return "", apperr.Validation("sample.phone", "Enter a phone number for the sample contact.")
}

func addTag(ctx context.Context, q *db.Queries, contact uuid.UUID, tag string) error {
	if tag = strings.TrimSpace(tag); tag == "" {
		return nil
	}
	t, err := q.UpsertTag(ctx, db.UpsertTagParams{Name: tag, Color: "gray"})
	if err != nil {
		return err
	}
	return q.AddContactTag(ctx, db.AddContactTagParams{ContactID: contact, TagID: t.ID})
}

// tryNotices tells what would hold a real run back right now.
func (s *Service) tryNotices(ctx context.Context, q *db.Queries, in TryInput, t Trigger, rc runCtx) ([]string, error) {
	out := []string{}
	if s.paused(ctx) {
		out = append(out, NoticeReadOnly)
	}
	if until := rc.contact.AutomationsMutedUntil; until != nil && until.After(time.Now()) {
		out = append(out, NoticeMuted)
	}
	if in.AutomationID != nil && in.ContactID != nil && t.CooldownSeconds > 0 {
		recent, err := q.RecentRunForContact(ctx, db.RecentRunForContactParams{AutomationID: *in.AutomationID, ContactID: in.ContactID,
			WithinSeconds: float64(t.CooldownSeconds)})
		if err != nil {
			return nil, err
		}
		if recent {
			out = append(out, NoticeCooldown)
		}
	}
	return out, nil
}

// tryRun stores the run the steps belong to (sends point at one).
func (s *Service) tryRun(ctx context.Context, q *db.Queries, in TryInput, t Trigger, rc *runCtx) error {
	id := uuid.Must(uuid.NewV7())
	if err := q.InsertTryAutomation(ctx, db.InsertTryAutomationParams{ID: id, TriggerType: in.TriggerType, Trigger: in.Def.trigger,
		Steps: in.Def.steps, Program: in.Def.program}); err != nil {
		return err
	}
	raw, _ := json.Marshal(rc.ev)
	return q.InsertTryRun(ctx, db.InsertTryRunParams{ID: rc.id, AutomationID: id, Event: raw, ContactID: &rc.contact.ID, ConversationID: rc.ev.ConversationID})
}

// tryWalk goes through the program from the start.
func (s *Service) tryWalk(ctx context.Context, tx pgx.Tx, q *db.Queries, in TryInput, prog []Instr, steps []Step, rc runCtx, real *uuid.UUID,
	p *performed, out *TryResult) error {
	inside := conditionsAbove(steps)
	unknown := unknowns{}
	doubtful := map[string]bool{} // conditions whose result is not certain
	out.Ended = EndedCompleted
	for n := 0; rc.pc < len(prog) && n < maxInstructionsPerRun; n++ {
		at := prog[rc.pc]
		if at.Op == "jump" {
			rc.pc = at.Target
			continue
		}
		var err error
		if rc.contact, err = q.GetContact(ctx, rc.contact.ID); err != nil {
			return err
		}
		if _, quiet := s.quietWait(ctx, at, rc); quiet && !slices.Contains(out.Notices, NoticeQuietHours) {
			out.Notices = append(out.Notices, NoticeQuietHours)
		}
		blind := unknown.usedBy(at.Step)
		step := TryStep{StepID: at.StepID, Action: at.Step.Type, Uncertain: blind ||
			slices.ContainsFunc(inside[at.StepID], func(id string) bool { return doubtful[id] })}
		if at.Op == "branch" && blind {
			doubtful[at.StepID] = true
		}
		var res stepResult
		done := p != nil && p.id == at.StepID && p.res != nil
		known, has := in.Results[at.StepID]
		switch {
		case external(at) && done:
			step.Performed = true
			res = s.tryAnswered(ctx, tx, q, at.Step, rc, *p.res)
		case external(at) && has && IsAIStep(at.Step.Type):
			res = s.tryAnswered(ctx, tx, q, at.Step, rc, stepResult{outcome: "ok", vars: known, detail: map[string]any{}})
		case external(at):
			res = s.tryExternal(ctx, at.Step, rc)
			step.CanPerform = res.outcome == outcomeNotRun && !blind && at.Step.Type != "ai_auto_reply" && at.Step.Type != "ai_route_to_agent"
			if res.outcome == outcomeNotRun {
				unknown.after(at.Step)
			}
		default:
			res = s.exec(ctx, tx, q, at, rc)
			if sendsMessage(at) {
				step.CanPerform = res.err == nil && res.outcome == "ok" && !rc.sample && !blind
				if at.Step.Type == "reply" {
					step.Text = rc.fill(at.Step.Text)
				}
			}
		}
		if p != nil && p.id == at.StepID && p.res == nil && step.CanPerform {
			p.ok, p.step, p.rc = true, at.Step, rc
			p.rc.ev.ConversationID, p.rc.ev.MessageID = real, nil
			if !external(at) {
				p.send, _ = stepMessage(ctx, q, at.Step, rc)
			}
		}
		if res.err != nil {
			if ctx.Err() != nil {
				return ctx.Err()
			}
			res.outcome = "failed"
		}
		if res.detail == nil {
			res.detail = map[string]any{}
		}
		if id, ok := res.detail["message_id"].(uuid.UUID); ok && res.err == nil && (!done || external(at)) {
			m, err := q.GetMessage(ctx, id)
			if err != nil {
				return err
			}
			if step.Text = m.Body; m.Type == "template" {
				step.Text = messaging.TemplateText(m)
			}
		}
		if done && !external(at) {
			// The message was really sent: its own result counts.
			step.Performed, step.CanPerform = true, false
			next := res.next
			res = *p.res
			res.next = next
			if res.detail == nil {
				res.detail = map[string]any{}
			}
			if p.text != "" {
				step.Text = p.text
			}
			if res.err != nil {
				res.outcome = "failed"
			}
		} else {
			// Rows of the try do not exist once it is over.
			for _, k := range []string{"message_id", "note_id", "handoff_id"} {
				delete(res.detail, k)
			}
		}
		if res.err != nil {
			res.detail["error"] = res.err.Error()
			var se *StepError
			if errors.As(res.err, &se) {
				res.detail["code"] = se.Code
			}
		}
		step.Outcome, step.Detail, step.Vars = res.outcome, res.detail, res.vars
		out.Steps = append(out.Steps, step)
		if at.StepID != "" {
			out.Visited = append(out.Visited, at.StepID)
		}
		if res.err != nil {
			out.Ended = EndedFailed
			return nil
		}
		if at.Step.Type != "ai_extract_fields" { // its values are contact fields
			for k, v := range res.vars {
				rc.vars[k] = v
			}
		}
		if res.outcome == "waiting" {
			if err := q.AgeTryWindow(ctx, db.AgeTryWindowParams{ContactID: rc.contact.ID, Seconds: res.wait.Seconds()}); err != nil {
				return err
			}
		}
		if external(at) {
			rc.pc++
		} else {
			rc.pc = res.next
		}
	}
	return nil
}

// tryExternal says what an HTTP, e-mail or AI step would do without doing
// it; what is known to stop it here stops it.
func (s *Service) tryExternal(ctx context.Context, st *Step, rc runCtx) stepResult {
	res := stepResult{outcome: outcomeNotRun}
	switch {
	case IsAIStep(st.Type):
		if _, stop := s.aiReady(ctx, st, rc); stop != nil {
			return *stop
		}
		if p := strings.TrimSpace(rc.fill(st.Prompt)); p != "" {
			res.detail = map[string]any{"prompt": p}
		}
	case st.Type == "send_email":
		if s.mail == nil || !s.mail.Enabled(ctx) {
			return stepResult{outcome: "skipped", detail: map[string]any{"reason": "email_not_configured"}}
		}
		res.detail = map[string]any{"to": rc.fill(st.To), "subject": rc.fill(st.Subject), "body": rc.fill(st.Body)}
	case st.Type == "http_request":
		if stop := s.extensionGate(ctx, entitlements.Webhooks); stop != nil {
			return *stop
		}
		res.detail = map[string]any{"method": orDefault(st.Method, "POST"), "url": rc.fill(st.URL)}
		if st.Body != "" {
			res.detail["body"] = rc.fill(st.Body)
		}
	}
	return res
}

// tryAnswered goes on with the answer of an outside step: what the engine
// would do with it (a message, contact fields, a tag or group) happens inside
// the try only.
func (s *Service) tryAnswered(ctx context.Context, tx pgx.Tx, q *db.Queries, st *Step, rc runCtx, res stepResult) stepResult {
	if res.err != nil || res.outcome != "ok" {
		return res
	}
	if res.detail == nil {
		res.detail = map[string]any{}
	}
	var fields map[string]string
	switch st.Type {
	case "ai_generate_message":
		text := res.vars[orDefault(st.Variable, VarMessage)]
		if st.Output != "send" || text == "" {
			return res
		}
		sent := s.sendOnce(ctx, tx, q, rc, messaging.SendInput{PhoneNumberID: rc.ev.PhoneNumberID, ContactID: &rc.contact.ID, Type: "text",
			Text: &whatsapp.Text{Body: text}, Source: "automation"})
		sent.vars = res.vars
		for k, v := range res.detail {
			if _, ok := sent.detail[k]; !ok && sent.detail != nil {
				sent.detail[k] = v
			}
		}
		return sent
	case "ai_extract_fields":
		fields = map[string]string{}
		for _, f := range st.Fields {
			if v := strings.TrimSpace(res.vars[f.Key]); v != "" {
				fields[f.Key] = v
			}
		}
	case "ai_build_profile":
		if v := strings.TrimSpace(res.vars["profile"]); v != "" {
			fields = map[string]string{"attr:" + orDefault(st.Attribute, DefaultProfileAttribute): v}
		}
	case "ai_classify_segment":
		choice := res.vars[orDefault(st.Variable, VarSegment)]
		if len(st.GroupIDs) > 0 {
			if g, err := uuid.Parse(choice); err == nil && slices.Contains(st.GroupIDs, g) {
				if _, err := q.AddGroupMembers(ctx, db.AddGroupMembersParams{GroupID: g, ContactIds: []uuid.UUID{rc.contact.ID}}); err != nil {
					return stepResult{err: err}
				}
			}
		} else if slices.Contains(st.Tags, choice) {
			if err := addTag(ctx, q, rc.contact.ID, choice); err != nil {
				return stepResult{err: err}
			}
		}
	}
	if len(fields) > 0 {
		written, kept, err := s.writeFields(ctx, tx, q, rc, fields, nil)
		if err != nil {
			return stepResult{err: err}
		}
		res.detail["fields"], res.detail["kept"] = written, kept
	}
	return res
}

// unknowns are the values only steps that were not carried out know, as
// condition fields and as placeholders.
type unknowns map[string]bool

func (u unknowns) add(field, placeholder string) {
	u[field], u["{{"+placeholder+"}}"] = true, true
}

// after records what step st would have found out.
func (u unknowns) after(st *Step) {
	v := func(name string) { u.add("var."+name, "var:"+name) }
	switch st.Type {
	case "ai_generate_message":
		v(orDefault(st.Variable, VarMessage))
	case "ai_auto_reply":
		v(VarMessage)
	case "ai_analyze_message":
		v(VarSentiment)
		v(VarSummary)
	case "ai_route_to_agent":
		v(VarSummary)
	case "ai_detect_intent":
		v(orDefault(st.Variable, VarIntent))
	case "ai_classify_segment":
		v(orDefault(st.Variable, VarSegment))
		if len(st.Tags) > 0 {
			u["contact.tag"] = true
		}
	case "ai_build_profile":
		v("profile")
		attr := orDefault(st.Attribute, DefaultProfileAttribute)
		u.add("contact.attr:"+attr, "attr:"+attr)
	case "ai_extract_fields":
		for _, f := range st.Fields {
			u.add("contact."+f.Key, f.Key)
			if f.Key == "name" {
				u["{{first_name}}"] = true
			}
		}
	}
}

// usedBy reports whether a step (not the steps under it) needs one of them.
func (u unknowns) usedBy(st *Step) bool {
	if len(u) == 0 {
		return false
	}
	if st.If != nil && u[st.If.Field] {
		return true
	}
	own := *st
	own.Then, own.Else = nil, nil
	raw, _ := json.Marshal(own)
	for k := range u {
		if strings.HasPrefix(k, "{{") && strings.Contains(string(raw), k) {
			return true
		}
	}
	return false
}

// conditionsAbove lists, for every step, the conditions it stands under.
func conditionsAbove(steps []Step) map[string][]string {
	out := map[string][]string{}
	var walk func(list []Step, above []string)
	walk = func(list []Step, above []string) {
		for _, st := range list {
			out[st.ID] = above
			below := append(slices.Clone(above), st.ID)
			walk(st.Then, below)
			walk(st.Else, below)
		}
	}
	walk(steps, nil)
	return out
}
