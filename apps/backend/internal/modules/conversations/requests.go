package conversations

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// What customers asked for in a period: what they tapped, why a person had to
// take over, and the needs noted then. Only what is stored is counted; free
// text is listed, never grouped.

const (
	requestsMaxRange = 93 * 24 * time.Hour
	requestsChoices  = 50
)

// Requests is what customers asked for in the conversations p may read.
type Requests struct {
	Customers, ChoiceCount, NeedCount int64
	Choices                           []db.CustomerChoicesRow
	Reasons                           []db.HandoverReasonsRow
	Needs                             []db.CustomerNeedsRow
}

// Requests reads what customers asked for in [from, to); limit bounds the
// needs, which go on before the cursor.
func (s *Service) Requests(ctx context.Context, p *principal.Principal, from, to time.Time, before *uuid.UUID, limit int) (Requests, error) {
	var out Requests
	if !from.Before(to) || to.Sub(from) > requestsMaxRange {
		return out, apperr.Validation("to", "The range is up to 93 days and ends after it starts.")
	}
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil || !v.CanRead {
		return out, err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return out, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, "SET LOCAL statement_timeout = '10s'"); err != nil {
		return out, err
	}
	q, mine, numbers := s.q.WithTx(tx), v.SQLDepartments(), p.OpenNumbers()
	read := func() error {
		var err error
		if out.Customers, err = q.CountWritingCustomers(ctx, db.CountWritingCustomersParams{FromAt: from, ToAt: to, SeeAll: v.SeesAll,
			ViewerID: v.UserID, DeptMode: v.DeptMode, MyDepartments: mine, Numbers: numbers}); err != nil {
			return err
		}
		if out.Choices, err = q.CustomerChoices(ctx, db.CustomerChoicesParams{FromAt: from, ToAt: to, SeeAll: v.SeesAll,
			ViewerID: v.UserID, DeptMode: v.DeptMode, MyDepartments: mine, Numbers: numbers, Lim: requestsChoices}); err != nil {
			return err
		}
		if out.Reasons, err = q.HandoverReasons(ctx, db.HandoverReasonsParams{FromAt: from, ToAt: to, SeeAll: v.SeesAll,
			ViewerID: v.UserID, DeptMode: v.DeptMode, MyDepartments: mine, Numbers: numbers}); err != nil {
			return err
		}
		out.Needs, err = q.CustomerNeeds(ctx, db.CustomerNeedsParams{FromAt: from, ToAt: to, SeeAll: v.SeesAll,
			ViewerID: v.UserID, DeptMode: v.DeptMode, MyDepartments: mine, Numbers: numbers, BeforeID: before, Lim: int32(min(limit, 201))}) //nolint:gosec // bounded
		return err
	}
	err = read()
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "57014" {
		return out, &apperr.Error{Status: http.StatusConflict, Code: "REQUESTS_TOO_SLOW", Message: "This takes too long. Choose a shorter period."}
	}
	if err != nil {
		return out, err
	}
	if len(out.Choices) > 0 {
		out.ChoiceCount = out.Choices[0].Choices
	}
	for _, r := range out.Reasons {
		out.NeedCount += r.Needs
	}
	return out, nil
}

// GetCustomerRequests implements api.ServerInterface.
func (h *Handler) GetCustomerRequests(w http.ResponseWriter, r *http.Request, p api.GetCustomerRequestsParams) {
	cursor, err := parseCursor(p.Cursor)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	limit := limitOf(p.Limit)
	x, err := h.svc.Requests(r.Context(), principal.From(r.Context()), p.From, p.To, cursor, limit+1)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	next := ""
	if len(x.Needs) > limit {
		x.Needs = x.Needs[:limit]
		next = x.Needs[limit-1].ID.String()
	}
	out := api.CustomerRequests{From: p.From, To: p.To, Customers: x.Customers, ChoiceCount: x.ChoiceCount, NeedCount: x.NeedCount,
		Choices: make([]api.CustomerChoice, len(x.Choices)), Reasons: make([]api.CustomerRequestReason, len(x.Reasons)),
		Needs: make([]api.CustomerNeed, len(x.Needs))}
	for i, c := range x.Choices {
		out.Choices[i] = api.CustomerChoice{Text: c.Text, Taps: c.Taps, Customers: c.Customers}
	}
	for i, c := range x.Reasons {
		out.Reasons[i] = api.CustomerRequestReason{Reason: api.HandoffReason(c.Reason), Count: c.Handovers}
	}
	for i, n := range x.Needs {
		out.Needs[i] = api.CustomerNeed{ConversationId: n.ConversationID, Need: n.DetectedNeed, Reason: api.HandoffReason(n.Reason), At: n.CreatedAt}
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}
