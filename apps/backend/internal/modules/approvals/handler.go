package approvals

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the approval operations.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

// names resolves member names, once per member.
type names struct {
	q     *db.Queries
	ctx   context.Context
	cache map[uuid.UUID]string
}

func (n *names) of(id uuid.UUID) string {
	if v, ok := n.cache[id]; ok {
		return v
	}
	v := ""
	if u, err := n.q.GetUserByID(n.ctx, id); err == nil {
		v = u.Name
	}
	n.cache[id] = v
	return v
}

func (s *Service) names(ctx context.Context) *names {
	return &names{q: db.New(s.pool), ctx: ctx, cache: map[uuid.UUID]string{}}
}

// ToAPI is a request as the API shows it.
func (s *Service) ToAPI(ctx context.Context, r db.ApprovalRequest) (api.ApprovalRequest, error) {
	return requestToAPI(r, s.names(ctx)), nil
}

func requestToAPI(r db.ApprovalRequest, n *names) api.ApprovalRequest {
	out := api.ApprovalRequest{Id: r.ID, ActionType: api.ApprovalActionType(r.ActionType), Status: api.ApprovalStatus(r.Status),
		Summary: r.Summary, Reason: r.Reason, DecidedAt: r.DecidedAt, CreatedAt: r.CreatedAt}
	out.Requester.Id = r.RequesterID
	if r.RequesterID != nil {
		out.Requester.Name = n.of(*r.RequesterID)
	}
	if r.DecidedBy != nil {
		out.DecidedBy = &api.UserRef{Id: *r.DecidedBy, Name: n.of(*r.DecidedBy)}
	}
	if len(r.Result) > 0 {
		var m map[string]any
		if json.Unmarshal(r.Result, &m) == nil {
			out.Result = &m
		}
	}
	return out
}

func policyToAPI(p db.ApprovalPolicy, n *names) api.ApprovalPolicy {
	out := api.ApprovalPolicy{Id: p.ID, ActionType: api.ApprovalActionType(p.ActionType),
		SubjectType: api.ApprovalPolicySubjectType(p.SubjectType), RoleKey: p.RoleKey, CreatedAt: p.CreatedAt}
	if p.UserID != nil {
		out.User = &api.UserRef{Id: *p.UserID, Name: n.of(*p.UserID)}
	}
	return out
}

func encodeCursor(at time.Time, id uuid.UUID) string {
	return base64.RawURLEncoding.EncodeToString([]byte(at.UTC().Format(time.RFC3339Nano) + "|" + id.String()))
}

func decodeCursor(c string) (time.Time, uuid.UUID, bool) {
	raw, err := base64.RawURLEncoding.DecodeString(c)
	if err != nil {
		return time.Time{}, uuid.Nil, false
	}
	a, b, ok := strings.Cut(string(raw), "|")
	if !ok {
		return time.Time{}, uuid.Nil, false
	}
	at, err := time.Parse(time.RFC3339Nano, a)
	if err != nil {
		return time.Time{}, uuid.Nil, false
	}
	id, err := uuid.Parse(b)
	return at, id, err == nil
}

// ListApprovalRequests implements api.ServerInterface.
func (h *Handler) ListApprovalRequests(w http.ResponseWriter, r *http.Request, params api.ListApprovalRequestsParams) {
	f := ListFilter{Mine: params.Mine != nil && *params.Mine, Limit: 50}
	if params.Status != nil {
		f.Status = string(*params.Status)
	}
	if params.Limit != nil {
		f.Limit = *params.Limit
	}
	if params.Cursor != nil && *params.Cursor != "" {
		at, id, ok := decodeCursor(*params.Cursor)
		if !ok {
			httpx.WriteError(w, r, apperr.Validation("cursor", "Invalid cursor."), h.log)
			return
		}
		f.Before = &db.ApprovalRequest{CreatedAt: at, ID: id}
	}
	rows, err := h.svc.List(r.Context(), principal.From(r.Context()), f)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	n := h.svc.names(r.Context())
	out := make([]api.ApprovalRequest, len(rows))
	for i, row := range rows {
		out[i] = requestToAPI(row, n)
	}
	next := ""
	if len(rows) == f.Limit && len(rows) > 0 {
		last := rows[len(rows)-1]
		next = encodeCursor(last.CreatedAt, last.ID)
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// GetApprovalRequest implements api.ServerInterface.
func (h *Handler) GetApprovalRequest(w http.ResponseWriter, r *http.Request, id api.ApprovalId) {
	row, err := h.svc.Get(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, requestToAPI(row, h.svc.names(r.Context())))
}

// DecideApprovalRequest implements api.ServerInterface.
func (h *Handler) DecideApprovalRequest(w http.ResponseWriter, r *http.Request, id api.ApprovalId) {
	var in api.ApprovalDecisionInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	reason := ""
	if in.Reason != nil {
		reason = *in.Reason
	}
	row, err := h.svc.Decide(r.Context(), principal.From(r.Context()), id, in.Approve, reason)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, requestToAPI(row, h.svc.names(r.Context())))
}

// CancelApprovalRequest implements api.ServerInterface.
func (h *Handler) CancelApprovalRequest(w http.ResponseWriter, r *http.Request, id api.ApprovalId) {
	row, err := h.svc.Cancel(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, requestToAPI(row, h.svc.names(r.Context())))
}

// ListApprovalPolicies implements api.ServerInterface.
func (h *Handler) ListApprovalPolicies(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.Policies(r.Context(), principal.From(r.Context()), "")
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	n := h.svc.names(r.Context())
	out := make([]api.ApprovalPolicy, len(rows))
	for i, row := range rows {
		out[i] = policyToAPI(row, n)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateApprovalPolicy implements api.ServerInterface.
func (h *Handler) CreateApprovalPolicy(w http.ResponseWriter, r *http.Request) {
	var in api.ApprovalPolicyInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	sub := PolicySubject{UserID: in.UserId}
	if in.RoleKey != nil {
		sub.RoleKey = string(*in.RoleKey)
	}
	row, err := h.svc.SetPolicy(r.Context(), principal.From(r.Context()), string(in.ActionType), sub)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, policyToAPI(row, h.svc.names(r.Context())))
}

// DeleteApprovalPolicy implements api.ServerInterface.
func (h *Handler) DeleteApprovalPolicy(w http.ResponseWriter, r *http.Request, id api.ApprovalPolicyId) {
	if err := h.svc.RemovePolicy(r.Context(), principal.From(r.Context()), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}
