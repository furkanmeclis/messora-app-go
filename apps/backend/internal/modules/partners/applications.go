package partners

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"net/mail"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Application statuses.
const (
	StatusPending  = "pending"
	StatusApproved = "approved"
	StatusRejected = "rejected"
)

// Workspace modes of an approval.
const (
	ModeNew      = "new"
	ModeExisting = "existing"
)

// Public form limits: per client address and per applicant address.
var (
	applyPerAddress = ratelimit.Limit{Rate: 10, Period: time.Hour, Burst: 10}
	applyPerEmail   = ratelimit.Limit{Rate: 3, Period: 24 * time.Hour, Burst: 3}
)

// volumes are the expected monthly messages a form may choose.
var volumes = []string{"lt_10k", "10k_50k", "50k_250k", "250k_1m", "gt_1m"}

const refAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

func newReference() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	for i := range b {
		b[i] = refAlphabet[int(b[i])%len(refAlphabet)]
	}
	return "PA-" + string(b)
}

func (s *Service) limit(ctx context.Context, key string, lim ratelimit.Limit) error {
	if s.o.Limiter == nil {
		return nil
	}
	r, err := s.o.Limiter.Allow(ctx, tenant.GlobalRedisKey("rl:partner-apply:"+key), lim)
	if err != nil {
		return nil // fail open, like the rest of the rate limits
	}
	if !r.Allowed {
		return apperr.RateLimited("RATE_LIMITED", "Too many applications. Please try again later.", r.RetryAfter)
	}
	return nil
}

func formText(field, v string, minLen, maxLen int, multiline bool) (string, error) {
	v = strings.TrimSpace(v)
	n := utf8.RuneCountInString(v)
	bad := strings.IndexFunc(v, func(r rune) bool {
		return unicode.IsControl(r) && (!multiline || (r != '\n' && r != '\r' && r != '\t'))
	})
	if n < minLen || n > maxLen || bad >= 0 {
		return "", apperr.Validation(field, "Check this field")
	}
	return v, nil
}

// Apply records a provider application from the public form and e-mails
// the applicant and the platform admins. An address with an open
// application gets that application's reference back and nothing is sent.
func (s *Service) Apply(ctx context.Context, in api.PartnerApplicationRequest) (api.PartnerApplicationReceipt, error) {
	meta := principal.Meta(ctx)
	if meta.IP.IsValid() {
		if err := s.limit(ctx, "ip:"+meta.IP.String(), applyPerAddress); err != nil {
			return api.PartnerApplicationReceipt{}, err
		}
	}
	p := db.InsertPartnerApplicationParams{Reference: newReference(), Locale: "tr", SubmittedUserAgent: clip(meta.UserAgent, 500)}
	var err error
	if p.Company, err = formText("company", in.Company, 1, 160, false); err != nil {
		return api.PartnerApplicationReceipt{}, err
	}
	if p.ContactName, err = formText("contact_name", in.ContactName, 1, 120, false); err != nil {
		return api.PartnerApplicationReceipt{}, err
	}
	addr, err := mail.ParseAddress(strings.TrimSpace(string(in.Email)))
	if err != nil || addr.Name != "" || !strings.Contains(addr.Address, ".") || len(addr.Address) > 254 {
		return api.PartnerApplicationReceipt{}, apperr.Validation("email", "Enter a valid e-mail address")
	}
	p.Email = strings.ToLower(addr.Address)
	if p.Phone, err = formText("phone", in.Phone, 7, 40, false); err != nil || strings.Trim(p.Phone, "+0123456789 ()-./") != "" {
		return api.PartnerApplicationReceipt{}, apperr.Validation("phone", "Enter a valid phone number")
	}
	if in.Website != nil {
		if p.Website, err = formText("website", *in.Website, 0, 200, false); err != nil {
			return api.PartnerApplicationReceipt{}, err
		}
		if p.Website != "" && !validWebsite(p.Website) {
			return api.PartnerApplicationReceipt{}, apperr.Validation("website", "Enter a web address")
		}
	}
	if !slices.Contains(volumes, string(in.ExpectedMonthlyMessages)) {
		return api.PartnerApplicationReceipt{}, apperr.Validation("expected_monthly_messages", "Choose the expected monthly messages")
	}
	p.ExpectedMonthlyMessages = string(in.ExpectedMonthlyMessages)
	if p.UseCase, err = formText("use_case", in.UseCase, 1, 4000, true); err != nil {
		return api.PartnerApplicationReceipt{}, err
	}
	if in.Locale != nil && *in.Locale == api.PartnerApplicationRequestLocaleEn {
		p.Locale = "en"
	}
	if p.Consents, err = consents(in.Consents); err != nil {
		return api.PartnerApplicationReceipt{}, err
	}
	if in.SourcePage != nil {
		p.SourcePage = clip(strings.TrimSpace(*in.SourcePage), 200)
	}
	attribution := map[string]string{}
	for k, v := range deref(in.Attribution) {
		if len(attribution) < 16 {
			attribution[clip(k, 30)] = clip(v, 200)
		}
	}
	p.Attribution, _ = json.Marshal(attribution)
	if meta.IP.IsValid() {
		ip := meta.IP
		p.SubmittedIp = &ip
	}
	if err := s.limit(ctx, "email:"+p.Email, applyPerEmail); err != nil {
		return api.PartnerApplicationReceipt{}, err
	}
	c := pctx(ctx)
	var a db.PartnerApplication
	created := false
	err = s.platformTx(c, func(q *db.Queries) error {
		var err error
		a, err = q.InsertPartnerApplication(c, p)
		if noRows(err) { // an open application of this address
			a, err = q.GetPendingPartnerApplicationByEmail(c, p.Email)
			return err
		}
		if err != nil {
			return err
		}
		created = true
		return q.InsertPartnerApplicationEvent(c, db.InsertPartnerApplicationEventParams{ApplicationID: a.ID, Event: "received",
			ActorKind: "applicant", ActorName: a.ContactName})
	})
	if err != nil {
		return api.PartnerApplicationReceipt{}, err
	}
	if created {
		s.mailApplicant(ctx, a, templates.PartnerApplicationReceived, "", false, "")
	}
	return api.PartnerApplicationReceipt{Reference: a.Reference}, nil
}

func validWebsite(v string) bool {
	if !strings.Contains(v, "://") {
		v = "https://" + v
	}
	u, err := url.Parse(v)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && strings.Contains(u.Host, ".")
}

// consents keeps the accepted consents; the privacy notice (kvkk) is
// required.
func consents(in []api.PartnerApplicationConsent) ([]byte, error) {
	out := make([]api.PartnerApplicationConsent, 0, len(in))
	kvkk := false
	for _, c := range in {
		key := strings.TrimSpace(c.Key)
		text, err := formText("consents", c.Text, 1, 1000, true)
		if err != nil || key == "" || len(key) > 40 {
			return nil, apperr.Validation("consents", "Accept the privacy notice")
		}
		kvkk = kvkk || key == "kvkk"
		out = append(out, api.PartnerApplicationConsent{Key: key, Text: text})
	}
	if !kvkk || len(out) > 5 {
		return nil, apperr.Validation("consents", "Accept the privacy notice")
	}
	return json.Marshal(out)
}

func clip(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

// ── The platform admin panel ───────────────────────────────────────────────

func admin(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || !p.Platform {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	return p, nil
}

// platformTx runs fn in a platform transaction.
func (s *Service) platformTx(ctx context.Context, fn func(q *db.Queries) error) error {
	c := pctx(ctx)
	return s.tx(c, func(_ pgx.Tx, q *db.Queries) error { return fn(q) })
}

// Applications lists the applications (newest first) and the count of
// each status.
func (s *Service) Applications(ctx context.Context, p api.ListPlatformPartnerApplicationsParams) (api.PartnerApplicationList, error) {
	out := api.PartnerApplicationList{Applications: []api.PartnerApplication{}}
	if _, err := admin(ctx); err != nil {
		return out, err
	}
	c := pctx(ctx)
	params := db.ListPartnerApplicationsParams{}
	if p.Status != nil {
		params.Status = ptr(string(*p.Status))
	}
	if p.Q != nil {
		if q := strings.TrimSpace(*p.Q); q != "" {
			params.Q = &q
		}
	}
	rows, err := s.q.ListPartnerApplications(c, params)
	if err != nil {
		return out, err
	}
	for _, r := range rows {
		out.Applications = append(out.Applications, applicationToAPI(r.PartnerApplication, r.TenantName, r.TenantSlug, ""))
	}
	counts, err := s.q.CountPartnerApplicationsByStatus(c)
	if err != nil {
		return out, err
	}
	for _, n := range counts {
		switch n.Status {
		case StatusPending:
			out.Counts.Pending = n.N
		case StatusApproved:
			out.Counts.Approved = n.N
		case StatusRejected:
			out.Counts.Rejected = n.N
		}
	}
	return out, nil
}

// Application returns one application with its timeline and the
// workspaces its applicant owns.
func (s *Service) Application(ctx context.Context, id uuid.UUID) (api.PartnerApplication, error) {
	if _, err := admin(ctx); err != nil {
		return api.PartnerApplication{}, err
	}
	c := pctx(ctx)
	r, err := s.q.GetPartnerApplication(c, id)
	if noRows(err) {
		return api.PartnerApplication{}, apperr.NotFound("Application not found")
	}
	if err != nil {
		return api.PartnerApplication{}, err
	}
	decider := ""
	events, err := s.q.ListPartnerApplicationEvents(c, id)
	if err != nil {
		return api.PartnerApplication{}, err
	}
	ev := make([]api.PartnerApplicationEvent, len(events))
	for i, e := range events {
		ev[i] = api.PartnerApplicationEvent{Event: e.Event, ActorKind: api.PartnerApplicationEventActorKind(e.ActorKind), ActorName: e.ActorName,
			Note: e.Note, CreatedAt: e.CreatedAt}
		if e.ActorKind == "admin" && (e.Event == StatusApproved || e.Event == StatusRejected) {
			decider = e.ActorName
		}
	}
	out := applicationToAPI(r.PartnerApplication, r.TenantName, r.TenantSlug, decider)
	out.Events = &ev
	owned, err := s.q.ListOwnedWorkspacesByEmail(c, r.PartnerApplication.Email)
	if err != nil {
		return api.PartnerApplication{}, err
	}
	ws := make([]api.PartnerApplicationWorkspace, len(owned))
	for i, w := range owned {
		ws[i] = api.PartnerApplicationWorkspace{Id: w.ID, Name: w.Name, Slug: w.Slug, PlanKey: w.PlanKey}
	}
	out.OwnedWorkspaces = &ws
	return out, nil
}

// Approve approves a pending application: it opens the provider workspace
// and invites the applicant as its owner, or enables one the applicant
// owns, assigns the plan (which must include the partner feature) and
// e-mails the applicant.
func (s *Service) Approve(ctx context.Context, id uuid.UUID, in api.PartnerApplicationApproval) (api.PartnerApplicationApproved, error) {
	var out api.PartnerApplicationApproved
	adm, err := admin(ctx)
	if err != nil {
		return out, err
	}
	if s.o.CreateWorkspace == nil || s.o.SetPlan == nil || s.o.PlanFeatures == nil {
		return out, apperr.Unavailable("PARTNERS_UNAVAILABLE", "Approvals are not available")
	}
	planKey := strings.TrimSpace(in.PlanKey)
	features, active, err := s.o.PlanFeatures(ctx, planKey)
	switch {
	case noRows(err):
		return out, apperr.Validation("plan_key", "Unknown plan")
	case err != nil:
		return out, err
	case !active:
		return out, apperr.Validation("plan_key", "This plan is switched off; switch it on first")
	case !features[string(entitlements.Partner)]:
		return out, apperr.Validation("plan_key", "The plan does not include the partner feature")
	case !features[string(entitlements.PublicAPI)]:
		// Providers work through API keys, which need the public API
		// extension included in the plan (the matrix, preflight F-11).
		return out, apperr.Validation("plan_key", "The plan does not include the public API")
	}
	note := strings.TrimSpace(deref(in.Note))
	if utf8.RuneCountInString(note) > 2000 {
		return out, apperr.Validation("note", "At most 2000 characters")
	}
	c := pctx(ctx)
	// The application stays locked while the workspace is prepared, so two
	// admins cannot approve it twice.
	err = s.tx(c, func(_ pgx.Tx, q *db.Queries) error {
		a, err := q.GetPartnerApplicationForUpdate(c, id)
		if noRows(err) {
			return apperr.NotFound("Application not found")
		}
		if err != nil {
			return err
		}
		if a.Status != StatusPending {
			return apperr.Conflict(CodeDecided, "The application was already decided")
		}
		mode := string(in.Workspace.Mode)
		var tid uuid.UUID
		var events []db.InsertPartnerApplicationEventParams
		ev := func(event, kind, note string) {
			e := db.InsertPartnerApplicationEventParams{ApplicationID: id, Event: event, ActorKind: kind, Note: note}
			if kind == "admin" {
				e.ActorID, e.ActorName = &adm.ID, adminName(adm)
			}
			events = append(events, e)
		}
		ev(StatusApproved, "admin", note)
		switch mode {
		case ModeExisting:
			if in.Workspace.TenantId == nil {
				return apperr.Validation("workspace.tenant_id", "Choose one of the applicant's workspaces")
			}
			owned, err := q.ListOwnedWorkspacesByEmail(c, a.Email)
			if err != nil {
				return err
			}
			if !slices.ContainsFunc(owned, func(w db.ListOwnedWorkspacesByEmailRow) bool { return w.ID == *in.Workspace.TenantId }) {
				return apperr.Validation("workspace.tenant_id", "The applicant does not own this workspace")
			}
			tid = *in.Workspace.TenantId
		case ModeNew:
			name := a.Company
			if in.Workspace.Name != nil {
				if name, err = formText("workspace.name", *in.Workspace.Name, 1, 160, false); err != nil {
					return err
				}
			}
			slug, err := s.o.Identity.FreeSlug(ctx, name)
			if err != nil {
				return err
			}
			loc := api.Locale(a.Locale)
			email := api.Email(a.Email)
			created, err := s.o.CreateWorkspace(ctx, adm, api.CreatePlatformTenantRequest{Name: name, Slug: slug, Locale: &loc, OwnerEmail: &email})
			if err != nil {
				return err
			}
			tid = created.Tenant.Id
			ev("workspace_created", "system", name)
			if created.OwnerInvitation != nil {
				out.OwnerInvitation = created.OwnerInvitation
				ev("owner_invited", "system", created.OwnerInvitation.Email)
			}
		default:
			return apperr.Validation("workspace.mode", "new or existing")
		}
		if _, err := s.o.SetPlan(ctx, tid, api.SetTenantPlanRequest{PlanKey: planKey}); err != nil {
			return err
		}
		ev("plan_assigned", "system", planKey)
		// Providers work through API keys: the workspace gets the public
		// API extension the plan includes, as the approving admin
		// (preflight F-11).
		if s.o.InstallPublicAPI != nil {
			created, err := s.o.InstallPublicAPI(ctx, tid)
			if err != nil {
				return err
			}
			if created {
				if err := audit.Record(c, q, audit.Entry{Action: "extension.install", EntityType: "extension", Tenant: &tid,
					Changes: map[string]any{"extension": "public-api", "via": "partner_approval", "application": id}}); err != nil {
					return err
				}
			}
		}
		if _, err := q.DecidePartnerApplication(c, db.DecidePartnerApplicationParams{ID: id, Status: StatusApproved, TenantID: &tid,
			WorkspaceMode: &mode, PlanKey: &planKey, DecidedBy: &adm.ID, DecisionReason: note}); err != nil {
			return err
		}
		for _, e := range events {
			if err := q.InsertPartnerApplicationEvent(c, e); err != nil {
				return err
			}
		}
		return audit.Record(c, q, audit.Entry{Action: "partner_application.approve", EntityType: "partner_application", EntityID: &id,
			Tenant: &tid, Changes: map[string]any{"reference": a.Reference, "company": a.Company, "workspace_mode": mode, "plan": planKey}})
	})
	if err != nil {
		return out, err
	}
	r, err := s.q.GetPartnerApplication(c, id)
	if err != nil {
		return out, err
	}
	link := ""
	if r.PartnerApplication.WorkspaceMode != nil && *r.PartnerApplication.WorkspaceMode == ModeExisting && r.PartnerApplication.TenantID != nil {
		link = s.o.Identity.WorkspaceLink(tenant.WithID(ctx, *r.PartnerApplication.TenantID), "/")
	}
	s.mailApplicant(ctx, r.PartnerApplication, templates.PartnerApplicationApproved, "", deref(r.PartnerApplication.WorkspaceMode) == ModeNew, link)
	out.Application, err = s.Application(ctx, id)
	return out, err
}

// Reject rejects a pending application with a reason the applicant is
// e-mailed.
func (s *Service) Reject(ctx context.Context, id uuid.UUID, reason string) (api.PartnerApplication, error) {
	adm, err := admin(ctx)
	if err != nil {
		return api.PartnerApplication{}, err
	}
	reason = strings.TrimSpace(reason)
	if n := utf8.RuneCountInString(reason); n < 3 || n > 2000 {
		return api.PartnerApplication{}, apperr.Validation("reason", "Give the applicant a reason")
	}
	c := pctx(ctx)
	var a db.PartnerApplication
	err = s.platformTx(c, func(q *db.Queries) error {
		var err error
		a, err = q.DecidePartnerApplication(c, db.DecidePartnerApplicationParams{ID: id, Status: StatusRejected, DecidedBy: &adm.ID,
			DecisionReason: reason})
		if noRows(err) {
			if _, err := q.GetPartnerApplication(c, id); noRows(err) {
				return apperr.NotFound("Application not found")
			}
			return apperr.Conflict(CodeDecided, "The application was already decided")
		}
		if err != nil {
			return err
		}
		if err := q.InsertPartnerApplicationEvent(c, db.InsertPartnerApplicationEventParams{ApplicationID: id, Event: StatusRejected,
			ActorKind: "admin", ActorID: &adm.ID, ActorName: adminName(adm), Note: reason}); err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "partner_application.reject", EntityType: "partner_application", EntityID: &id,
			Changes: map[string]any{"reference": a.Reference, "company": a.Company, "reason": reason}})
	})
	if err != nil {
		return api.PartnerApplication{}, err
	}
	s.mailApplicant(ctx, a, templates.PartnerApplicationRejected, reason, false, "")
	return s.Application(ctx, id)
}

func adminName(p *principal.Principal) string {
	if p.Name != "" {
		return p.Name
	}
	return p.Email
}

func applicationToAPI(a db.PartnerApplication, tenantName, tenantSlug *string, decider string) api.PartnerApplication {
	out := api.PartnerApplication{Id: a.ID, Reference: a.Reference, Status: api.PartnerApplicationStatus(a.Status), Company: a.Company,
		ContactName: a.ContactName, Email: a.Email, Phone: a.Phone, Website: a.Website,
		ExpectedMonthlyMessages: api.PartnerExpectedVolume(a.ExpectedMonthlyMessages), UseCase: a.UseCase,
		Locale: api.PartnerApplicationLocale(a.Locale), Consents: []api.PartnerApplicationConsent{}, Attribution: map[string]string{},
		SourcePage: a.SourcePage, CreatedAt: a.CreatedAt, UpdatedAt: a.UpdatedAt, WorkspaceMode: a.WorkspaceMode, PlanKey: a.PlanKey,
		DecidedAt: a.DecidedAt, DecisionReason: a.DecisionReason}
	_ = json.Unmarshal(a.Consents, &out.Consents)
	_ = json.Unmarshal(a.Attribution, &out.Attribution)
	if a.SubmittedIp != nil {
		out.SubmittedIp = ptr(a.SubmittedIp.String())
	}
	if a.TenantID != nil && tenantName != nil {
		out.Workspace = &api.PartnerApplicationWorkspace{Id: *a.TenantID, Name: *tenantName, Slug: deref(tenantSlug), PlanKey: a.PlanKey}
	}
	if decider != "" {
		out.DecidedBy = &decider
	}
	return out
}
