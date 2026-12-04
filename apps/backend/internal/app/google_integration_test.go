//go:build integration

package app

import (
	"context"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/google/googlefake"
)

// The Google section of the platform admin panel (docs/GOOGLE.md) against a
// fake Google.

const googleSitemap = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">%s</urlset>`

// googleHarness connects the panel to a fake; pages are the website's
// sitemap.
func googleHarness(t *testing.T) (h *harness, admin string, f *googlefake.Fake, pages *[]string) {
	h = newHarness(t)
	admin = h.platformAdmin("google@messora.test")
	f = googlefake.New()
	srv := httptest.NewServer(f)
	t.Cleanup(srv.Close)
	pages = &[]string{"https://example.com/", "https://example.com/new", "https://example.com/broken", "https://example.com/refused", "https://other.test/"}
	h.svc.google.SetEnv(config.GoogleConfig{APIBaseURL: srv.URL}, func(_ context.Context, address string) ([]byte, error) {
		switch address {
		case "https://example.com/sitemap.xml":
			return []byte(`<sitemapindex><sitemap><loc>https://example.com/sitemap-pages.xml</loc></sitemap><sitemap><loc>https://other.test/x.xml</loc></sitemap></sitemapindex>`), nil
		case "https://example.com/sitemap-pages.xml":
			b := strings.Builder{}
			for _, p := range *pages {
				b.WriteString("<url><loc>" + p + "</loc></url>")
			}
			return fmt.Appendf(nil, googleSitemap, b.String()), nil
		}
		return nil, fmt.Errorf("unexpected sitemap %s", address)
	})
	return h, admin, f, pages
}

func (h *harness) connectGoogle(admin string, f *googlefake.Fake) {
	h.t.Helper()
	h.expect(h.admin(admin, "PATCH", "/google/settings", map[string]any{"service_account_json": f.ServiceAccount(),
		"ga4_property_id": "properties/" + googlefake.Property, "ga4_measurement_id": "g-abc1234567", "gtm_account_id": googlefake.Account,
		"gtm_container_id": googlefake.Container, "search_console_site": googlefake.Site}), 200, "")
}

// audits counts the platform audit entries of an action at a stage.
func (h *harness) audits(action, stage string) int {
	return h.platformCount(`SELECT count(*) FROM platform_audit_logs WHERE action = $1 AND ($2 = '' OR changes->>'stage' = $2)`, action, stage)
}

func TestGoogleSettings(t *testing.T) {
	h, admin, f, _ := googleHarness(t)
	owner, _ := h.setupOwner()

	// Platform admins only.
	if r := h.do(call{method: "GET", path: "/api/v1/platform/google/settings", token: owner}); r.status == 200 {
		t.Fatalf("a workspace owner reads the platform's settings: %s", r.raw)
	}

	// Not connected: every page says so.
	r := h.admin(admin, "GET", "/google/settings", nil)
	h.expect(r, 200, "")
	if len(r.data()["configured"].([]any)) != 0 || r.data()["service_account"].(map[string]any)["source"] != "none" {
		t.Fatalf("empty settings: %s", r.raw)
	}
	for _, p := range []string{"/google/analytics", "/google/analytics/realtime", "/google/search", "/google/sitemaps", "/google/index", "/google/tags"} {
		h.expect(h.admin(admin, "GET", p, nil), 409, "GOOGLE_NOT_CONFIGURED")
	}
	r = h.admin(admin, "POST", "/google/test", map[string]any{"service": "analytics"})
	h.expect(r, 200, "")
	if r.data()["ok"] != false || r.data()["code"] != "GOOGLE_NOT_CONFIGURED" {
		t.Fatalf("test without settings: %s", r.raw)
	}

	// Checked values.
	for field, v := range map[string]string{"service_account_json": "{}", "ga4_property_id": "G-ABC", "ga4_measurement_id": "UA-1", "gtm_container_id": "GTM-ABC", "search_console_site": "example.com"} {
		r := h.admin(admin, "PATCH", "/google/settings", map[string]any{field: v})
		h.expect(r, 422, "VALIDATION_ERROR")
		if !strings.Contains(string(r.raw), field) {
			t.Errorf("%s is not named: %s", field, r.raw)
		}
	}

	// The key is sealed, never answered and never audited.
	h.connectGoogle(admin, f)
	r = h.admin(admin, "GET", "/google/settings", nil)
	h.expect(r, 200, "")
	sa := r.data()["service_account"].(map[string]any)
	if sa["source"] != "panel" || sa["client_email"] != googlefake.Email || len(r.data()["configured"].([]any)) != 3 {
		t.Fatalf("settings: %s", r.raw)
	}
	var row, log string
	ctx := context.Background()
	if err := h.owner.QueryRow(ctx, `SELECT value::text FROM platform_settings WHERE key = 'google'`).Scan(&row); err != nil {
		t.Fatal(err)
	}
	if err := h.owner.QueryRow(ctx, `SELECT string_agg(changes::text, ' ') FROM platform_audit_logs WHERE action = 'platform.google_settings_update'`).Scan(&log); err != nil {
		t.Fatal(err)
	}
	for where, v := range map[string]string{"answer": string(r.raw), "row": row, "audit": log} {
		if strings.Contains(v, "PRIVATE KEY") || strings.Contains(v, "private_key") {
			t.Fatalf("the key is readable in the %s", where)
		}
	}

	// The connection tests.
	for svc, want := range map[string]string{"analytics": "Example website", "search_console": "siteFullUser", "tag_manager": googlefake.PublicID} {
		r := h.admin(admin, "POST", "/google/test", map[string]any{"service": svc})
		h.expect(r, 200, "")
		if r.data()["ok"] != true || !strings.Contains(r.data()["detail"].(string), want) {
			t.Errorf("%s: %s", svc, r.raw)
		}
	}
	f.Fail("batchRunReports", 403, "forbidden", "User does not have sufficient permissions.")
	r = h.admin(admin, "POST", "/google/test", map[string]any{"service": "analytics"})
	if r.data()["ok"] != false || r.data()["code"] != "GOOGLE_ACCESS_DENIED" || !strings.Contains(r.data()["detail"].(string), googlefake.Email) {
		t.Fatalf("denied: %s", r.raw)
	}
	h.expect(h.admin(admin, "GET", "/google/analytics", nil), 409, "GOOGLE_ACCESS_DENIED")
	f.Fail("batchRunReports", 503, "", "down")
	h.expect(h.admin(admin, "GET", "/google/analytics", nil), 503, "GOOGLE_UNAVAILABLE")
	f.Fail("batchRunReports", 0, "", "")

	// What was tested last is stored with the settings it was made with.
	state := func() map[string]any {
		t.Helper()
		r := h.admin(admin, "GET", "/google/settings", nil)
		h.expect(r, 200, "")
		out := map[string]any{}
		for _, c := range r.data()["checks"].([]any) {
			out[c.(map[string]any)["service"].(string)] = c.(map[string]any)["ok"]
		}
		return out
	}
	if st := state(); len(st) != 3 || st["analytics"] != false || st["search_console"] != true {
		t.Fatalf("checks after failed reads: %v", st)
	}
	// A page that can be read again is a check too.
	h.expect(h.admin(admin, "GET", "/google/analytics", nil), 200, "")
	if st := state(); st["analytics"] != true {
		t.Fatalf("checks after a read: %v", st)
	}
	h.expect(h.admin(admin, "PATCH", "/google/settings", map[string]any{"ga4_property_id": "999"}), 200, "")
	if _, ok := state()["analytics"]; ok {
		t.Fatal("a check of other settings is shown")
	}

	// Removing the panel's values falls back to the environment's.
	h.svc.google.SetEnv(config.GoogleConfig{ServiceAccount: config.Secret(f.ServiceAccount()), GA4PropertyID: "999"}, nil)
	r = h.admin(admin, "PATCH", "/google/settings", map[string]any{"service_account_json": "", "ga4_property_id": "", "search_console_site": ""})
	h.expect(r, 200, "")
	d := r.data()
	if d["service_account"].(map[string]any)["source"] != "environment" || d["ga4_property_id"].(map[string]any)["value"] != "999" ||
		d["search_console_site"].(map[string]any)["source"] != "none" || d["gtm_account_id"].(map[string]any)["source"] != "panel" {
		t.Fatalf("environment: %s", r.raw)
	}
}

func TestGoogleReports(t *testing.T) {
	h, admin, f, _ := googleHarness(t)
	h.connectGoogle(admin, f)

	r := h.admin(admin, "GET", "/google/analytics?from=2026-11-01&to=2026-11-10", nil)
	h.expect(r, 200, "")
	d := r.data()
	if d["empty"] != false || d["totals"].(map[string]any)["visitors"] != 412.0 || len(d["days"].([]any)) != 10 || len(d["sources"].([]any)) != 3 {
		t.Fatalf("analytics: %s", r.raw)
	}
	// Only real campaigns; key events first, with those not seen yet.
	if c := d["campaigns"].([]any); len(c) != 1 || c[0].(map[string]any)["name"] != "spring-whatsapp-api" {
		t.Fatalf("campaigns: %v", c)
	}
	ev := d["events"].([]any)
	if len(ev) != 3 || ev[0].(map[string]any)["name"] != "generate_lead" || ev[1].(map[string]any)["name"] != "purchase" || ev[1].(map[string]any)["count"] != 0.0 {
		t.Fatalf("events: %v", ev)
	}
	// Cached; a second reload within seconds does not ask Google either.
	n := f.Calls("batchRunReports")
	h.expect(h.admin(admin, "GET", "/google/analytics?from=2026-11-01&to=2026-11-10", nil), 200, "")
	h.expect(h.admin(admin, "GET", "/google/analytics?from=2026-11-01&to=2026-11-10&refresh=true", nil), 200, "")
	if f.Calls("batchRunReports") != n {
		t.Fatal("the cached report was read again")
	}
	h.expect(h.admin(admin, "GET", "/google/analytics?from=2026-11-10&to=2026-11-01", nil), 422, "")

	r = h.admin(admin, "GET", "/google/analytics/realtime", nil)
	h.expect(r, 200, "")
	if m := r.data()["minutes"].([]any); r.data()["visitors"] != 6.0 || len(m) != 30 || m[29] != 3.0 || m[25] != 2.0 {
		t.Fatalf("realtime: %s", r.raw)
	}

	r = h.admin(admin, "GET", "/google/search?from=2026-11-01&to=2026-11-10", nil)
	h.expect(r, 200, "")
	d = r.data()
	if d["totals"].(map[string]any)["clicks"] != 84.0 || len(d["days"].([]any)) != 10 || d["incomplete_from"] != "2026-11-09" ||
		d["queries"].([]any)[0].(map[string]any)["key"] != "messora" {
		t.Fatalf("search: %s", r.raw)
	}

	// A property without data is an answer, not an error; the key events are
	// listed all the same.
	f.NoData = true
	r = h.admin(admin, "GET", "/google/analytics?from=2026-10-01&to=2026-10-03", nil)
	h.expect(r, 200, "")
	if d := r.data(); d["empty"] != true || len(d["days"].([]any)) != 3 || len(d["events"].([]any)) != 2 {
		t.Fatalf("empty analytics: %s", r.raw)
	}
	r = h.admin(admin, "GET", "/google/search?from=2026-10-01&to=2026-10-03", nil)
	h.expect(r, 200, "")
	if r.data()["empty"] != true {
		t.Fatalf("empty search: %s", r.raw)
	}


	// A property that counts since yesterday: the default range reaches
	// today, so its two days are in it.
	today := time.Now().In(time.FixedZone("TRT", 3*3600))
	f.NoData, f.Since = false, today.AddDate(0, 0, -1).Format("2006-01-02")
	r = h.admin(admin, "GET", "/google/analytics", nil)
	h.expect(r, 200, "")
	d = r.data()
	list := d["days"].([]any)
	seen := func(i int) any { return list[i].(map[string]any)["visitors"] }
	if d["empty"] != false || d["to"] != today.Format("2006-01-02") || len(list) != 28 || d["thresholded"] != true ||
		seen(27) != 2.0 || seen(26) != 4.0 || seen(25) != 0.0 || d["previous"].(map[string]any)["visitors"] != 0.0 {
		t.Fatalf("a young property: %s", r.raw)
	}
	f.NoData, f.Since = true, ""

	// Sitemaps.
	r = h.admin(admin, "GET", "/google/sitemaps", nil)
	h.expect(r, 200, "")
	if len(r.data()["items"].([]any)) != 0 || r.data()["suggested"] != "https://example.com/sitemap.xml" {
		t.Fatalf("sitemaps: %s", r.raw)
	}
	h.expect(h.admin(admin, "POST", "/google/sitemaps", map[string]any{"url": "https://other.test/sitemap.xml"}), 422, "")
	r = h.admin(admin, "POST", "/google/sitemaps", map[string]any{"url": "https://example.com/sitemap.xml"})
	h.expect(r, 200, "")
	if it := r.data()["items"].([]any); len(it) != 1 || it[0].(map[string]any)["pending"] != true || it[0].(map[string]any)["submitted_urls"] != 3.0 {
		t.Fatalf("after submitting: %s", r.raw)
	}
	if h.audits("platform.google_sitemap_submit", "requested") != 1 || h.audits("platform.google_sitemap_submit", "done") != 1 {
		t.Fatal("the submission is not audited")
	}
}

func TestGoogleIndexStatus(t *testing.T) {
	h, admin, f, pages := googleHarness(t)
	ctx := context.Background()
	// Not connected: the job does nothing.
	if res, err := h.svc.google.IndexTick(ctx); err != nil || res.Ran {
		t.Fatalf("not connected: %+v %v", res, err)
	}
	h.connectGoogle(admin, f)
	r := h.admin(admin, "GET", "/google/index", nil)
	h.expect(r, 200, "")
	if r.data()["state"] != "queued" || len(r.data()["pages"].([]any)) != 0 {
		t.Fatalf("before the first run: %s", r.raw)
	}

	res, err := h.svc.google.IndexTick(ctx)
	if err != nil || !res.Ran || res.Pages != 4 || res.Inspected != 3 {
		t.Fatalf("first run: %+v %v", res, err)
	}
	calls := f.Calls("index:inspect")
	// Reading the page inspects nothing, and neither does the next tick.
	r = h.admin(admin, "GET", "/google/index", nil)
	h.expect(r, 200, "")
	if res, err := h.svc.google.IndexTick(ctx); err != nil || res.Ran {
		t.Fatalf("the next minute: %+v %v", res, err)
	}
	if f.Calls("index:inspect") != calls || calls != 4 {
		t.Fatalf("%d inspections, then %d", calls, f.Calls("index:inspect"))
	}
	d := r.data()
	status := map[string]string{}
	for _, p := range d["pages"].([]any) {
		m := p.(map[string]any)
		status[m["url"].(string)] = m["status"].(string)
		if strings.Contains(m["url"].(string), "refused") && m["error"] != "Invalid URL." {
			t.Errorf("the page's own error: %v", m)
		}
	}
	if d["state"] != "idle" || d["quota_used"] != 4.0 || status["https://example.com/"] != "indexed" || status["https://example.com/new"] != "not_indexed" ||
		status["https://example.com/broken"] != "problem" || status["https://example.com/refused"] != "waiting" {
		t.Fatalf("stored status: %s", r.raw)
	}

	// A job's short deadline ends a run early without an error; the next tick
	// goes on until every page is done.
	if _, err := h.owner.Exec(ctx, `UPDATE google_url_inspections SET tried_at = NULL; UPDATE google_index_state SET next_run_at = now() - interval '1 minute'`); err != nil {
		t.Fatal(err)
	}
	short, cancel := context.WithTimeout(ctx, 10*time.Second)
	res, err = h.svc.google.IndexTick(short)
	cancel()
	if err != nil || !res.Ran || res.Inspected != 0 {
		t.Fatalf("short run: %+v %v", res, err)
	}
	r = h.admin(admin, "GET", "/google/index", nil)
	if r.data()["state"] != "running" || r.data()["error"] != nil {
		t.Fatalf("between two parts: %s", r.raw)
	}
	if res, err := h.svc.google.IndexTick(ctx); err != nil || res.Inspected != 3 {
		t.Fatalf("the rest: %+v %v", res, err)
	}
	calls = f.Calls("index:inspect")
	if _, err := h.owner.Exec(ctx, `UPDATE google_index_state SET quota_used = 4`); err != nil {
		t.Fatal(err)
	}

	// On request the worker reads the sitemap again; pages inspected within
	// the hour are not inspected twice, pages no longer listed go.
	*pages = []string{"https://example.com/", "https://example.com/second"}
	r = h.admin(admin, "POST", "/google/index/refresh", nil)
	h.expect(r, 202, "")
	if r.data()["state"] != "queued" {
		t.Fatalf("requested: %s", r.raw)
	}
	if res, err := h.svc.google.IndexTick(ctx); err != nil || res.Inspected != 1 || res.Pages != 2 {
		t.Fatalf("requested run: %+v %v", res, err)
	}
	r = h.admin(admin, "GET", "/google/index", nil)
	if c := r.data()["counts"].(map[string]any); c["total"] != 2.0 || c["indexed"] != 2.0 || r.data()["state"] != "idle" {
		t.Fatalf("after the request: %s", r.raw)
	}

	// One page now; only listed ones.
	h.expect(h.admin(admin, "POST", "/google/index/inspect", map[string]any{"url": "https://example.com/"}), 200, "")
	h.expect(h.admin(admin, "POST", "/google/index/inspect", map[string]any{"url": "https://example.com/unlisted"}), 404, "")

	// The daily quota holds.
	if _, err := h.owner.Exec(ctx, `UPDATE google_index_state SET quota_used = 2000`); err != nil {
		t.Fatal(err)
	}
	h.expect(h.admin(admin, "POST", "/google/index/inspect", map[string]any{"url": "https://example.com/"}), 429, "GOOGLE_QUOTA")
	if f.Calls("index:inspect") != calls+2 {
		t.Fatalf("%d inspections", f.Calls("index:inspect"))
	}

	// A failed connection stops the run, shows why and is tried again later.
	f.Fail("/sitemaps", 403, "forbidden", "no")
	h.expect(h.admin(admin, "POST", "/google/index/refresh", nil), 202, "")
	if _, err := h.svc.google.IndexTick(ctx); err != nil {
		t.Fatal(err)
	}
	r = h.admin(admin, "GET", "/google/index", nil)
	if e, _ := r.data()["error"].(string); !strings.Contains(e, googlefake.Email) || r.data()["counts"].(map[string]any)["total"] != 2.0 {
		t.Fatalf("failed run: %s", r.raw)
	}
}

func TestGoogleTags(t *testing.T) {
	h, admin, f, _ := googleHarness(t)
	h.connectGoogle(admin, f)
	get := func() map[string]any {
		r := h.admin(admin, "GET", "/google/tags", nil)
		h.expect(r, 200, "")
		return r.data()
	}
	d := get()
	ws := d["workspace_id"].(string)
	if len(d["tags"].([]any)) != 0 || len(d["variables"].([]any)) != 3 || d["live_version"].(map[string]any)["id"] != "1" {
		t.Fatalf("container: %v", d)
	}
	publish := func(d map[string]any, confirm string) resp {
		return h.admin(admin, "POST", "/google/tags/publish", map[string]any{"workspace_id": d["workspace_id"], "confirm": confirm, "changes_hash": d["changes_hash"]})
	}
	h.expect(publish(d, googlefake.PublicID), 409, "GOOGLE_NOTHING_TO_PUBLISH")

	// A pixel on an event: the trigger is made with it.
	ads := map[string]any{"workspace_id": ws, "template": "google_ads", "pixel_id": "AW-123456789", "conversion_label": "abcDEF_123", "event_name": "generate_lead"}
	r := h.admin(admin, "POST", "/google/tags", ads)
	h.expect(r, 201, "")
	if r.data()["trigger_name"] != "Event - generate_lead" {
		t.Fatalf("created: %s", r.raw)
	}
	h.expect(h.admin(admin, "POST", "/google/tags", ads), 409, "GOOGLE_TAG_EXISTS")
	ads["name"] = "Another name"
	h.expect(h.admin(admin, "POST", "/google/tags", ads), 409, "GOOGLE_TAG_EXISTS")
	// A second one on the same event uses the trigger that exists.
	r = h.admin(admin, "POST", "/google/tags", map[string]any{"workspace_id": ws, "template": "meta_pixel", "pixel_id": "123456789012345", "event_name": "generate_lead"})
	h.expect(r, 201, "")
	if r.data()["trigger_name"] != nil {
		t.Fatalf("a second trigger: %s", r.raw)
	}
	h.expect(h.admin(admin, "POST", "/google/tags", map[string]any{"workspace_id": ws, "template": "meta_pixel", "pixel_id": "x"}), 422, "")
	h.expect(h.admin(admin, "POST", "/google/tags", map[string]any{"workspace_id": "77", "template": "ga4", "pixel_id": "G-ABC1234567"}), 409, "GOOGLE_WORKSPACE_GONE")

	// Nothing is live yet; the changes are listed.
	d = get()
	tags := d["tags"].([]any)
	if len(tags) != 2 || tags[0].(map[string]any)["change"] != "added" || tags[0].(map[string]any)["triggers"].([]any)[0] != "Event - generate_lead" ||
		len(d["changes"].([]any)) != 3 || f.Live() != "1" {
		t.Fatalf("draft: %v", d)
	}

	// When the tag is refused, its new trigger does not stay behind.
	f.Fail("POST /tagmanager/accounts/11/containers/22/workspaces/"+ws+"/tags", 400, "badRequest", "vendorTemplate: bad")
	r = h.admin(admin, "POST", "/google/tags", map[string]any{"workspace_id": ws, "template": "linkedin", "pixel_id": "1234567", "pixel_event": "7654321", "event_name": "sign_up_click"})
	h.expect(r, 422, "GOOGLE_REJECTED")
	f.Fail("POST /tagmanager/accounts/11/containers/22/workspaces/"+ws+"/tags", 0, "", "")
	if again := get(); again["changes_hash"] != d["changes_hash"] || h.audits("platform.google_tag_create", "failed") != 1 {
		t.Fatalf("after a refused tag: %v", again["changes"])
	}

	// Publishing: the container's id, and exactly the changes shown.
	h.expect(publish(d, "GTM-OTHER"), 422, "")
	f.Edit("Someone else's trigger")
	h.expect(publish(d, googlefake.PublicID), 409, "GOOGLE_CHANGES_OUTDATED")
	if f.Live() != "1" || h.audits("platform.google_tags_publish", "") != 0 {
		t.Fatal("published without a confirmation")
	}
	d = get()
	r = publish(d, strings.ToLower(googlefake.PublicID))
	h.expect(r, 200, "")
	if r.data()["version_id"] != "2" || f.Live() != "2" {
		t.Fatalf("published: %s (live %s)", r.raw, f.Live())
	}
	// The workspace was used up; the page goes on with the new one.
	after := get()
	if after["workspace_id"] == ws || len(after["changes"].([]any)) != 0 || after["live_version"].(map[string]any)["id"] != "2" {
		t.Fatalf("after publishing: %v", after)
	}
	if h.audits("platform.google_tag_create", "requested") != 3 || h.audits("platform.google_tag_create", "done") != 2 ||
		h.audits("platform.google_tags_publish", "requested") != 1 || h.audits("platform.google_tags_publish", "done") != 1 {
		t.Fatal("writes are not audited")
	}

	// A version Google does not publish is named.
	h.expect(h.admin(admin, "POST", "/google/tags", map[string]any{"workspace_id": after["workspace_id"], "template": "tiktok", "pixel_id": "C9ABC123DEF456GHI789"}), 201, "")
	f.Fail(":publish", 500, "", "boom")
	r = publish(get(), googlefake.PublicID)
	h.expect(r, 409, "GOOGLE_VERSION_NOT_PUBLISHED")
	if f.Live() != "2" || h.audits("platform.google_tags_publish", "failed") != 1 {
		t.Fatalf("failed publish: %s", r.raw)
	}
}
