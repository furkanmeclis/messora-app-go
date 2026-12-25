package departments

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The external classifier (departments spec D7): the company's own service
// names a conversation's department. Direct mode POSTs the request to its
// URL and reads the answer from the response; webhook mode (classifier
// webhook) sends it as an event and waits for the answer through the API.

// Classifier modes.
const (
	ClassifierDirect  = "direct"
	ClassifierWebhook = "webhook"
)

// Outcomes of a classifier call (department_classifier_calls.outcome).
const (
	OutcomeOK                = "ok"
	OutcomeTimeout           = "timeout"
	OutcomeHTTPError         = "http_error"
	OutcomeInvalidJSON       = "invalid_json"
	OutcomeUnknownDepartment = "unknown_department"
	OutcomeBreakerOpen       = "breaker_open"
	OutcomeLate              = "late"
	OutcomeNotMember         = "not_member"
)

// The circuit breaker: BreakerThreshold consecutive failures skip the
// classifier for BreakerOpen.
const (
	BreakerThreshold = 5
	BreakerOpen      = 5 * time.Minute
	// SecretOverlap is how long the previous secret still signs after a
	// rotation.
	SecretOverlap = 24 * time.Hour
	// TypeClassifierRetention removes call log rows older than 30 days.
	TypeClassifierRetention = "departments:classifier_retention"
)

// maxAnswerBytes bounds the answer read from the classifier.
const maxAnswerBytes = 64 << 10

// ClassifierMessage is a customer message of the request.
type ClassifierMessage struct {
	ID        uuid.UUID `json:"id"`
	Text      string    `json:"text"`
	Type      string    `json:"type"`
	MediaType *string   `json:"media_type"`
}

// ClassifierConversation is the conversation of the request.
type ClassifierConversation struct {
	ID              uuid.UUID  `json:"id"`
	ReceivingNumber string     `json:"receiving_number"`
	Reopened        bool       `json:"reopened"`
	LastClosedAt    *time.Time `json:"last_closed_at"`
}

// ClassifierContact is the contact of the request; Phone is left out when
// the company switched it off.
type ClassifierContact struct {
	ID           uuid.UUID      `json:"id"`
	Name         string         `json:"name"`
	Phone        *string        `json:"phone,omitempty"`
	Tags         []string       `json:"tags"`
	CustomFields map[string]any `json:"custom_fields"`
	Language     *string        `json:"language"`
}

// DepartmentBrief names a department in the request.
type DepartmentBrief struct {
	ID   uuid.UUID `json:"id"`
	Code string    `json:"code"`
	Name string    `json:"name"`
}

// PreviousDepartment is a department the contact was in before.
type PreviousDepartment struct {
	Department DepartmentBrief `json:"department"`
	From       time.Time       `json:"from"`
	To         *time.Time      `json:"to"`
}

// ClassifierRequest is the body of both modes.
type ClassifierRequest struct {
	Messages            []ClassifierMessage    `json:"messages"`
	Conversation        ClassifierConversation `json:"conversation"`
	Contact             ClassifierContact      `json:"contact"`
	PreviousDepartments []PreviousDepartment   `json:"previous_departments"`
	Departments         []DepartmentBrief      `json:"departments"`
}

// ClassifierAnswer is the classifier's answer (both modes): a department
// code or id, optionally an assignee (user id or e-mail) and a note.
type ClassifierAnswer struct {
	Department string `json:"department"`
	Assignee   string `json:"assignee,omitempty"`
	Note       string `json:"note,omitempty"`
}

// ClassifierMember is a department member an answer may assign.
type ClassifierMember struct {
	UserID uuid.UUID
	Email  string
}

// ParseAnswer reads an answer: the department by code or id among depts,
// the assignee by user id or e-mail and kept only if a member of it
// (detail.assignee_ignored otherwise). outcome is OutcomeOK,
// OutcomeInvalidJSON or OutcomeUnknownDepartment.
func ParseAnswer(raw []byte, depts []db.Department, members func(uuid.UUID) []ClassifierMember) (Decision, string, error) {
	var a ClassifierAnswer
	if err := json.Unmarshal(raw, &a); err != nil {
		return Decision{}, OutcomeInvalidJSON, err
	}
	return decideAnswer(a, depts, members)
}

func decideAnswer(a ClassifierAnswer, depts []db.Department, members func(uuid.UUID) []ClassifierMember) (Decision, string, error) {
	want := strings.TrimSpace(a.Department)
	var dept *db.Department
	for i, d := range depts {
		if strings.EqualFold(d.Code, want) || d.ID.String() == strings.ToLower(want) {
			dept = &depts[i]
			break
		}
	}
	if dept == nil {
		return Decision{}, OutcomeUnknownDepartment, errors.New("the answer names no active department")
	}
	d := Decision{DepartmentID: dept.ID, Reason: MethodExternal, Detail: map[string]any{"answer": dept.Code}}
	if note := strings.TrimSpace(a.Note); note != "" {
		if r := []rune(note); len(r) > 1000 {
			note = string(r[:1000])
		}
		d.Note = note
	}
	if who := strings.TrimSpace(a.Assignee); who != "" {
		for _, m := range members(dept.ID) {
			if m.UserID.String() == strings.ToLower(who) || (m.Email != "" && strings.EqualFold(m.Email, who)) {
				id := m.UserID
				d.Assignee = &id
				break
			}
		}
		if d.Assignee == nil {
			d.Detail["assignee_ignored"] = true
		}
	}
	return d, OutcomeOK, nil
}

// buildRequest is the body for in (phone only when sendPhone, the custom
// fields named in fields).
func buildRequest(in RouteInput, number string, sendPhone bool, fields []string, tags []string, prev []db.ContactPreviousDepartmentsRow) ClassifierRequest {
	req := ClassifierRequest{Messages: []ClassifierMessage{}, PreviousDepartments: []PreviousDepartment{}, Departments: []DepartmentBrief{},
		Conversation: ClassifierConversation{ID: in.Conversation.ID, ReceivingNumber: number, Reopened: in.Reopened, LastClosedAt: in.PrevClosedAt}}
	for _, m := range in.Messages {
		cm := ClassifierMessage{ID: m.ID, Text: m.Body, Type: m.Type}
		if m.MediaType != "" {
			mt := m.MediaType
			cm.MediaType = &mt
		}
		req.Messages = append(req.Messages, cm)
	}
	if len(req.Messages) == 0 && in.Message.ID != uuid.Nil {
		req.Messages = append(req.Messages, ClassifierMessage{ID: in.Message.ID, Text: in.Message.Body, Type: in.Message.Type})
	}
	c := in.Contact
	name := c.Name
	if name == "" {
		name = c.ProfileName
	}
	req.Contact = ClassifierContact{ID: c.ID, Name: name, Tags: tags, CustomFields: map[string]any{}}
	if req.Contact.Tags == nil {
		req.Contact.Tags = []string{}
	}
	if sendPhone {
		req.Contact.Phone = c.PhoneE164
	}
	attrs := map[string]any{}
	_ = json.Unmarshal(c.Attributes, &attrs)
	for _, f := range fields {
		if v, ok := attrs[f]; ok {
			req.Contact.CustomFields[f] = v
		}
	}
	if lang, ok := attrs["language"].(string); ok && lang != "" {
		req.Contact.Language = &lang
	}
	for _, p := range prev {
		req.PreviousDepartments = append(req.PreviousDepartments, PreviousDepartment{Department: DepartmentBrief{ID: p.ID, Code: p.Code, Name: p.Name},
			From: p.FromAt, To: p.ToAt})
	}
	for _, d := range in.Departments {
		req.Departments = append(req.Departments, DepartmentBrief{ID: d.ID, Code: d.Code, Name: d.Name})
	}
	return req
}

// Classifier calls the company's classifier.
type Classifier struct {
	s      *Service
	sealer *crypto.Sealer
	client *safehttp.Client
	now    func() time.Time
	// unavailable tells admins the breaker opened (in tx; nil: nobody).
	unavailable func(ctx context.Context, tx pgx.Tx) error
}

// NewClassifier returns the classifier client; client is SSRF-safe.
func NewClassifier(s *Service, sealer *crypto.Sealer, client *safehttp.Client) *Classifier {
	c := &Classifier{s: s, sealer: sealer, client: client, now: time.Now}
	s.classifier = c
	return c
}

// SetClient replaces the HTTP client (tests reach httptest servers with
// one allowing private addresses).
func (c *Classifier) SetClient(client *safehttp.Client) { c.client = client }

// SetUnavailableNotifier installs how admins hear the classifier is
// skipped (notify kind classifier.unavailable).
func (c *Classifier) SetUnavailableNotifier(fn func(ctx context.Context, tx pgx.Tx) error) {
	c.unavailable = fn
}

// secretAD binds a sealed secret to its workspace.
func secretAD(ctx context.Context) string {
	id, _ := tenant.FromCtx(ctx)
	return "department_classifier_secret:" + id.String()
}

// secrets opens the current secret and, within the overlap, the previous.
func (c *Classifier) secrets(ctx context.Context, cfg db.DepartmentClassifier) (string, []string, error) {
	if len(cfg.SecretSealed) == 0 {
		return "", nil, errors.New("departments: no classifier secret")
	}
	cur, err := c.sealer.Open(cfg.SecretSealed, secretAD(ctx))
	if err != nil {
		return "", nil, err
	}
	var prev []string
	if len(cfg.PrevSecretSealed) > 0 && cfg.PrevSecretExpiresAt != nil && c.now().Before(*cfg.PrevSecretExpiresAt) {
		if p, err := c.sealer.Open(cfg.PrevSecretSealed, secretAD(ctx)); err == nil {
			prev = append(prev, string(p))
		}
	}
	return string(cur), prev, nil
}

// callResult is one POST to the classifier.
type callResult struct {
	outcome string
	status  *int
	latency time.Duration
	body    []byte
	// request and signature are what was sent: the body and its
	// Messora-Signature header (the test call shows them).
	request   []byte
	signature string
}

// post sends body, signed, and reads the answer within timeout.
func (c *Classifier) post(ctx context.Context, url string, timeout time.Duration, secret string, prev []string, body []byte) callResult {
	start := c.now()
	cctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return callResult{outcome: OutcomeHTTPError}
	}
	req.Header.Set("Content-Type", "application/json")
	signature := webhooks.Sign(secret, c.now(), body, prev...)
	req.Header.Set(webhooks.HeaderSignature, signature)
	res, err := c.client.Do(req)
	out := callResult{latency: time.Since(start), request: body, signature: signature}
	if err != nil {
		var ne net.Error
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(cctx.Err(), context.DeadlineExceeded) || (errors.As(err, &ne) && ne.Timeout()) {
			out.outcome = OutcomeTimeout
		} else {
			out.outcome = OutcomeHTTPError
		}
		return out
	}
	status := res.StatusCode
	out.status, out.body = &status, res.Body
	if status < 200 || status > 299 || res.Truncated {
		out.outcome = OutcomeHTTPError
		return out
	}
	out.outcome = OutcomeOK
	return out
}

// membersOf lists a department's members for an answer's assignee.
func membersOf(ctx context.Context, q *db.Queries) func(uuid.UUID) []ClassifierMember {
	return func(id uuid.UUID) []ClassifierMember {
		rows, err := q.ListDepartmentMembers(ctx, id)
		if err != nil {
			return nil
		}
		out := make([]ClassifierMember, len(rows))
		for i, r := range rows {
			out[i] = ClassifierMember{UserID: r.UserID, Email: r.Email}
		}
		return out
	}
}

// request builds the body of in for cfg.
func (c *Classifier) request(ctx context.Context, q *db.Queries, cfg db.DepartmentClassifier, in RouteInput) (ClassifierRequest, error) {
	var number string
	if in.Conversation.PhoneNumberID != uuid.Nil {
		if pn, err := q.GetPhoneNumber(ctx, in.Conversation.PhoneNumberID); err == nil {
			number = pn.DisplayPhoneNumber
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return ClassifierRequest{}, err
		}
	}
	var tags []string
	var prev []db.ContactPreviousDepartmentsRow
	if in.Contact.ID != uuid.Nil {
		ts, err := q.ContactTags(ctx, in.Contact.ID)
		if err != nil {
			return ClassifierRequest{}, err
		}
		for _, t := range ts {
			tags = append(tags, t.Name)
		}
		if prev, err = q.ContactPreviousDepartments(ctx, db.ContactPreviousDepartmentsParams{ContactID: in.Contact.ID,
			ConversationID: in.Conversation.ID}); err != nil {
			return ClassifierRequest{}, err
		}
	}
	return buildRequest(in, number, cfg.SendPhone, cfg.ContactFields, tags, prev), nil
}

// ErrNotConfigured is a classifier without a URL or secret.
var ErrNotConfigured = errors.New("departments: the classifier is not set up")

// config is the workspace's classifier, ErrNotConfigured without one.
func (c *Classifier) config(ctx context.Context, q *db.Queries) (db.DepartmentClassifier, error) {
	cfg, err := q.GetClassifier(ctx)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (cfg.Url == "" || len(cfg.SecretSealed) == 0)) {
		return cfg, ErrNotConfigured
	}
	return cfg, err
}

// direct asks the classifier for in and records the call. test calls
// neither touch the breaker nor a conversation.
func (c *Classifier) direct(ctx context.Context, q *db.Queries, cfg db.DepartmentClassifier, in RouteInput, test bool) (Decision, callResult, error) {
	secret, prev, err := c.secrets(ctx, cfg)
	if err != nil {
		return Decision{}, callResult{}, err
	}
	req, err := c.request(ctx, q, cfg, in)
	if err != nil {
		return Decision{}, callResult{}, err
	}
	body, err := json.Marshal(req)
	if err != nil {
		return Decision{}, callResult{}, err
	}
	res := c.post(ctx, cfg.Url, time.Duration(cfg.TimeoutMs)*time.Millisecond, secret, prev, body)
	var d Decision
	if res.outcome == OutcomeOK {
		d, res.outcome, _ = ParseAnswer(res.body, in.Departments, membersOf(ctx, q))
	}
	var conv, dept *uuid.UUID
	if !test && in.Conversation.ID != uuid.Nil {
		conv = &in.Conversation.ID
	}
	if res.outcome == OutcomeOK {
		dept = &d.DepartmentID
	}
	if err := c.log(ctx, q, conv, ClassifierDirect, test, res, dept); err != nil {
		return d, res, err
	}
	if test {
		return d, res, nil
	}
	return d, res, c.breaker(ctx, res.outcome)
}

// log writes the call to the log.
func (c *Classifier) log(ctx context.Context, q *db.Queries, conv *uuid.UUID, mode string, test bool, res callResult, dept *uuid.UUID) error {
	var status *int64
	if res.status != nil {
		v := int64(*res.status)
		status = &v
	}
	return q.InsertClassifierCall(ctx, db.InsertClassifierCallParams{ConversationID: conv, Mode: mode, Test: test,
		LatencyMs: res.latency.Milliseconds(), Outcome: res.outcome, HttpStatus: status, DepartmentID: dept})
}

// failed reports whether an outcome counts against the breaker: the
// classifier did not answer usably (an unknown department is an answer).
func failed(outcome string) bool {
	return outcome == OutcomeTimeout || outcome == OutcomeHTTPError || outcome == OutcomeInvalidJSON
}

// breaker counts the outcome; the opening failure tells admins once.
func (c *Classifier) breaker(ctx context.Context, outcome string) error {
	if !failed(outcome) {
		return db.New(c.s.pool).ClassifierSucceeded(ctx)
	}
	return c.s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		opened, err := q.ClassifierFailed(ctx, db.ClassifierFailedParams{Threshold: BreakerThreshold, OpenUntil: c.now().Add(BreakerOpen).UTC().Truncate(time.Microsecond)})
		if err != nil || !opened || c.unavailable == nil {
			return err
		}
		return c.unavailable(ctx, tx)
	})
}

// ExternalMethod is the routing chain's external step (Kind external).
type ExternalMethod struct{ C *Classifier }

// Kind implements Method.
func (ExternalMethod) Kind() string { return MethodExternal }

// Place implements Method: skipped without a classifier or while its
// breaker is open; a failed call goes on to the next method.
func (m ExternalMethod) Place(ctx context.Context, q *db.Queries, in RouteInput) (Decision, bool, error) {
	if m.C == nil {
		return Decision{}, false, ErrSkipped
	}
	cfg, err := m.C.config(ctx, q)
	if errors.Is(err, ErrNotConfigured) {
		return Decision{Detail: map[string]any{"reason": "not_configured"}}, false, ErrSkipped
	}
	if err != nil {
		return Decision{}, false, err
	}
	if cfg.Mode == ClassifierWebhook {
		ok, err := ActiveAll(ctx, m.C.s.gate, KeyWebhooks, KeyPublicAPI)
		if err != nil {
			return Decision{}, false, err
		}
		if !ok {
			return Decision{Detail: map[string]any{"reason": "extension_inactive"}}, false, ErrSkipped
		}
	}
	if cfg.BreakerOpenUntil != nil && m.C.now().Before(*cfg.BreakerOpenUntil) {
		res := callResult{outcome: OutcomeBreakerOpen}
		if err := m.C.log(ctx, q, &in.Conversation.ID, cfg.Mode, false, res, nil); err != nil {
			return Decision{}, false, err
		}
		return Decision{Detail: map[string]any{"reason": OutcomeBreakerOpen}}, false, ErrSkipped
	}
	if cfg.Mode == ClassifierWebhook {
		return m.C.await(ctx, q, cfg, in)
	}
	d, res, err := m.C.direct(ctx, q, cfg, in, false)
	if err != nil {
		return Decision{}, false, err
	}
	detail := map[string]any{"call": res.outcome, "latency_ms": res.latency.Milliseconds()}
	if res.outcome != OutcomeOK {
		return Decision{Detail: detail}, false, nil
	}
	for k, v := range detail {
		d.Detail[k] = v
	}
	return d, true, nil
}

// RoutingRequested is the body of conversation.routing_requested: the
// request and until when the answer is taken.
type RoutingRequested struct {
	ClassifierRequest
	AnswerBefore time.Time `json:"answer_before"`
}

// await is webhook mode: the request goes out as an event and the chain
// waits wait_seconds for POST /conversations/{id}/route.
func (c *Classifier) await(ctx context.Context, q *db.Queries, cfg db.DepartmentClassifier, in RouteInput) (Decision, bool, error) {
	req, err := c.request(ctx, q, cfg, in)
	if err != nil {
		return Decision{}, false, err
	}
	wait := time.Duration(cfg.WaitSeconds) * time.Second
	now := c.now().UTC()
	body := RoutingRequested{ClassifierRequest: req, AnswerBefore: now.Add(wait).Truncate(time.Second)}
	return Decision{Wait: wait, Detail: map[string]any{"waiting_since": now.Format(time.RFC3339)},
		Await: func(ctx context.Context, tx pgx.Tx) error {
			return webhooks.ConversationRoutingRequested(ctx, tx, body)
		}}, false, ErrAwaitAnswer
}

// Wait is the longest the chain waits for the classifier: wait_seconds in
// webhook mode (Router.SetMethodWait), else none.
func (c *Classifier) Wait(ctx context.Context, q *db.Queries) (time.Duration, error) {
	cfg, err := c.config(ctx, q)
	if errors.Is(err, ErrNotConfigured) || (err == nil && cfg.Mode != ClassifierWebhook) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return time.Duration(cfg.WaitSeconds) * time.Second, nil
}

// TimedOut logs a webhook-mode wait that got no answer (Router.SetTimedOut).
func (c *Classifier) TimedOut(ctx context.Context, q *db.Queries, method string, conv db.Conversation) error {
	if method != MethodExternal {
		return nil
	}
	return c.log(ctx, q, &conv.ID, ClassifierWebhook, false, callResult{outcome: OutcomeTimeout, latency: c.since(conv)}, nil)
}

// since is how long conv has waited for routing.
func (c *Classifier) since(conv db.Conversation) time.Duration {
	if conv.RoutingStartedAt == nil {
		return 0
	}
	return c.now().Sub(*conv.RoutingStartedAt)
}

// CodeRoutingNotPending is the 409 of an answer for a conversation that is
// no longer waiting for routing.
const CodeRoutingNotPending = "ROUTING_NOT_PENDING"

// Answer places a pending conversation by the classifier's answer (webhook
// mode, POST /conversations/{id}/route). An answer for a conversation
// already placed is 409 and logged late; an unknown department is 422.
func (c *Classifier) Answer(ctx context.Context, convID uuid.UUID, a ClassifierAnswer) (db.Conversation, error) {
	if err := c.s.Require(ctx); err != nil {
		return db.Conversation{}, err
	}
	var placed db.Conversation
	res := callResult{outcome: OutcomeOK}
	var dept *uuid.UUID
	err := c.s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		conv, err := q.LockConversationForRouting(ctx, convID)
		if errors.Is(err, pgx.ErrNoRows) {
			res.outcome = ""
			return apperr.NotFound("Conversation not found")
		}
		if err != nil {
			return err
		}
		res.latency = c.since(conv)
		if conv.RoutingState != "pending" {
			res.outcome = OutcomeLate
			return apperr.Conflict(CodeRoutingNotPending, "The conversation is not waiting for routing any more.")
		}
		depts, err := q.ActiveDepartments(ctx)
		if err != nil {
			return err
		}
		d, outcome, _ := decideAnswer(a, depts, membersOf(ctx, q))
		if outcome != OutcomeOK {
			res.outcome = outcome
			e := apperr.Validation("department", "The answer names no active department.")
			e.Details = []apperr.Detail{{Field: "department", Code: "unknown_department", Message: e.Message}}
			return e
		}
		step := map[string]any{"method": MethodExternal, "outcome": "matched", "mode": ClassifierWebhook}
		for k, v := range d.Detail {
			step[k] = v
		}
		d.Detail = map[string]any{"tried": []map[string]any{step}}
		dept = &d.DepartmentID
		placed, err = c.s.router.place(ctx, tx, q, conv, d)
		if err != nil {
			return err
		}
		return c.log(ctx, q, &conv.ID, ClassifierWebhook, false, res, dept)
	})
	if err != nil && res.outcome != "" && res.outcome != OutcomeOK {
		// The refusal is logged outside the rolled back transaction.
		if lerr := c.log(ctx, db.New(c.s.pool), &convID, ClassifierWebhook, false, res, nil); lerr != nil {
			return placed, errors.Join(err, lerr)
		}
	}
	return placed, err
}
