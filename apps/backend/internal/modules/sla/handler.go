package sla

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// KeySLA is the extension the endpoints need.
const KeySLA = "departments-sla"

// Access resolves what the caller may read: a conversation (its last
// customer message) and a ticket (its conversation). Both answer 404 for
// what the caller may not see.
type Access struct {
	Conversation func(ctx context.Context, p *principal.Principal, id uuid.UUID) (lastInbound *time.Time, err error)
	Ticket       func(ctx context.Context, p *principal.Principal, id uuid.UUID) (conversation *uuid.UUID, err error)
}

// Handler serves the SLA endpoints.
type Handler struct {
	svc     *Service
	require func(ctx context.Context, key string) error
	access  Access
	log     *slog.Logger
}

// NewHandler returns the handler; require answers 403
// EXTENSION_NOT_ACTIVE unless the extension is active.
func NewHandler(svc *Service, require func(ctx context.Context, key string) error, access Access, log *slog.Logger) *Handler {
	return &Handler{svc: svc, require: require, access: access, log: log}
}

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

func (h *Handler) gate(w http.ResponseWriter, r *http.Request) bool {
	if err := h.require(r.Context(), KeySLA); err != nil {
		h.fail(w, r, err)
		return false
	}
	return true
}

func i32(v *int) *int32 {
	if v == nil {
		return nil
	}
	n := int32(*v) //nolint:gosec // bounded by the spec (at most 525600)
	return &n
}

func ints(v *int32) *int {
	if v == nil {
		return nil
	}
	n := int(*v)
	return &n
}

func policiesToAPI(rows []db.SlaPolicy) []api.SLAPolicy {
	out := make([]api.SLAPolicy, len(rows))
	for i, p := range rows {
		out[i] = api.SLAPolicy{FirstResponseMinutes: ints(p.FirstResponseMinutes), NextResponseMinutes: ints(p.NextResponseMinutes),
			ResolutionMinutes: ints(p.ResolutionMinutes), WarnBeforeMinutes: int(p.WarnBeforeMinutes)}
		if p.TicketPriority != nil {
			tp := api.TicketPriority(*p.TicketPriority)
			out[i].TicketPriority = &tp
		}
	}
	return out
}

func (s *Service) department(ctx context.Context, id uuid.UUID) error {
	if _, err := s.q.GetDepartment(ctx, id); errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Department not found")
	} else if err != nil {
		return err
	}
	return nil
}

// ListSLAPolicies implements api.ServerInterface.
func (h *Handler) ListSLAPolicies(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	if !h.gate(w, r) {
		return
	}
	if err := h.svc.department(r.Context(), id); err != nil {
		h.fail(w, r, err)
		return
	}
	rows, err := h.svc.q.ListSLAPolicies(r.Context(), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, policiesToAPI(rows))
}

// SetPolicies replaces a department's targets.
func (s *Service) SetPolicies(ctx context.Context, department uuid.UUID, in []api.SLAPolicy) ([]db.SlaPolicy, error) {
	if len(in) > 5 {
		return nil, apperr.Validation("policies", "At most 5 targets: one per ticket priority and one without.")
	}
	seen := map[string]bool{}
	for _, p := range in {
		key := ""
		if p.TicketPriority != nil {
			if !p.TicketPriority.Valid() {
				return nil, apperr.Validation("policies.ticket_priority", "The priority is low, normal, high or urgent.")
			}
			key = string(*p.TicketPriority)
		}
		if seen[key] {
			return nil, apperr.Validation("policies.ticket_priority", "Each ticket priority has at most one target row.")
		}
		seen[key] = true
		for _, m := range []*int{p.FirstResponseMinutes, p.NextResponseMinutes, p.ResolutionMinutes} {
			if m != nil && (*m < 1 || *m > 525600) {
				return nil, apperr.Validation("policies", "A target is 1 to 525600 minutes.")
			}
		}
		if p.WarnBeforeMinutes < 0 || p.WarnBeforeMinutes > 10080 {
			return nil, apperr.Validation("policies.warn_before_minutes", "The warning comes 0 to 10080 minutes before the target.")
		}
	}
	var out []db.SlaPolicy
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if _, err := q.GetDepartment(ctx, department); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Department not found")
		} else if err != nil {
			return err
		}
		if err := q.DeleteSLAPolicies(ctx, department); err != nil {
			return err
		}
		for _, p := range in {
			var prio *string
			if p.TicketPriority != nil {
				v := string(*p.TicketPriority)
				prio = &v
			}
			row, err := q.InsertSLAPolicy(ctx, db.InsertSLAPolicyParams{DepartmentID: department, TicketPriority: prio,
				FirstResponseMinutes: i32(p.FirstResponseMinutes), NextResponseMinutes: i32(p.NextResponseMinutes),
				ResolutionMinutes: i32(p.ResolutionMinutes), WarnBeforeMinutes: int32(p.WarnBeforeMinutes)}) //nolint:gosec // checked above
			if err != nil {
				return err
			}
			out = append(out, row)
		}
		return nil
	})
	return out, err
}

// SetSLAPolicies implements api.ServerInterface.
func (h *Handler) SetSLAPolicies(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	if !h.gate(w, r) {
		return
	}
	var body api.SetSLAPoliciesRequest
	if err := httpx.Decode(r, &body); err != nil {
		h.fail(w, r, err)
		return
	}
	rows, err := h.svc.SetPolicies(r.Context(), id, body.Policies)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, policiesToAPI(rows))
}

func clocksToAPI(rows []db.SlaClock) []api.SLAClock {
	out := make([]api.SLAClock, len(rows))
	for i, k := range rows {
		out[i] = api.SLAClock{Id: k.ID, Kind: api.SLAClockKind(k.Kind), State: api.SLAClockState(k.State), TargetMinutes: int(k.TargetMinutes),
			StartedAt: k.StartedAt, DueAt: k.DueAt, Breached: k.BreachedAt != nil, BreachedAt: k.BreachedAt, MetAt: k.MetAt}
	}
	return out
}

// window is the customer's service window after their last message.
func (s *Service) window(last *time.Time) *api.ServiceWindow {
	if last == nil {
		return &api.ServiceWindow{Open: false}
	}
	exp := last.Add(24 * time.Hour)
	return &api.ServiceWindow{Open: s.now().Before(exp), ExpiresAt: &exp}
}

// GetConversationSLA implements api.ServerInterface.
func (h *Handler) GetConversationSLA(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	if !h.gate(w, r) {
		return
	}
	last, err := h.access.Conversation(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	clocks, err := h.svc.Clocks(r.Context(), "conversation", id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.SLAStatus{Clocks: clocksToAPI(clocks), Window: h.svc.window(last)})
}

// GetTicketSLA implements api.ServerInterface.
func (h *Handler) GetTicketSLA(w http.ResponseWriter, r *http.Request, id api.TicketId) {
	if !h.gate(w, r) {
		return
	}
	p := principal.From(r.Context())
	conv, err := h.access.Ticket(r.Context(), p, id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	clocks, err := h.svc.Clocks(r.Context(), "ticket", id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.SLAStatus{Clocks: clocksToAPI(clocks)}
	if conv != nil {
		if c, err := h.svc.q.GetConversation(r.Context(), *conv); err == nil {
			out.Window = h.svc.window(c.LastInboundAt)
		}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetSLAReport implements api.ServerInterface.
func (h *Handler) GetSLAReport(w http.ResponseWriter, r *http.Request, p api.GetSLAReportParams) {
	if !h.gate(w, r) {
		return
	}
	if !p.To.After(p.From) || p.To.Sub(p.From) > 93*24*time.Hour {
		h.fail(w, r, apperr.Validation("to", "The range ends after it starts and spans at most 93 days."))
		return
	}
	zone := "UTC"
	if l := h.svc.loc(r.Context()); l != nil {
		zone = l.String()
	}
	rows, err := h.svc.q.SLABreachReport(r.Context(), db.SLABreachReportParams{TimeZone: zone, FromAt: &p.From, UntilAt: &p.To})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.SLAReportRow, 0, len(rows))
	for _, row := range rows {
		day, err := time.Parse(time.DateOnly, row.Day)
		if err != nil {
			continue
		}
		out = append(out, api.SLAReportRow{Day: openapi_types.Date{Time: day}, DepartmentId: row.DepartmentID, AssigneeId: row.AssigneeID, Breaches: row.Breaches})
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
