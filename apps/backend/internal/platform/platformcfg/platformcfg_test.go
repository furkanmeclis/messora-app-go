package platformcfg

import (
	"context"
	"errors"
	"strings"
	"testing"
)

func TestDefaultsAreValid(t *testing.T) {
	d := Defaults()
	for name, err := range map[string]error{"signup": d.Signup.Validate(), "media": d.Media.Validate(),
		"branding": d.Branding.Validate(), "legal": d.Legal.Validate(), "flags": ValidateFlags(d.Flags)} {
		if err != nil {
			t.Errorf("%s: %v", name, err)
		}
	}
	for _, f := range Flags {
		if d.Flags[f.Key] {
			t.Errorf("flag %s is on by default", f.Key)
		}
	}
	// Public addresses are in English.
	for _, u := range []string{d.Legal.PrivacyURL, d.Legal.TermsURL, d.Legal.CookiesURL, d.Legal.DataRequestURL, d.Branding.SupportURL} {
		for _, tr := range []string{"gizlilik", "kosullar", "destek", "kvkk"} {
			if strings.Contains(u, tr) {
				t.Errorf("default %s is not English", u)
			}
		}
	}
}

func TestValidate(t *testing.T) {
	field := func(err error) string {
		var fe *FieldError
		if errors.As(err, &fe) {
			return fe.Field
		}
		return ""
	}
	cases := []struct {
		err  error
		want string
	}{
		{Signup{TrialDays: 0}.Validate(), "signup.trial_days"},
		{Signup{TrialDays: 91}.Validate(), "signup.trial_days"},
		{Media{ImportMaxMB: 51, LogoMaxKB: 100, InboundMaxMB: 10}.Validate(), "media.import_max_mb"},
		{Media{ImportMaxMB: 10, LogoMaxKB: 10, InboundMaxMB: 10}.Validate(), "media.logo_max_kb"},
		{Branding{ProductName: "M", CompanyName: "M", WebsiteURL: "http://x.test", SupportURL: "https://x.test"}.Validate(), "branding.website_url"},
		{Branding{ProductName: "M", CompanyName: "M", WebsiteURL: "https://x.test", SupportURL: "https://x.test", SupportEmail: "nope"}.Validate(), "branding.support_email"},
		{Legal{PrivacyURL: "", TermsURL: "https://x.test"}.Validate(), "legal.privacy_url"},
		{ValidateFlags(map[string]bool{"teleport": true}), "flags"},
	}
	for i, c := range cases {
		if got := field(c.err); got != c.want {
			t.Errorf("case %d: field %q, want %q (%v)", i, got, c.want, c.err)
		}
	}
}

func TestDecode(t *testing.T) {
	s := Decode(map[string][]byte{
		KeySignup:   []byte(`{"trial_days": 30}`),
		KeyMedia:    []byte(`{"import_max_mb": 500, "logo_max_kb": 100, "inbound_max_mb": 5}`), // out of range: defaults
		KeyBranding: []byte(`{"product_name": "Acme", "company_name": "Acme Ltd", "website_url": "https://acme.test", "support_url": "https://acme.test/help"}`),
		KeyLegal:    []byte(`not json`),
		KeyFlags:    []byte(`{"passkeys": true, "unknown": true}`),
	})
	if s.Signup.TrialDays != 30 {
		t.Errorf("trial %d", s.Signup.TrialDays)
	}
	if s.Media != Defaults().Media {
		t.Errorf("out-of-range media kept: %+v", s.Media)
	}
	// A field the row does not name keeps its default (the help center).
	if s.Branding.ProductName != "Acme" || s.Branding.HelpURL != Defaults().Branding.HelpURL {
		t.Errorf("branding %+v", s.Branding)
	}
	if s.Legal != Defaults().Legal {
		t.Errorf("broken legal row kept: %+v", s.Legal)
	}
	if !s.Flags["passkeys"] || s.Flags["unknown"] {
		t.Errorf("flags %v", s.Flags)
	}
}

func TestSourceWithoutPool(t *testing.T) {
	var nilSrc *Source
	if nilSrc.Get(context.Background()).Signup.TrialDays != 14 {
		t.Fatal("nil source must answer the defaults")
	}
	nilSrc.Invalidate()
	st := Static(Settings{Media: Media{ImportMaxMB: 5}})
	if st.Get(context.Background()).Media.ImportBytes() != 5<<20 {
		t.Fatal("static source")
	}
}

func TestIYSRequirementDefaultsOff(t *testing.T) {
	if Defaults().IYS.Required {
		t.Fatal("İYS requirement on by default")
	}
	s := Decode(map[string][]byte{KeyIYS: []byte(`{"required":true}`)})
	if !s.IYS.Required {
		t.Fatal("stored İYS requirement not read")
	}
	if Decode(map[string][]byte{KeyIYS: []byte(`nope`)}).IYS.Required {
		t.Fatal("a broken row turned the requirement on")
	}
}

// The KVKK disclosure (shown to people in Türkiye) has a default address,
// checked like the other legal links.
func TestLegalKVKKDefault(t *testing.T) {
	d := Defaults().Legal
	if d.KVKKURL == "" {
		t.Fatal("no default KVKK address")
	}
	l := d
	l.KVKKURL = "http://insecure.test/kvkk"
	var fe *FieldError
	if err := l.Validate(); !errors.As(err, &fe) || fe.Field != "legal.kvkk_url" {
		t.Fatalf("invalid KVKK address: %v", err)
	}
	l.KVKKURL = ""
	if err := l.Validate(); err != nil {
		t.Fatalf("an empty KVKK address hides the link: %v", err)
	}
}
