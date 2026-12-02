package google

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/base64"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/google/googlefake"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func TestServiceAccountKey(t *testing.T) {
	f := googlefake.New()
	raw := f.ServiceAccount()
	enc := base64.StdEncoding.EncodeToString([]byte(raw))
	for name, v := range map[string]string{"json": raw, "base64": enc, "wrapped base64": enc[:76] + "\n" + enc[76:] + "\n"} {
		acc, err := googleapi.ParseServiceAccount(v)
		if err != nil || acc.ClientEmail != googlefake.Email {
			t.Fatalf("%s: %v %v", name, acc, err)
		}
		if s := fmt.Sprintf("%v %+v %#v", acc, acc, acc); strings.Contains(s, "PRIVATE") || strings.Contains(s, "45 45 45") {
			t.Fatalf("the key is printed: %s", s)
		}
	}
	for name, v := range map[string]string{"words": "not a key", "other json": `{"type":"authorized_user"}`, "broken key": strings.Replace(raw, "BEGIN PRIVATE", "BEGIN", 1), "empty": ""} {
		_, err := googleapi.ParseServiceAccount(v)
		if err == nil {
			t.Errorf("%s accepted", name)
		} else if strings.Contains(err.Error(), "MII") {
			t.Errorf("%s: the error quotes the key: %v", name, err)
		}
	}
}

func TestClientErrorsAreClassified(t *testing.T) {
	f := googlefake.New()
	srv := httptest.NewServer(f)
	defer srv.Close()
	acc, _ := googleapi.ParseServiceAccount(f.ServiceAccount())
	c := googleapi.New(acc, googleapi.At(srv.URL), srv.Client())
	ctx := context.Background()
	if _, err := c.SitePermission(ctx, googlefake.Site); err != nil {
		t.Fatal(err)
	}
	for _, x := range []struct {
		status int
		reason string
		kind   googleapi.Kind
	}{{401, "", googleapi.KindAuth}, {403, "forbidden", googleapi.KindForbidden}, {403, "accessNotConfigured", googleapi.KindDisabled},
		{403, "userRateLimitExceeded", googleapi.KindQuota}, {429, "", googleapi.KindQuota}, {404, "", googleapi.KindNotFound},
		{400, "badRequest", googleapi.KindInvalid}, {503, "", googleapi.KindUnavailable}} {
		f.Fail("GET /webmasters", x.status, x.reason, "Google's words")
		_, err := c.SitePermission(ctx, googlefake.Site)
		if !googleapi.IsKind(err, x.kind) || !strings.Contains(err.Error(), "Google's words") {
			t.Errorf("%d %s: %v", x.status, x.reason, err)
		}
	}
	// A key Google does not know (another fake's).
	other, _ := googleapi.ParseServiceAccount(googlefake.New().ServiceAccount())
	if _, err := googleapi.New(other, googleapi.At(srv.URL), srv.Client()).SitePermission(ctx, googlefake.Site); !googleapi.IsKind(err, googleapi.KindAuth) {
		t.Errorf("foreign key: %v", err)
	}
	srv.Close()
	if _, err := c.SitePermission(ctx, googlefake.Site); !googleapi.IsKind(err, googleapi.KindUnavailable) {
		t.Errorf("no server: %v", err)
	}
}

func TestRange(t *testing.T) {
	last := time.Date(2026, 12, 3, 0, 0, 0, 0, time.UTC)
	r, err := rangeOf(last, nil, nil)
	if err != nil || r.key() != "2026-11-06/2026-12-03" || r.days() != 28 {
		t.Fatalf("default: %s %v", r.key(), err)
	}
	if p := r.previous(); p.key() != "2026-10-09/2026-11-05" || p.days() != 28 {
		t.Fatalf("previous: %s", p.key())
	}
	d := func(s string) *openapi_types.Date {
		v, _ := time.Parse(dateLayout, s)
		return &openapi_types.Date{Time: v}
	}
	if _, err := rangeOf(last, d("2026-12-02"), d("2026-12-01")); err == nil {
		t.Error("from after to accepted")
	}
	if _, err := rangeOf(last, d("2020-01-01"), nil); err == nil {
		t.Error("a range of years accepted")
	}
}

func TestSites(t *testing.T) {
	for in, want := range map[string]string{"sc-domain:Example.com": "sc-domain:example.com", "https://Example.com": "https://example.com/", "https://example.com/blog/": "https://example.com/blog/"} {
		if got, err := normalizeSite(in); err != nil || got != want {
			t.Errorf("%s: %s %v", in, got, err)
		}
	}
	for _, in := range []string{"example.com", "sc-domain:", "sc-domain:a b", "ftp://example.com/", "https://u:p@example.com/"} {
		if got, err := normalizeSite(in); err == nil {
			t.Errorf("%s accepted as %s", in, got)
		}
	}
	for address, want := range map[string]bool{"https://example.com/a": true, "http://www.example.com/": true, "https://notexample.com/": false,
		"https://example.com.evil.test/": false, "javascript:alert(1)": false} {
		if inSite("sc-domain:example.com", address) != want {
			t.Errorf("inSite %s != %v", address, want)
		}
	}
	if inSite("https://example.com/blog/", "https://example.com/shop") || suggestedSitemap("sc-domain:example.com") != "https://example.com/sitemap.xml" {
		t.Error("prefix property")
	}
}

func TestParseSitemap(t *testing.T) {
	pages, _, err := parseSitemap([]byte(`<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc> https://example.com/ </loc></url></urlset>`))
	if err != nil || len(pages) != 1 || pages[0] != "https://example.com/" {
		t.Fatalf("%v %v", pages, err)
	}
	var z bytes.Buffer
	w := gzip.NewWriter(&z)
	_, _ = w.Write([]byte(`<sitemapindex><sitemap><loc>https://example.com/a.xml</loc></sitemap></sitemapindex>`))
	_ = w.Close()
	if _, maps, err := parseSitemap(z.Bytes()); err != nil || len(maps) != 1 {
		t.Fatalf("gzip: %v %v", maps, err)
	}
	if _, _, err := parseSitemap([]byte(`<html><body>Not found</body></html>`)); err == nil {
		t.Fatal("an HTML page is no sitemap")
	}
}

func TestPixelTemplates(t *testing.T) {
	req := func(tpl api.PlatformGoogleTagTemplate, id string, f func(*api.CreatePlatformGoogleTagRequest)) api.CreatePlatformGoogleTagRequest {
		r := api.CreatePlatformGoogleTagRequest{WorkspaceId: "2", Template: tpl, PixelId: id}
		if f != nil {
			f(&r)
		}
		return r
	}
	lead := func(r *api.CreatePlatformGoogleTagRequest) { r.EventName = ptr("generate_lead") }
	param := func(p pixel, key string) string {
		for _, x := range p.tag.Parameter {
			if x.Key == key {
				return x.Value
			}
		}
		return ""
	}
	p, err := buildPixel(req(api.Ga4, "g-abc1234567", nil))
	if err != nil || p.tag.Type != "googtag" || param(p, "tagId") != "G-ABC1234567" || p.tag.FiringTriggerID[0] != triggerInitialization || p.tag.ConsentSettings != nil {
		t.Fatalf("ga4: %+v %v", p, err)
	}
	p, err = buildPixel(req(api.GoogleAds, "AW-123456789", func(r *api.CreatePlatformGoogleTagRequest) {
		lead(r)
		r.ConversionLabel, r.ConversionValue, r.ConversionCurrency = ptr("abcDEF_123"), ptr("49.90"), ptr("TRY")
	}))
	if err != nil || p.tag.Type != "awct" || param(p, "conversionId") != "123456789" || param(p, "currencyCode") != "TRY" || p.event != "generate_lead" {
		t.Fatalf("ads: %+v %v", p, err)
	}
	for _, x := range []struct {
		tpl  api.PlatformGoogleTagTemplate
		id   string
		f    func(*api.CreatePlatformGoogleTagRequest)
		want []string
	}{
		{api.MetaPixel, "123456789012345", nil, []string{"fbq('init','123456789012345')", "fbq('trackSingle','123456789012345','PageView')"}},
		{api.MetaPixel, "123456789012345", lead, []string{"'Lead')"}},
		{api.Linkedin, "1234567", nil, []string{"push('1234567')", "insight.min.js"}},
		{api.Linkedin, "1234567", func(r *api.CreatePlatformGoogleTagRequest) { lead(r); r.PixelEvent = ptr("7654321") }, []string{"conversion_id:7654321"}},
		{api.Tiktok, "C9ABC123DEF456GHI789", nil, []string{"ttq.load('C9ABC123DEF456GHI789')", "ttq.page();"}},
		{api.Tiktok, "C9ABC123DEF456GHI789", lead, []string{".track('SubmitForm')"}},
	} {
		p, err := buildPixel(req(x.tpl, x.id, x.f))
		if err != nil {
			t.Fatalf("%s: %v", x.tpl, err)
		}
		code := param(p, "html")
		for _, w := range x.want {
			if !strings.Contains(code, w) {
				t.Errorf("%s: no %q in\n%s", x.tpl, w, code)
			}
		}
		for _, left := range []string{"TRACK", "EVENT", "'ID'"} {
			if strings.Contains(code, left) {
				t.Errorf("%s: placeholder %s left", x.tpl, left)
			}
		}
		// The networks' tags wait for the visitor's consent.
		if p.tag.ConsentSettings == nil || p.tag.ConsentSettings.ConsentStatus != "needed" {
			t.Errorf("%s: no consent check", x.tpl)
		}
	}
	for name, r := range map[string]api.CreatePlatformGoogleTagRequest{
		"code in an id":          req(api.MetaPixel, "1');alert(1);('", nil),
		"code in a network name": req(api.MetaPixel, "123456789012345", func(r *api.CreatePlatformGoogleTagRequest) { lead(r); r.PixelEvent = ptr("x');alert(1)//") }),
		"code in an event":       req(api.Tiktok, "C9ABC123DEF456GHI789", func(r *api.CreatePlatformGoogleTagRequest) { r.EventName = ptr("a{{x}}") }),
		"ads without a label":    req(api.GoogleAds, "AW-123456789", lead),
		"ads on every page":      req(api.GoogleAds, "AW-123456789", func(r *api.CreatePlatformGoogleTagRequest) { r.ConversionLabel = ptr("abcDEF_123") }),
		"ga4 on an event":        req(api.Ga4, "G-ABC1234567", lead),
		"linkedin event without": req(api.Linkedin, "1234567", lead),
		"network event alone":    req(api.Linkedin, "1234567", func(r *api.CreatePlatformGoogleTagRequest) { r.PixelEvent = ptr("99999") }),
	} {
		if _, err := buildPixel(r); err == nil {
			t.Errorf("%s accepted", name)
		} else if e, ok := apperr.As(err); !ok || e.Field == "" {
			t.Errorf("%s: %v names no field", name, err)
		}
	}
}
