package departments

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/presence"
	"github.com/furkanmeclis/messora-app-go/internal/modules/sla"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Permissions of the package (migration 00181).
const (
	PermRead   = "departments.read"
	PermManage = "departments.manage"
)

// Department roles of a membership.
const (
	RoleLead   = "lead"
	RoleMember = "member"
)

// Department statuses.
const (
	StatusActive   = "active"
	StatusArchived = "archived"
)

// Error codes of the package (the calls spell them out, so the panel's
// translation check finds them).
const (
	CodeLeadNotAllowed  = "DEPARTMENT_LEAD_NOT_ALLOWED"
	CodeLastLead        = "DEPARTMENT_LAST_LEAD"
	CodeCodeTaken       = "DEPARTMENT_CODE_TAKEN"
	CodeIsDefault       = "DEPARTMENT_IS_DEFAULT"
	CodeArchived        = "DEPARTMENT_ARCHIVED"
	CodeHasOpen         = "DEPARTMENT_HAS_OPEN_CONVERSATIONS"
	CodeDefaultRequired = "DEPARTMENT_DEFAULT_REQUIRED"
)

var (
	assignmentModes = []string{"pool", "round_robin", "least_busy"}
	reopenRules     = []string{"window", "same", "reroute"}
	codePattern     = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{1,31}$`)
)

// Service manages departments, their members and the package's settings.
type Service struct {
	pool *pgxpool.Pool
	gate Gate
	// transferHooks run in a done transfer's transaction.
	transferHooks []TransferHook
	log           *slog.Logger
	now           func() time.Time
	// presence keeps the members' statuses (UsePresence).
	presence *presence.Service
	// router places conversations (set by NewRouter).
	router *Router
	// aiAccess reports the company's AI access (ai.Service.Access; nil:
	// department AI profiles are refused).
	aiAccess func(ctx context.Context) (ai.AccessState, error)
	// classifier calls the company's classifier (set by NewClassifier).
	classifier *Classifier
	// convAccess is the inbox's access rule (nil: everyone full).
	convAccess func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (int, error)
}

// SetAIAccess installs the AI access check of department AI profiles.
func (s *Service) SetAIAccess(fn func(ctx context.Context) (ai.AccessState, error)) { s.aiAccess = fn }

// New returns the service; gate answers the package's extension states.
func New(pool *pgxpool.Pool, gate Gate, log *slog.Logger) *Service {
	return &Service{pool: pool, gate: gate, log: log, now: time.Now}
}

// Department is a department with its member count and, for a member
// reading it, their role in it.
type Department struct {
	db.Department
	MemberCount int32
	MyRole      string
	// Members are filled on a single department only.
	Members []db.ListDepartmentMembersRow
}

// Input are a department's fields; nil keeps the value (on create: the
// default). Clear* empties a nullable field.
type Input struct {
	Name, Code, Description *string
	AssignmentMode          *string
	MemberCap               *int32
	ClearMemberCap          bool
	BusinessHours           map[string]any
	ClearBusinessHours      bool
	ReopenRule              *string
	ReopenDays              *int32
	AIProfileID             *uuid.UUID
	ClearAIProfile          bool
	Status                  *string
}

// Member is one entry of a department's member list.
type Member struct {
	UserID uuid.UUID
	Role   string
}

// actor is who changes a department: an owner or admin
// (departments.manage) or a lead of that department.
type actor struct {
	manage bool
	lead   bool
}

// Require answers 403 EXTENSION_NOT_ACTIVE unless the departments
// extension is active in the context's workspace.
func (s *Service) Require(ctx context.Context) error { return Require(ctx, s.gate, KeyDepartments) }

// RequireExtension answers 403 EXTENSION_NOT_ACTIVE unless the extension
// key (departments or one of its sub-extensions) is active.
func (s *Service) RequireExtension(ctx context.Context, key string) error {
	return Require(ctx, s.gate, key)
}

// Mode reports whether Departments mode runs: the extension is active and
// the setup is finished.
func (s *Service) Mode(ctx context.Context) (bool, error) {
	ok, err := s.gate.Active(ctx, KeyDepartments)
	if err != nil || !ok {
		return false, err
	}
	st, err := db.New(s.pool).GetDepartmentSettings(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return err == nil && st.SetupCompletedAt != nil, err
}

func (s *Service) tx(ctx context.Context, fn func(pgx.Tx, *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// actorFor is p's standing towards department id (nil: none in
// particular).
func actorFor(ctx context.Context, q *db.Queries, p *principal.Principal, id *uuid.UUID) (actor, error) {
	if p == nil {
		return actor{}, nil
	}
	a := actor{manage: p.Has(PermManage)}
	if a.manage || id == nil || p.Kind != principal.KindUser {
		return a, nil
	}
	lead, err := q.IsDepartmentLead(ctx, db.IsDepartmentLeadParams{DepartmentID: *id, UserID: p.ID})
	a.lead = lead
	return a, err
}

func forbidden() error {
	return apperr.Forbidden("FORBIDDEN", "Changing departments needs the departments.manage permission or the department's lead role.")
}

func leadNotAllowed(what string) error {
	return apperr.Forbidden("DEPARTMENT_LEAD_NOT_ALLOWED", "Department leads cannot change "+what+"; an owner or admin can.")
}

// authorizeManage allows owners and admins only (creating departments,
// the default department, the package's settings).
func authorizeManage(a actor) error {
	switch {
	case a.manage:
		return nil
	case a.lead:
		return leadNotAllowed("this")
	}
	return forbidden()
}

// authorizeUpdate allows owners and admins everything and a lead the
// department's day-to-day fields.
func authorizeUpdate(a actor, in Input) error {
	if a.manage {
		return nil
	}
	if !a.lead {
		return forbidden()
	}
	switch {
	case in.Status != nil:
		return leadNotAllowed("whether the department is archived")
	case in.Code != nil:
		return leadNotAllowed("the department's code")
	case in.AIProfileID != nil || in.ClearAIProfile:
		return leadNotAllowed("the department's AI profile")
	}
	return nil
}

// checkCode validates a department code.
func checkCode(code string) error {
	if !codePattern.MatchString(code) {
		return apperr.Validation("code", "The code is 2 to 32 lowercase letters, digits, _ or -, starting with a letter or digit.")
	}
	return nil
}

// checkMembers validates a member list: known roles, each user once, and
// a lead's list keeps at least one lead.
func checkMembers(a actor, members []Member) error {
	seen := make(map[uuid.UUID]bool, len(members))
	leads := 0
	for _, m := range members {
		if m.Role != RoleLead && m.Role != RoleMember {
			return apperr.Validation("members", "A member's role is lead or member.")
		}
		if seen[m.UserID] {
			return apperr.Validation("members", "Each member is listed once.")
		}
		seen[m.UserID] = true
		if m.Role == RoleLead {
			leads++
		}
	}
	if !a.manage && leads == 0 {
		return apperr.Conflict("DEPARTMENT_LAST_LEAD", "A department keeps at least one lead; an owner or admin can remove the last one.")
	}
	return nil
}

// apply merges in into d and validates the result; it returns the changed
// fields.
func apply(d *db.Department, in Input) ([]string, error) {
	var changed []string
	set := func(field string, ok bool) {
		if ok {
			changed = append(changed, field)
		}
	}
	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if name == "" || utf8.RuneCountInString(name) > 80 {
			return nil, apperr.Validation("name", "The name is 1 to 80 characters.")
		}
		set("name", name != d.Name)
		d.Name = name
	}
	if in.Code != nil {
		if err := checkCode(*in.Code); err != nil {
			return nil, err
		}
		set("code", *in.Code != d.Code)
		d.Code = *in.Code
	}
	if in.Description != nil {
		desc := strings.TrimSpace(*in.Description)
		if utf8.RuneCountInString(desc) > 500 {
			return nil, apperr.Validation("description", "The description is at most 500 characters.")
		}
		set("description", desc != d.Description)
		d.Description = desc
	}
	if in.AssignmentMode != nil {
		if !slices.Contains(assignmentModes, *in.AssignmentMode) {
			return nil, apperr.Validation("assignment_mode", "The assignment mode is pool, round_robin or least_busy.")
		}
		set("assignment_mode", *in.AssignmentMode != d.AssignmentMode)
		d.AssignmentMode = *in.AssignmentMode
	}
	switch {
	case in.ClearMemberCap:
		set("member_cap", d.MemberCap != nil)
		d.MemberCap = nil
	case in.MemberCap != nil:
		if *in.MemberCap < 1 {
			return nil, apperr.Validation("member_cap", "The member cap is at least 1.")
		}
		set("member_cap", d.MemberCap == nil || *d.MemberCap != *in.MemberCap)
		v := *in.MemberCap
		d.MemberCap = &v
	}
	switch {
	case in.ClearBusinessHours:
		set("business_hours", d.BusinessHours != nil)
		d.BusinessHours = nil
	case in.BusinessHours != nil:
		raw, err := json.Marshal(in.BusinessHours)
		if err != nil || len(raw) > 8192 {
			return nil, apperr.Validation("business_hours", "The business hours are a JSON object of at most 8 KB.")
		}
		if _, err := sla.ParseHours(raw); err != nil {
			return nil, apperr.Validation("business_hours", "Business hours name days mon to sun, each with at most 3 HH:MM spans that end after they start and do not overlap.")
		}
		set("business_hours", string(raw) != string(d.BusinessHours))
		d.BusinessHours = raw
	}
	if in.ReopenRule != nil {
		if !slices.Contains(reopenRules, *in.ReopenRule) {
			return nil, apperr.Validation("reopen_rule", "The reopen rule is window, same or reroute.")
		}
		set("reopen_rule", *in.ReopenRule != d.ReopenRule)
		d.ReopenRule = *in.ReopenRule
	}
	if in.ReopenDays != nil {
		if *in.ReopenDays < 1 || *in.ReopenDays > 365 {
			return nil, apperr.Validation("reopen_days", "The reopen window is 1 to 365 days.")
		}
		set("reopen_days", *in.ReopenDays != d.ReopenDays)
		d.ReopenDays = *in.ReopenDays
	}
	switch {
	case in.ClearAIProfile:
		set("ai_profile_id", d.AiProfileID != nil)
		d.AiProfileID = nil
	case in.AIProfileID != nil:
		set("ai_profile_id", d.AiProfileID == nil || *d.AiProfileID != *in.AIProfileID)
		v := *in.AIProfileID
		d.AiProfileID = &v
	}
	return changed, nil
}

// mapErr turns the database's answers into API errors.
func mapErr(err error) error {
	var pe *pgconn.PgError
	if errors.As(err, &pe) && pe.Code == "23505" && pe.ConstraintName == "departments_code_key" {
		return apperr.Conflict("DEPARTMENT_CODE_TAKEN", "Another department already uses this code.")
	}
	return err
}

func notFound() error { return apperr.NotFound("Department not found.") }

// checkAIProfile refuses an AI profile id the workspace does not have, and
// any while the company has no AI access (D24).
func (s *Service) checkAIProfile(ctx context.Context, q *db.Queries, id *uuid.UUID) error {
	if id == nil {
		return nil
	}
	ok := false
	if s.aiAccess != nil {
		acc, err := s.aiAccess(ctx)
		if err != nil {
			return err
		}
		ok = acc.OK
	}
	if !ok {
		e := apperr.Validation("ai_profile_id", "A department AI profile needs AI access.")
		e.Details = []apperr.Detail{{Field: "ai_profile_id", Code: "ai_access_required", Message: e.Message}}
		return e
	}
	if _, err := q.GetAIProfile(ctx, *id); errors.Is(err, pgx.ErrNoRows) {
		return apperr.Validation("ai_profile_id", "Unknown AI profile.")
	} else if err != nil {
		return err
	}
	return nil
}

// myRoles are the user's roles by department (none for others).
func myRoles(ctx context.Context, q *db.Queries, p *principal.Principal) (map[uuid.UUID]string, error) {
	if p == nil || p.Kind != principal.KindUser {
		return nil, nil
	}
	rows, err := q.ListUserDepartmentRoles(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	out := make(map[uuid.UUID]string, len(rows))
	for _, r := range rows {
		out[r.DepartmentID] = r.Role
	}
	return out, nil
}

// List returns the workspace's departments, the default first.
func (s *Service) List(ctx context.Context, p *principal.Principal, includeArchived bool) ([]Department, error) {
	if err := s.Require(ctx); err != nil {
		return nil, err
	}
	q := db.New(s.pool)
	rows, err := q.ListDepartments(ctx, includeArchived)
	if err != nil {
		return nil, err
	}
	roles, err := myRoles(ctx, q, p)
	if err != nil {
		return nil, err
	}
	out := make([]Department, len(rows))
	for i, r := range rows {
		out[i] = Department{Department: db.Department{ID: r.ID, TenantID: r.TenantID, Name: r.Name, Code: r.Code,
			Description: r.Description, IsDefault: r.IsDefault, AssignmentMode: r.AssignmentMode, MemberCap: r.MemberCap,
			BusinessHours: r.BusinessHours, ReopenRule: r.ReopenRule, ReopenDays: r.ReopenDays, AiProfileID: r.AiProfileID,
			RrCursor: r.RrCursor, Status: r.Status, ArchivedAt: r.ArchivedAt, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt},
			MemberCount: r.MemberCount, MyRole: roles[r.ID]}
	}
	return out, nil
}

// Get returns one department with its members.
func (s *Service) Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (Department, error) {
	if err := s.Require(ctx); err != nil {
		return Department{}, err
	}
	return s.load(ctx, db.New(s.pool), p, id)
}

func (s *Service) load(ctx context.Context, q *db.Queries, p *principal.Principal, id uuid.UUID) (Department, error) {
	d, err := q.GetDepartment(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Department{}, notFound()
	}
	if err != nil {
		return Department{}, err
	}
	members, err := q.ListDepartmentMembers(ctx, id)
	if err != nil {
		return Department{}, err
	}
	out := Department{Department: d, MemberCount: int32(len(members)), Members: members} //nolint:gosec // G115: a member list
	if p != nil && p.Kind == principal.KindUser {
		for _, m := range members {
			if m.UserID == p.ID {
				out.MyRole = m.Role
			}
		}
	}
	return out, nil
}

// Create adds a department; the workspace's first becomes the default.
func (s *Service) Create(ctx context.Context, p *principal.Principal, in Input) (Department, error) {
	if err := s.Require(ctx); err != nil {
		return Department{}, err
	}
	if err := authorizeManage(actor{manage: p != nil && p.Has(PermManage)}); err != nil {
		return Department{}, err
	}
	if in.Name == nil {
		return Department{}, apperr.Validation("name", "The name is 1 to 80 characters.")
	}
	if in.Code == nil {
		return Department{}, checkCode("")
	}
	d := db.Department{AssignmentMode: "pool", ReopenRule: "window", ReopenDays: 7}
	if _, err := apply(&d, in); err != nil {
		return Department{}, err
	}
	var out Department
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := s.checkAIProfile(ctx, q, d.AiProfileID); err != nil {
			return err
		}
		created, err := q.CreateDepartment(ctx, db.CreateDepartmentParams{Name: d.Name, Code: d.Code, Description: d.Description,
			AssignmentMode: d.AssignmentMode, MemberCap: d.MemberCap, BusinessHours: d.BusinessHours, ReopenRule: d.ReopenRule,
			ReopenDays: d.ReopenDays, AiProfileID: d.AiProfileID})
		if err != nil {
			return err
		}
		if _, err := q.GetDefaultDepartment(ctx); errors.Is(err, pgx.ErrNoRows) {
			if created, err = q.SetDefaultDepartment(ctx, created.ID); err != nil {
				return err
			}
		} else if err != nil {
			return err
		}
		out = Department{Department: created}
		if err := audit.Record(ctx, q, audit.Entry{Action: "department.create", EntityType: "department", EntityID: &created.ID,
			Changes: map[string]any{"name": created.Name, "code": created.Code}}); err != nil {
			return err
		}
		return s.emit(ctx, tx, webhooks.TypeDepartmentCreated, out, nil)
	})
	return out, mapErr(err)
}

// Update changes a department (owners and admins anything, a lead its
// day-to-day fields). status archives or restores it.
func (s *Service) Update(ctx context.Context, p *principal.Principal, id uuid.UUID, in Input) (Department, error) {
	if err := s.Require(ctx); err != nil {
		return Department{}, err
	}
	var out Department
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		cur, err := q.GetDepartmentForUpdate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return notFound()
		}
		if err != nil {
			return err
		}
		a, err := actorFor(ctx, q, p, &id)
		if err != nil {
			return err
		}
		if err := authorizeUpdate(a, in); err != nil {
			return err
		}
		d := cur
		changed, err := apply(&d, in)
		if err != nil {
			return err
		}
		if in.AIProfileID != nil && !in.ClearAIProfile {
			if err := s.checkAIProfile(ctx, q, d.AiProfileID); err != nil {
				return err
			}
		}
		if len(changed) > 0 {
			if d, err = q.UpdateDepartment(ctx, db.UpdateDepartmentParams{ID: id, Name: d.Name, Code: d.Code,
				Description: d.Description, AssignmentMode: d.AssignmentMode, MemberCap: d.MemberCap,
				BusinessHours: d.BusinessHours, ReopenRule: d.ReopenRule, ReopenDays: d.ReopenDays, AiProfileID: d.AiProfileID}); err != nil {
				return err
			}
		}
		event := webhooks.TypeDepartmentUpdated
		if in.Status != nil && *in.Status != cur.Status {
			switch *in.Status {
			case StatusArchived:
				if d, err = archive(ctx, q, cur); err != nil {
					return err
				}
				event = webhooks.TypeDepartmentArchived
			case StatusActive:
				if d, err = q.RestoreDepartment(ctx, id); err != nil {
					return err
				}
			default:
				return apperr.Validation("status", "The status is active or archived.")
			}
			changed = append(changed, "status")
		}
		out, err = s.load(ctx, q, p, id)
		if err != nil {
			return err
		}
		if len(changed) == 0 {
			return nil
		}
		action := "department.update"
		if event == webhooks.TypeDepartmentArchived {
			action = "department.archive"
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "department", EntityID: &id,
			Changes: map[string]any{"fields": changed}}); err != nil {
			return err
		}
		return s.emit(ctx, tx, event, out, changed)
	})
	return out, mapErr(err)
}

// archive archives cur: never the default department, and only without
// open conversations (moving them comes with the archive flow).
func archive(ctx context.Context, q *db.Queries, cur db.Department) (db.Department, error) {
	if cur.IsDefault {
		return cur, apperr.Conflict("DEPARTMENT_IS_DEFAULT", "The default department cannot be archived; make another one the default first.")
	}
	open, err := q.CountOpenDepartmentConversations(ctx, &cur.ID)
	if err != nil {
		return cur, err
	}
	if open > 0 {
		return cur, apperr.Conflict("DEPARTMENT_HAS_OPEN_CONVERSATIONS", "The department still has open conversations; transfer or close them first.")
	}
	return q.ArchiveDepartment(ctx, cur.ID)
}

// SetDefault makes department id the default (owners and admins).
func (s *Service) SetDefault(ctx context.Context, p *principal.Principal, id uuid.UUID) (Department, error) {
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
		if cur.Status != StatusActive {
			return apperr.Conflict("DEPARTMENT_ARCHIVED", "An archived department cannot be the default; restore it first.")
		}
		if cur.IsDefault {
			out, err = s.load(ctx, q, p, id)
			return err
		}
		if err := q.ClearDefaultDepartment(ctx, id); err != nil {
			return err
		}
		if _, err := q.SetDefaultDepartment(ctx, id); err != nil {
			return err
		}
		if out, err = s.load(ctx, q, p, id); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "department.default", EntityType: "department", EntityID: &id}); err != nil {
			return err
		}
		return s.emit(ctx, tx, webhooks.TypeDepartmentUpdated, out, []string{"is_default"})
	})
	return out, err
}

// emit sends a department webhook in the transaction.
func (s *Service) emit(ctx context.Context, tx pgx.Tx, typ string, d Department, changed []string) error {
	return webhooks.Department(ctx, tx, typ, webhooks.DepartmentData{DepartmentID: d.ID, Name: d.Name, Code: d.Code,
		IsDefault: d.IsDefault, Status: d.Status, AssignmentMode: d.AssignmentMode, MemberCount: int(d.MemberCount),
		Changed: changed, ArchivedAt: d.ArchivedAt, OccurredAt: s.now().UTC()})
}
