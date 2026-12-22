package iys

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func ptr[T any](v T) *T { return &v }

func TestSettingsNeverReturnSecrets(t *testing.T) {
	now := time.Now()
	row := db.IysSetting{Provider: "iletimerkezi", SenderKind: "company", RecipientType: "BIREYSEL", ReportMode: "approval",
		CredentialsEnc: []byte("sealed"), CredentialsHint: ptr("cr3t"), VerifiedAt: &now, SoleTraderIDEnc: []byte("sealed-id")}
	v := viewOf(row, "")
	b, _ := json.Marshal(v)
	if strings.Contains(string(b), "s3cr3t") || strings.Contains(string(b), "sealed") {
		t.Fatalf("secret in view: %s", b)
	}
	if !v.Credentials.Set || v.Credentials.Hint == nil || *v.Credentials.Hint != "cr3t" || !v.Configured {
		t.Fatalf("view: %+v", v)
	}
	// The hint only comes from a field the provider marks as hintable.
	p, _ := provider.Lookup("iletimerkezi")
	if h := hintOf(p, provider.Credentials{"api_key": "abcd-s3cr3t", "api_hash": "zzzz9999"}); h != "cr3t" {
		t.Fatalf("hint %q", h)
	}
	if h := hintOf(p, provider.Credentials{"api_hash": "zzzz9999"}); h != "" {
		t.Fatalf("hint from a secret field: %q", h)
	}
}

func TestAuditHasNoSecrets(t *testing.T) {
	cur := db.IysSetting{Provider: "iletimerkezi", SenderKind: "company", RecipientType: "BIREYSEL", ReportMode: "approval", TradeName: ptr("Acme A.Ş.")}
	in := api.IysSettingsInput{Provider: "iletimerkezi", Credentials: &map[string]string{"api_key": "s3cr3t", "api_hash": "h4sh"}, TradeName: ptr("Acme Ticaret A.Ş.")}
	m, err := merge(cur, true, in)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := json.Marshal(m.changes)
	if strings.Contains(string(b), "s3cr3t") || strings.Contains(string(b), "h4sh") {
		t.Fatalf("secret in audit: %s", b)
	}
	if m.changes["credentials"] != "replaced" || m.changes["trade_name"] == nil {
		t.Fatalf("changes %s", b)
	}
	in = api.IysSettingsInput{Provider: "iletimerkezi", ClearCredentials: ptr(true)}
	if m, _ = merge(cur, true, in); m.changes["credentials"] != "cleared" {
		t.Fatalf("clear: %v", m.changes)
	}
}

func TestProviderChangeResetsVerification(t *testing.T) {
	cur := db.IysSetting{Provider: "iletimerkezi", SenderKind: "company", RecipientType: "BIREYSEL", ReportMode: "approval", TradeName: ptr("Acme")}
	m, err := merge(cur, true, api.IysSettingsInput{Provider: "netgsm"})
	if err != nil || !m.params.ResetVerified {
		t.Fatalf("provider change: %+v %v", m.params, err)
	}
	m, err = merge(cur, true, api.IysSettingsInput{Provider: "iletimerkezi", ReportMode: ptr(api.IysSettingsInputReportMode("automatic"))})
	if err != nil || m.params.ResetVerified {
		t.Fatalf("report mode change reset verification: %+v %v", m.params, err)
	}
}

func field(err error) string {
	var e *apperr.Error
	if errors.As(err, &e) {
		return e.Field
	}
	return ""
}

func TestSoleTraderNeedsValidTCKN(t *testing.T) {
	cur := db.IysSetting{Provider: "netgsm", SenderKind: "company", RecipientType: "BIREYSEL", ReportMode: "approval"}
	base := api.IysSettingsInput{Provider: "netgsm", SenderKind: ptr(api.IysSettingsInputSenderKind("sole_trader")), SoleTraderName: ptr("Ali Veli")}
	in := base
	in.SoleTraderId = ptr("10000000147")
	if _, err := merge(cur, false, in); field(err) != "sole_trader_id" {
		t.Fatalf("bad TCKN: %v", err)
	}
	in.SoleTraderId = ptr("10000000146")
	m, err := merge(cur, false, in)
	if err != nil || m.soleTraderID != "10000000146" {
		t.Fatalf("good TCKN: %v", err)
	}
	if _, err := merge(cur, false, base); field(err) != "sole_trader_id" {
		t.Fatalf("missing TCKN: %v", err)
	}
	in = base
	in.SoleTraderName = ptr("")
	in.SoleTraderId = ptr("10000000146")
	if _, err := merge(cur, false, in); field(err) != "sole_trader_name" {
		t.Fatalf("missing name: %v", err)
	}
}

func TestMersisFormat(t *testing.T) {
	cur := db.IysSetting{Provider: "netgsm", SenderKind: "company", RecipientType: "BIREYSEL", ReportMode: "approval"}
	for _, c := range []struct {
		mersis string
		ok     bool
	}{{"0123456789012345", true}, {"012345678901234", false}, {"01234567890123ab", false}, {"", true}} {
		_, err := merge(cur, false, api.IysSettingsInput{Provider: "netgsm", TradeName: ptr("Acme"), Mersis: ptr(c.mersis)})
		if (err == nil) != c.ok || (!c.ok && field(err) != "mersis") {
			t.Errorf("%q: %v", c.mersis, err)
		}
	}
	if _, err := merge(cur, false, api.IysSettingsInput{Provider: "netgsm"}); field(err) != "trade_name" {
		t.Errorf("company without a trade name: %v", err)
	}
	if _, err := merge(cur, false, api.IysSettingsInput{Provider: "netgsm", TradeName: ptr("Acme"), BrandCode: ptr("12a")}); field(err) != "brand_code" {
		t.Errorf("brand code: %v", err)
	}
}
