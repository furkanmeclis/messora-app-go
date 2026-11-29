//go:build integration

package app

import (
	"bytes"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/edge"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// sharedHost is the harness's shared app host (docs/PHASE-17.md §5.14).
const sharedHost = "app." + testBaseDomain

// sharedTenant opens a company on plan (no own addresses unless
// enterprise) with no domain of its own, the way sign-up does, and returns
// a harness that calls the shared app host naming it (the workspace link
// the panel forwards); its credentials then bring their own tenant.
func (h *harness) sharedTenant(slug, plan string) *harness {
	h.t.Helper()
	var id uuid.UUID
	if err := h.owner.QueryRow(context.Background(), `INSERT INTO tenants (slug, name, plan_key) VALUES ($1, $1, $2) RETURNING id`, slug, plan).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	h.svc.planDB.InvalidateAll()
	other := *h
	other.tenantID, other.host = id, sharedHost
	return &other
}

// ownHostsByPlan lets each tenant's plan decide whether its own addresses
// answer, as in production (newHarness serves them for every plan).
func (h *harness) ownHostsByPlan() {
	h.svc.tenants.SetOwnHost(func(ctx context.Context, id uuid.UUID) (bool, error) {
		return entitlements.OwnHosts(ctx, h.svc.planOf(), id)
	})
}

// kurumsal makes the signed-up company id Kurumsal with its sub-domain
// <slug>.<base> turned on, as the platform admin does after an upgrade.
func (h *harness) kurumsal(id uuid.UUID, slug string) string {
	h.t.Helper()
	host := slug + "." + testBaseDomain
	if _, err := h.owner.Exec(context.Background(), `UPDATE tenants SET slug = $2 WHERE id = $1`, id, slug); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.owner.Exec(context.Background(), `INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at, is_primary)
		VALUES ($1, $2, 'subdomain', now(), true)`, id, host); err != nil {
		h.t.Fatal(err)
	}
	h.setPlan(id, "enterprise", "")
	h.svc.tenants.Invalidate()
	return host
}

// hint names the workspace of anonymous calls at the shared host.
func (h *harness) hint(c call) call {
	if c.headers == nil {
		c.headers = map[string]string{}
	}
	c.headers[tenant.WorkspaceHeader] = h.tenantID.String()
	return c
}

// sharedOwner makes email the owner of h's company through the owner
// invitation (accepted at the shared host, as its link says).
func (h *harness) sharedOwner(email string) string {
	h.t.Helper()
	inv, err := h.svc.identity.InviteOwner(context.Background(), h.tenantID, email)
	if err != nil {
		h.t.Fatal(err)
	}
	if !strings.HasPrefix(inv.AcceptUrl, "https://"+sharedHost+"/invite?") || !strings.Contains(inv.AcceptUrl, "workspace="+h.tenantID.String()) {
		h.t.Fatalf("owner invitation link %s", inv.AcceptUrl)
	}
	tok := inv.AcceptUrl[strings.Index(inv.AcceptUrl, "token=")+6:]
	tok, _, _ = strings.Cut(tok, "&")
	// The token lives in the company named by the link: without the
	// workspace the shared host finds no workspace at all.
	h.expect(h.do(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok, "name": "Owner", "password": ownerPassword}}), 404, "TENANT_NOT_FOUND")
	r := h.do(h.hint(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok, "name": "Owner", "password": ownerPassword}}))
	h.expect(r, 201, "")
	return r.data()["session_token"].(string)
}

// TestSharedHostIsolation extends TestTenantIsolationMatrix to the shared
// app host: two companies without own addresses (A, B) on app.<base>, a
// Kurumsal company (C, tenant #1) on its own address and on app.<base>.
func TestSharedHostIsolation(t *testing.T) {
	t.Parallel()
	h := newHarness(t) // C: tenant #1, Kurumsal, at messora.test
	h.ownHostsByPlan()
	ownerC, _ := h.setupOwner()
	ha := h.sharedTenant("alpha-co", "growth")
	hb := h.sharedTenant("beta-co", "growth")
	ownerA := ha.sharedOwner("owner@alpha.test")
	ownerB := hb.sharedOwner("owner@beta.test")

	contactA := ha.created(ownerA, "/api/v1/contacts", map[string]any{"phone": "+905551112233", "name": "Alpha customer"})
	contactB := hb.created(ownerB, "/api/v1/contacts", map[string]any{"phone": "+905551112233", "name": "Beta customer"})
	r := ha.do(call{method: "POST", path: "/api/v1/api-keys", token: ownerA, body: map[string]any{"name": "A key", "scopes": []string{"contacts.read"}}})
	ha.expect(r, 201, "")
	keyA := r.data()["secret"].(string)

	t.Run("sessions and keys act in their own tenant", func(t *testing.T) {
		for _, c := range []struct {
			who   *harness
			token string
			mine  string
			other string
		}{{ha, ownerA, contactA, contactB}, {hb, ownerB, contactB, contactA}} {
			r := c.who.do(call{method: "GET", path: "/api/v1/contacts", token: c.token})
			c.who.expect(r, 200, "")
			if !strings.Contains(string(r.raw), c.mine) || strings.Contains(string(r.raw), c.other) {
				t.Errorf("%s lists %s", c.who.tenantID, r.raw)
			}
			c.who.expect(c.who.do(call{method: "GET", path: "/api/v1/contacts/" + c.other, token: c.token}), 404, "")
			if me := c.who.do(call{method: "GET", path: "/api/v1/me", token: c.token}).data()["tenant"].(map[string]any); me["id"] != c.who.tenantID.String() ||
				me["api_base_url"] != "https://"+sharedHost+"/api/v1" {
				t.Errorf("me tenant %v", me)
			}
		}
		// A's key at the shared host reads A only, at C's address nothing.
		r := ha.do(call{method: "GET", path: "/api/v1/contacts", token: keyA, noBFF: true})
		ha.expect(r, 200, "")
		if len(r.list()) != 1 || r.list()[0].(map[string]any)["id"] != contactA {
			t.Fatalf("A's key lists %s", r.raw)
		}
		ha.expect(ha.do(call{method: "GET", path: "/api/v1/contacts/" + contactB, token: keyA, noBFF: true}), 404, "")
		if code, errCode := h.rawAt(h.host, "GET", "/api/v1/contacts", keyA, false); code != 401 || errCode != "API_KEY_INVALID" {
			t.Errorf("A's key at C's address: %d %s", code, errCode)
		}
		if code, _ := h.rawAt(h.host, "GET", "/api/v1/me", ownerA, true); code != 401 {
			t.Errorf("A's session at C's address: %d", code)
		}
		// A's session replayed with B named as the workspace: still A.
		r = hb.do(hb.hint(call{method: "GET", path: "/api/v1/contacts", token: ownerA}))
		if !strings.Contains(string(r.raw), contactA) || strings.Contains(string(r.raw), contactB) {
			t.Fatalf("A's session naming B: %s", r.raw)
		}
		// Unknown and garbage tokens at the shared host.
		if code, _ := h.rawAt(sharedHost, "GET", "/api/v1/me", "mss_nope-nope-nope-nope", true); code != 401 {
			t.Errorf("unknown session at the shared host: %d", code)
		}
		if code, _ := h.rawAt(sharedHost, "GET", "/api/v1/contacts", "", true); code != 401 {
			t.Errorf("anonymous tenant operation at the shared host: %d", code)
		}
		// Platform operations never at the shared host.
		if code, _ := h.rawAt(sharedHost, "GET", "/api/v1/platform/tenants", h.platformSession(), true); code != 404 {
			t.Errorf("platform API at the shared host: %d", code)
		}
	})

	t.Run("a Kurumsal company works at the shared host too", func(t *testing.T) {
		r := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/me", token: ownerC})
		h.expect(r, 200, "")
		if tid := r.data()["tenant"].(map[string]any); tid["id"] != h.tenantID.String() || tid["api_base_url"] != "https://messora.test/api/v1" {
			t.Fatalf("C at the shared host: %v", tid)
		}
		if r := h.do(call{host: sharedHost, method: "GET", path: "/api/v1/contacts", token: ownerC}); strings.Contains(string(r.raw), contactA) {
			t.Fatal("C sees A")
		}
	})

	t.Run("realtime tokens carry the session's tenant", func(t *testing.T) {
		r := ha.do(call{method: "POST", path: "/api/v1/realtime/connection-token", token: ownerA})
		ha.expect(r, 200, "")
		if r.data()["channel_prefix"] != "tenant:"+ha.tenantID.String()+":" {
			t.Fatalf("prefix %v", r.data()["channel_prefix"])
		}
		ha.expect(ha.do(call{method: "POST", path: "/api/v1/realtime/subscription-token", token: ownerA, body: map[string]any{"channel": hb.wire("inbox:all")}}), 403, "CHANNEL_FORBIDDEN")
		ha.expect(ha.do(call{method: "POST", path: "/api/v1/realtime/subscription-token", token: ownerA, body: map[string]any{"channel": ha.wire("inbox:all")}}), 200, "")
	})

	t.Run("signed media links", func(t *testing.T) {
		key := storage.MustKey(ha.tenantID.String(), "media", "")
		actx := tenant.WithID(context.Background(), ha.tenantID)
		if err := h.svc.stores.Private.Put(actx, key, bytes.NewReader([]byte("img")), 3, "image/png", storage.PutOptions{}); err != nil {
			t.Fatal(err)
		}
		link, err := h.svc.stores.Private.PresignGet(storage.WithSharedHost(storage.WithRequestHost(actx, sharedHost)), key, time.Minute, storage.PresignOptions{})
		if err != nil || !strings.HasPrefix(link, "https://"+sharedHost+"/media/s/") {
			t.Fatalf("link %s %v", link, err)
		}
		path := link[strings.Index(link, "/media/"):]
		get := func(host, p string) int {
			req, _ := http.NewRequest("GET", h.srv.URL+p, nil)
			req.Host = host
			res, err := (&http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}).Do(req)
			if err != nil {
				t.Fatal(err)
			}
			res.Body.Close()
			return res.StatusCode
		}
		if code := get(sharedHost, path); code != 200 {
			t.Errorf("signed link at the shared host: %d", code)
		}
		if code := get(sharedHost, path+"0"); code != 403 {
			t.Errorf("tampered link at the shared host: %d", code)
		}
		if code := get(h.host, path); code != 403 {
			t.Errorf("A's link at C's address: %d", code)
		}
	})

	t.Run("e-mail links name the workspace", func(t *testing.T) {
		ha.expect(ha.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/password/forgot", body: map[string]any{"email": "owner@alpha.test"}})), 202, "")
		msg, tok := h.mailTo("owner@alpha.test")
		if !strings.Contains(msg.Body, "https://"+sharedHost+"/reset-password?token=msr_") || !strings.Contains(msg.Body, "workspace="+ha.tenantID.String()) {
			t.Fatalf("reset e-mail: %s", msg.Body)
		}
		// Without the workspace the token is found nowhere; B's workspace
		// does not hold it either.
		h.expect(h.do(call{host: sharedHost, method: "POST", path: "/api/v1/auth/password/reset", body: map[string]any{"token": tok, "password": "A-fresh-passphrase-77"}}), 404, "TENANT_NOT_FOUND")
		hb.expect(hb.do(hb.hint(call{method: "POST", path: "/api/v1/auth/password/reset", body: map[string]any{"token": tok, "password": "A-fresh-passphrase-77"}})), 403, "RESET_TOKEN_INVALID")
		ha.expect(ha.do(ha.hint(call{method: "POST", path: "/api/v1/auth/password/reset", body: map[string]any{"token": tok, "password": "A-fresh-passphrase-77"}})), 204, "")
		// Sign-in at the shared host opens the person's workspace.
		r := ha.do(fromNewIP(call{method: "POST", path: "/api/v1/auth/login", body: map[string]any{"email": "owner@alpha.test", "password": "A-fresh-passphrase-77"}}))
		ha.expect(r, 200, "")
		ownerA = r.data()["session"].(map[string]any)["session_token"].(string)
		if me := ha.do(call{method: "GET", path: "/api/v1/me", token: ownerA}).data()["tenant"].(map[string]any); me["id"] != ha.tenantID.String() {
			t.Fatalf("signed in to %v", me)
		}
	})

	t.Run("switching workspace on the shared host", func(t *testing.T) {
		// A's owner joins B too.
		r := hb.do(call{method: "POST", path: "/api/v1/invitations", token: ownerB, body: map[string]any{"email": "owner@alpha.test", "role": "agent"}})
		hb.expect(r, 201, "")
		link := r.data()["accept_url"].(string)
		if !strings.Contains(link, "workspace="+hb.tenantID.String()) {
			t.Fatalf("invitation link %s", link)
		}
		_, tok := h.mailTo("owner@alpha.test")
		hb.expect(hb.do(hb.hint(call{method: "POST", path: "/api/v1/invitations/accept", body: map[string]any{"token": tok, "password": "A-fresh-passphrase-77"}})), 201, "")
		// Sign-in naming B opens B.
		r = hb.do(hb.hint(fromNewIP(call{method: "POST", path: "/api/v1/auth/login", body: map[string]any{"email": "owner@alpha.test", "password": "A-fresh-passphrase-77"}})))
		hb.expect(r, 200, "")
		inB := r.data()["session"].(map[string]any)["session_token"].(string)
		if me := hb.do(call{method: "GET", path: "/api/v1/me", token: inB}).data()["tenant"].(map[string]any); me["id"] != hb.tenantID.String() {
			t.Fatalf("login naming B opened %v", me)
		}
		// Switching from A to B at the shared host: a new session, no hand-over.
		r = ha.do(call{method: "POST", path: "/api/v1/auth/switch-workspace", token: ownerA, body: map[string]any{"tenant_id": hb.tenantID.String()}})
		ha.expect(r, 200, "")
		sess, _ := r.data()["session"].(map[string]any)
		if r.data()["redirect_url"] != "/" || sess == nil {
			t.Fatalf("switch: %s", r.raw)
		}
		next := sess["session_token"].(string)
		r = hb.do(call{method: "GET", path: "/api/v1/contacts", token: next})
		if !strings.Contains(string(r.raw), contactB) || strings.Contains(string(r.raw), contactA) {
			t.Fatalf("after the switch: %s", r.raw)
		}
		if code, _ := h.rawAt(sharedHost, "GET", "/api/v1/me", ownerA, true); code != 401 {
			t.Errorf("the session before the switch: %d", code)
		}
	})

	t.Run("own addresses follow the plan", func(t *testing.T) {
		// Growth has no own addresses: the platform cannot turn one on.
		h.expect(h.adminDo(call{method: "PUT", path: "/tenants/" + ha.tenantID.String() + "/subdomain", body: map[string]any{"slug": "alpha"}}), 403, "FEATURE_NOT_IN_PLAN")
		r := h.adminDo(call{method: "GET", path: "/tenants/" + ha.tenantID.String()})
		hosting := r.data()["hosting"].(map[string]any)
		if hosting["own_hosts"] != false || hosting["links_url"] != "https://"+sharedHost || hosting["subdomain"] != nil {
			t.Fatalf("hosting of A: %v", hosting)
		}
		// Upgrade: Kurumsal gets its sub-domain (renamed, reserved and taken
		// slugs refused).
		h.setPlan(ha.tenantID, "enterprise", "")
		h.expect(h.adminDo(call{method: "PUT", path: "/tenants/" + ha.tenantID.String() + "/subdomain", body: map[string]any{"slug": "custom"}}), 422, "SLUG_RESERVED")
		h.expect(h.adminDo(call{method: "PUT", path: "/tenants/" + ha.tenantID.String() + "/subdomain", body: map[string]any{"slug": "beta-co"}}), 409, "SLUG_TAKEN")
		r = h.adminDo(call{method: "PUT", path: "/tenants/" + ha.tenantID.String() + "/subdomain", body: map[string]any{"slug": "alpha"}})
		h.expect(r, 200, "")
		own := "alpha." + testBaseDomain
		if hs := r.data()["hosting"].(map[string]any); hs["own_hosts"] != true || hs["subdomain"] != own || hs["links_url"] != "https://"+own || r.data()["slug"] != "alpha" {
			t.Fatalf("after the upgrade: %s", r.raw)
		}
		var audits int
		if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM audit_logs WHERE tenant_id = $1 AND action = 'tenant.subdomain'`, ha.tenantID).Scan(&audits); err != nil || audits != 1 {
			t.Fatalf("audit of the sub-domain: %d %v", audits, err)
		}
		r = ha.do(call{host: own, method: "GET", path: "/api/v1/me", token: ownerA2(t, ha)})
		ha.expect(r, 200, "")
		if r.data()["tenant"].(map[string]any)["api_base_url"] != "https://"+own+"/api/v1" {
			t.Fatalf("api base after the upgrade: %v", r.data()["tenant"])
		}
		// TLS ask: the Kurumsal sub-domain yes, a growth company's no.
		ask := edge.AllowHandler(edge.Options{Resolver: h.svc.tenants, OwnHost: h.svc.tenants.OwnHost, BaseDomain: testBaseDomain})
		askFor := func(d string) int {
			rec := httptest.NewRecorder()
			ask(rec, httptest.NewRequest("GET", edge.AllowPath+"?domain="+d, nil))
			return rec.Code
		}
		if code := askFor(own); code != 200 {
			t.Errorf("ask for the Kurumsal sub-domain: %d", code)
		}
		// Downgrade: the address stays but stops answering (API 404 with
		// the shared address, pages and links redirect); re-upgrade brings
		// it back.
		h.setPlan(ha.tenantID, "growth", "")
		if code, errCode := h.rawAt(own, "GET", "/api/v1/me", "", true); code != 404 || errCode != tenant.CodeHostNotInPlan {
			t.Errorf("own address after the downgrade: %d %s", code, errCode)
		}
		req, _ := http.NewRequest("GET", h.srv.URL+"/media/s/x", nil)
		req.Host = own
		res, err := (&http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}).Do(req)
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
		if res.StatusCode != http.StatusPermanentRedirect || res.Header.Get("Location") != "https://"+sharedHost+"/media/s/x" {
			t.Errorf("own address page after the downgrade: %d %s", res.StatusCode, res.Header.Get("Location"))
		}
		if code := askFor(own); code != 403 {
			t.Errorf("ask after the downgrade: %d", code)
		}
		r = h.adminDo(call{method: "GET", path: "/tenants/" + ha.tenantID.String()})
		if hs := r.data()["hosting"].(map[string]any); hs["subdomain"] != own || hs["own_hosts"] != false || r.data()["domains"].([]any)[0].(map[string]any)["serving"] != false {
			t.Fatalf("after the downgrade: %s", r.raw)
		}
		h.setPlan(ha.tenantID, "enterprise", "")
		if code, _ := h.rawAt(own, "GET", "/api/v1/auth/capabilities", "", true); code != 200 {
			t.Errorf("own address after re-upgrade: %d", code)
		}
	})

	t.Run("documents", func(t *testing.T) {
		if got := serverURLs(h.docAt(sharedHost)); len(got) != 1 || got[0] != "https://"+sharedHost+"/api/v1" {
			t.Errorf("shared host document servers %v", got)
		}
		// Public routes stay anonymous at the shared host.
		for _, p := range []string{"/api/v1/plans", "/api/v1/meta-rates"} {
			if code, _ := h.rawAt(sharedHost, "GET", p, "", false); code != 200 {
				t.Errorf("%s at the shared host: %d", p, code)
			}
		}
	})
}

// ownerA2 signs A's owner in again (the switch above ended the session).
func ownerA2(t *testing.T, ha *harness) string {
	t.Helper()
	r := ha.do(ha.hint(fromNewIP(call{method: "POST", path: "/api/v1/auth/login", body: map[string]any{"email": "owner@alpha.test", "password": "A-fresh-passphrase-77"}})))
	ha.expect(r, 200, "")
	return r.data()["session"].(map[string]any)["session_token"].(string)
}
