package departments

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Setup completion (D27): finishing the wizard starts Departments mode and
// places the open conversations that have no department by the number and
// tag rules, the rest in the default department. AI and the external
// classifier never run here (a backlog would spend credits and hit the
// classifier all at once); closed conversations stay as they are.

// TypeBackfill places the rest of the open conversations after the first
// batch the setup endpoint placed.
const TypeBackfill = "departments:backfill"

// BackfillBatch is how many conversations one batch places.
const BackfillBatch = 500

// BackfillResult counts the conversations a backfill placed, by reason.
type BackfillResult struct {
	Placed   int
	ByReason map[string]int
	// More reports conversations left after the batch.
	More bool
}

// backfillMethods keeps the methods a backfill may use: number and tag.
func backfillMethods(methods []Method) []Method {
	return slices.DeleteFunc(slices.Clone(methods), func(m Method) bool {
		return m.Kind() != MethodNumber && m.Kind() != MethodTag
	})
}

// Backfill places up to limit open conversations without a department
// (limit 0: all of them). It does nothing outside Departments mode.
func (r *Router) Backfill(ctx context.Context, limit int) (BackfillResult, error) {
	res := BackfillResult{ByReason: map[string]int{MethodNumber: 0, MethodTag: 0, ReasonDefault: 0}}
	q := db.New(r.s.pool)
	if mode, err := r.s.modeTx(ctx, q); err != nil || !mode {
		return res, err
	}
	methods, err := r.enabled(ctx, q)
	if err != nil {
		return res, err
	}
	methods = backfillMethods(methods)
	after := uuid.Nil
	for {
		size := BackfillBatch
		if limit > 0 {
			size = min(size, limit-res.Placed)
		}
		if size <= 0 {
			n, err := q.CountUnplacedOpenConversations(ctx)
			res.More = n > 0
			return res, err
		}
		convs, err := q.ListUnplacedOpenConversations(ctx, db.ListUnplacedOpenConversationsParams{AfterID: after, Lim: int32(size)})
		if err != nil || len(convs) == 0 {
			return res, err
		}
		for _, c := range convs {
			after = c.ID
			reason, err := r.backfillOne(ctx, methods, c.ID)
			if err != nil {
				return res, err
			}
			if reason != "" {
				res.Placed++
				res.ByReason[reason]++
			}
		}
		if len(convs) < size {
			return res, nil
		}
	}
}

// backfillOne places one conversation; reason is empty when it was placed
// or closed meanwhile.
func (r *Router) backfillOne(ctx context.Context, methods []Method, id uuid.UUID) (string, error) {
	var reason string
	err := r.s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockConversationForRouting(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil || c.Status == "closed" || c.DepartmentID != nil || c.RoutingState == "pending" {
			return err
		}
		in, def, err := r.input(ctx, q, c, uuid.Nil)
		if err != nil {
			return err
		}
		d, _ := chain(ctx, q, methods, in, def, "")
		d.Detail["backfill"] = true
		if c.AssigneeID != nil {
			// Setting up never takes a conversation away from who has it:
			// without a rule it goes to a department of theirs, if any.
			d.KeepAssignee = true
			if d.Reason == ReasonDefault {
				own, err := q.PreferredDepartmentOfMember(ctx, db.PreferredDepartmentOfMemberParams{UserID: *c.AssigneeID, PreferredID: d.DepartmentID})
				switch {
				case errors.Is(err, pgx.ErrNoRows):
				case err != nil:
					return err
				case own != d.DepartmentID:
					d.DepartmentID, d.Reason = own, "manual"
				}
			}
		}
		if _, err := r.place(ctx, tx, q, c, d); err != nil {
			return err
		}
		reason = d.Reason
		return nil
	})
	return reason, err
}

// HandleBackfill runs task TypeBackfill: every open conversation still
// without a department.
func (r *Router) HandleBackfill(ctx context.Context, _ []byte) error {
	_, err := r.Backfill(ctx, 0)
	return err
}

// SetupInput finishes the setup wizard.
type SetupInput struct {
	DefaultDepartmentID uuid.UUID
	AIReply             string
}

// SetupState is the setup's progress.
type SetupState struct {
	CompletedAt *time.Time
	Pending     int64
	Placed      int64
}

// Setup returns when the setup was finished and how far the backfill is.
func (s *Service) Setup(ctx context.Context) (SetupState, error) {
	if err := s.Require(ctx); err != nil {
		return SetupState{}, err
	}
	q := db.New(s.pool)
	st, err := s.settings(ctx, q)
	if err != nil {
		return SetupState{}, err
	}
	out := SetupState{CompletedAt: st.SetupCompletedAt}
	if out.Pending, err = q.CountUnplacedOpenConversations(ctx); err != nil {
		return out, err
	}
	out.Placed, err = q.CountBackfilledConversations(ctx)
	return out, err
}

// CompleteSetup finishes the setup wizard (owners and admins): the default
// department, the AI reply choice, Departments mode on, and the first
// backfill batch; the rest goes on in task TypeBackfill.
func (s *Service) CompleteSetup(ctx context.Context, p *principal.Principal, in SetupInput) (BackfillResult, error) {
	if err := s.Require(ctx); err != nil {
		return BackfillResult{}, err
	}
	if err := authorizeManage(actor{manage: p != nil && p.Has(PermManage)}); err != nil {
		return BackfillResult{}, err
	}
	if in.AIReply != "on" && in.AIReply != "off" {
		return BackfillResult{}, apperr.Validation("ai_reply", "The AI reply choice is on or off.")
	}
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		d, err := q.GetDepartment(ctx, in.DefaultDepartmentID)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && d.Status != StatusActive) {
			return apperr.Validation("default_department_id", "The default department must be an active department.")
		}
		if err != nil {
			return err
		}
		if !d.IsDefault {
			if _, err := q.SetDefaultDepartment(ctx, d.ID); err != nil {
				return err
			}
		}
		cur, err := s.settings(ctx, q)
		if err != nil {
			return err
		}
		completed := cur.SetupCompletedAt
		if completed == nil {
			now := s.now().UTC()
			completed = &now
		}
		if _, err := q.UpsertDepartmentSettings(ctx, db.UpsertDepartmentSettingsParams{TransferVisibility: cur.TransferVisibility,
			AiThreshold: cur.AIThreshold, SetupCompletedAt: completed, AiReplyChoice: &in.AIReply}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "department.setup_complete", EntityType: "department_settings",
			Changes: map[string]any{"default_department_id": d.ID, "ai_reply": in.AIReply}})
	})
	if err != nil || s.router == nil {
		return BackfillResult{ByReason: map[string]int{MethodNumber: 0, MethodTag: 0, ReasonDefault: 0}}, err
	}
	res, err := s.router.Backfill(ctx, BackfillBatch)
	if err != nil || !res.More {
		return res, err
	}
	_, err = outbox.Write(ctx, s.pool, outbox.TaskTopic(TypeBackfill), map[string]any{}, 0)
	return res, err
}
