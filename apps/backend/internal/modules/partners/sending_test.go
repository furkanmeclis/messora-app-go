package partners

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

var (
	custA = uuid.MustParse("019a8c2e-4f1b-7a00-9c3d-5e7a10000a01")
	custB = uuid.MustParse("019a8c2e-4f1b-7a00-9c3d-5e7a10000a02")
	custC = uuid.MustParse("019a8c2e-4f1b-7a00-9c3d-5e7a10000a03")
	msg1  = uuid.MustParse("019a8c2e-4f1b-7a00-9c3d-5e7a10000b01")
	msg2  = uuid.MustParse("019a8c2e-4f1b-7a00-9c3d-5e7a10000b02")
)

// A quoted send names its customer, otherwise the last send's customer;
// the others of the window are listed without the owner; nobody: none.
func TestAttribute(t *testing.T) {
	quoted := &db.PartnerMessage{CustomerID: custA, MessageID: msg1}
	last := &db.PartnerMessage{CustomerID: custB, MessageID: msg2}

	a := Attribute(quoted, last, []uuid.UUID{custB, custA, custC})
	if a.Kind != AttrQuoted || *a.Customer != custA || *a.Message != msg1 || len(a.Others) != 2 || a.Others[0] != custB || a.Others[1] != custC {
		t.Fatalf("quoted: %+v", a)
	}
	a = Attribute(nil, last, []uuid.UUID{custB, custC})
	if a.Kind != AttrLastSent || *a.Customer != custB || *a.Message != msg2 || len(a.Others) != 1 || a.Others[0] != custC {
		t.Fatalf("last_sent: %+v", a)
	}
	// The last send may be older than the window: it still owns the reply.
	a = Attribute(nil, last, nil)
	if a.Kind != AttrLastSent || *a.Customer != custB || len(a.Others) != 0 {
		t.Fatalf("last_sent outside the window: %+v", a)
	}
	a = Attribute(nil, nil, nil)
	if a.Kind != AttrNone || a.Customer != nil || a.Message != nil || a.Others == nil {
		t.Fatalf("none: %+v", a)
	}
}

func shapeOf(t db.MessageTemplate) campaigns.Shape {
	return campaigns.ShapeOf(t.Components, t.ParameterFormat, t.Category)
}

func tpl(format, components string) db.MessageTemplate {
	return db.MessageTemplate{Name: "invoice_ready", Language: "tr", Category: "UTILITY", ParameterFormat: format, Components: []byte(components)}
}

func bodyOf(t *testing.T, tp whatsapp.Template, typ string) []whatsapp.TemplateParameter {
	t.Helper()
	for _, c := range tp.Components {
		if c.Type == typ {
			return c.Parameters
		}
	}
	return nil
}

// The company-name rule: the provider's mapped variable, else a variable
// named company_name, else nothing; a value in the request always wins;
// every variable must be filled and unknown ones are refused.
func TestComposeCompanyName(t *testing.T) {
	positional := tpl("POSITIONAL", `[{"type":"HEADER","format":"TEXT","text":"{{1}}"},{"type":"BODY","text":"Merhaba {{1}}, {{2}} faturanız hazır."}]`)

	// Mapped: body.1 gets the display name.
	got, err := Compose(positional, "body.1", Variables{Header: map[string]string{"1": "Fatura"}, Body: map[string]string{"2": "1 Aralık"}}, nil, "Yıldız Muhasebe")
	if err != nil {
		t.Fatal(err)
	}
	b := bodyOf(t, got, "body")
	if len(b) != 2 || b[0].Text != "Yıldız Muhasebe" || b[1].Text != "1 Aralık" || b[0].ParameterName != "" {
		t.Fatalf("mapped: %+v", b)
	}
	// An explicit value wins over the display name.
	got, err = Compose(positional, "body.1", Variables{Header: map[string]string{"1": "F"}, Body: map[string]string{"1": "Özel Ad", "2": "x"}}, nil, "Yıldız")
	if err != nil || bodyOf(t, got, "body")[0].Text != "Özel Ad" {
		t.Fatalf("explicit: %+v %v", got, err)
	}
	// Without a mapping and without company_name nothing is filled: body.1
	// is missing.
	_, err = Compose(positional, "", Variables{Header: map[string]string{"1": "F"}, Body: map[string]string{"2": "x"}}, nil, "Yıldız")
	if ae, ok := apperr.As(err); !ok || ae.Field != "variables.body.1" {
		t.Fatalf("unfilled: %v", err)
	}
	// A mapping to a variable the template does not have is ignored.
	_, err = Compose(positional, "body.9", Variables{Header: map[string]string{"1": "F"}, Body: map[string]string{"2": "x"}}, nil, "Yıldız")
	if err == nil {
		t.Fatal("stale mapping filled something")
	}
	// Unknown variables are refused.
	_, err = Compose(positional, "body.1", Variables{Header: map[string]string{"1": "F"}, Body: map[string]string{"2": "x", "3": "y"}}, nil, "Y")
	if ae, ok := apperr.As(err); !ok || ae.Field != "variables.body.3" {
		t.Fatalf("unknown: %v", err)
	}

	// The convention: a named company_name variable, named parameters.
	named := tpl("NAMED", `[{"type":"BODY","text":"{{company_name}}: {{amount}} TL ödemeniz alındı."}]`)
	got, err = Compose(named, "", Variables{Body: map[string]string{"amount": "1.250"}}, nil, "Kaya Gıda")
	if err != nil {
		t.Fatal(err)
	}
	b = bodyOf(t, got, "body")
	if len(b) != 2 || b[0].ParameterName != "company_name" || b[0].Text != "Kaya Gıda" || b[1].ParameterName != "amount" {
		t.Fatalf("convention: %+v", b)
	}
	if v, src := CompanyVariable(shapeOf(named), ""); v != "body.company_name" || src != CompanyConvention {
		t.Fatalf("convention variable: %s %s", v, src)
	}
	if v, src := CompanyVariable(shapeOf(positional), "body.1"); v != "body.1" || src != CompanyMapped {
		t.Fatalf("mapped variable: %s %s", v, src)
	}
	if v, src := CompanyVariable(shapeOf(positional), ""); v != "" || src != CompanyNone {
		t.Fatalf("no variable: %s %s", v, src)
	}

	// A document header needs its https link; URL buttons their value.
	doc := tpl("POSITIONAL", `[{"type":"HEADER","format":"DOCUMENT"},{"type":"BODY","text":"{{1}}"},
		{"type":"BUTTONS","buttons":[{"type":"URL","url":"https://x.example/{{1}}"}]}]`)
	_, err = Compose(doc, "body.1", Variables{Buttons: map[string]string{"0": "inv-1"}}, nil, "Y")
	if ae, ok := apperr.As(err); !ok || ae.Field != "header_media.link" {
		t.Fatalf("header media: %v", err)
	}
	got, err = Compose(doc, "body.1", Variables{Buttons: map[string]string{"0": "inv-1"}}, &HeaderMedia{Link: "https://x.example/f.pdf", Filename: "fatura.pdf"}, "Y")
	if err != nil || len(got.Components) != 3 || got.Components[0].Parameters[0].Document.Filename != "fatura.pdf" ||
		got.Components[2].SubType != "url" || got.Components[2].Parameters[0].Text != "inv-1" {
		raw, _ := json.Marshal(got)
		t.Fatalf("document: %s %v", raw, err)
	}
	// What the Partner API cannot send is refused up front.
	otp := tpl("POSITIONAL", `[{"type":"BODY","text":"{{1}}"},{"type":"BUTTONS","buttons":[{"type":"OTP"}]}]`)
	if _, err := Compose(otp, "", Variables{Body: map[string]string{"1": "x"}}, nil, "Y"); err == nil {
		t.Fatal("otp template composed")
	}
}

// A reservation settles on Meta's reports: sent, delivered and read
// consume, a failure releases (also of the send attempt); acceptance of
// the request and a failure after delivery settle nothing.
func TestReportedState(t *testing.T) {
	cases := []struct{ report, status, state, settle string }{
		{"", "sent", "", ""}, // the request was accepted: not a report
		{"", "pending", "", ""},
		{"", "unknown", "", ""},
		{"", "failed", "failed", SettleReleased},
		{"", "skipped", "failed", SettleReleased},
		{"sent", "sent", "sent", SettleConsumed},
		{"delivered", "delivered", "delivered", SettleConsumed},
		{"played", "read", "read", SettleConsumed},
		{"failed", "failed", "failed", SettleReleased},
		{"failed", "delivered", "", ""},
	}
	for _, c := range cases {
		st := reportedState(c.report, c.status)
		if st != c.state || settlementOf(st) != c.settle {
			t.Errorf("%+v: state %q settle %q", c, st, settlementOf(st))
		}
	}
}

// credit.low fires once per crossing: the flag stays set while the
// balance is low and clears when it is back.
func TestLowState(t *testing.T) {
	th := int64(100)
	cases := []struct {
		available        int64
		threshold        *int64
		notified         bool
		wantFire, wantOn bool
	}{
		{99, &th, false, true, true},
		{50, &th, true, false, true},
		{100, &th, true, false, false},
		{500, &th, false, false, false},
		{0, nil, true, false, false},
	}
	for _, c := range cases {
		fire, on := lowState(c.available, c.threshold, c.notified)
		if fire != c.wantFire || on != c.wantOn {
			t.Errorf("%+v: fire %v on %v", c, fire, on)
		}
	}
}
