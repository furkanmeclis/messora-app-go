package audit

import (
	"context"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// captureQ records the audit rows written (the other queries are never called).
type captureQ struct {
	db.Querier
	platform *db.InsertPlatformAuditLogParams
	tenant   *db.InsertAuditLogParams
}

func (c *captureQ) InsertPlatformAuditLog(_ context.Context, p db.InsertPlatformAuditLogParams) error {
	c.platform = &p
	return nil
}

func (c *captureQ) InsertAuditLog(_ context.Context, p db.InsertAuditLogParams) error {
	c.tenant = &p
	return nil
}

func adminViaMCP() *principal.Principal {
	return &principal.Principal{Kind: principal.KindUser, Platform: true, Email: "admin@example.com",
		PlatformMCP: &principal.MCP{ClientName: "Claude"}}
}

func TestRecordPlatformMarksAdminMCP(t *testing.T) {
	q := &captureQ{}
	ctx := tenant.Platform(context.Background())
	if err := Record(ctx, q, Entry{Action: "platform.admin_mcp_tool_call", Actor: adminViaMCP()}); err != nil {
		t.Fatal(err)
	}
	if q.platform == nil || q.platform.Via == nil || *q.platform.Via != ViaMCP || q.platform.ViaClient == nil || *q.platform.ViaClient != "Claude" {
		t.Fatalf("platform entry not marked: %+v", q.platform)
	}
}

func TestRecordPlatformWithoutMCPIsPlain(t *testing.T) {
	q := &captureQ{}
	ctx := tenant.Platform(context.Background())
	if err := Record(ctx, q, Entry{Action: "platform.login", Actor: &principal.Principal{Kind: principal.KindUser, Platform: true}}); err != nil {
		t.Fatal(err)
	}
	if q.platform == nil || q.platform.Via != nil || q.platform.ViaClient != nil {
		t.Fatalf("plain entry marked: %+v", q.platform)
	}
}

func TestRecordInTenantIgnoresPlatformMCP(t *testing.T) {
	q := &captureQ{}
	if err := RecordInTenant(context.Background(), q, Entry{Action: "support.ticket_answer", Actor: adminViaMCP()}); err != nil {
		t.Fatal(err)
	}
	if q.tenant == nil || q.tenant.Via != nil || q.tenant.ViaClient != nil {
		t.Fatalf("tenant entry names the admin gate: %+v", q.tenant)
	}
}
