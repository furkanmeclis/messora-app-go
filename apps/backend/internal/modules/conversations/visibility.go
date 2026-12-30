package conversations

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Access is what a viewer may do with one conversation.
type Access int

// Access levels: none (404), read-only (a grant after a transfer, D10) and
// full (read and act).
const (
	AccessNone Access = iota
	AccessReadOnly
	AccessFull
)

// String is the API spelling (full, read_only, none).
func (a Access) String() string {
	switch a {
	case AccessFull:
		return "full"
	case AccessReadOnly:
		return "read_only"
	}
	return "none"
}

// Viewer is the one visibility rule of the inbox (departments spec D26),
// the same as the predicate of the inbox queries (migration 00183).
type Viewer struct {
	UserID uuid.UUID
	// SeesAll is conversations.read_all; CanRead conversations.read (or
	// read_all).
	SeesAll, CanRead bool
	// DeptMode: Departments mode runs (extension active, setup finished).
	DeptMode bool
	// Departments are the viewer's active departments (Departments mode).
	Departments []uuid.UUID
	// who is set for the key of a ClickFix connection: the conversations of
	// other numbers than its open ones do not exist for it.
	who *principal.Principal
}

// Access is what v may do with c; grant says whether v holds a live
// read-only grant on it (only asked when it matters).
func (v Viewer) Access(c db.Conversation, grant bool) Access {
	switch {
	case !v.who.Sees(c.PhoneNumberID):
		return AccessNone
	case v.SeesAll:
		return AccessFull
	case !v.CanRead:
		return AccessNone
	case c.AssigneeID != nil && *c.AssigneeID == v.UserID:
		return AccessFull
	case !v.DeptMode:
		if c.AssigneeID == nil {
			return AccessFull
		}
		return AccessNone
	case c.RoutingState == "pending":
		return AccessNone
	case c.DepartmentID != nil && slices.Contains(v.Departments, *c.DepartmentID):
		return AccessFull
	case len(v.Departments) == 0 && c.AssigneeID == nil && c.DepartmentID == nil:
		return AccessFull
	case grant:
		return AccessReadOnly
	}
	return AccessNone
}

// needsGrant reports whether a grant could change v's access to c.
func (v Viewer) needsGrant(c db.Conversation) bool {
	return v.who.Sees(c.PhoneNumberID) && v.DeptMode && v.CanRead && c.RoutingState != "pending" && v.Access(c, false) == AccessNone
}

// SQLDepartments is the my_departments parameter of that predicate:
// never NULL.
func (v Viewer) SQLDepartments() []uuid.UUID {
	if v.Departments == nil {
		return []uuid.UUID{}
	}
	return v.Departments
}

// SetDepartmentsMode installs the Departments mode check (the departments
// wiring); without one the inbox keeps the rule without departments.
func (s *Service) SetDepartmentsMode(fn func(ctx context.Context) (bool, error)) { s.deptMode = fn }

// DepartmentsMode reports whether Departments mode runs.
func (s *Service) DepartmentsMode(ctx context.Context) (bool, error) {
	if s.deptMode == nil {
		return false, nil
	}
	return s.deptMode(ctx)
}

// ViewerFor describes p as a viewer of the inbox.
func (s *Service) ViewerFor(ctx context.Context, q *db.Queries, p *principal.Principal) (Viewer, error) {
	if p == nil {
		return Viewer{}, nil
	}
	v := Viewer{UserID: p.ID, SeesAll: p.Has(PermReadAll), who: p}
	v.CanRead = v.SeesAll || p.Has(PermRead)
	if !v.CanRead {
		return v, nil
	}
	mode, err := s.DepartmentsMode(ctx)
	if err != nil || !mode {
		return v, err
	}
	v.DeptMode = true
	if !v.SeesAll && p.Kind == principal.KindUser {
		if v.Departments, err = q.ListUserDepartmentIDs(ctx, p.ID); err != nil {
			return v, err
		}
	}
	return v, nil
}

// Viewer describes p as a viewer of the inbox (ops center, widgets).
func (s *Service) Viewer(ctx context.Context, p *principal.Principal) (Viewer, error) {
	return s.ViewerFor(ctx, s.q, p)
}

// BasicViewer describes p without Departments mode.
func BasicViewer(p *principal.Principal) Viewer {
	if p == nil {
		return Viewer{}
	}
	v := Viewer{UserID: p.ID, SeesAll: p.Has(PermReadAll), who: p}
	v.CanRead = v.SeesAll || p.Has(PermRead)
	return v
}

// accessOf is v's access to c, asking for a grant when it matters.
func accessOf(ctx context.Context, q *db.Queries, v Viewer, c db.Conversation) (Access, error) {
	if !v.needsGrant(c) {
		return v.Access(c, false), nil
	}
	grant, err := q.HasLiveAccessGrant(ctx, db.HasLiveAccessGrantParams{ConversationID: c.ID, UserID: &v.UserID, DepartmentIds: v.SQLDepartments()})
	if err != nil {
		return AccessNone, err
	}
	return v.Access(c, grant), nil
}

// errReadOnly refuses a change of a conversation the caller may only read.
var errReadOnly = apperr.Forbidden("CONVERSATION_READ_ONLY", "You can read this conversation but not act on it: it was transferred to another department.")

// load returns a conversation p may use at the given level: none is 404,
// read-only where full access is needed 403.
func (s *Service) load(ctx context.Context, q *db.Queries, p *principal.Principal, id uuid.UUID, need Access) (db.Conversation, error) {
	c, _, err := s.loadAccess(ctx, q, p, id, need)
	return c, err
}

// loadAccess is load that also returns the caller's access.
func (s *Service) loadAccess(ctx context.Context, q *db.Queries, p *principal.Principal, id uuid.UUID, need Access) (db.Conversation, Access, error) {
	c, err := q.GetConversation(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.Conversation{}, AccessNone, errNotFound
	}
	if err != nil {
		return c, AccessNone, err
	}
	v, err := s.ViewerFor(ctx, q, p)
	if err != nil {
		return c, AccessNone, err
	}
	a, err := accessOf(ctx, q, v, c)
	switch {
	case err != nil:
		return c, a, err
	case a == AccessNone:
		return db.Conversation{}, a, errNotFound
	case a < need:
		return db.Conversation{}, a, errReadOnly
	}
	return c, a, nil
}

// AccessTo is p's access to conversation id (none when it does not exist).
func (s *Service) AccessTo(ctx context.Context, p *principal.Principal, id uuid.UUID) (Access, error) {
	c, err := s.q.GetConversation(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return AccessNone, nil
	}
	if err != nil {
		return AccessNone, err
	}
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return AccessNone, err
	}
	return accessOf(ctx, s.q, v, c)
}

// RouteAnswer places a pending conversation by the departments
// classifier's answer (POST /conversations/{id}/route).
type RouteAnswer func(ctx context.Context, id uuid.UUID, department, assignee, note string) error

// SetRouteAnswer installs the classifier's answer (the departments wiring).
func (s *Service) SetRouteAnswer(fn RouteAnswer) { s.routeAnswer = fn }

// Route places a pending conversation by a classifier's answer and returns
// it. The caller may route (conversations.route), so the conversation is
// returned whatever department it lands in.
func (s *Service) Route(ctx context.Context, id uuid.UUID, department, assignee, note string) (db.ListConversationsRow, error) {
	if s.routeAnswer == nil {
		return db.ListConversationsRow{}, errNotFound
	}
	if err := s.routeAnswer(ctx, id, department, assignee, note); err != nil {
		return db.ListConversationsRow{}, err
	}
	return s.row(ctx, id)
}

// AccessOf is p's access to c inside a transaction (the departments
// transfer asks it with the conversation locked).
func (s *Service) AccessOf(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation) (Access, error) {
	v, err := s.ViewerFor(ctx, q, p)
	if err != nil {
		return AccessNone, err
	}
	return accessOf(ctx, q, v, c)
}

// TransferFunc transfers a conversation to another department (the
// departments wiring) and returns the transfer as the API shows it.
type TransferFunc func(ctx context.Context, p *principal.Principal, id, department uuid.UUID, assignee *uuid.UUID, note string) (api.ConversationTransfer, error)

// SetTransfer installs the departments transfer.
func (s *Service) SetTransfer(fn TransferFunc) { s.transfer = fn }

// Transfer moves the conversation to another department and returns the
// transfer, the conversation and p's access to it afterwards (read-only
// when the transfer took it out of p's reach).
func (s *Service) Transfer(ctx context.Context, p *principal.Principal, id, department uuid.UUID, assignee *uuid.UUID, note string) (api.ConversationTransfer, db.ListConversationsRow, Access, error) {
	if s.transfer == nil {
		return api.ConversationTransfer{}, db.ListConversationsRow{}, AccessNone, errNotFound
	}
	t, err := s.transfer(ctx, p, id, department, assignee, note)
	if err != nil {
		return t, db.ListConversationsRow{}, AccessNone, err
	}
	c, err := s.q.GetConversation(ctx, id)
	if err != nil {
		return t, db.ListConversationsRow{}, AccessNone, err
	}
	a, err := s.AccessOf(ctx, s.q, p, c)
	if err != nil {
		return t, db.ListConversationsRow{}, AccessNone, err
	}
	if a == AccessNone {
		a = AccessReadOnly
	}
	r, err := s.row(ctx, id)
	return t, r, a, err
}

// TakeFunc gives a pooled conversation to the caller (departments).
type TakeFunc func(ctx context.Context, p *principal.Principal, id uuid.UUID) error

// SetTake installs the departments take.
func (s *Service) SetTake(fn TakeFunc) { s.take = fn }

// Take gives a waiting conversation of the caller's department to them.
func (s *Service) Take(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.ListConversationsRow, Access, error) {
	if s.take == nil {
		return db.ListConversationsRow{}, AccessNone, errNotFound
	}
	if err := s.take(ctx, p, id); err != nil {
		return db.ListConversationsRow{}, AccessNone, err
	}
	r, err := s.row(ctx, id)
	return r, AccessFull, err
}

// AutomationDepartments is what automation steps need from Departments
// mode (the departments wiring).
type AutomationDepartments interface {
	TransferTx(ctx context.Context, tx pgx.Tx, q *db.Queries, conversationID, departmentID uuid.UUID, note string) error
	AssigneeAllowed(ctx context.Context, q *db.Queries, c db.Conversation, assignee uuid.UUID) (bool, error)
}

// SetAutomationDepartments installs the departments side of the
// automation steps.
func (s *Service) SetAutomationDepartments(d AutomationDepartments) { s.autoDepts = d }

// AutomationTransfer implements automation.Inbox.
func (s *Service) AutomationTransfer(ctx context.Context, tx pgx.Tx, q *db.Queries, conversationID, departmentID uuid.UUID, note string) error {
	if s.autoDepts == nil {
		return apperr.Forbidden("EXTENSION_NOT_ACTIVE", "The departments extension is not active.")
	}
	return s.autoDepts.TransferTx(ctx, tx, q, conversationID, departmentID, note)
}

// AutomationAssignAllowed implements automation.Inbox.
func (s *Service) AutomationAssignAllowed(ctx context.Context, q *db.Queries, c db.Conversation, assignee uuid.UUID) (bool, error) {
	if s.autoDepts == nil {
		return true, nil
	}
	return s.autoDepts.AssigneeAllowed(ctx, q, c, assignee)
}

// TemplateCheck reports whether p may send the template in c.
type TemplateCheck func(ctx context.Context, q *db.Queries, p *principal.Principal, c db.Conversation, templateID uuid.UUID) (bool, error)

// SetTemplateCheck installs Departments mode's template rule.
func (s *Service) SetTemplateCheck(fn TemplateCheck) { s.templateCheck = fn }

// checkTemplate refuses a template the conversation's department may not
// send (422 template_not_in_department).
func (s *Service) checkTemplate(ctx context.Context, p *principal.Principal, c db.Conversation, name, language string) error {
	pn, err := s.q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err != nil {
		return err
	}
	t, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: name, Language: language})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // the send reports an unknown template itself
	}
	if err != nil {
		return err
	}
	ok, err := s.templateCheck(ctx, s.q, p, c, t.ID)
	if err != nil || ok {
		return err
	}
	e := apperr.Validation("template.name", "This template is not opened to the conversation's department.")
	e.Details = []apperr.Detail{{Field: "template.name", Code: "template_not_in_department", Message: e.Message}}
	return e
}
