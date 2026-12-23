package departments

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// MethodState is a routing method and whether it is on.
type MethodState struct {
	Method  string
	Enabled bool
}

// NumberRule sends a number's conversations to a department.
type NumberRule struct{ PhoneNumberID, DepartmentID uuid.UUID }

// TagRule sends contacts with a tag to a department.
type TagRule struct{ TagID, DepartmentID uuid.UUID }

// Routing are the routing settings.
type Routing struct {
	Methods     []MethodState
	NumberRules []NumberRule
	TagRules    []TagRule
	AIThreshold float64
}

// RoutingInput replaces the routing settings; a nil AIThreshold keeps it.
type RoutingInput struct {
	Methods     []MethodState
	NumberRules []NumberRule
	TagRules    []TagRule
	AIThreshold *float64
}

// orderedMethods is the full method list: the saved order (number and tag
// on before anything is saved), the rest after it, off.
func orderedMethods(rows []db.ListRoutingMethodsRow) []MethodState {
	var out []MethodState
	if len(rows) == 0 {
		for _, m := range Methods {
			out = append(out, MethodState{Method: m, Enabled: m == MethodNumber || m == MethodTag})
		}
		return out
	}
	for _, r := range rows {
		out = append(out, MethodState{Method: r.Method, Enabled: r.Enabled})
	}
	for _, m := range Methods {
		if !slices.ContainsFunc(out, func(x MethodState) bool { return x.Method == m }) {
			out = append(out, MethodState{Method: m})
		}
	}
	return out
}

func (s *Service) routing(ctx context.Context, q *db.Queries) (Routing, error) {
	methods, err := q.ListRoutingMethods(ctx)
	if err != nil {
		return Routing{}, err
	}
	out := Routing{Methods: orderedMethods(methods), NumberRules: []NumberRule{}, TagRules: []TagRule{}}
	nums, err := q.ListNumberRules(ctx)
	if err != nil {
		return Routing{}, err
	}
	for _, n := range nums {
		out.NumberRules = append(out.NumberRules, NumberRule{PhoneNumberID: n.PhoneNumberID, DepartmentID: n.DepartmentID})
	}
	tags, err := q.ListTagRules(ctx)
	if err != nil {
		return Routing{}, err
	}
	for _, t := range tags {
		out.TagRules = append(out.TagRules, TagRule{TagID: t.TagID, DepartmentID: t.DepartmentID})
	}
	st, err := s.settings(ctx, q)
	if err != nil {
		return Routing{}, err
	}
	out.AIThreshold = st.AIThreshold
	return out, nil
}

// Routing returns the routing settings.
func (s *Service) Routing(ctx context.Context) (Routing, error) {
	if err := s.Require(ctx); err != nil {
		return Routing{}, err
	}
	return s.routing(ctx, db.New(s.pool))
}

// checkRouting validates the lists against the active departments.
func checkRouting(in RoutingInput, active []db.Department) error {
	seen := map[string]bool{}
	for _, m := range in.Methods {
		if !slices.Contains(Methods, m.Method) {
			return apperr.Validation("methods", "The routing methods are number, tag, ai and external.")
		}
		if seen[m.Method] {
			return apperr.Validation("methods", "Each routing method is listed once.")
		}
		seen[m.Method] = true
	}
	isActive := func(id uuid.UUID) bool {
		return slices.ContainsFunc(active, func(d db.Department) bool { return d.ID == id })
	}
	nums := map[uuid.UUID]bool{}
	for _, r := range in.NumberRules {
		if nums[r.PhoneNumberID] {
			return apperr.Validation("number_rules", "Each number is listed once.")
		}
		nums[r.PhoneNumberID] = true
		if !isActive(r.DepartmentID) {
			return apperr.Validation("number_rules", "Rules can name active departments only.")
		}
	}
	tags := map[uuid.UUID]bool{}
	for _, r := range in.TagRules {
		if tags[r.TagID] {
			return apperr.Validation("tag_rules", "Each tag is listed once.")
		}
		tags[r.TagID] = true
		if !isActive(r.DepartmentID) {
			return apperr.Validation("tag_rules", "Rules can name active departments only.")
		}
	}
	if in.AIThreshold != nil && (*in.AIThreshold < 0 || *in.AIThreshold > 1) {
		return apperr.Validation("ai_threshold", "The AI threshold is between 0 and 1.")
	}
	return nil
}

// UpdateRouting replaces the routing settings (owners and admins).
func (s *Service) UpdateRouting(ctx context.Context, p *principal.Principal, in RoutingInput) (Routing, error) {
	if err := s.Require(ctx); err != nil {
		return Routing{}, err
	}
	if err := authorizeManage(actor{manage: p != nil && p.Has(PermManage)}); err != nil {
		return Routing{}, err
	}
	var out Routing
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		active, err := q.ActiveDepartments(ctx)
		if err != nil {
			return err
		}
		if err := checkRouting(in, active); err != nil {
			return err
		}
		if err := q.DeleteRoutingMethods(ctx); err != nil {
			return err
		}
		listed := append([]MethodState{}, in.Methods...)
		for _, m := range Methods {
			if !slices.ContainsFunc(listed, func(x MethodState) bool { return x.Method == m }) {
				listed = append(listed, MethodState{Method: m})
			}
		}
		for i, m := range listed {
			if err := q.InsertRoutingMethod(ctx, db.InsertRoutingMethodParams{Method: m.Method, Pos: int32(i), Enabled: m.Enabled}); err != nil { //nolint:gosec // G115: four methods
				return err
			}
		}
		if err := q.DeleteNumberRules(ctx); err != nil {
			return err
		}
		for _, r := range in.NumberRules {
			if err := q.InsertNumberRule(ctx, db.InsertNumberRuleParams{PhoneNumberID: r.PhoneNumberID, DepartmentID: r.DepartmentID}); err != nil {
				return unknownRef(err)
			}
		}
		if err := q.DeleteTagRules(ctx); err != nil {
			return err
		}
		for i, r := range in.TagRules {
			if err := q.InsertTagRule(ctx, db.InsertTagRuleParams{TagID: r.TagID, DepartmentID: r.DepartmentID, Pos: int32(i)}); err != nil { //nolint:gosec // G115: at most 500 rules
				return unknownRef(err)
			}
		}
		changes := map[string]any{"methods": listed, "number_rules": len(in.NumberRules), "tag_rules": len(in.TagRules)}
		if in.AIThreshold != nil {
			cur, err := s.settings(ctx, q)
			if err != nil {
				return err
			}
			if _, err := q.UpsertDepartmentSettings(ctx, db.UpsertDepartmentSettingsParams{TransferVisibility: cur.TransferVisibility,
				AiThreshold: *in.AIThreshold, SetupCompletedAt: cur.SetupCompletedAt, AiReplyChoice: cur.AIReplyChoice}); err != nil {
				return err
			}
			changes["ai_threshold"] = *in.AIThreshold
		}
		if out, err = s.routing(ctx, q); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "department.routing", EntityType: "department_settings", Changes: changes})
	})
	return out, err
}

// unknownRef turns a foreign key violation of a rule into a 422.
func unknownRef(err error) error {
	var pe *pgconn.PgError
	if errors.As(err, &pe) && pe.Code == "23503" {
		return apperr.Validation("rules", "A rule names an unknown number or tag.")
	}
	return err
}

// ReplyDepartmentCheck validates a campaign's reply department: Departments
// mode runs and the department is active.
func (s *Service) ReplyDepartmentCheck(ctx context.Context, id uuid.UUID) error {
	mode, err := s.Mode(ctx)
	if err != nil {
		return err
	}
	if !mode {
		e := apperr.Validation("reply_department_id", "Replies go to a department only while Departments mode runs.")
		e.Details = []apperr.Detail{{Field: "reply_department_id", Code: "extension_inactive", Message: e.Message}}
		return e
	}
	d, err := db.New(s.pool).GetDepartment(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && d.Status != StatusActive) {
		return apperr.Validation("reply_department_id", "Rules can name active departments only.")
	}
	return err
}
