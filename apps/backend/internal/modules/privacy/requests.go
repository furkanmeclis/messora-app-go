package privacy

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The company's side: an owner (privacy.manage, checked by the API guard)
// of ctx's workspace.

// member is the signed-in person; support sessions, API keys and AI
// clients acting for a member cannot make, cancel or open data requests.
func member(ctx context.Context) (*principal.Principal, error) {
	p, err := reader(ctx)
	if err != nil {
		return nil, err
	}
	if aiClient(p) {
		return nil, apperr.Forbidden("FORBIDDEN", "Data requests are made by a person in the panel")
	}
	return p, nil
}

// reader is a member who may read the requests' status and timeline: the
// person, or an AI client acting for them (a connected app, the in-panel
// assistant), whose answer holds no link and no password. Support
// sessions and API keys may not.
func reader(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || p.Kind != principal.KindUser || p.Platform {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	if p.Support != nil {
		return nil, apperr.Forbidden("SUPPORT_SESSION", "Support sessions cannot make data requests")
	}
	return p, nil
}

// aiClient reports whether p is a member's AI client (a connected app or
// the in-panel assistant).
func aiClient(p *principal.Principal) bool { return p.MCP != nil || p.Assistant != nil }

// forAIClient is v as a member's AI client reads it: a platform admin who
// decided the request is "Messora", not named, and no member's e-mail is
// in it (the requester's is empty; a name that is an e-mail, the fallback
// for a member without a name, is left out). The panel and the platform
// keep the full view.
func forAIClient(v api.DataRequest) api.DataRequest {
	if v.RequestedBy != nil {
		by := *v.RequestedBy
		by.Email = ""
		if strings.Contains(by.Name, "@") {
			by.Name = ""
		}
		v.RequestedBy = &by
	}
	events := make([]api.DataRequestEvent, len(v.Events))
	for i, e := range v.Events {
		switch {
		case e.ActorKind == api.DataRequestEventActorKindAdmin && e.ActorName != nil:
			e.ActorName = ptr("Messora")
		case e.ActorName != nil && strings.Contains(*e.ActorName, "@"):
			e.ActorName = nil
		}
		events[i] = e
	}
	v.Events = events
	return v
}

// Options are the declarations and periods of the request form.
func (s *Service) Options(ctx context.Context) (api.DataRequestOptions, error) {
	p, err := member(ctx)
	if err != nil {
		return api.DataRequestOptions{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.DataRequestOptions{}, err
	}
	mfa, err := s.o.Identity.HasTwoFactor(ctx, p.ID)
	if err != nil {
		return api.DataRequestOptions{}, err
	}
	out := api.DataRequestOptions{Version: DeclarationVersion, AutoApproveExports: st.AutoApproveExports, CoolingOffDays: st.CoolingOffDays,
		ExportLinkDays: st.ExportLinkDays, LegalDeadlineDays: int(LegalDeadline / (24 * time.Hour)), BackupRetentionDays: BackupRetentionDays,
		RequiresCode: mfa}
	out.Declarations.Export = apiDeclarations(Declarations(KindExport, st))
	out.Declarations.Anonymize = apiDeclarations(Declarations(KindAnonymize, st))
	out.Declarations.Delete = apiDeclarations(Declarations(KindDelete, st))
	return out, nil
}

// Create records a request after confirming the person's identity.
func (s *Service) Create(ctx context.Context, req api.CreateDataRequest) (api.DataRequest, error) {
	p, err := member(ctx)
	if err != nil {
		return api.DataRequest{}, err
	}
	kind := string(req.Kind)
	switch kind {
	case KindExport, KindAnonymize, KindDelete:
	default:
		return api.DataRequest{}, apperr.Validation("kind", "export, anonymize or delete")
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.DataRequest{}, err
	}
	decl, err := checkDeclarations(kind, st, req.DeclarationVersion, req.Declarations)
	if err != nil {
		return api.DataRequest{}, err
	}
	if err := s.o.Identity.ConfirmIdentity(ctx, p, req.Password, req.Code, true); err != nil {
		return api.DataRequest{}, err
	}
	u, err := s.q.GetUserByID(tenant.System(ctx), p.ID)
	if err != nil {
		return api.DataRequest{}, err
	}
	stored := make([]storedDeclaration, len(decl))
	for i, d := range decl {
		stored[i] = storedDeclaration(d)
	}
	raw, _ := json.Marshal(stored)
	now := s.now()
	m := principal.Meta(ctx)
	params := db.InsertDataRequestParams{Kind: kind, Status: StatusPending, Note: clip(deref(req.Note), 2000), RequestedBy: &p.ID,
		RequesterEmail: u.Email, RequesterName: clip(u.Name, 200), RequesterLocale: templates.Locale(u.Locale), Declarations: raw,
		DeclarationVersion: DeclarationVersion, DeclaredUserAgent: clip(m.UserAgent, 500), DueAt: now.Add(LegalDeadline)}
	if m.IP.IsValid() {
		ip := m.IP
		params.DeclaredIp = &ip
	}
	auto := kind == KindExport && st.AutoApproveExports
	if auto {
		params.Status, params.AutoApproved, params.RunAfter, params.DecidedAt = StatusQueued, true, &now, &now
	}
	var r db.DataRequest
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		if r, err = q.InsertDataRequest(ctx, params); err != nil {
			return err
		}
		if err := event(ctx, q, r, "requested", "customer", p, "", map[string]any{"declaration_version": DeclarationVersion}); err != nil {
			return err
		}
		if auto {
			return event(ctx, q, r, "auto_approved", "system", nil, "", nil)
		}
		return nil
	})
	var pe *pgconn.PgError
	if errors.As(err, &pe) && pe.Code == "23505" {
		return api.DataRequest{}, apperr.Conflict("DATA_REQUEST_OPEN", "A request of this kind is already open.")
	}
	if err != nil {
		return api.DataRequest{}, err
	}
	if auto {
		s.mailCustomer(ctx, r, templates.DataRequestApproved, "")
		s.start(ctx, r)
	} else {
		s.mailCustomer(ctx, r, templates.DataRequestReceived, "")
		s.mailAdmins(ctx, r)
	}
	return s.Get(ctx, r.ID)
}

// List returns the company's requests with their timelines.
func (s *Service) List(ctx context.Context) ([]api.DataRequest, error) {
	p, err := reader(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListDataRequests(ctx)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.ID
	}
	events, err := s.q.ListDataRequestEvents(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := make([]api.DataRequest, len(rows))
	for i, r := range rows {
		out[i] = s.view(r, events, false, "", "")
		if aiClient(p) {
			out[i] = forAIClient(out[i])
		}
	}
	return out, nil
}

// Get returns one request.
func (s *Service) Get(ctx context.Context, id uuid.UUID) (api.DataRequest, error) {
	p, err := reader(ctx)
	if err != nil {
		return api.DataRequest{}, err
	}
	r, err := s.q.GetDataRequest(ctx, id)
	if noRows(err) {
		return api.DataRequest{}, notFound()
	}
	if err != nil {
		return api.DataRequest{}, err
	}
	events, err := s.q.ListDataRequestEvents(ctx, []uuid.UUID{id})
	if err != nil {
		return api.DataRequest{}, err
	}
	v := s.view(r, events, false, "", "")
	if aiClient(p) {
		v = forAIClient(v)
	}
	return v, nil
}

// Cancel withdraws a request waiting for approval or in its cooling-off
// period.
func (s *Service) Cancel(ctx context.Context, id uuid.UUID) (api.DataRequest, error) {
	p, err := member(ctx)
	if err != nil {
		return api.DataRequest{}, err
	}
	var r db.DataRequest
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		r, err = q.CancelDataRequest(ctx, id)
		if noRows(err) {
			if _, gerr := q.GetDataRequest(ctx, id); noRows(gerr) {
				return notFound()
			}
			return apperr.Conflict("DATA_REQUEST_NOT_CANCELLABLE", "The request can no longer be cancelled.")
		}
		if err != nil {
			return err
		}
		return event(ctx, q, r, "cancelled", "customer", p, "", nil)
	})
	if err != nil {
		return api.DataRequest{}, err
	}
	s.mailCustomer(ctx, r, templates.DataRequestCancelled, "")
	return s.Get(ctx, id)
}

// readyExport loads an export that can be opened now.
func (s *Service) readyExport(ctx context.Context, id uuid.UUID) (db.DataRequest, error) {
	r, err := s.q.GetDataRequest(ctx, id)
	if noRows(err) {
		return r, notFound()
	}
	if err != nil {
		return r, err
	}
	if r.Kind != KindExport || r.Status != StatusReady || r.FileKey == nil || r.PasswordEnc == nil ||
		(r.ExpiresAt != nil && !r.ExpiresAt.After(s.now())) {
		return r, apperr.Conflict("EXPORT_NOT_READY", "The export is not ready or its link has expired.")
	}
	return r, nil
}

// passwordAD binds a sealed password to its request.
func passwordAD(id uuid.UUID) string { return "data_request_password:" + id.String() }

// RevealPassword returns an export's ZIP password after checking the
// person's account password again. Every view is recorded.
func (s *Service) RevealPassword(ctx context.Context, id uuid.UUID, password string) (string, error) {
	p, err := member(ctx)
	if err != nil {
		return "", err
	}
	if err := s.o.Identity.ConfirmIdentity(ctx, p, password, nil, false); err != nil {
		return "", err
	}
	r, err := s.readyExport(ctx, id)
	if err != nil {
		return "", err
	}
	plain, err := s.o.Sealer.Open(r.PasswordEnc, passwordAD(r.ID))
	if err != nil {
		return "", err
	}
	if err := s.tx(ctx, func(q *db.Queries) error { return event(ctx, q, r, "password_viewed", "customer", p, "", nil) }); err != nil {
		return "", err
	}
	return string(plain), nil
}

// OpenDownload checks an export can be downloaded, records the download
// and returns its object key in Objects() and a file name.
func (s *Service) OpenDownload(ctx context.Context, id uuid.UUID) (key, filename string, err error) {
	p, err := member(ctx)
	if err != nil {
		return "", "", err
	}
	r, err := s.readyExport(ctx, id)
	if err != nil {
		return "", "", err
	}
	if storage.CheckTenantKey(storage.TenantKey(ctx), *r.FileKey) != nil {
		return "", "", apperr.Conflict("EXPORT_NOT_READY", "The export file is gone.")
	}
	if _, err := s.o.Private.Stat(ctx, *r.FileKey); errors.Is(err, storage.ErrNotFound) {
		return "", "", apperr.Conflict("EXPORT_NOT_READY", "The export file is gone.")
	} else if err != nil {
		return "", "", err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		if err := q.CountDataRequestDownload(ctx, r.ID); err != nil {
			return err
		}
		return event(ctx, q, r, "downloaded", "customer", p, "", map[string]any{"downloads": r.DownloadCount + 1})
	})
	if err != nil {
		return "", "", err
	}
	return *r.FileKey, "messora-export-" + r.CreatedAt.UTC().Format("2006-01-02") + ".zip", nil
}

// Objects is the store export files are kept in.
func (s *Service) Objects() storage.Store { return s.o.Private }

func deref(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}
