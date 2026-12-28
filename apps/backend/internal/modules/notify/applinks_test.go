package notify_test

import (
	"encoding/json"
	"net/url"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/privacy"
	"github.com/furkanmeclis/messora-app-go/internal/modules/referrals"
)

// appLinks is apps/web/src/lib/app-links.json: the panel paths that open the
// mobile app (docs/DEEP_LINKS.md). The panel's apple-app-site-association
// and the app's intent filters are built from it.
type appLinks struct {
	Exact    []string `json:"exact"`
	Prefixes []string `json:"prefixes"`
	Tokens   []string `json:"tokens"`
}

func loadAppLinks(t *testing.T) appLinks {
	t.Helper()
	raw, err := os.ReadFile("../../../../web/src/lib/app-links.json")
	if err != nil {
		t.Fatal(err)
	}
	var l appLinks
	if err := json.Unmarshal(raw, &l); err != nil {
		t.Fatal(err)
	}
	return l
}

// opensApp mirrors opensApp of apps/web/src/lib/app-links.ts.
func (l appLinks) opensApp(link string) bool {
	u, err := url.Parse(link)
	if err != nil {
		return false
	}
	p := u.Path
	if slices.Contains(l.Exact, p) {
		return true
	}
	for _, x := range l.Prefixes {
		if p == x || strings.HasPrefix(p, x+"/") {
			return true
		}
	}
	return slices.Contains(l.Tokens, p) && u.Query().Get("token") != ""
}

// The links of e-mails and notifications, and whether each opens the app:
// the route map of docs/DEEP_LINKS.md. Billing never opens in the app;
// developer and owner-only pages stay in the browser.
func TestEmailAndNotificationLinksFollowTheAppLinkMap(t *testing.T) {
	l := loadAppLinks(t)
	const id = "2f6c0b7e-1b2c-4d3e-8f40-5a6b7c8d9e01"
	cases := []struct {
		name, path string
		app        bool
	}{
		{"conversation notifications", "/inbox?status=all&c=" + id, true},
		{"template news", "/templates/" + id, true},
		{"several templates", "/templates", true},
		{"campaign report", "/campaigns/" + id, true},
		{"welcome: new campaign", "/campaigns/new", true},
		{"welcome: dashboard", "/", true},
		{"welcome: contacts", "/contacts", true},
		{"welcome: WhatsApp number", "/settings/phone-numbers", true},
		{"import finished", "/contacts/import/" + id, true},
		{"automation failed", "/automations/" + id, true},
		{"support ticket", "/support/" + id, true},
		{"new sign-in", "/account/security", true},
		{"notification center", "/notifications", true},
		{"notification settings", "/account/notifications", true},
		{"channel attention", "/settings/meta", true},
		{"verify_email", "/verify-email?token=msv_x", true},
		{"password_reset", "/reset-password?token=msr_x", true},
		{"invitation", "/invite?token=msi_x", true},
		{"email_change_confirm", "/confirm-email?token=mse_x", true},
		{"billing e-mails and notices", billing.BillingPath, false},
		{"plan limits", "/settings/plan", false},
		{"webhook disabled", "/settings/webhooks", false},
		{"smtp test", "/settings/email", false},
		{"data requests", privacy.PanelPath, false},
		{"referrals", referrals.PanelPath, false},
		{"wasn't you?", "/forgot-password", false},
	}
	for _, c := range cases {
		// As e-mails send them on the shared host: with ?workspace=<id>.
		sep := "?"
		if strings.Contains(c.path, "?") {
			sep = "&"
		}
		if got := l.opensApp(c.path + sep + "workspace=" + id); got != c.app {
			t.Errorf("%s (%s): opens the app %v, want %v", c.name, c.path, got, c.app)
		}
	}
}
