package departments

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// Routing of Departments mode (departments spec D4–D6, D21): a customer
// message of a conversation without a department starts routing; the
// conversation waits in "pending" (its automations and AI turn held, see
// messaging.RoutingHook) until the chain of methods or the default
// department places it.

// Task types (queue policies in internal/platform/queue).
const (
	// TypeRoute runs the routing chain of one conversation.
	TypeRoute = "departments:route"
	// TypeRouteCap lets a still pending conversation's held messages go on.
	TypeRouteCap = "departments:route_cap"
	// TypeRouteDeadline places a still pending conversation in the default
	// department.
	TypeRouteDeadline = "departments:route_deadline"
	// TypeRouteResume goes on with the chain after a method that waited
	// for an answer (the classifier's webhook mode) got none in time.
	TypeRouteResume = "departments:route_resume"
)

// Guards of a pending conversation (D21): the customer's automations and
// AI turn wait at most RoutingReplyCap; the conversation itself is placed
// by RouteDeadline at the latest.
const (
	RoutingReplyCap = 15 * time.Second
	RoutingSlack    = 30 * time.Second
	minRoutingWait  = 10 * time.Second
)

// RouteDeadline is how long routing may take when the slowest method
// waits wait (the external classifier's webhook mode; 0: none).
func RouteDeadline(wait time.Duration) time.Duration {
	return max(wait, minRoutingWait) + RoutingSlack
}

// Routing methods, in their default order.
const (
	MethodNumber   = "number"
	MethodTag      = "tag"
	MethodAI       = "ai"
	MethodExternal = "external"
)

// Methods lists the routing methods in their default order.
var Methods = []string{MethodNumber, MethodTag, MethodAI, MethodExternal}

// Reasons a conversation is placed for, besides the methods.
const (
	ReasonDefault  = "default"
	ReasonSticky   = "sticky"
	ReasonCampaign = "campaign"
)

// ErrSkipped is a method's answer when it cannot run now (no AI access, no
// classifier set up): recorded as skipped, not as an error.
var ErrSkipped = errors.New("departments: method skipped")

// ErrAwaitAnswer is a method's answer when the decision comes later (the
// classifier's webhook mode): the conversation stays pending, Decision.Await
// is sent, and TypeRouteResume goes on after Decision.Wait.
var ErrAwaitAnswer = errors.New("departments: waiting for an answer")

// RoutePayload is the payload of TypeRoute.
type RoutePayload struct {
	ConversationID uuid.UUID  `json:"conversation_id"`
	MessageID      uuid.UUID  `json:"message_id"`
	NewContact     bool       `json:"new_contact"`
	Reopened       bool       `json:"reopened,omitempty"`
	PrevClosedAt   *time.Time `json:"prev_closed_at,omitempty"`
	// After is the method a resume goes on after (TypeRouteResume).
	After string `json:"after,omitempty"`
}

// RouteInput is what a method decides on.
type RouteInput struct {
	Conversation db.Conversation
	Message      db.Message
	Contact      db.Contact
	Reopened     bool
	PrevClosedAt *time.Time
	// Departments are the active departments.
	Departments []db.Department
	// Messages are the customer's messages since routing started, oldest
	// first; AIThreshold the AI's confidence threshold.
	Messages    []db.RoutingMessagesRow
	AIThreshold float64
}

// Decision places a conversation. Reason defaults to the method's kind.
type Decision struct {
	DepartmentID uuid.UUID
	Assignee     *uuid.UUID
	// KeepAssignee leaves the conversation with the member who has it,
	// available or not (setup: nobody loses their conversations).
	KeepAssignee bool
	Note, Reason string
	Detail       map[string]any
	// Await is what a waiting method sends (ErrAwaitAnswer) and Wait how
	// long it waits.
	Await func(ctx context.Context, tx pgx.Tx) error
	Wait  time.Duration
}

// Method is one step of the routing chain. matched false goes on to the
// next method; an error is recorded and goes on as well.
type Method interface {
	Kind() string
	Place(ctx context.Context, q *db.Queries, in RouteInput) (d Decision, matched bool, err error)
}

// Router places conversations in departments.
type Router struct {
	s       *Service
	methods map[string]Method
	// resume lets the messages held for routing go on
	// (messaging.Service.ResumeInbound).
	resume func(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation) (int, error)
	now    func() time.Time
	// wait is the longest a method may wait for an answer (nil: none).
	wait func(ctx context.Context, q *db.Queries) (time.Duration, error)
	// timedOut records a waiting method that got no answer (nil: nothing).
	timedOut func(ctx context.Context, q *db.Queries, method string, c db.Conversation) error
}

// SetTimedOut installs what a resume records about the method that got no
// answer in time (the classifier's call log).
func (r *Router) SetTimedOut(fn func(ctx context.Context, q *db.Queries, method string, c db.Conversation) error) {
	r.timedOut = fn
}

// SetMethodWait installs the longest wait of a method (the external
// classifier's webhook mode), which moves the routing deadline.
func (r *Router) SetMethodWait(fn func(ctx context.Context, q *db.Queries) (time.Duration, error)) {
	r.wait = fn
}

// NewRouter returns the router with the given methods (by Kind).
func NewRouter(s *Service, methods ...Method) *Router {
	r := &Router{s: s, methods: map[string]Method{}, now: time.Now}
	s.router = r
	for _, m := range methods {
		r.methods[m.Kind()] = m
	}
	return r
}

// AddMethod adds or replaces a method.
func (r *Router) AddMethod(m Method) { r.methods[m.Kind()] = m }

// SetResume installs how held messages go on.
func (r *Router) SetResume(fn func(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation) (int, error)) {
	r.resume = fn
}

// What an inbound message does to routing.
const (
	actionKeep  = "keep"  // the conversation keeps its department
	actionPlace = "place" // placed at once (campaign reply, sticky reopen)
	actionRoute = "route" // routing starts
	actionJoin  = "join"  // routing runs already; the message waits with it
)

type inboundAction struct {
	kind       string
	department uuid.UUID
	reason     string
}

// decideInbound is the synchronous part of routing (no network): current
// is the conversation's department when it is active, campaign the reply
// department of a campaign that reached the customer within its window.
func decideInbound(c db.Conversation, in messaging.RoutingInput, current *db.Department, campaign *uuid.UUID, now time.Time) inboundAction {
	if c.RoutingState == "pending" {
		return inboundAction{kind: actionJoin}
	}
	if campaign != nil {
		if current != nil && current.ID == *campaign && !in.Reopened {
			return inboundAction{kind: actionKeep}
		}
		return inboundAction{kind: actionPlace, department: *campaign, reason: ReasonCampaign}
	}
	if current == nil {
		return inboundAction{kind: actionRoute}
	}
	if !in.Reopened {
		return inboundAction{kind: actionKeep}
	}
	sticky := inboundAction{kind: actionPlace, department: current.ID, reason: ReasonSticky}
	switch current.ReopenRule {
	case "same":
		return sticky
	case "window":
		if in.PrevClosedAt != nil && now.Sub(*in.PrevClosedAt) <= time.Duration(current.ReopenDays)*24*time.Hour {
			return sticky
		}
	}
	return inboundAction{kind: actionRoute}
}

// modeTx reports Departments mode inside a transaction.
func (s *Service) modeTx(ctx context.Context, q *db.Queries) (bool, error) {
	ok, err := s.gate.Active(ctx, KeyDepartments)
	if err != nil || !ok {
		return false, err
	}
	st, err := q.GetDepartmentSettings(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return err == nil && st.SetupCompletedAt != nil, err
}

// activeDepartment is the department id when it exists and is active.
func activeDepartment(ctx context.Context, q *db.Queries, id *uuid.UUID) (*db.Department, error) {
	if id == nil {
		return nil, nil
	}
	d, err := q.GetDepartment(ctx, *id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && d.Status != StatusActive) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// HandleInbound is the messaging.RoutingHook: it runs in the webhook's
// transaction for every customer message. deferred true holds the
// message's automations and AI turn until the conversation is placed.
func (r *Router) HandleInbound(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, in messaging.RoutingInput) (bool, error) {
	mode, err := r.s.modeTx(ctx, q)
	if err != nil || !mode {
		return false, err
	}
	if conv.RoutingState == "pending" {
		// After the reply cap the conversation's messages are no longer held.
		return conv.RoutingResumedAt == nil, nil
	}
	current, err := activeDepartment(ctx, q, conv.DepartmentID)
	if err != nil {
		return false, err
	}
	var campaign *uuid.UUID
	if id, err := q.LatestCampaignReplyDepartment(ctx, db.LatestCampaignReplyDepartmentParams{ContactID: conv.ContactID,
		PhoneNumberID: conv.PhoneNumberID, Now: r.now()}); err == nil {
		campaign = &id
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return false, err
	}
	a := decideInbound(conv, in, current, campaign, r.now())
	switch a.kind {
	case actionKeep:
		return false, nil
	case actionJoin:
		return true, nil
	case actionPlace:
		_, err := r.place(ctx, tx, q, conv, Decision{DepartmentID: a.department, Reason: a.reason, Detail: map[string]any{}})
		return false, err
	}
	pending, err := q.StartConversationRouting(ctx, conv.ID)
	if err != nil {
		return false, err
	}
	if err := realtime.PublishConversationChange(ctx, tx, conv, pending); err != nil {
		return false, err
	}
	p := RoutePayload{ConversationID: conv.ID, MessageID: m.ID, NewContact: in.NewContact, Reopened: in.Reopened, PrevClosedAt: in.PrevClosedAt}
	if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRoute), p, 0); err != nil {
		return false, err
	}
	return true, r.scheduleGuards(ctx, tx, q, p)
}

// scheduleGuards writes, in the transaction that made the conversation
// pending, the reply cap and the deadline: a lost route task still ends
// at the deadline.
func (r *Router) scheduleGuards(ctx context.Context, tx pgx.Tx, q *db.Queries, p RoutePayload) error {
	var wait time.Duration
	if r.wait != nil {
		var err error
		if wait, err = r.wait(ctx, q); err != nil {
			return err
		}
	}
	if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRouteCap), p, RoutingReplyCap); err != nil {
		return err
	}
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRouteDeadline), p, RouteDeadline(wait))
	return err
}

// HandleReplyCap runs task TypeRouteCap: a conversation still pending
// lets its held messages go on (automations see no department; the AI
// answers with the number's profile) and holds no later message.
func (r *Router) HandleReplyCap(ctx context.Context, raw []byte) error {
	var p RoutePayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	return r.s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.LockConversationForRouting(ctx, p.ConversationID); errors.Is(err, pgx.ErrNoRows) {
			return nil
		} else if err != nil {
			return err
		}
		c, err := q.MarkRoutingResumed(ctx, p.ConversationID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // placed, or resumed already
		}
		if err != nil || r.resume == nil {
			return err
		}
		_, err = r.resume(ctx, tx, q, c)
		return err
	})
}

// HandleRouteDeadline runs task TypeRouteDeadline: a conversation still
// pending goes to the default department (detail.timed_out).
func (r *Router) HandleRouteDeadline(ctx context.Context, raw []byte) error {
	if ok, err := r.s.gate.Active(ctx, KeyDepartments); err != nil || !ok {
		return err // uninstalled meanwhile: TypeRelease lets the conversation go
	}
	var p RoutePayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	return r.s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversationForRouting(ctx, p.ConversationID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil || c.RoutingState != "pending" {
			return err
		}
		_, def, err := r.input(ctx, q, c, uuid.Nil)
		if err != nil {
			return err
		}
		_, err = r.place(ctx, tx, q, c, Decision{DepartmentID: def, Reason: ReasonDefault,
			Detail: map[string]any{"timed_out": true, "tried": []any{}}})
		return err
	})
}

// HandleRoute runs task TypeRoute: the methods in their order, then the
// default department. Methods run outside the transaction (some ask a
// network service); the placement re-checks the conversation under a lock,
// so a conversation placed meanwhile stays where it is.
func (r *Router) HandleRoute(ctx context.Context, raw []byte) error {
	if ok, err := r.s.gate.Active(ctx, KeyDepartments); err != nil || !ok {
		return err // uninstalled meanwhile: TypeRelease lets the conversation go
	}
	var p RoutePayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	q := db.New(r.s.pool)
	c, err := q.GetConversation(ctx, p.ConversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil || c.RoutingState != "pending" {
		return err
	}
	in, def, err := r.input(ctx, q, c, p.MessageID)
	if err != nil {
		return err
	}
	in.Reopened, in.PrevClosedAt = p.Reopened, p.PrevClosedAt
	methods, err := r.enabled(ctx, q)
	if err != nil {
		return err
	}
	d, waiting := chain(ctx, q, methods, in, def, p.After)
	return r.s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		cur, err := q.LockConversationForRouting(ctx, c.ID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil || cur.RoutingState != "pending" {
			return err
		}
		if waiting != "" {
			if err := d.Await(ctx, tx); err != nil {
				return err
			}
			next := p
			next.After = waiting
			_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeRouteResume), next, d.Wait)
			return err
		}
		_, err = r.place(ctx, tx, q, cur, d)
		return err
	})
}

// HandleRouteResume runs task TypeRouteResume: a conversation still
// pending after its wait goes on with the methods after p.After (the wait
// is recorded as a timeout).
func (r *Router) HandleRouteResume(ctx context.Context, raw []byte) error {
	if ok, err := r.s.gate.Active(ctx, KeyDepartments); err != nil || !ok {
		return err // uninstalled meanwhile: TypeRelease lets the conversation go
	}
	var p RoutePayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	if p.After == "" {
		return fmt.Errorf("%w: no method to resume after", ErrBadPayload)
	}
	q := db.New(r.s.pool)
	c, err := q.GetConversation(ctx, p.ConversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil || c.RoutingState != "pending" {
		return err
	}
	if r.timedOut != nil {
		if err := r.timedOut(ctx, q, p.After, c); err != nil {
			return err
		}
	}
	return r.HandleRoute(ctx, raw)
}

// routingMessages is how many of the customer's messages routing reads.
const routingMessages = 10

// ErrBadPayload marks a task payload that cannot be read (not retried).
var ErrBadPayload = errors.New("departments: bad task payload")

// input loads what the methods decide on and the default department.
func (r *Router) input(ctx context.Context, q *db.Queries, c db.Conversation, messageID uuid.UUID) (RouteInput, uuid.UUID, error) {
	in := RouteInput{Conversation: c}
	var err error
	if in.Contact, err = q.GetContact(ctx, c.ContactID); err != nil {
		return in, uuid.Nil, err
	}
	if messageID != uuid.Nil {
		if in.Message, err = q.GetMessage(ctx, messageID); err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return in, uuid.Nil, err
		}
	}
	if in.Departments, err = q.ActiveDepartments(ctx); err != nil {
		return in, uuid.Nil, err
	}
	if in.Messages, err = q.RoutingMessages(ctx, db.RoutingMessagesParams{ConversationID: c.ID, Lim: routingMessages}); err != nil {
		return in, uuid.Nil, err
	}
	st, err := r.s.settings(ctx, q)
	if err != nil {
		return in, uuid.Nil, err
	}
	in.AIThreshold = st.AIThreshold
	def, err := q.GetDefaultDepartment(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		// No default (cannot happen in the mode): the first active one.
		if len(in.Departments) == 0 {
			return in, uuid.Nil, errors.New("departments: no active department to route to")
		}
		return in, in.Departments[0].ID, nil
	}
	return in, def.ID, err
}

// enabled lists the enabled methods in their order (number and tag are
// on until the workspace saves its own list).
func (r *Router) enabled(ctx context.Context, q *db.Queries) ([]Method, error) {
	rows, err := q.ListRoutingMethods(ctx)
	if err != nil {
		return nil, err
	}
	var out []Method
	if len(rows) == 0 {
		for _, k := range []string{MethodNumber, MethodTag} {
			if m := r.methods[k]; m != nil {
				out = append(out, m)
			}
		}
		return out, nil
	}
	for _, row := range rows {
		if m := r.methods[row.Method]; m != nil && row.Enabled {
			out = append(out, m)
		}
	}
	return out, nil
}

// chain runs the methods in order; the first match on an active
// department wins, else the default department takes it. Detail["tried"]
// lists every method with its outcome.
//
// after skips the methods up to and including that kind (a resume; it is
// listed as timed out). A method that waits (ErrAwaitAnswer) ends the
// chain: waiting is its kind and the decision carries Await.
func chain(ctx context.Context, q *db.Queries, methods []Method, in RouteInput, def uuid.UUID, after string) (_ Decision, waiting string) {
	tried := []map[string]any{}
	if after != "" {
		for i, m := range methods {
			if m.Kind() == after {
				methods = methods[i+1:]
				break
			}
		}
		tried = append(tried, map[string]any{"method": after, "outcome": "timeout"})
	}
	isActive := func(id uuid.UUID) bool {
		for _, d := range in.Departments {
			if d.ID == id {
				return true
			}
		}
		return false
	}
	for _, m := range methods {
		d, ok, err := m.Place(ctx, q, in)
		step := map[string]any{"method": m.Kind()}
		switch {
		case errors.Is(err, ErrAwaitAnswer):
			d.Reason, d.DepartmentID = m.Kind(), uuid.Nil
			d.Detail = map[string]any{"tried": append(tried, map[string]any{"method": m.Kind(), "outcome": "waiting"})}
			return d, m.Kind()
		case errors.Is(err, ErrSkipped):
			step["outcome"] = "skipped"
		case err != nil:
			step["outcome"], step["error"] = "error", err.Error()
		case !ok:
			step["outcome"] = "no_match"
		case !isActive(d.DepartmentID):
			step["outcome"] = "inactive_department"
		default:
			step["outcome"] = "matched"
		}
		for k, v := range d.Detail {
			step[k] = v
		}
		tried = append(tried, step)
		if step["outcome"] == "matched" {
			if d.Reason == "" {
				d.Reason = m.Kind()
			}
			d.Detail = map[string]any{"tried": tried}
			return d, ""
		}
	}
	return Decision{DepartmentID: def, Reason: ReasonDefault, Detail: map[string]any{"tried": tried}}, ""
}

// place puts c in d's department: the conversation, a transfer row of
// kind route, its messages since routing started, realtime, the
// conversation.routed webhook, and the held messages go on.
func (r *Router) place(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Conversation, d Decision) (db.Conversation, error) {
	dept, err := q.GetDepartment(ctx, d.DepartmentID)
	if err != nil {
		return c, err
	}
	reason := d.Reason
	placed, err := q.SetConversationDepartment(ctx, db.SetConversationDepartmentParams{ID: c.ID, DepartmentID: &d.DepartmentID,
		RoutingState: "placed", RoutingReason: &reason})
	if err != nil {
		return c, err
	}
	// The classifier's choice, or the last assignee of a reopened
	// conversation, before the department's assignment mode.
	preferred := d.Assignee
	if preferred == nil {
		preferred = c.AssigneeID
	}
	who := c.AssigneeID
	if !d.KeepAssignee {
		if who, err = r.s.AutoAssign(ctx, tx, q, placed, dept, preferred); err != nil {
			return c, err
		}
	}
	switch {
	case who != nil && (c.AssigneeID == nil || *c.AssigneeID != *who):
		if placed, err = r.s.assignTo(ctx, tx, q, placed, *who, Actor{Type: "system"}); err != nil {
			return c, err
		}
	case who == nil && c.AssigneeID != nil:
		// The last assignee cannot take it now: back to the pool.
		if placed, err = q.SetConversationAssignee(ctx, db.SetConversationAssigneeParams{ID: c.ID, AssigneeID: nil}); err != nil {
			return c, err
		}
		if _, err := q.InsertConversationEvent(ctx, db.InsertConversationEventParams{ConversationID: c.ID, Kind: "unassigned", ActorType: "system"}); err != nil {
			return c, err
		}
		if _, err := activity.Record(ctx, tx, q, c.ID, activity.AssigneeChanged, activity.Actor{Type: "system"}, activity.Data{}); err != nil {
			return c, err
		}
	}
	detail := d.Detail
	if detail == nil {
		detail = map[string]any{}
	}
	if c.RoutingResumedAt != nil {
		detail["resumed_at"] = c.RoutingResumedAt.UTC().Format(time.RFC3339)
	}
	raw, err := json.Marshal(detail)
	if err != nil {
		return c, err
	}
	var note *string
	if d.Note != "" {
		note = &d.Note
	}
	if _, err := q.InsertConversationTransfer(ctx, db.InsertConversationTransferParams{ConversationID: c.ID, ContactID: c.ContactID,
		Kind: "route", FromDepartmentID: c.DepartmentID, ToDepartmentID: &d.DepartmentID, Reason: reason, ActorType: "system",
		Note: note, Result: "done", Detail: raw}); err != nil {
		return c, err
	}
	if c.RoutingStartedAt != nil {
		if _, err := q.BackfillMessageDepartments(ctx, db.BackfillMessageDepartmentsParams{ConversationID: c.ID, Since: *c.RoutingStartedAt}); err != nil {
			return c, err
		}
	}
	if err := realtime.PublishConversationChange(ctx, tx, c, placed); err != nil {
		return c, err
	}
	if err := webhooks.ConversationRouted(ctx, tx, placed, dept, reason, detail); err != nil {
		return c, err
	}
	if r.resume != nil {
		if _, err := r.resume(ctx, tx, q, placed); err != nil {
			return c, err
		}
	}
	return placed, nil
}
