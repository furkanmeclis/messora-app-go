package departments

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// CodeInUse answers a delete of a department that held something.
const CodeInUse = "DEPARTMENT_IN_USE"

// ArchiveResult is an archived department and what moved to the target.
type ArchiveResult struct {
	Department    Department
	Conversations int
	Tickets       int
}

// Archive archives a department (departments spec D19, owners and
// admins). Its open conversations and tickets that are not closed move to
// target (transfer rows of kind "archive", ticket events "archive_moved"),
// its number and tag rules name target, and a default department hands
// the default to target. Without target only a department with nothing
// open that is not the default is archived. Memberships, closed work and
// reports keep the archived department.
func (s *Service) Archive(ctx context.Context, p *principal.Principal, id uuid.UUID, target *uuid.UUID) (ArchiveResult, error) {
	if err := s.Require(ctx); err != nil {
		return ArchiveResult{}, err
	}
	var res ArchiveResult
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		a, err := actorFor(ctx, q, p, &id)
		if err != nil {
			return err
		}
		if err := authorizeManage(a); err != nil {
			return err
		}
		cur, err := q.GetDepartmentForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return notFound()
		}
		if err != nil {
			return err
		}
		if cur.Status != StatusActive {
			return apperr.Conflict(CodeArchived, "The department is already archived.")
		}
		if target == nil {
			if _, err := archive(ctx, q, cur); err != nil {
				return err
			}
		} else {
			if err := s.moveAway(ctx, tx, q, p, cur, *target, &res); err != nil {
				return err
			}
		}
		if res.Department, err = s.load(ctx, q, p, id); err != nil {
			return err
		}
		changes := map[string]any{"conversations": res.Conversations, "tickets": res.Tickets}
		if target != nil {
			changes["target_department_id"] = *target
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "department.archive", EntityType: "department", EntityID: &id, Changes: changes}); err != nil {
			return err
		}
		return s.emit(ctx, tx, webhooks.TypeDepartmentArchived, res.Department, []string{"status"})
	})
	return res, mapErr(err)
}

// moveAway hands cur's open work, rules and default to target and
// archives cur.
func (s *Service) moveAway(ctx context.Context, tx pgx.Tx, q *db.Queries, p *principal.Principal, cur db.Department, target uuid.UUID,
	res *ArchiveResult) error {
	if target == cur.ID {
		return apperr.Validation("target_department_id", "Choose another, active department.")
	}
	to, err := q.GetDepartmentForUpdate(ctx, target)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && to.Status != StatusActive) {
		return apperr.Validation("target_department_id", "Choose another, active department.")
	}
	if err != nil {
		return err
	}
	if cur.IsDefault {
		if err := q.ClearDefaultDepartment(ctx, to.ID); err != nil {
			return err
		}
		if _, err := q.SetDefaultDepartment(ctx, to.ID); err != nil {
			return err
		}
		out, err := s.load(ctx, q, p, to.ID)
		if err != nil {
			return err
		}
		if err := s.emit(ctx, tx, webhooks.TypeDepartmentUpdated, out, []string{"is_default"}); err != nil {
			return err
		}
	}
	act := ActorOf(p)
	convs, err := q.OpenConversationsOfDepartment(ctx, &cur.ID)
	if err != nil {
		return err
	}
	for _, c := range convs {
		reason := "archive"
		updated, err := q.MoveConversationToDepartment(ctx, db.MoveConversationToDepartmentParams{ID: c.ID, DepartmentID: &to.ID, RoutingReason: &reason})
		if err != nil {
			return err
		}
		detail, _ := json.Marshal(map[string]any{"archived_department_id": cur.ID})
		if _, err := q.InsertConversationTransfer(ctx, db.InsertConversationTransferParams{ConversationID: c.ID, ContactID: c.ContactID,
			Kind: "archive", FromDepartmentID: &cur.ID, ToDepartmentID: &to.ID, Reason: "archive", ActorType: act.Type, ActorID: act.ID,
			Result: "done", Detail: detail}); err != nil {
			return err
		}
		for _, h := range s.transferHooks {
			if err := h(ctx, tx, q, updated, to.ID); err != nil {
				return err
			}
		}
		if err := realtime.PublishConversationChange(ctx, tx, c, updated); err != nil {
			return err
		}
		res.Conversations++
	}
	tickets, err := q.OpenTicketsOfDepartment(ctx, &cur.ID)
	if err != nil {
		return err
	}
	for _, t := range tickets {
		if err := q.MoveTicketToDepartment(ctx, db.MoveTicketToDepartmentParams{ID: t.ID, DepartmentID: &to.ID}); err != nil {
			return err
		}
		data, _ := json.Marshal(map[string]any{"from_department_id": cur.ID, "to_department_id": to.ID})
		if _, err := q.InsertTicketEvent(ctx, db.InsertTicketEventParams{TicketID: t.ID, Kind: "archive_moved", ActorType: act.Type,
			ActorID: act.ID, Data: data}); err != nil {
			return err
		}
		res.Tickets++
	}
	if err := q.MoveDepartmentRules(ctx, db.MoveDepartmentRulesParams{DepartmentID: cur.ID, TargetID: to.ID}); err != nil {
		return err
	}
	_, err = q.ArchiveDepartment(ctx, cur.ID)
	return err
}

// Restore makes an archived department active again (owners and admins);
// what moved away at the archive stays where it went.
func (s *Service) Restore(ctx context.Context, p *principal.Principal, id uuid.UUID) (Department, error) {
	if err := s.Require(ctx); err != nil {
		return Department{}, err
	}
	var out Department
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		a, err := actorFor(ctx, q, p, &id)
		if err != nil {
			return err
		}
		if err := authorizeManage(a); err != nil {
			return err
		}
		cur, err := q.GetDepartmentForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return notFound()
		}
		if err != nil {
			return err
		}
		if cur.Status == StatusArchived {
			if _, err := q.RestoreDepartment(ctx, id); err != nil {
				return err
			}
		}
		if out, err = s.load(ctx, q, p, id); err != nil || cur.Status != StatusArchived {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "department.restore", EntityType: "department", EntityID: &id}); err != nil {
			return err
		}
		return s.emit(ctx, tx, webhooks.TypeDepartmentUpdated, out, []string{"status"})
	})
	return out, mapErr(err)
}

// Delete removes a department for good, only when it never held anything:
// no conversation, transfer, message, access grant or ticket names it
// (409 DEPARTMENT_IN_USE otherwise; archive it instead). The default
// department is never deleted.
func (s *Service) Delete(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	if err := s.Require(ctx); err != nil {
		return err
	}
	return mapErr(s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		a, err := actorFor(ctx, q, p, &id)
		if err != nil {
			return err
		}
		if err := authorizeManage(a); err != nil {
			return err
		}
		cur, err := q.GetDepartmentForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return notFound()
		}
		if err != nil {
			return err
		}
		if cur.IsDefault {
			return apperr.Conflict("DEPARTMENT_IS_DEFAULT", "The default department cannot be deleted; make another one the default first.")
		}
		n, err := q.DeleteDepartmentIfUnused(ctx, id)
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.Conflict(CodeInUse, "The department has held conversations or tickets; archive it instead.")
		}
		return audit.Record(ctx, q, audit.Entry{Action: "department.delete", EntityType: "department", EntityID: &id,
			Changes: map[string]any{"code": cur.Code, "name": cur.Name}})
	}))
}

// ArchiveDepartment implements api.ServerInterface.
func (h *Handler) ArchiveDepartment(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	var req api.ArchiveDepartmentRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	res, err := h.svc.Archive(r.Context(), principal.From(r.Context()), id, req.TargetDepartmentId)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.ArchiveDepartmentResult{Department: ToAPI(res.Department), MovedConversations: res.Conversations,
		MovedTickets: res.Tickets})
}

// RestoreDepartment implements api.ServerInterface.
func (h *Handler) RestoreDepartment(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	d, err := h.svc.Restore(r.Context(), principal.From(r.Context()), id)
	h.write(w, r, http.StatusOK, d, err)
}

// DeleteDepartment implements api.ServerInterface.
func (h *Handler) DeleteDepartment(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	if err := h.svc.Delete(r.Context(), principal.From(r.Context()), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
