// Package approvals is the company's approval mechanism (departments spec
// D18, D28): an action a member may not take on their own is recorded as an
// approval request; an owner or admin (approvals.manage) approves or
// rejects it, and approving runs the action as the requester. Admins can
// set "always allow" per person or per role. Template creation is the
// first action type; the mechanism is generic.
package approvals

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Action types.
const (
	TypeTemplateCreate = "template.create"
	TypeTemplateUpdate = "template.update"
)

// Request statuses.
const (
	StatusPending   = "pending"
	StatusApproved  = "approved"
	StatusRejected  = "rejected"
	StatusCancelled = "cancelled"
	StatusFailed    = "failed"
)

// PermManage decides approval requests and sets always-allow.
const PermManage = "approvals.manage"

// maxReason bounds a decision's reason (the column's check).
const maxReason = 1000

// Action is an action that may need approval. Execute runs it for the
// requester (the principal as the requester is now) with the payload
// stored with the request, and returns what to keep as the result.
type Action interface {
	Type() string
	Execute(ctx context.Context, requester *principal.Principal, payload json.RawMessage) (json.RawMessage, error)
}

// Event is what the notification and webhook hooks receive, inside the
// transaction that requested or decided.
type Event struct {
	Request db.ApprovalRequest
	// RequesterName and DeciderName are the members' names ("" unknown).
	RequesterName, DeciderName string
}

// Hook runs inside a request's or decision's transaction (notifications,
// webhooks); an error rolls the change back.
type Hook func(ctx context.Context, tx pgx.Tx, q *db.Queries, e Event) error

// Service keeps approval requests and policies.
type Service struct {
	pool *pgxpool.Pool
	log  *slog.Logger

	mu      sync.RWMutex
	actions map[string]Action
	// member is the principal of a member as they are now (identity's
	// MemberPrincipal): an approved action runs as its requester.
	member func(ctx context.Context, userID uuid.UUID) (*principal.Principal, error)
	// onRequested and onDecided notify (Task: notifications, webhooks).
	onRequested, onDecided []Hook
}

// New builds the service.
func New(pool *pgxpool.Pool, log *slog.Logger) *Service {
	if log == nil {
		log = slog.Default()
	}
	return &Service{pool: pool, log: log, actions: map[string]Action{},
		onRequested: []Hook{notifyRequested}, onDecided: []Hook{notifyDecided}}
}

// Register makes a an action that can be requested.
func (s *Service) Register(a Action) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.actions[a.Type()] = a
}

// SetMemberPrincipal installs how a requester's principal is built.
func (s *Service) SetMemberPrincipal(fn func(ctx context.Context, userID uuid.UUID) (*principal.Principal, error)) {
	s.member = fn
}

// OnRequested adds a hook run when a request is recorded.
func (s *Service) OnRequested(h Hook) { s.onRequested = append(s.onRequested, h) }

// OnDecided adds a hook run when a request is approved, rejected or fails.
func (s *Service) OnDecided(h Hook) { s.onDecided = append(s.onDecided, h) }

func (s *Service) action(t string) (Action, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	a, ok := s.actions[t]
	return a, ok
}

// Needed reports whether p must ask for approval before actionType: never
// for owners and admins, nor for API keys (they act with a scope the
// company granted on purpose), nor when an always-allow policy names the
// member or their role.
func (s *Service) Needed(ctx context.Context, p *principal.Principal, actionType string) (bool, error) {
	if p == nil {
		return true, nil
	}
	if p.Kind == principal.KindAPIKey || p.RoleKey == "owner" || p.RoleKey == "admin" {
		return false, nil
	}
	uid, role := p.ID, p.RoleKey
	ok, err := db.New(s.pool).ApprovalPolicyMatches(ctx, db.ApprovalPolicyMatchesParams{ActionType: actionType, UserID: &uid, RoleKey: &role})
	if err != nil {
		return false, err
	}
	return !ok, nil
}

// Request records a pending request of p for actionType in tx.
func (s *Service) Request(ctx context.Context, tx pgx.Tx, p *principal.Principal, actionType, summary string,
	payload json.RawMessage) (db.ApprovalRequest, error) {
	if _, ok := s.action(actionType); !ok {
		return db.ApprovalRequest{}, errors.New("approvals: unknown action type " + actionType)
	}
	var requester *uuid.UUID
	role, name := "", ""
	if p != nil && p.Kind == principal.KindUser {
		id := p.ID
		requester, role, name = &id, p.RoleKey, p.Name
	}
	q := db.New(tx)
	r, err := q.InsertApprovalRequest(ctx, db.InsertApprovalRequestParams{ActionType: actionType, RequesterID: requester,
		RequesterRole: role, Payload: payload, Summary: clip(summary, 500)})
	if err != nil {
		return r, err
	}
	if err := audit.Record(ctx, q, audit.Entry{Action: "approval.request", EntityType: "approval_request", EntityID: &r.ID,
		Changes: map[string]any{"action_type": actionType, "summary": r.Summary}}); err != nil {
		return r, err
	}
	for _, h := range s.onRequested {
		if err := h(ctx, tx, q, Event{Request: r, RequesterName: name}); err != nil {
			return r, err
		}
	}
	return r, nil
}

// RequestNow is Request in a transaction of its own.
func (s *Service) RequestNow(ctx context.Context, p *principal.Principal, actionType, summary string,
	payload json.RawMessage) (db.ApprovalRequest, error) {
	var out db.ApprovalRequest
	err := s.tx(ctx, func(tx pgx.Tx) error {
		var err error
		out, err = s.Request(ctx, tx, p, actionType, summary, payload)
		return err
	})
	return out, err
}

// Get returns one request: deciders see every request, others only their
// own.
func (s *Service) Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.ApprovalRequest, error) {
	r, err := db.New(s.pool).GetApprovalRequest(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !canSee(p, r)) {
		return r, apperr.NotFound("Approval request not found.")
	}
	return r, err
}

func canSee(p *principal.Principal, r db.ApprovalRequest) bool {
	return p != nil && (p.Has(PermManage) || (r.RequesterID != nil && *r.RequesterID == p.ID))
}

// ListFilter narrows List.
type ListFilter struct {
	// Mine lists only p's own requests (any member may).
	Mine   bool
	Status string
	Limit  int
	// Before is the keyset cursor (created_at, id) of the last row seen.
	Before *db.ApprovalRequest
}

// List returns requests newest first: every request for deciders, p's
// own with Mine.
func (s *Service) List(ctx context.Context, p *principal.Principal, f ListFilter) ([]db.ApprovalRequest, error) {
	if p == nil || (!f.Mine && !p.Has(PermManage)) {
		return nil, apperr.Forbidden("FORBIDDEN", "Deciding approval requests needs the approvals.manage permission")
	}
	params := db.ListApprovalRequestsParams{Lim: int32(min(max(f.Limit, 1), 200))} //nolint:gosec // bounded above
	if f.Limit == 0 {
		params.Lim = 50
	}
	if f.Status != "" {
		params.Status = &f.Status
	}
	if f.Mine {
		id := p.ID
		params.RequesterID = &id
	}
	if f.Before != nil {
		params.BeforeCreatedAt, params.BeforeID = &f.Before.CreatedAt, &f.Before.ID
	}
	return db.New(s.pool).ListApprovalRequests(ctx, params)
}

// CountPending is the number of requests waiting for a decision.
func (s *Service) CountPending(ctx context.Context) (int64, error) {
	return db.New(s.pool).CountPendingApprovalRequests(ctx)
}

// Decide approves or rejects a pending request. Approving runs the action
// as the requester (as they are now); an action that fails leaves the
// request failed with the error in its result, and the error is returned
// to the decider: never a silent success.
func (s *Service) Decide(ctx context.Context, p *principal.Principal, id uuid.UUID, approve bool, reason string) (db.ApprovalRequest, error) {
	if p == nil || !p.Has(PermManage) {
		return db.ApprovalRequest{}, apperr.Forbidden("FORBIDDEN", "Deciding approval requests needs the approvals.manage permission")
	}
	reason = strings.TrimSpace(reason)
	if utf8.RuneCountInString(reason) > maxReason {
		return db.ApprovalRequest{}, apperr.Validation("reason", "The reason is at most 1000 characters.")
	}
	status := StatusRejected
	if approve {
		status = StatusApproved
	}
	var r db.ApprovalRequest
	err := s.tx(ctx, func(tx pgx.Tx) error {
		q := db.New(tx)
		cur, err := q.GetApprovalRequestForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Approval request not found.")
		}
		if err != nil {
			return err
		}
		if cur.Status != StatusPending {
			return apperr.Conflict("CONFLICT", "This request was already "+cur.Status+".")
		}
		decider := p.ID
		var why *string
		if reason != "" {
			why = &reason
		}
		if r, err = q.DecideApprovalRequest(ctx, db.DecideApprovalRequestParams{ID: id, Status: status, DecidedBy: &decider, Reason: why}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "approval.decide", EntityType: "approval_request", EntityID: &r.ID,
			Changes: map[string]any{"action_type": r.ActionType, "status": status, "reason": reason}}); err != nil {
			return err
		}
		if approve {
			return nil // the decided hook runs with the action's outcome
		}
		return s.decided(ctx, tx, q, r, p.Name)
	})
	if err != nil || !approve {
		return r, err
	}
	result, runErr := s.run(ctx, r)
	status, body := StatusApproved, result
	if runErr != nil {
		status = StatusFailed
		body, _ = json.Marshal(map[string]any{"error": errorBody(runErr)})
	}
	err = s.tx(ctx, func(tx pgx.Tx) error {
		q := db.New(tx)
		var err error
		if r, err = q.SetApprovalRequestResult(ctx, db.SetApprovalRequestResultParams{ID: r.ID, Status: status, Result: body}); err != nil {
			return err
		}
		return s.decided(ctx, tx, q, r, p.Name)
	})
	if runErr != nil {
		if err != nil {
			s.log.ErrorContext(ctx, "approvals: record a failed action", "request", r.ID, "err", err)
		}
		return r, runErr
	}
	return r, err
}

func (s *Service) decided(ctx context.Context, tx pgx.Tx, q *db.Queries, r db.ApprovalRequest, decider string) error {
	name := ""
	if r.RequesterID != nil {
		if u, err := q.GetUserByID(ctx, *r.RequesterID); err == nil {
			name = u.Name
		}
	}
	for _, h := range s.onDecided {
		if err := h(ctx, tx, q, Event{Request: r, RequesterName: name, DeciderName: decider}); err != nil {
			return err
		}
	}
	return nil
}

// run executes an approved request's action as its requester.
func (s *Service) run(ctx context.Context, r db.ApprovalRequest) (json.RawMessage, error) {
	a, ok := s.action(r.ActionType)
	if !ok {
		return nil, errors.New("approvals: no action registered for " + r.ActionType)
	}
	if r.RequesterID == nil || s.member == nil {
		return nil, apperr.Conflict("REQUESTER_GONE", "The member who asked is no longer in the workspace.")
	}
	requester, err := s.member(ctx, *r.RequesterID)
	if err != nil {
		if _, ok := apperr.As(err); !ok {
			return nil, err
		}
		return nil, apperr.Conflict("REQUESTER_GONE", "The member who asked can no longer act in the workspace.")
	}
	return a.Execute(principal.With(ctx, requester), requester, r.Payload)
}

// errorBody is what a failed action keeps in its result.
func errorBody(err error) map[string]any {
	if e, ok := apperr.As(err); ok {
		return map[string]any{"code": e.Code, "message": e.Message}
	}
	return map[string]any{"code": "INTERNAL", "message": "The action failed."}
}

// Cancel withdraws p's own pending request.
func (s *Service) Cancel(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.ApprovalRequest, error) {
	if p == nil {
		return db.ApprovalRequest{}, apperr.NotFound("Approval request not found.")
	}
	var r db.ApprovalRequest
	err := s.tx(ctx, func(tx pgx.Tx) error {
		q := db.New(tx)
		cur, err := q.GetApprovalRequestForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && (cur.RequesterID == nil || *cur.RequesterID != p.ID)) {
			return apperr.NotFound("Approval request not found.")
		}
		if err != nil {
			return err
		}
		if cur.Status != StatusPending {
			return apperr.Conflict("CONFLICT", "This request was already "+cur.Status+".")
		}
		if r, err = q.CancelApprovalRequest(ctx, db.CancelApprovalRequestParams{ID: id, RequesterID: &p.ID}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "approval.cancel", EntityType: "approval_request", EntityID: &r.ID})
	})
	return r, err
}

func (s *Service) tx(ctx context.Context, fn func(pgx.Tx) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}
