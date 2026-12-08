package privacy

import (
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func TestWorkspaceOptions(t *testing.T) {
	shared, sole, alone, member := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	bob := uuid.New()
	opts := workspaceOptions([]db.AccountDeletionMembershipsRow{
		{TenantID: shared, TenantName: "Shared", RoleKey: "owner", OtherOwners: 1},
		{TenantID: sole, TenantName: "Sole", RoleKey: "owner"},
		{TenantID: alone, TenantName: "Alone", RoleKey: "owner"},
		{TenantID: member, TenantName: "Member", RoleKey: "agent"},
	}, []db.AccountDeletionCandidatesRow{{TenantID: sole, ID: bob, Name: "Bob", Email: "bob@example.com"}})
	want := map[uuid.UUID][]api.AccountDeletionAction{
		shared: {ActionLeave}, sole: {ActionTransfer, ActionDelete}, alone: {ActionDelete}, member: {ActionLeave},
	}
	for _, o := range opts {
		w := want[o.Tenant.Id]
		if len(o.Actions) != len(w) || o.Actions[0] != w[0] {
			t.Errorf("%s: actions %v, want %v", o.Tenant.Name, o.Actions, w)
		}
		if o.SoleOwner != (o.Tenant.Id == sole || o.Tenant.Id == alone) {
			t.Errorf("%s: sole owner %v", o.Tenant.Name, o.SoleOwner)
		}
		if (len(o.Candidates) == 1) != (o.Tenant.Id == sole) {
			t.Errorf("%s: candidates %v", o.Tenant.Name, o.Candidates)
		}
	}
}

func TestDecide(t *testing.T) {
	shared, sole, alone := uuid.New(), uuid.New(), uuid.New()
	bob := uuid.New()
	opts := workspaceOptions([]db.AccountDeletionMembershipsRow{
		{TenantID: shared, TenantName: "Shared", RoleKey: "owner", OtherOwners: 2},
		{TenantID: sole, TenantName: "Sole", RoleKey: "owner"},
		{TenantID: alone, TenantName: "Alone", RoleKey: "owner"},
	}, []db.AccountDeletionCandidatesRow{{TenantID: sole, ID: bob, Name: "Bob"}})
	transfer := api.AccountDeletionChoice{TenantId: sole, Action: ActionTransfer, NewOwnerId: &bob}
	del := api.AccountDeletionChoice{TenantId: alone, Action: ActionDelete}

	ws, err := decide(opts, []api.AccountDeletionChoice{transfer, del})
	if err != nil {
		t.Fatal(err)
	}
	got := map[uuid.UUID]storedWorkspace{}
	for _, w := range ws {
		got[w.TenantID] = w
	}
	if got[shared].Action != ActionLeave || got[sole].Action != ActionTransfer || *got[sole].NewOwnerID != bob || got[alone].Action != ActionDelete {
		t.Fatalf("decided %+v", ws)
	}

	stranger := uuid.New()
	for name, choices := range map[string][]api.AccountDeletionChoice{
		"missing decision":      {transfer},
		"transfer without one":  {{TenantId: sole, Action: ActionTransfer}, del},
		"transfer to stranger":  {{TenantId: sole, Action: ActionTransfer, NewOwnerId: &stranger}, del},
		"transfer with nobody":  {transfer, {TenantId: alone, Action: ActionTransfer, NewOwnerId: &bob}},
		"leave a sole one":      {transfer, {TenantId: alone, Action: ActionLeave}},
		"delete a shared one":   {transfer, del, {TenantId: shared, Action: ActionDelete}},
		"unknown workspace":     {transfer, del, {TenantId: uuid.New(), Action: ActionDelete}},
		"two decisions for one": {transfer, del, del},
	} {
		_, err := decide(opts, choices)
		var ae *apperr.Error
		if !errors.As(err, &ae) || ae.Code != "VALIDATION_ERROR" {
			t.Errorf("%s: %v", name, err)
		}
	}
	// A leave for a shared workspace is allowed (and changes nothing).
	if _, err := decide(opts, []api.AccountDeletionChoice{transfer, del, {TenantId: shared, Action: ActionLeave}}); err != nil {
		t.Fatal(err)
	}
}

func TestAccountDeclarations(t *testing.T) {
	ds := accountDeclarations(14)
	if len(ds) != 3 || ds[0].Key != "account_deletion" || ds[0].EN == "" || ds[0].TR == "" {
		t.Fatalf("%+v", ds)
	}
	if s := (&Service{}).graceDays(); s != DefaultAccountGraceDays {
		t.Fatalf("default grace %d", s)
	}
}
