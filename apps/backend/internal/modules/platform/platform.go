// Package platform is the platform admin panel (admin.<base>): companies
// (tenants), their domains, suspension, accounts across companies, support
// access, platform settings and the audit trail of platform admins.
//
// Every request reaches it on the admin host, which runs as platform work
// (tenant.Platform: the messora_platform database role). Steps that write a
// company's own rows (its audit log, an owner invitation, a support
// session) scope the transaction to that company.
package platform

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/dnscheck"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/platform/region"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// settingReplyTo is the platform's Reply-To address.
const settingReplyTo = identity.SettingReplyTo

// Sender describes the platform's outgoing e-mail (SMTP_* settings).
type Sender struct {
	Configured bool
	From, Host string
}

// SenderFunc describes the platform sender in effect (the admin panel's,
// else the environment's).
type SenderFunc func(ctx context.Context) Sender

// Options configures the service.
type Options struct {
	Hosts tenant.Hosts
	// Invalidate drops cached host resolutions (tenant.Resolver).
	Invalidate func(hosts ...string)
	Sender     Sender
	// CurrentSender, when set, wins over Sender.
	CurrentSender SenderFunc
	// Plans gives a company's plan (custom_domain); nil = every feature.
	Plans entitlements.Provider
	// LookupTXT resolves TXT records (the zone's own servers, dnscheck, when nil).
	LookupTXT func(ctx context.Context, name string) ([]string, error)
	Logger    *slog.Logger
	// Runtime caches the runtime settings (dropped after a change).
	Runtime *platformcfg.Source
	// Fairness caches the fairness setting (dropped after a change).
	Fairness interface{ Invalidate() }
	// Onboardings retries and cancels Embedded Signup onboardings as
	// their company (channels.Service); nil = no Tech Provider.
	Onboardings Onboardings
	// AccountDeletion is an account's latest self-service deletion (the
	// privacy module; nil = none shown).
	AccountDeletion func(ctx context.Context, userID uuid.UUID) (*api.AccountDeletion, error)
	// TenantIYS is a company's İYS state (the İYS module; nil = not shown).
	TenantIYS func(ctx context.Context, tenantID uuid.UUID) (api.PlatformTenantIys, error)
	// AIReady reports whether the platform has a default AI key and model
	// that can be used (the ai module; nil = not checked).
	AIReady func(ctx context.Context) (bool, error)
}

// SetTenantIYS sets Options.TenantIYS.
func (s *Service) SetTenantIYS(fn func(ctx context.Context, tenantID uuid.UUID) (api.PlatformTenantIys, error)) {
	s.o.TenantIYS = fn
}

// SetAccountDeletion sets Options.AccountDeletion.
func (s *Service) SetAccountDeletion(fn func(ctx context.Context, userID uuid.UUID) (*api.AccountDeletion, error)) {
	s.o.AccountDeletion = fn
}

// Service implements the platform admin panel.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	id   *identity.Service
	o    Options
	now  func() time.Time
}

// New builds the service.
func New(pool *pgxpool.Pool, id *identity.Service, o Options) *Service {
	if o.LookupTXT == nil {
		// Ask the zone's own servers: a cloud resolver that answered "no
		// record" a minute ago would keep failing a correct record.
		o.LookupTXT = dnscheck.Resolver{}.LookupTXT
	}
	if o.Invalidate == nil {
		o.Invalidate = func(...string) {}
	}
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), id: id, o: o, now: time.Now}
}

// SetLookupTXT replaces the DNS lookup of domain verification (tests).
func (s *Service) SetLookupTXT(fn func(ctx context.Context, name string) ([]string, error)) {
	s.o.LookupTXT = fn
}

// ctx makes sure work runs as the platform (it does on the admin host).
func pctx(ctx context.Context) context.Context { return tenant.Platform(ctx) }

func (s *Service) tx(ctx context.Context, fn func(q *db.Queries) error) error {
	return s.id.PlatformTx(ctx, fn)
}

// inTenant runs fn in a platform transaction scoped to tenantID's rows.
func (s *Service) inTenant(ctx context.Context, tenantID uuid.UUID, fn func(q *db.Queries) error) error {
	return s.tx(ctx, func(q *db.Queries) error {
		if err := q.SetTenantLocal(pctx(ctx), tenantID.String()); err != nil {
			return err
		}
		return fn(q)
	})
}

// pageLimit bounds a page size (the spec allows 1–200).
func pageLimit(n int) int32 { return int32(min(max(n, 1), 200)) } //nolint:gosec // bounded above

func isNoRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

var errTenantNotFound = apperr.NotFound("Company not found")

// ── Overview ───────────────────────────────────────────────────────────────

// ── Tenants ────────────────────────────────────────────────────────────────

func strPtr(v string) *string {
	if v == "" {
		return nil
	}
	return &v
}

func tenantView(t db.Tenant) api.PlatformTenant {
	return api.PlatformTenant{Id: t.ID, Slug: t.Slug, Name: t.Name, PlanKey: t.PlanKey, Status: api.TenantStatus(t.Status),
		SubscriptionStatus: api.SubscriptionStatus(t.SubscriptionStatus), TrialEndsAt: t.TrialEndsAt,
		SuspendedAt: t.SuspendedAt, SuspendedReason: t.SuspendedReason, CreatedAt: t.CreatedAt,
		Country: &t.Country, CountrySource: (*api.CountrySource)(&t.CountrySource)}
}

func (s *Service) domainView(ctx context.Context, d db.TenantDomain) api.PlatformDomain {
	v := api.PlatformDomain{Id: d.ID, TenantId: d.TenantID, Hostname: d.Hostname, Kind: api.PlatformDomainKind(d.Kind),
		IsPrimary: d.IsPrimary, VerifiedAt: d.VerifiedAt, LastCheckedAt: d.LastCheckedAt, LastCheckError: d.LastCheckError, CreatedAt: d.CreatedAt,
		Serving: d.VerifiedAt != nil && s.ownHosts(ctx, d.TenantID)}
	if d.Kind == "custom" && d.VerificationToken != nil {
		v.Verification = &struct {
			Name  string                             `json:"name"`
			Type  api.PlatformDomainVerificationType `json:"type"`
			Value string                             `json:"value"`
		}{Name: "_messora." + d.Hostname, Type: api.TXT, Value: *d.VerificationToken}
	}
	// Visitors reach a custom domain through custom.<base>, which the
	// platform's wildcard record already points at the edge.
	if d.Kind == "custom" && s.o.Hosts.Base != "" {
		v.Routing = &struct {
			Name  string                        `json:"name"`
			Type  api.PlatformDomainRoutingType `json:"type"`
			Value string                        `json:"value"`
		}{Name: d.Hostname, Type: api.CNAME, Value: "custom." + s.o.Hosts.Base}
	}
	return v
}

// Tenant returns a company with its domains and owners.
func (s *Service) Tenant(ctx context.Context, id uuid.UUID) (api.PlatformTenantDetail, error) {
	ctx = pctx(ctx)
	t, err := s.q.GetTenant(ctx, id)
	if isNoRows(err) {
		return api.PlatformTenantDetail{}, errTenantNotFound
	}
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	domains, err := s.q.ListTenantDomains(ctx, id)
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	owners, err := s.q.TenantOwners(ctx, id)
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	members, err := s.q.CountTenantMembers(ctx, id)
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	v := tenantView(t)
	out := api.PlatformTenantDetail{Id: v.Id, Slug: v.Slug, Name: v.Name, PlanKey: v.PlanKey, Status: v.Status, SubscriptionStatus: v.SubscriptionStatus,
		TrialEndsAt: v.TrialEndsAt, SuspendedAt: v.SuspendedAt, SuspendedReason: v.SuspendedReason, CreatedAt: v.CreatedAt,
		MemberCount: members, Domains: make([]api.PlatformDomain, 0, len(domains)), Country: v.Country, CountrySource: v.CountrySource}
	out.Owners = make([]struct {
		Email string    `json:"email"`
		Id    uuid.UUID `json:"id"`
		Name  string    `json:"name"`
	}, len(owners))
	for i, o := range owners {
		out.Owners[i].Email, out.Owners[i].Id, out.Owners[i].Name = o.Email, o.ID, o.Name
	}
	primary := ""
	for _, d := range domains {
		out.Domains = append(out.Domains, s.domainView(ctx, d))
		if d.IsPrimary && d.VerifiedAt != nil {
			primary = d.Hostname
			out.PrimaryHost = strPtr(d.Hostname)
		}
		if d.Kind == "subdomain" && out.Hosting.Subdomain == nil {
			out.Hosting.Subdomain = strPtr(d.Hostname)
		}
	}
	out.Hosting.OwnHosts = s.ownHosts(ctx, id)
	out.Hosting.SharedUrl = s.o.Hosts.SharedURL()
	out.Hosting.LinksUrl, _ = s.o.Hosts.LinkOrigin(out.Hosting.OwnHosts, primary, "")
	out.Url = strPtr(out.Hosting.LinksUrl)
	if s.o.TenantIYS != nil {
		v, err := s.o.TenantIYS(ctx, id)
		if err != nil {
			s.o.Logger.WarnContext(ctx, "İYS state of a company", "tenant_id", id, "err", err)
		} else {
			out.Iys = &v
		}
	}
	return out, nil
}

// ownHosts reports whether the company's plan includes own addresses
// (entitlements.OwnHosts; unknown counts as no).
func (s *Service) ownHosts(ctx context.Context, id uuid.UUID) bool {
	own, err := entitlements.OwnHosts(tenant.WithID(ctx, id), s.o.Plans, id)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "plan of a company's addresses", "tenant_id", id, "err", err)
		return false
	}
	return own
}

// linksURL is where a company's links point (Hosts.LinkOrigin).
func (s *Service) linksURL(ctx context.Context, id uuid.UUID, primary string) *string {
	u, _ := s.o.Hosts.LinkOrigin(s.ownHosts(ctx, id), primary, "")
	return strPtr(u)
}

var (
	errSubdomainSlugTaken    = &apperr.Error{Status: http.StatusConflict, Code: "SLUG_TAKEN", Message: "This address is already taken", Field: "slug"}
	errSubdomainSlugReserved = &apperr.Error{Status: http.StatusUnprocessableEntity, Code: "SLUG_RESERVED", Message: "This address is reserved", Field: "slug"}
)

// SetSubdomain turns on the company's own sub-domain <slug>.<base>,
// optionally under a new slug. Only a plan with own addresses
// (custom_domain, Kurumsal) may: every other company works at the shared
// app host. The sub-domain becomes the main address when there is none; a
// renamed slug moves it (the old address stops answering at once on this
// replica, within the resolver's TTL elsewhere). Nothing is ever deleted:
// after a downgrade the sub-domain stays and answers again on re-upgrade.
func (s *Service) SetSubdomain(ctx context.Context, admin *principal.Principal, id uuid.UUID, rawSlug *string) (api.PlatformTenantDetail, error) {
	if s.o.Hosts.Base == "" {
		return api.PlatformTenantDetail{}, apperr.Unavailable("NO_BASE_DOMAIN", "Sub-domains need TENANT_BASE_DOMAIN to be set")
	}
	t, err := s.q.GetTenant(pctx(ctx), id)
	if isNoRows(err) {
		return api.PlatformTenantDetail{}, errTenantNotFound
	}
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	if !s.ownHosts(ctx, id) {
		return api.PlatformTenantDetail{}, entitlements.ErrFeature(entitlements.CustomDomain)
	}
	slug := t.Slug
	if rawSlug != nil {
		slug = strings.ToLower(strings.TrimSpace(*rawSlug))
	}
	switch err := tenant.ValidateSlug(slug); {
	case errors.Is(err, tenant.ErrSlugReserved):
		return api.PlatformTenantDetail{}, errSubdomainSlugReserved
	case err != nil:
		return api.PlatformTenantDetail{}, apperr.Validation("slug", "Use 3–30 lowercase letters, digits or single hyphens inside")
	}
	host := s.o.Hosts.TenantHost(slug)
	oldHost := ""
	err = s.inTenant(ctx, id, func(q *db.Queries) error {
		c := pctx(ctx)
		if slug != t.Slug {
			taken, err := q.SlugInUse(c, db.SlugInUseParams{Slug: slug, Hostname: host})
			if err != nil {
				return err
			}
			if taken {
				return errSubdomainSlugTaken
			}
			if _, err := q.SetTenantSlug(c, db.SetTenantSlugParams{ID: id, Slug: slug}); err != nil {
				if strings.Contains(err.Error(), "tenants_slug_key") {
					return errSubdomainSlugTaken
				}
				return err
			}
		}
		sub, err := q.TenantSubdomain(c, id)
		switch {
		case isNoRows(err):
			domains, err := q.ListTenantDomains(c, id)
			if err != nil {
				return err
			}
			primary := false
			for _, d := range domains {
				primary = primary || (d.IsPrimary && d.VerifiedAt != nil)
			}
			now := s.now()
			if _, err := q.CreateTenantDomain(c, db.CreateTenantDomainParams{TenantID: id, Hostname: host, Kind: "subdomain", VerifiedAt: &now, IsPrimary: !primary}); err != nil {
				if strings.Contains(err.Error(), "tenant_domains_hostname_key") {
					return errSubdomainSlugTaken
				}
				return err
			}
		case err != nil:
			return err
		case sub.Hostname != host:
			oldHost = sub.Hostname
			if _, err := q.RenameTenantDomain(c, db.RenameTenantDomainParams{ID: sub.ID, Hostname: host}); err != nil {
				if strings.Contains(err.Error(), "tenant_domains_hostname_key") {
					return errSubdomainSlugTaken
				}
				return err
			}
		}
		ch := map[string]any{"hostname": host}
		if slug != t.Slug {
			ch["slug"] = []string{t.Slug, slug}
		}
		if oldHost != "" {
			ch["previous_hostname"] = oldHost
		}
		if err := audit.RecordInTenant(c, q, audit.Entry{Action: "tenant.subdomain", EntityType: "tenant", EntityID: &id, Actor: admin, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "tenant.subdomain", EntityType: "tenant", EntityID: &id, Tenant: &id, Changes: ch})
	})
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	s.o.Invalidate(host, oldHost)
	return s.Tenant(ctx, id)
}

// hostsOf lists a tenant's host names (to drop them from the resolver cache).
func (s *Service) hostsOf(ctx context.Context, id uuid.UUID) []string {
	domains, err := s.q.ListTenantDomains(pctx(ctx), id)
	if err != nil {
		return nil
	}
	out := make([]string, len(domains))
	for i, d := range domains {
		out[i] = d.Hostname
	}
	return out
}

// CreateTenant opens a company and, with an owner address, invites its
// owner.
func (s *Service) CreateTenant(ctx context.Context, admin *principal.Principal, req api.CreatePlatformTenantRequest) (api.PlatformTenantCreated, error) {
	locale := ""
	if req.Locale != nil {
		locale = string(*req.Locale)
	}
	country := region.Turkey
	if req.Country != nil {
		country = *req.Country
	}
	trial := time.Duration(s.o.Runtime.Get(ctx).Signup.TrialDays) * 24 * time.Hour
	if req.TrialDays != nil {
		trial = time.Duration(*req.TrialDays) * 24 * time.Hour
	}
	t, err := s.id.CreateTenant(ctx, identity.NewTenant{Name: req.Name, Slug: req.Slug, Locale: locale, Trial: trial,
		Country: country, CountrySource: "admin"}, admin)
	if err != nil {
		return api.PlatformTenantCreated{}, err
	}
	s.o.Invalidate(s.hostsOf(ctx, t.ID)...)
	var out api.PlatformTenantCreated
	if req.OwnerEmail != nil {
		inv, err := s.InviteOwner(ctx, t.ID, string(*req.OwnerEmail))
		if err != nil {
			return out, err
		}
		out.OwnerInvitation = &inv
	}
	out.Tenant, err = s.Tenant(ctx, t.ID)
	return out, err
}

// InviteOwner invites an owner into a company; the link is returned once.
func (s *Service) InviteOwner(ctx context.Context, tenantID uuid.UUID, email string) (api.OwnerInvitation, error) {
	if _, err := s.q.GetTenant(pctx(ctx), tenantID); isNoRows(err) {
		return api.OwnerInvitation{}, errTenantNotFound
	} else if err != nil {
		return api.OwnerInvitation{}, err
	}
	inv, err := s.id.InviteOwner(ctx, tenantID, email)
	if err != nil {
		return api.OwnerInvitation{}, err
	}
	if err := s.tx(ctx, func(q *db.Queries) error {
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "tenant.owner_invite", EntityType: "invitation", EntityID: &inv.Invitation.Id,
			Tenant: &tenantID, Changes: map[string]any{"email": inv.Invitation.Email}})
	}); err != nil {
		return api.OwnerInvitation{}, err
	}
	return api.OwnerInvitation{Email: inv.Invitation.Email, AcceptUrl: inv.AcceptUrl, EmailSent: inv.EmailSent, ExpiresAt: inv.Invitation.ExpiresAt}, nil
}

// TenantPatch is a partial change of a company.
type TenantPatch struct {
	Name *string
	// SetTrial changes trial_ends_at to TrialEndsAt (nil clears it).
	SetTrial     bool
	TrialEndsAt  *time.Time
	Subscription *string
	// Country changes the region (source admin), with CountryReason.
	Country, CountryReason *string
}

// UpdateTenant renames a company or changes its trial.
func (s *Service) UpdateTenant(ctx context.Context, id uuid.UUID, p TenantPatch) (api.PlatformTenantDetail, error) {
	if p.Name != nil {
		n := strings.TrimSpace(*p.Name)
		if n == "" {
			return api.PlatformTenantDetail{}, apperr.Validation("name", "Enter the company's name")
		}
		p.Name = &n
	}
	if p.Country != nil {
		if !region.Valid(*p.Country) {
			return api.PlatformTenantDetail{}, apperr.Validation("country", "Choose a country.")
		}
		if p.CountryReason == nil || strings.TrimSpace(*p.CountryReason) == "" {
			return api.PlatformTenantDetail{}, apperr.Validation("country_reason", "Say why the region changes.")
		}
	}
	err := s.inTenant(ctx, id, func(q *db.Queries) error {
		before, err := q.GetTenantForUpdate(pctx(ctx), id)
		if isNoRows(err) {
			return errTenantNotFound
		}
		if err != nil {
			return err
		}
		after, err := q.UpdateTenant(pctx(ctx), db.UpdateTenantParams{ID: id, Name: p.Name, SetTrial: p.SetTrial, TrialEndsAt: p.TrialEndsAt,
			SubscriptionStatus: p.Subscription})
		if err != nil {
			return err
		}
		changes := map[string]any{}
		if before.Name != after.Name {
			changes["name"] = []string{before.Name, after.Name}
		}
		if p.SetTrial {
			changes["trial_ends_at"] = []any{before.TrialEndsAt, after.TrialEndsAt}
		}
		if before.SubscriptionStatus != after.SubscriptionStatus {
			changes["subscription_status"] = []string{before.SubscriptionStatus, after.SubscriptionStatus}
		}
		// The region: issued documents keep their currency, new proformas
		// follow the new region (docs/BILLING.md "Currency").
		if p.Country != nil {
			if after, err = q.SetTenantCountry(pctx(ctx), db.SetTenantCountryParams{ID: id, Country: *p.Country, CountrySource: "admin"}); err != nil {
				return err
			}
			changes["country"] = []string{before.Country, after.Country}
			changes["country_reason"] = strings.TrimSpace(*p.CountryReason)
		}
		if err := audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: "tenant.update", EntityType: "tenant", EntityID: &id, Changes: changes}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "tenant.update", EntityType: "tenant", EntityID: &id, Tenant: &id, Changes: changes})
	})
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	return s.Tenant(ctx, id)
}

// Suspend stops a company: every address of it answers 403
// TENANT_SUSPENDED (within the resolver cache's 15 seconds on other
// replicas); its data stays.
func (s *Service) Suspend(ctx context.Context, id uuid.UUID, reason string) (api.PlatformTenantDetail, error) {
	reason = strings.TrimSpace(reason)
	if len(reason) < 3 {
		return api.PlatformTenantDetail{}, apperr.Validation("reason", "Say why the company is suspended")
	}
	err := s.inTenant(ctx, id, func(q *db.Queries) error {
		if _, err := q.SuspendTenant(pctx(ctx), db.SuspendTenantParams{ID: id, Reason: &reason}); isNoRows(err) {
			if _, err := q.GetTenant(pctx(ctx), id); isNoRows(err) {
				return errTenantNotFound
			}
			return apperr.Conflict("TENANT_NOT_ACTIVE", "Only an active company can be suspended")
		} else if err != nil {
			return err
		}
		ch := map[string]any{"reason": reason}
		if err := audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: "tenant.suspend", EntityType: "tenant", EntityID: &id, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "tenant.suspend", EntityType: "tenant", EntityID: &id, Tenant: &id, Changes: ch})
	})
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	s.o.Invalidate(s.hostsOf(ctx, id)...)
	return s.Tenant(ctx, id)
}

// Unsuspend lifts a suspension.
func (s *Service) Unsuspend(ctx context.Context, id uuid.UUID) (api.PlatformTenantDetail, error) {
	err := s.inTenant(ctx, id, func(q *db.Queries) error {
		if _, err := q.UnsuspendTenant(pctx(ctx), id); isNoRows(err) {
			if _, err := q.GetTenant(pctx(ctx), id); isNoRows(err) {
				return errTenantNotFound
			}
			return apperr.Conflict("TENANT_NOT_SUSPENDED", "The company is not suspended")
		} else if err != nil {
			return err
		}
		if err := audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: "tenant.unsuspend", EntityType: "tenant", EntityID: &id}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "tenant.unsuspend", EntityType: "tenant", EntityID: &id, Tenant: &id})
	})
	if err != nil {
		return api.PlatformTenantDetail{}, err
	}
	s.o.Invalidate(s.hostsOf(ctx, id)...)
	return s.Tenant(ctx, id)
}

// ── Domains ────────────────────────────────────────────────────────────────

var errDomainNotFound = apperr.NotFound("Domain not found")

// verifyPrefix starts the TXT value that proves a domain's ownership.
const verifyPrefix = "messora-verify="

// AddDomain registers a custom domain for a company. It answers only once
// its TXT record _messora.<domain> holds the returned token (VerifyDomain).
func (s *Service) AddDomain(ctx context.Context, tenantID uuid.UUID, raw string) (api.PlatformDomain, error) {
	host := tenant.NormalizeHost(raw)
	if host == "" || !strings.Contains(host, ".") || net.ParseIP(host) != nil || strings.HasPrefix(host, ".") {
		return api.PlatformDomain{}, apperr.Validation("hostname", "Enter a domain name such as panel.example.com")
	}
	if base := s.o.Hosts.Base; base != "" && (host == base || strings.HasSuffix(host, "."+base)) {
		return api.PlatformDomain{}, apperr.Validation("hostname", "Addresses under the platform domain are the companies' own sub-domains")
	}
	// A custom domain is a plan feature (custom_domain): assign a plan
	// with it first. Existing domains stay after a lower plan.
	if s.o.Plans != nil {
		plan, err := s.o.Plans.Limits(tenant.WithID(ctx, tenantID), tenantID)
		if err != nil && !errors.Is(err, entitlements.ErrUnknownTenant) {
			return api.PlatformDomain{}, err
		}
		if err == nil {
			if err := plan.Require(entitlements.CustomDomain); err != nil {
				return api.PlatformDomain{}, err
			}
		}
	}
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return api.PlatformDomain{}, err
	}
	token := verifyPrefix + hex.EncodeToString(b)
	var d db.TenantDomain
	err := s.inTenant(ctx, tenantID, func(q *db.Queries) error {
		if _, err := q.GetTenant(pctx(ctx), tenantID); isNoRows(err) {
			return errTenantNotFound
		} else if err != nil {
			return err
		}
		var err error
		d, err = q.CreateTenantDomain(pctx(ctx), db.CreateTenantDomainParams{TenantID: tenantID, Hostname: host, Kind: "custom", VerificationToken: &token})
		if err != nil {
			if strings.Contains(err.Error(), "tenant_domains_hostname_key") {
				return apperr.Conflict("DOMAIN_TAKEN", "This domain is already in use")
			}
			return err
		}
		ch := map[string]any{"hostname": host}
		if err := audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: "domain.add", EntityType: "tenant_domain", EntityID: &d.ID, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "domain.add", EntityType: "tenant_domain", EntityID: &d.ID, Tenant: &tenantID, Changes: ch})
	})
	if err != nil {
		return api.PlatformDomain{}, err
	}
	return s.domainView(ctx, d), nil
}

// VerifyDomain looks the domain's TXT record up and marks it verified when
// it holds the token.
func (s *Service) VerifyDomain(ctx context.Context, id uuid.UUID) (api.PlatformDomain, error) {
	d, err := s.q.GetTenantDomain(pctx(ctx), id)
	if isNoRows(err) {
		return api.PlatformDomain{}, errDomainNotFound
	}
	if err != nil {
		return api.PlatformDomain{}, err
	}
	if d.VerifiedAt != nil || d.VerificationToken == nil {
		return s.domainView(ctx, d), nil
	}
	verified, lerr := s.hasDomainRecord(ctx, d)
	var problem *string
	if !verified {
		msg := "The TXT record _messora." + d.Hostname + " does not hold the token yet"
		if lerr != nil {
			msg = "No TXT record found at _messora." + d.Hostname
		}
		problem = &msg
	}
	err = s.inTenant(ctx, d.TenantID, func(q *db.Queries) error {
		var err error
		if d, err = q.RecordDomainCheck(pctx(ctx), db.RecordDomainCheckParams{ID: id, Error: problem, Verified: verified}); err != nil {
			return err
		}
		if !verified {
			return nil
		}
		ch := map[string]any{"hostname": d.Hostname}
		if err := audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: "domain.verify", EntityType: "tenant_domain", EntityID: &id, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "domain.verify", EntityType: "tenant_domain", EntityID: &id, Tenant: &d.TenantID, Changes: ch})
	})
	if err != nil {
		return api.PlatformDomain{}, err
	}
	s.o.Invalidate(d.Hostname)
	return s.domainView(ctx, d), nil
}

// hasDomainRecord looks up whether the domain's TXT record holds its token.
func (s *Service) hasDomainRecord(ctx context.Context, d db.TenantDomain) (bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	records, err := s.o.LookupTXT(ctx, "_messora."+d.Hostname)
	for _, r := range records {
		if strings.TrimSpace(r) == *d.VerificationToken {
			return true, nil
		}
	}
	return false, err
}

// domainGrace is how long the record of a verified domain may be missing
// before the domain is no longer served.
const domainGrace = 3 * 24 * time.Hour

// RecheckVerifiedDomains looks the TXT records of verified custom domains up
// again, once a day each, and stops serving a domain whose record has been
// missing for domainGrace: it may belong to someone else by now. A failed
// lookup says nothing and changes nothing. It returns the hosts dropped.
func (s *Service) RecheckVerifiedDomains(ctx context.Context) ([]string, error) {
	c := pctx(ctx)
	ids, err := s.q.ListVerifiedDomainsToRecheck(c)
	if err != nil {
		return nil, err
	}
	var dropped []string
	for _, id := range ids {
		d, err := s.q.GetTenantDomain(c, id)
		if isNoRows(err) {
			continue
		}
		if err != nil {
			return dropped, err
		}
		found, lerr := s.hasDomainRecord(ctx, d)
		var dnsErr *net.DNSError
		missing := !found && (lerr == nil || (errors.As(lerr, &dnsErr) && dnsErr.IsNotFound))
		problem := "The TXT record _messora." + d.Hostname + " is missing"
		next, drop := "", false
		err = s.inTenant(ctx, d.TenantID, func(q *db.Queries) error {
			if d, err = q.RecordVerifiedDomainCheck(c, db.RecordVerifiedDomainCheckParams{ID: id, Found: found, Missing: missing, Error: &problem}); err != nil {
				return err
			}
			// The first company's main address stays (DeleteDomain).
			drop = missing && d.CheckFailingSince != nil && time.Since(*d.CheckFailingSince) >= domainGrace &&
				(d.TenantID != tenant.DefaultID || !d.IsPrimary)
			if !drop {
				return nil
			}
			if err := q.UnverifyDomain(c, id); err != nil {
				return err
			}
			ch := map[string]any{"hostname": d.Hostname, "reason": problem}
			if d.IsPrimary {
				if next, err = promoteDomain(c, q, d.TenantID); err != nil {
					return err
				}
				if next != "" {
					ch["new_main_hostname"] = next
				}
			}
			if err := audit.RecordInTenant(c, q, audit.Entry{Action: "domain.unverify", EntityType: "tenant_domain", EntityID: &id, Changes: ch}); err != nil {
				return err
			}
			return audit.Record(c, q, audit.Entry{Action: "domain.unverify", EntityType: "tenant_domain", EntityID: &id, Tenant: &d.TenantID, Changes: ch})
		})
		if isNoRows(err) {
			continue // removed meanwhile
		}
		if err != nil {
			return dropped, err
		}
		if drop {
			s.o.Invalidate(d.Hostname, next)
			dropped = append(dropped, d.Hostname)
		}
	}
	return dropped, nil
}

// promoteDomain makes the company's oldest verified address its main one and
// returns it ("" without one).
func promoteDomain(ctx context.Context, q *db.Queries, tenantID uuid.UUID) (string, error) {
	others, err := q.ListTenantDomains(ctx, tenantID)
	if err != nil {
		return "", err
	}
	for _, o := range others {
		if o.VerifiedAt != nil {
			return o.Hostname, q.SetPrimaryDomain(ctx, db.SetPrimaryDomainParams{ID: o.ID, TenantID: tenantID})
		}
	}
	return "", nil
}

// RecheckPendingDomains runs VerifyDomain on the custom domains added in
// the last week that are still unverified (or lost their verification
// lately), and returns how many it
// verified. A domain that fails stays pending with its check error.
func (s *Service) RecheckPendingDomains(ctx context.Context) (int, error) {
	ids, err := s.q.ListDomainsToRecheck(pctx(ctx))
	if err != nil {
		return 0, err
	}
	verified := 0
	for _, id := range ids {
		d, err := s.VerifyDomain(ctx, id)
		if err != nil {
			return verified, err
		}
		if d.VerifiedAt != nil {
			verified++
		}
	}
	return verified, nil
}

// SetPrimaryDomain makes a verified domain the company's main address.
func (s *Service) SetPrimaryDomain(ctx context.Context, id uuid.UUID) (api.PlatformDomain, error) {
	d, err := s.q.GetTenantDomain(pctx(ctx), id)
	if isNoRows(err) {
		return api.PlatformDomain{}, errDomainNotFound
	}
	if err != nil {
		return api.PlatformDomain{}, err
	}
	if d.VerifiedAt == nil {
		return api.PlatformDomain{}, apperr.Conflict("DOMAIN_NOT_VERIFIED", "Verify the domain first")
	}
	err = s.inTenant(ctx, d.TenantID, func(q *db.Queries) error {
		if err := q.ClearPrimaryDomain(pctx(ctx), db.ClearPrimaryDomainParams{ID: id, TenantID: d.TenantID}); err != nil {
			return err
		}
		if err := q.SetPrimaryDomain(pctx(ctx), db.SetPrimaryDomainParams{ID: id, TenantID: d.TenantID}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "domain.primary", EntityType: "tenant_domain", EntityID: &id, Tenant: &d.TenantID,
			Changes: map[string]any{"hostname": d.Hostname}})
	})
	if err != nil {
		return api.PlatformDomain{}, err
	}
	d.IsPrimary = true
	return s.domainView(ctx, d), nil
}

// DeleteDomain removes one of a company's addresses, its own sub-domain
// too (it is turned on again with SetSubdomain; the slug stays). When it was
// the main address the oldest other verified one takes over; without one the
// company works at the shared app host only.
func (s *Service) DeleteDomain(ctx context.Context, id uuid.UUID) error {
	c := pctx(ctx)
	d, err := s.q.GetTenantDomain(c, id)
	if isNoRows(err) {
		return errDomainNotFound
	}
	if err != nil {
		return err
	}
	if d.TenantID == tenant.DefaultID && d.IsPrimary {
		return apperr.Conflict("DOMAIN_REQUIRED", "The first company's main address cannot be removed")
	}
	next := ""
	err = s.inTenant(ctx, d.TenantID, func(q *db.Queries) error {
		if _, err := q.DeleteTenantDomain(c, id); err != nil {
			return err
		}
		if d.IsPrimary {
			if next, err = promoteDomain(c, q, d.TenantID); err != nil {
				return err
			}
		}
		ch := map[string]any{"hostname": d.Hostname}
		if next != "" {
			ch["new_main_hostname"] = next
		}
		if err := audit.RecordInTenant(c, q, audit.Entry{Action: "domain.remove", EntityType: "tenant_domain", EntityID: &id, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "domain.remove", EntityType: "tenant_domain", EntityID: &id, Tenant: &d.TenantID, Changes: ch})
	})
	if err == nil {
		s.o.Invalidate(d.Hostname, next)
	}
	return err
}

// ── Accounts ───────────────────────────────────────────────────────────────

func userView(u db.User, memberships int64) api.PlatformUser {
	return api.PlatformUser{Id: u.ID, Email: u.Email, Name: u.Name, Status: api.PlatformUserStatus(u.Status), IsPlatformAdmin: u.IsPlatformAdmin,
		MfaEnabled: u.TotpConfirmedAt != nil, EmailVerified: u.EmailVerifiedAt != nil, PasswordResetRequired: u.PasswordResetRequired,
		MembershipCount: memberships, LockedUntil: u.LockedUntil, LastLoginAt: u.LastLoginAt, CreatedAt: u.CreatedAt,
		Country: &u.Country}
}

// User returns an account with its memberships.
func (s *Service) User(ctx context.Context, id uuid.UUID) (api.PlatformUserDetail, error) {
	ctx = pctx(ctx)
	u, err := s.q.GetUserByID(ctx, id)
	if isNoRows(err) {
		return api.PlatformUserDetail{}, apperr.NotFound("Account not found")
	}
	if err != nil {
		return api.PlatformUserDetail{}, err
	}
	ms, err := s.q.ListMembershipsOfUser(ctx, id)
	if err != nil {
		return api.PlatformUserDetail{}, err
	}
	out := api.PlatformUserDetail{User: userView(u, int64(len(ms)))}
	out.Memberships = make([]struct {
		CreatedAt    time.Time                                     `json:"created_at"`
		Role         string                                        `json:"role"`
		Status       api.PlatformUserDetailMembershipsStatus       `json:"status"`
		Tenant       api.TenantRef                                 `json:"tenant"`
		TenantStatus api.PlatformUserDetailMembershipsTenantStatus `json:"tenant_status"`
	}, len(ms))
	for i, m := range ms {
		out.Memberships[i].CreatedAt, out.Memberships[i].Role = m.CreatedAt, m.RoleKey
		out.Memberships[i].Status = api.PlatformUserDetailMembershipsStatus(m.Status)
		out.Memberships[i].Tenant = api.TenantRef{Id: m.TenantID, Slug: m.Slug, Name: m.TenantName}
		out.Memberships[i].TenantStatus = api.PlatformUserDetailMembershipsTenantStatus(m.TenantStatus)
	}
	if err := s.accountUse(ctx, id, &out); err != nil {
		return api.PlatformUserDetail{}, err
	}
	if s.o.AccountDeletion != nil {
		if out.AccountDeletion, err = s.o.AccountDeletion(ctx, id); err != nil {
			return api.PlatformUserDetail{}, err
		}
	}
	return out, nil
}

// SetUserStatus disables (ending every session) or enables an account.
func (s *Service) SetUserStatus(ctx context.Context, admin *principal.Principal, id uuid.UUID, status string) (api.PlatformUserDetail, error) {
	if id == admin.ID && status == "disabled" {
		return api.PlatformUserDetail{}, apperr.Forbidden("SELF_MODIFICATION", "You cannot disable your own account")
	}
	err := s.tx(ctx, func(q *db.Queries) error {
		u, err := q.GetUserForUpdate(pctx(ctx), id)
		if isNoRows(err) {
			return apperr.NotFound("Account not found")
		}
		if err != nil {
			return err
		}
		if err := q.SetUserStatus(pctx(ctx), db.SetUserStatusParams{ID: id, Status: status}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "user." + map[string]string{"disabled": "disable", "active": "enable"}[status],
			EntityType: "user", EntityID: &id, Changes: map[string]any{"email": u.Email, "status": []string{u.Status, status}}})
	})
	if err != nil {
		return api.PlatformUserDetail{}, err
	}
	if status == "disabled" {
		if err := s.id.RevokeEverywhere(ctx, id); err != nil {
			return api.PlatformUserDetail{}, err
		}
	}
	return s.User(ctx, id)
}

// ForcePasswordReset ends every session of the account and requires a new
// password; a reset link goes to the account's first workspace.
func (s *Service) ForcePasswordReset(ctx context.Context, id uuid.UUID) (api.PlatformUserDetail, error) {
	var first *uuid.UUID
	err := s.tx(ctx, func(q *db.Queries) error {
		u, err := q.GetUserForUpdate(pctx(ctx), id)
		if isNoRows(err) {
			return apperr.NotFound("Account not found")
		}
		if err != nil {
			return err
		}
		if err := q.RequirePasswordReset(pctx(ctx), id); err != nil {
			return err
		}
		ms, err := q.ListMembershipsOfUser(pctx(ctx), id)
		if err != nil {
			return err
		}
		for _, m := range ms {
			if m.Status == "active" && m.TenantStatus == tenant.StatusActive {
				tid := m.TenantID
				first = &tid
				break
			}
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "user.force_password_reset", EntityType: "user", EntityID: &id,
			Changes: map[string]any{"email": u.Email}})
	})
	if err != nil {
		return api.PlatformUserDetail{}, err
	}
	if err := s.id.RevokeEverywhere(ctx, id); err != nil {
		return api.PlatformUserDetail{}, err
	}
	if first != nil {
		if _, err := s.id.SendPasswordResetIn(ctx, *first, id); err != nil {
			s.o.Logger.ErrorContext(ctx, "forced password reset e-mail", "user_id", id, "err", err)
		}
	}
	return s.User(ctx, id)
}

// ── Support access ─────────────────────────────────────────────────────────

func grantView(g db.GetSupportGrantRow, now time.Time) api.SupportGrant {
	v := api.SupportGrant{Id: g.ID, Tenant: api.TenantRef{Id: g.TenantID, Slug: g.Slug, Name: g.TenantName}, Reason: g.Reason,
		ReadOnly: g.ReadOnly, CreatedAt: g.CreatedAt, ExpiresAt: g.ExpiresAt, EndedAt: g.EndedAt,
		Active: g.EndedAt == nil && now.Before(g.ExpiresAt)}
	v.Admin.Id, v.Admin.Name, v.Admin.Email = g.AdminID, g.AdminName, g.AdminEmail
	return v
}

// StartSupport opens a time-boxed support grant for a company and returns
// the link that opens its panel. Read-only unless write is set; the
// company's audit log records it, and its panel shows a banner throughout.
func (s *Service) StartSupport(ctx context.Context, admin *principal.Principal, tenantID uuid.UUID, req api.StartSupportSessionRequest) (api.SupportSessionStarted, error) {
	reason := strings.TrimSpace(req.Reason)
	if len(reason) < 3 {
		return api.SupportSessionStarted{}, apperr.Validation("reason", "Say why you open the company's panel")
	}
	minutes := 30
	if req.Minutes != nil {
		minutes = *req.Minutes
	}
	readOnly := req.Write == nil || !*req.Write
	t, err := s.q.GetTenant(pctx(ctx), tenantID)
	if isNoRows(err) {
		return api.SupportSessionStarted{}, errTenantNotFound
	}
	if err != nil {
		return api.SupportSessionStarted{}, err
	}
	if t.Status != tenant.StatusActive {
		return api.SupportSessionStarted{}, apperr.Conflict("TENANT_NOT_ACTIVE", "The company is suspended: its panel cannot be opened")
	}
	var g db.SupportAccessGrant
	err = s.inTenant(ctx, tenantID, func(q *db.Queries) error {
		var err error
		g, err = q.CreateSupportGrant(pctx(ctx), db.CreateSupportGrantParams{TenantID: tenantID, AdminID: admin.ID, Reason: reason,
			ReadOnly: readOnly, ExpiresAt: s.now().Add(time.Duration(minutes) * time.Minute)})
		if err != nil {
			return err
		}
		ch := map[string]any{"admin": admin.Email, "reason": reason, "read_only": readOnly, "minutes": minutes}
		if err := audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: "support.grant", EntityType: "support_grant", EntityID: &g.ID, Changes: ch}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "support.grant", EntityType: "support_grant", EntityID: &g.ID, Tenant: &tenantID, Changes: ch})
	})
	if err != nil {
		return api.SupportSessionStarted{}, err
	}
	link, err := s.id.SupportHandoff(ctx, admin.ID, tenantID, g.ID, readOnly)
	if err != nil {
		return api.SupportSessionStarted{}, err
	}
	full, err := s.q.GetSupportGrant(pctx(ctx), g.ID)
	if err != nil {
		return api.SupportSessionStarted{}, err
	}
	return api.SupportSessionStarted{Grant: grantView(full, s.now()), RedirectUrl: link}, nil
}

// GrantFilter narrows the platform's support session list.
type GrantFilter struct {
	Active   *bool
	From, To pgtype.Date
}

// ListGrants returns support grants, newest first (all companies, or one).
// On a tenant's host row-level security limits it to that tenant.
func (s *Service) ListGrants(ctx context.Context, tenantID *uuid.UUID, f ...GrantFilter) ([]api.SupportGrant, error) {
	p := db.ListSupportGrantsParams{TenantID: tenantID, Lim: 100}
	if len(f) > 0 {
		p.Active, p.FromDate, p.ToDate, p.Lim = f[0].Active, f[0].From, f[0].To, 500
	}
	rows, err := s.q.ListSupportGrants(ctx, p)
	if err != nil {
		return nil, err
	}
	out := make([]api.SupportGrant, len(rows))
	for i, r := range rows {
		out[i] = grantView(db.GetSupportGrantRow(r), s.now())
	}
	return out, nil
}

// EndSupport closes a grant and its session at once.
func (s *Service) EndSupport(ctx context.Context, id uuid.UUID) error {
	g, err := s.q.GetSupportGrant(pctx(ctx), id)
	if isNoRows(err) {
		return apperr.NotFound("Support session not found")
	}
	if err != nil {
		return err
	}
	return s.inTenant(ctx, g.TenantID, func(q *db.Queries) error {
		if _, err := q.EndSupportGrant(pctx(ctx), id); err != nil && !isNoRows(err) {
			return err
		}
		if _, err := q.RevokeSupportSessions(pctx(ctx), &id); err != nil {
			return err
		}
		if err := audit.RecordInTenant(pctx(ctx), q, audit.Entry{Action: "support.end", EntityType: "support_grant", EntityID: &id}); err != nil {
			return err
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "support.end", EntityType: "support_grant", EntityID: &id, Tenant: &g.TenantID})
	})
}

// ── Settings and audit ─────────────────────────────────────────────────────

// Settings returns the platform settings.
func (s *Service) Settings(ctx context.Context) (api.PlatformSettings, error) {
	on, err := s.id.SignupEnabled(ctx)
	if err != nil {
		return api.PlatformSettings{}, err
	}
	out := api.PlatformSettings{SignupEnabled: on, BaseDomain: s.o.Hosts.Base, AdminUrl: strPtr(s.o.Hosts.AdminURL()), PlatformUrl: strPtr(s.o.Hosts.PlatformURL())}
	snd := s.o.Sender
	if s.o.CurrentSender != nil {
		snd = s.o.CurrentSender(ctx)
	}
	out.Email.Configured, out.Email.From, out.Email.Host = snd.Configured, snd.From, snd.Host
	if raw, err := s.q.GetPlatformSetting(pctx(ctx), settingReplyTo); err == nil {
		var v string
		if json.Unmarshal(raw, &v) == nil && v != "" {
			out.Email.ReplyTo = &v
		}
	}
	return out, nil
}

// SettingsPatch is a partial change of the platform settings.
type SettingsPatch struct {
	SignupEnabled *bool
	SetReplyTo    bool
	ReplyTo       *string
}

// UpdateSettings changes platform settings.
func (s *Service) UpdateSettings(ctx context.Context, p SettingsPatch) (api.PlatformSettings, error) {
	err := s.tx(ctx, func(q *db.Queries) error {
		changes := map[string]any{}
		if p.SignupEnabled != nil {
			b, _ := json.Marshal(*p.SignupEnabled)
			if err := q.UpsertPlatformSetting(pctx(ctx), db.UpsertPlatformSettingParams{Key: identity.SettingSignupEnabled, Value: b}); err != nil {
				return err
			}
			changes["signup_enabled"] = *p.SignupEnabled
		}
		if p.SetReplyTo {
			if p.ReplyTo == nil || *p.ReplyTo == "" {
				if err := q.DeletePlatformSetting(pctx(ctx), settingReplyTo); err != nil {
					return err
				}
				changes["reply_to"] = nil
			} else {
				b, _ := json.Marshal(*p.ReplyTo)
				if err := q.UpsertPlatformSetting(pctx(ctx), db.UpsertPlatformSettingParams{Key: settingReplyTo, Value: b}); err != nil {
					return err
				}
				changes["reply_to"] = *p.ReplyTo
			}
		}
		return audit.Record(pctx(ctx), q, audit.Entry{Action: "platform.settings_update", EntityType: "platform_settings", Changes: changes})
	})
	if err != nil {
		return api.PlatformSettings{}, err
	}
	return s.Settings(ctx)
}
