//go:build integration

package approvals_test

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/modules/approvals"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

func TestMain(m *testing.M) { testutil.Main(m) }

type fx struct {
	t    *testing.T
	ctx  context.Context
	pool *pgxpool.Pool
	svc  *approvals.Service
	act  *fakeAction
}

// fakeAction records who ran it and fails when told to.
type fakeAction struct {
	ran  []uuid.UUID
	fail error
}

func (a *fakeAction) Type() string { return approvals.TypeTemplateCreate }
func (a *fakeAction) Execute(_ context.Context, p *principal.Principal, payload json.RawMessage) (json.RawMessage, error) {
	a.ran = append(a.ran, p.ID)
	if a.fail != nil {
		return nil, a.fail
	}
	return payload, nil
}

func newFx(t *testing.T) *fx {
	t.Helper()
	tdb := testutil.TenantDB(t)
	f := &fx{t: t, ctx: tenant.WithID(context.Background(), tenant.DefaultID), pool: tdb.App,
		svc: approvals.New(tdb.App, testutil.DiscardLogger()), act: &fakeAction{}}
	f.svc.Register(f.act)
	f.svc.SetMemberPrincipal(func(_ context.Context, id uuid.UUID) (*principal.Principal, error) {
		return &principal.Principal{Kind: principal.KindUser, ID: id, RoleKey: "manager"}, nil
	})
	return f
}

// member adds a member with role and returns their principal.
func (f *fx) member(email, role string, perms ...string) *principal.Principal {
	f.t.Helper()
	var id uuid.UUID
	if err := f.pool.QueryRow(f.ctx, `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, 'x') RETURNING id`, email, email).Scan(&id); err != nil {
		f.t.Fatal(err)
	}
	if _, err := f.pool.Exec(f.ctx, `INSERT INTO tenant_memberships (user_id, role_id) SELECT $1, id FROM roles WHERE key = $2`, id, role); err != nil {
		f.t.Fatal(err)
	}
	return &principal.Principal{Kind: principal.KindUser, ID: id, Name: email, RoleKey: role, Permissions: perms}
}

func (f *fx) needed(p *principal.Principal) bool {
	f.t.Helper()
	n, err := f.svc.Needed(f.ctx, p, approvals.TypeTemplateCreate)
	if err != nil {
		f.t.Fatal(err)
	}
	return n
}

func (f *fx) request(p *principal.Principal) uuid.UUID {
	f.t.Helper()
	r, err := f.svc.RequestNow(principal.With(f.ctx, p), p, approvals.TypeTemplateCreate, "order_update (tr)", json.RawMessage(`{"name":"order_update"}`))
	if err != nil {
		f.t.Fatal(err)
	}
	return r.ID
}

func TestNeededSkipsOwnerAdmin(t *testing.T) {
	f := newFx(t)
	owner := f.member("o@example.com", "owner")
	admin := f.member("a@example.com", "admin")
	manager := f.member("m@example.com", "manager")
	agent := f.member("g@example.com", "agent")
	if f.needed(owner) || f.needed(admin) {
		t.Fatal("owner/admin need approval")
	}
	if !f.needed(manager) || !f.needed(agent) {
		t.Fatal("manager/agent need none")
	}
	if f.needed(&principal.Principal{Kind: principal.KindAPIKey, ID: uuid.New(), Permissions: []string{"templates.manage"}}) {
		t.Fatal("API key needs approval")
	}
	decider := f.member("d@example.com", "admin", approvals.PermManage)
	ctx := principal.With(f.ctx, decider)
	if _, err := f.svc.SetPolicy(ctx, decider, approvals.TypeTemplateCreate, approvals.PolicySubject{RoleKey: "manager"}); err != nil {
		t.Fatal(err)
	}
	if f.needed(manager) {
		t.Fatal("manager with a role policy needs approval")
	}
	if _, err := f.svc.SetPolicy(ctx, decider, approvals.TypeTemplateCreate, approvals.PolicySubject{UserID: &agent.ID}); err != nil {
		t.Fatal(err)
	}
	if f.needed(agent) {
		t.Fatal("agent with a user policy needs approval")
	}
	other := f.member("g2@example.com", "agent")
	if !f.needed(other) {
		t.Fatal("another agent needs none")
	}
	if _, err := f.svc.SetPolicy(ctx, decider, approvals.TypeTemplateCreate, approvals.PolicySubject{RoleKey: "manager"}); err == nil {
		t.Fatal("duplicate policy accepted")
	}
}

func TestDecideRunsActionAsRequester(t *testing.T) {
	f := newFx(t)
	manager := f.member("m@example.com", "manager")
	admin := f.member("a@example.com", "admin", approvals.PermManage)
	id := f.request(manager)
	r, err := f.svc.Decide(principal.With(f.ctx, admin), admin, id, true, "")
	if err != nil {
		t.Fatal(err)
	}
	if len(f.act.ran) != 1 || f.act.ran[0] != manager.ID {
		t.Fatalf("ran as %v", f.act.ran)
	}
	if r.Status != approvals.StatusApproved || r.DecidedBy == nil || *r.DecidedBy != admin.ID || string(r.Result) == "" {
		t.Fatalf("request: %+v", r)
	}
	got, err := f.svc.Get(f.ctx, manager, id)
	if err != nil || got.Status != approvals.StatusApproved {
		t.Fatalf("requester sees %v %v", got.Status, err)
	}
}

func TestDecideExecutionErrorIsFailed(t *testing.T) {
	f := newFx(t)
	manager := f.member("m@example.com", "manager")
	admin := f.member("a@example.com", "admin", approvals.PermManage)
	f.act.fail = apperr.Validation("components", "Meta refused the template.")
	id := f.request(manager)
	r, err := f.svc.Decide(principal.With(f.ctx, admin), admin, id, true, "")
	if !errors.Is(err, f.act.fail) {
		t.Fatalf("error: %v", err)
	}
	if r.Status != approvals.StatusFailed {
		t.Fatalf("status %s", r.Status)
	}
	var res struct {
		Error struct{ Code string } `json:"error"`
	}
	if json.Unmarshal(r.Result, &res) != nil || res.Error.Code != "VALIDATION_ERROR" {
		t.Fatalf("result %s", r.Result)
	}
}

func TestDecideTwiceConflicts(t *testing.T) {
	f := newFx(t)
	manager := f.member("m@example.com", "manager")
	admin := f.member("a@example.com", "admin", approvals.PermManage)
	id := f.request(manager)
	ctx := principal.With(f.ctx, admin)
	if _, err := f.svc.Decide(ctx, admin, id, false, "Wrong category"); err != nil {
		t.Fatal(err)
	}
	_, err := f.svc.Decide(ctx, admin, id, true, "")
	if e, ok := apperr.As(err); !ok || e.Code != "CONFLICT" {
		t.Fatalf("second decision: %v", err)
	}
	if len(f.act.ran) != 0 {
		t.Fatal("a rejected request ran")
	}
	r, _ := f.svc.Get(f.ctx, manager, id)
	if r.Status != approvals.StatusRejected || r.Reason == nil || *r.Reason != "Wrong category" {
		t.Fatalf("rejected: %+v", r)
	}
	// Only deciders decide; others do not see foreign requests.
	agent := f.member("g@example.com", "agent")
	if _, err := f.svc.Decide(principal.With(f.ctx, agent), agent, f.request(manager), true, ""); err == nil {
		t.Fatal("agent decided")
	}
	if _, err := f.svc.Get(f.ctx, agent, id); err == nil {
		t.Fatal("agent sees a foreign request")
	}
}
