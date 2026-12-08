package identity

import (
	"context"
	"crypto/rand"
	"strings"
	"sync"
	"unicode"

	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// ── The shared app host ─────────────────────────────────────────────────────
//
// Every workspace is used at app.<base>; only Kurumsal workspaces (the
// custom_domain feature) also answer at their sub-domain and custom
// domains. On the shared host the host names no tenant: a session or API
// key brings its own (CredentialTenant), and an anonymous link names its
// workspace (?workspace=<id>, tenant.WorkspaceHeader).

// credentialTenants remembers which tenant a credential hash belongs to.
// The answer never changes (a session or key stays in its tenant for life)
// and grants nothing by itself: revocation, expiry and the membership are
// checked by the authentication that follows, in that tenant. Only found
// credentials are kept; the map starts over when full.
type credentialTenants struct {
	mu sync.Mutex
	m  map[string]uuid.UUID
}

const maxCredentialTenants = 50_000

func (c *credentialTenants) get(k string) (uuid.UUID, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	id, ok := c.m[k]
	return id, ok
}

func (c *credentialTenants) put(k string, id uuid.UUID) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.m == nil || len(c.m) >= maxCredentialTenants {
		c.m = map[string]uuid.UUID{}
	}
	c.m[k] = id
}

// CredentialTenant returns the tenant of a workspace session (mss_) or API
// key (msk_live_), uuid.Nil when there is none. It reads the hash only, as
// the platform role (the one cross-tenant read of the shared host); the
// API guard then authenticates the credential in that tenant.
func (s *Service) CredentialTenant(ctx context.Context, token string) (uuid.UUID, error) {
	if len(token) > 200 {
		return uuid.Nil, nil
	}
	var lookup func(context.Context, []byte) (uuid.UUID, error)
	switch {
	case strings.HasPrefix(token, LiveKeyPrefix):
		lookup = s.q.APIKeyTenantByHash
	case strings.HasPrefix(token, SessionTokenPrefix), strings.HasPrefix(token, MobileAccessPrefix):
		lookup = s.q.SessionTenantByHash
	default:
		return uuid.Nil, nil
	}
	hash := crypto.HashToken(token)
	if id, ok := s.credTenants.get(string(hash)); ok {
		return id, nil
	}
	id, err := lookup(tenant.Platform(ctx), hash)
	if isNoRows(err) {
		return uuid.Nil, nil
	}
	if err != nil {
		return uuid.Nil, err
	}
	s.credTenants.put(string(hash), id)
	return id, nil
}

// ownHosts reports whether the workspace may serve hosts of its own
// (entitlements.OwnHosts). Unknown answers count as no: its links then go
// to the shared host, which serves every workspace.
func (s *Service) ownHosts(ctx context.Context, id uuid.UUID) bool {
	own, err := entitlements.OwnHosts(ctx, s.plans, id)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "plan of workspace for its links", "tenant_id", logger.Safe(id.String()), "err", logger.SafeErr(err))
		return false
	}
	return own
}

// linkOrigin is the origin of the workspace's links and e-mails: its own
// primary host on the Kurumsal plan, else the shared app host (shared).
func (s *Service) linkOrigin(ctx context.Context, id uuid.UUID) (origin string, shared bool, err error) {
	host, err := s.q.PrimaryHost(tenant.System(ctx), id)
	if err != nil && !isNoRows(err) {
		return "", false, err
	}
	origin, shared = s.o.Hosts.LinkOrigin(s.ownHosts(ctx, id), host, s.o.PublicAppURL)
	return origin, shared, nil
}

// LinkOrigin is linkOrigin for other modules (the API document, the
// platform panel).
func (s *Service) LinkOrigin(ctx context.Context, id uuid.UUID) (origin string, shared bool, err error) {
	return s.linkOrigin(ctx, id)
}

// onSharedHost reports whether the request came to the shared app host.
func onSharedHost(ctx context.Context) bool { return tenant.HostKindOf(ctx) == tenant.HostShared }

// signInTenant picks the workspace a sign-in at the shared host opens:
// prefer (a workspace link's) when the person is an active member of it,
// else the one they signed in to most recently. ok is false when they are
// a member of no active workspace.
func (s *Service) signInTenant(ctx context.Context, userID, prefer uuid.UUID) (uuid.UUID, bool, error) {
	var rows []db.ListSignInMembershipsRow
	if err := s.platformTx(ctx, func(q *db.Queries) error {
		var err error
		rows, err = q.ListSignInMemberships(tenant.Platform(ctx), userID)
		return err
	}); err != nil {
		return uuid.Nil, false, err
	}
	if len(rows) == 0 {
		return uuid.Nil, false, nil
	}
	for _, r := range rows {
		if r.TenantID == prefer {
			return prefer, true, nil
		}
	}
	return rows[0].TenantID, true, nil
}

// ── Internal slugs ─────────────────────────────────────────────────────────

// slugBase turns a company name into a slug candidate: Turkish letters and
// accents folded to a–z, everything else a hyphen, at most 24 characters
// (room for a suffix), at least 3 (padded with "ws").
func slugBase(name string) string {
	fold := strings.NewReplacer("ç", "c", "ğ", "g", "ı", "i", "ö", "o", "ş", "s", "ü", "u", "İ", "i", "I", "i",
		"Ç", "c", "Ğ", "g", "Ö", "o", "Ş", "s", "Ü", "u").Replace(name)
	var b strings.Builder
	hyphen := false
	for _, r := range norm.NFKD.String(strings.ToLower(fold)) {
		switch {
		case unicode.Is(unicode.Mn, r):
			continue // a combining accent
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
			hyphen = false
		case !hyphen && b.Len() > 0:
			b.WriteByte('-')
			hyphen = true
		}
	}
	s := strings.Trim(b.String(), "-")
	if len(s) > 24 {
		s = strings.TrimRight(s[:24], "-")
	}
	if len(s) < tenant.SlugMin {
		s = strings.Trim("ws-"+s, "-")
		if len(s) < tenant.SlugMin {
			s = "ws-x"
		}
	}
	return s
}

const slugAlphabet = "abcdefghijkmnpqrstuvwxyz23456789"

// slugSuffix is a short random tail that makes a taken slug unique.
func slugSuffix() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	for i := range b {
		b[i] = slugAlphabet[int(b[i])%len(slugAlphabet)]
	}
	return string(b)
}

// FreeSlug finds a free internal slug for a new workspace named name, as
// the sign-up does (the platform panel's approval of a provider
// application opens a workspace without asking for one).
func (s *Service) FreeSlug(ctx context.Context, name string) (string, error) {
	return s.generateSlug(tenant.Platform(ctx), s.q, name)
}

// generateSlug finds a free internal slug for a new workspace named name:
// the name's slug, else the same with a random suffix. Sign-up no longer
// asks for an address (only Kurumsal workspaces get a sub-domain, and the
// platform admin may rename the slug then); the slug stays an internal
// handle and is never handed out twice (deleted workspaces keep theirs).
func (s *Service) generateSlug(ctx context.Context, q *db.Queries, name string) (string, error) {
	base := slugBase(name)
	for i := range 8 {
		cand := base
		if i > 0 || tenant.ValidateSlug(cand) != nil {
			cand = base + "-" + slugSuffix()
		}
		if tenant.ValidateSlug(cand) != nil {
			continue
		}
		taken, err := q.SlugInUse(ctx, db.SlugInUseParams{Slug: cand, Hostname: s.o.Hosts.TenantHost(cand)})
		if err != nil {
			return "", err
		}
		if !taken {
			return cand, nil
		}
	}
	return "ws-" + slugSuffix() + slugSuffix(), nil
}
