package identity

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Sign-up slugs come from the company name.
func TestSlugBase(t *testing.T) {
	for name, want := range map[string]string{
		"Easy Trade A.Ş.":                 "easy-trade-a-s",
		"Çağlar Gıda Ürünleri":            "caglar-gida-urunleri",
		"İstanbul Örnek":                  "istanbul-ornek",
		"Ab":                              "ws-ab",
		"!!!":                             "ws-x",
		"Café Müller & Söhne GmbH Berlin": "cafe-muller-sohne-gmbh-b",
	} {
		got := slugBase(name)
		if got != want {
			t.Errorf("slugBase(%q) = %q, want %q", name, got, want)
		}
		if err := tenant.ValidateSlug(got); err != nil {
			t.Errorf("slugBase(%q) = %q is not a valid slug: %v", name, got, err)
		}
	}
	if s := slugSuffix(); len(s) != 4 {
		t.Fatalf("suffix %q", s)
	}
}

// Links into the shared host name their workspace; own hosts do not.
func TestSharedHostLinks(t *testing.T) {
	w := workspace{URL: "https://app.messora.tech", Shared: true}
	w.ID = tenant.DefaultID
	if got := w.link("/reset-password", "token", "msr_x"); got != "https://app.messora.tech/reset-password?token=msr_x&workspace="+tenant.DefaultID.String() {
		t.Fatalf("shared link %s", got)
	}
	if got := w.link("/billing"); got != "https://app.messora.tech/billing?workspace="+tenant.DefaultID.String() {
		t.Fatalf("shared link %s", got)
	}
	own := workspace{ID: tenant.DefaultID, URL: "https://acme.messora.tech"}
	if got := own.link("/billing"); got != "https://acme.messora.tech/billing" {
		t.Fatalf("own link %s", got)
	}
}
