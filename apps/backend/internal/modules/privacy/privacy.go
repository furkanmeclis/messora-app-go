// Package privacy is the company data requests of docs/PHASE-19.md (P1):
// a workspace owner asks for an export, an anonymization or a deletion of
// the company's data.
//
// A request needs the account password (and a two-factor code when the
// person uses one) and the declarations of its kind, recorded with their
// text, version, time, address and person. An export starts at once when
// the platform approves exports automatically, otherwise it waits for a
// platform admin like anonymization and deletion always do. An approved
// anonymization or deletion waits for the cooling-off period, during which
// the company can cancel it. The jobs run in the worker (privacy:run),
// started by the platform tick (privacy:tick), which also expires export
// links and raises the KVKK deadline alert.
//
// An export is a ZIP of JSON and CSV files per entity and the company's
// stored files, encrypted with AES-256 (WinZip AES). Its random password is
// sealed with the application's encryption key and shown only in the
// company's panel after the account password is entered again; it is never
// e-mailed or logged. Invoices, proformas and payments are never deleted:
// they are kept with personal contact details masked (tax retention).
package privacy

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Permission is the permission of every company operation (owners).
const Permission = "privacy.manage"

// Task types.
const (
	// TypeTick is the platform job (every minute): due jobs are queued,
	// expired exports removed, the legal deadline alerted.
	TypeTick = "privacy:tick"
	// TypeRun builds an export or erases a company (payload: request_id).
	TypeRun = "privacy:run"
	// TypePurge runs a purge a platform admin asked for (payload: run_id).
	TypePurge = "privacy:purge"
)

// SettingKey is the platform setting of the data requests.
const SettingKey = "data_requests"

// Fixed periods.
const (
	// LegalDeadline is the answer period of the law (KVKK m. 13).
	LegalDeadline = 30 * 24 * time.Hour
	// AlertBefore raises the deadline alert this long before it.
	AlertBefore = 5 * 24 * time.Hour
	// BackupRetentionDays is how long deleted data stays in backups.
	BackupRetentionDays = 35
	// StaleAfter is how long a job may run before it counts as lost.
	StaleAfter = 3 * time.Hour
	// MaxAttempts is how many times a lost job is started again.
	MaxAttempts = 3
)

// Kinds and statuses (data_requests.kind, .status).
const (
	KindExport    = "export"
	KindAnonymize = "anonymize"
	KindDelete    = "delete"

	StatusPending    = "pending_approval"
	StatusQueued     = "queued"
	StatusRunning    = "running"
	StatusCoolingOff = "cooling_off"
	StatusReady      = "ready"
	StatusCompleted  = "completed"
	StatusRejected   = "rejected"
	StatusCancelled  = "cancelled"
	StatusFailed     = "failed"
	StatusExpired    = "expired"
)

// Sealer seals the exports' passwords (crypto.Sealer).
type Sealer interface {
	Seal(plaintext []byte, ad string) ([]byte, error)
	Open(data []byte, ad string) ([]byte, error)
}

// Purger removes a company's documents from the search engine.
type Purger interface {
	CountTenant(ctx context.Context, tenantID uuid.UUID) (int64, error)
	PurgeTenant(ctx context.Context, tenantID uuid.UUID, sync bool) error
}

// Options wire the service.
type Options struct {
	Identity *identity.Service
	// Private and Public are the object stores; Scratch a local directory
	// for the ZIP being built.
	Private, Public storage.Store
	Scratch         string
	Sealer          Sealer
	Logger          *slog.Logger
	// Raise raises an operations alert (the legal deadline).
	Raise func(ctx context.Context, a alerts.Alert) (alerts.Event, error)
	// Enqueue starts a request's job (the worker's queue client); nil in
	// processes without one (the API: the tick starts it).
	Enqueue func(ctx context.Context, requestID uuid.UUID, attempt int32) error
	// EnqueuePurge starts a purge run at once (the API and the worker);
	// without it the tick starts it.
	EnqueuePurge func(ctx context.Context, runID uuid.UUID) error
	// Search purges the company's search documents (optional).
	Search Purger
	// Disconnect ends the company's Messora-managed WhatsApp connections
	// before an erasure (ctx carries the company; optional).
	Disconnect func(ctx context.Context) error
	// Revocations prepares ending erased people's authorizations at their
	// sign-in provider (Apple); the returned function runs after the erasure.
	Revocations func(ctx context.Context, userIDs []uuid.UUID) (func(ctx context.Context), error)
	// Invalidate drops cached host lookups of a closed company (optional).
	Invalidate func()
	// AccountGraceDays is the grace period of a self-service account
	// deletion (DefaultAccountGraceDays when 0).
	AccountGraceDays int
}

// Service implements the module.
type Service struct {
	pool *pgxpool.Pool
	sys  *pgxpool.Pool
	q    *db.Queries
	o    Options
	now  func() time.Time
}

// New returns the service on the application pool.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), o: o, now: time.Now}
}

// SetSystemPool sets the system pool (BYPASSRLS) the erasure runs on; only
// the worker has it.
func (s *Service) SetSystemPool(p *pgxpool.Pool) { s.sys = p }

// SetEnqueue sets how a job is started (the worker's queue client).
func (s *Service) SetEnqueue(f func(ctx context.Context, requestID uuid.UUID, attempt int32) error) {
	s.o.Enqueue = f
}

// SetEnqueuePurge sets how a purge run is started (the queue client).
func (s *Service) SetEnqueuePurge(f func(ctx context.Context, runID uuid.UUID) error) {
	s.o.EnqueuePurge = f
}

// SetClock replaces the clock (tests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

// ── Settings ───────────────────────────────────────────────────────────────

// DefaultSettings are the settings before an admin changes them.
func DefaultSettings() api.DataRequestSettings {
	return api.DataRequestSettings{AutoApproveExports: false, CoolingOffDays: 30, ExportLinkDays: 7}
}

func validateSettings(v api.DataRequestSettings) error {
	if v.CoolingOffDays < 1 || v.CoolingOffDays > 90 {
		return apperr.Validation("cooling_off_days", "Between 1 and 90 days")
	}
	if v.ExportLinkDays < 1 || v.ExportLinkDays > 30 {
		return apperr.Validation("export_link_days", "Between 1 and 30 days")
	}
	return nil
}

// Settings are the platform's data request settings.
func (s *Service) Settings(ctx context.Context) (api.DataRequestSettings, error) {
	v := DefaultSettings()
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), SettingKey)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
	case err != nil:
		return v, err
	default:
		var stored api.DataRequestSettings
		if json.Unmarshal(raw, &stored) == nil && validateSettings(stored) == nil {
			v = stored
		}
	}
	return v, nil
}

// ── Declarations ───────────────────────────────────────────────────────────

// DeclarationVersion is the version of the declaration texts; a change of
// the texts gets a new version.
const DeclarationVersion = "2026-12-10"

// Declaration is one statement a request accepts.
type Declaration struct {
	Key, TR, EN string
}

// Declarations are the statements a request of kind must accept, with the
// periods of st.
func Declarations(kind string, st api.DataRequestSettings) []Declaration {
	authority := Declaration{Key: "authority",
		TR: "Şirketi bu talep konusunda temsil etmeye yetkili olduğumu beyan ederim.",
		EN: "I declare that I am authorised to represent the company in this request."}
	if kind == KindExport {
		return []Declaration{authority,
			{Key: "export_responsibility",
				TR: fmt.Sprintf("Dışa aktarılan dosyanın ve şifresinin korunmasından şirketimin sorumlu olduğunu; dosyanın veya şifrenin üçüncü kişilere ulaşmasından doğan her türlü sızıntı ve zarardan Messora'nın değil şirketimin sorumlu olacağını kabul ederim. İndirme bağlantısı %d gün geçerlidir ve her indirme kayda geçer.", st.ExportLinkDays),
				EN: fmt.Sprintf("I accept that my company is responsible for protecting the exported file and its password, and that my company, not Messora, is responsible for any leak or damage caused by the file or the password reaching third parties. The download link is valid for %d days and every download is recorded.", st.ExportLinkDays)},
		}
	}
	verbTR, verbEN := "silinecektir", "deleted"
	if kind == KindAnonymize {
		verbTR, verbEN = "geri döndürülemez biçimde anonimleştirilecektir", "irreversibly anonymized"
	}
	return []Declaration{authority,
		{Key: "irreversible",
			TR: fmt.Sprintf("Talep onaylandıktan sonra %d günlük cayma süresi boyunca iptal edebileceğimi; bu süre bittiğinde şirketin verilerinin %s, çalışma alanının kapanacağını ve işlemin geri alınamayacağını anlıyorum.", st.CoolingOffDays, verbTR),
			EN: fmt.Sprintf("I understand that I can cancel the request during the %d-day cooling-off period after its approval, and that afterwards the company's data will be %s, the workspace will close and this cannot be undone.", st.CoolingOffDays, verbEN)},
		{Key: "invoices_kept",
			TR: "Fatura, proforma ve ödeme kayıtlarının vergi mevzuatı gereği 10 yıl boyunca, kişisel iletişim bilgileri maskelenerek saklanacağını kabul ederim.",
			EN: "I accept that invoices, proformas and payment records are kept for 10 years as tax law requires, with personal contact details masked."},
		{Key: "backups",
			TR: fmt.Sprintf("Silinen verilerin yedek döngüsü (%d gün) tamamlanana kadar yedeklerde kalacağını ve sonra kendiliğinden silineceğini anlıyorum.", BackupRetentionDays),
			EN: fmt.Sprintf("I understand that deleted data stays in backups until the backup rotation (%d days) completes, and is then removed.", BackupRetentionDays)},
	}
}

func apiDeclarations(ds []Declaration) []api.DataRequestDeclaration {
	out := make([]api.DataRequestDeclaration, len(ds))
	for i, d := range ds {
		out[i] = api.DataRequestDeclaration{Key: d.Key, TextTr: d.TR, TextEn: d.EN}
	}
	return out
}

// checkDeclarations requires every declaration of kind, and nothing else.
func checkDeclarations(kind string, st api.DataRequestSettings, version string, accepted []string) ([]Declaration, error) {
	if version != DeclarationVersion {
		return nil, apperr.Conflict("DECLARATIONS_CHANGED", "The declarations changed; read them again.")
	}
	want := Declarations(kind, st)
	got := map[string]bool{}
	for _, k := range accepted {
		got[k] = true
	}
	for _, d := range want {
		if !got[d.Key] {
			return nil, apperr.Validation("declarations", "Accept every declaration: "+d.Key)
		}
		delete(got, d.Key)
	}
	for k := range got {
		return nil, apperr.Validation("declarations", "Unknown declaration: "+k)
	}
	return want, nil
}

// ── Helpers ────────────────────────────────────────────────────────────────

// tx runs fn in a transaction of ctx.
func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	t, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = t.Rollback(ctx) }()
	if err := fn(s.q.WithTx(t)); err != nil {
		return err
	}
	return t.Commit(ctx)
}

// pctx is ctx as platform work.
func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

// tenantTx is a platform transaction scoped to one company's rows.
func (s *Service) tenantTx(ctx context.Context, id uuid.UUID, fn func(ctx context.Context, q *db.Queries) error) error {
	c := pctx(ctx)
	return s.tx(c, func(q *db.Queries) error {
		if err := q.SetTenantLocal(c, id.String()); err != nil {
			return err
		}
		return fn(c, q)
	})
}

// event records a step of r's timeline and its audit entry (in the
// company's log; in the platform's too for platform work).
func event(ctx context.Context, q *db.Queries, r db.DataRequest, ev, actorKind string, actor *principal.Principal, note string, changes map[string]any) error {
	var actorID *uuid.UUID
	name := ""
	if actor != nil && actor.Kind == principal.KindUser {
		id := actor.ID
		actorID, name = &id, actor.Name
		if name == "" {
			name = actor.Email
		}
	}
	if err := q.InsertDataRequestEvent(ctx, db.InsertDataRequestEventParams{TenantID: r.TenantID, RequestID: r.ID, Event: ev,
		ActorKind: actorKind, ActorID: actorID, ActorName: clip(name, 200), Note: clip(note, 2000)}); err != nil {
		return err
	}
	if changes == nil {
		changes = map[string]any{}
	}
	changes["kind"], changes["status"] = r.Kind, r.Status
	// Jobs run without a principal: the entry's actor is the system.
	e := audit.Entry{Action: "data_request." + ev, EntityType: "data_request", EntityID: &r.ID, Changes: changes}
	if err := audit.RecordInTenant(ctx, q, e); err != nil {
		return err
	}
	if tenant.IsPlatform(ctx) && actorKind == "admin" {
		tid := r.TenantID
		e.Tenant = &tid
		return audit.Record(ctx, q, e)
	}
	return nil
}

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

func notFound() error { return apperr.NotFound("Data request not found.") }

func noRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

func ptr[T any](v T) *T { return &v }

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func isOpen(status string) bool {
	switch status {
	case StatusPending, StatusQueued, StatusRunning, StatusCoolingOff:
		return true
	}
	return false
}

// ── API views ──────────────────────────────────────────────────────────────

type storedDeclaration struct {
	Key string `json:"key"`
	TR  string `json:"text_tr"`
	EN  string `json:"text_en"`
}

// view is r as the API shows it; platform adds what only the platform
// panel sees.
func (s *Service) view(r db.DataRequest, events []db.DataRequestEvent, platform bool, tenantName, tenantSlug string) api.DataRequest {
	now := s.now()
	v := api.DataRequest{Id: r.ID, Kind: api.DataRequestKind(r.Kind), Status: api.DataRequestStatus(r.Status), Note: nonEmpty(r.Note),
		CreatedAt: r.CreatedAt, DueAt: r.DueAt, AutoApproved: r.AutoApproved, DecidedAt: r.DecidedAt, DecisionReason: nonEmpty(r.DecisionReason),
		RunAfter: r.RunAfter, StartedAt: r.StartedAt, CompletedAt: r.CompletedAt, ExpiresAt: r.ExpiresAt, FileSize: r.FileSize,
		DownloadCount: int(r.DownloadCount), Error: nonEmpty(r.Error), DeclarationVersion: r.DeclarationVersion, DeclaredAt: r.DeclaredAt,
		CanCancel:         r.Status == StatusPending || r.Status == StatusCoolingOff,
		PasswordAvailable: r.Status == StatusReady && r.PasswordEnc != nil && (r.ExpiresAt == nil || r.ExpiresAt.After(now)),
		Overdue:           ptr(isOpen(r.Status) && now.After(r.DueAt)),
		Declarations:      []api.DataRequestAcceptedDeclaration{}, Events: []api.DataRequestEvent{}}
	if r.RequestedBy != nil {
		v.RequestedBy = &api.DataRequestPerson{Id: *r.RequestedBy, Name: r.RequesterName, Email: r.RequesterEmail}
	}
	var ds []storedDeclaration
	_ = json.Unmarshal(r.Declarations, &ds)
	for _, d := range ds {
		text := d.EN
		if r.RequesterLocale == "tr" {
			text = d.TR
		}
		v.Declarations = append(v.Declarations, api.DataRequestAcceptedDeclaration{Key: d.Key, Text: text})
	}
	for _, e := range events {
		if e.RequestID != r.ID {
			continue
		}
		v.Events = append(v.Events, api.DataRequestEvent{Id: e.ID, Event: api.DataRequestEventEvent(e.Event),
			ActorKind: api.DataRequestEventActorKind(e.ActorKind), ActorName: nonEmpty(e.ActorName), Note: nonEmpty(e.Note), CreatedAt: e.CreatedAt})
	}
	if platform {
		v.Tenant = &api.TenantRef{Id: r.TenantID, Name: tenantName, Slug: tenantSlug}
		if r.DeclaredIp != nil {
			v.DeclaredIp = ptr(r.DeclaredIp.String())
		}
	}
	return v
}
