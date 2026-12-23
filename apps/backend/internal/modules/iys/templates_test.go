package iys

import (
	"slices"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func tmpl(components string) db.MessageTemplate {
	return db.MessageTemplate{Name: "spring", Language: "tr", Category: "MARKETING", Status: "APPROVED", Components: []byte(components)}
}

func TestCheckTemplateFindings(t *testing.T) {
	company := db.IysSetting{SenderKind: "company", TradeName: ptr("Acme Ticaret A.Ş."), Mersis: ptr("0123456789012345")}
	stop := []string{"DUR"}
	good := tmpl(`[{"type":"BODY","text":"Bahar indirimi! Acme Ticaret A.Ş. MERSİS: 0123 4567 8901 2345"},
		{"type":"FOOTER","text":"İptal için RET yazın"},
		{"type":"BUTTONS","buttons":[{"type":"URL","text":"Mağaza","url":"https://acme.example"}]}]`)
	if f := CheckTemplate(good, company, stop); len(f) != 0 {
		t.Fatalf("good: %v", f)
	}
	noFooter := tmpl(`[{"type":"BODY","text":"Bahar indirimi! Acme Ticaret A.Ş. 0123456789012345 www.acme.example"}]`)
	if f := CheckTemplate(noFooter, company, stop); !slices.Equal(f, []string{"missing_opt_out"}) {
		t.Fatalf("no footer: %v", f)
	}
	bare := tmpl(`[{"type":"BODY","text":"Bahar indirimi!"}]`)
	if f := CheckTemplate(bare, company, stop); !slices.Equal(f, []string{"missing_trade_name", "missing_mersis", "missing_opt_out", "missing_contact"}) {
		t.Fatalf("bare: %v", f)
	}
	sole := db.IysSetting{SenderKind: "sole_trader", SoleTraderName: ptr("Ali Veli")}
	soleT := tmpl(`[{"type":"BODY","text":"ALİ VELİ'den indirim. Durdurmak için DUR yazın."},
		{"type":"BUTTONS","buttons":[{"type":"PHONE_NUMBER","text":"Ara","phone_number":"+905320000000"}]}]`)
	if f := CheckTemplate(soleT, sole, stop); len(f) != 0 {
		t.Fatalf("sole trader: %v", f)
	}
	// A quick reply that stops counts as the opt-out.
	qr := tmpl(`[{"type":"BODY","text":"Acme Ticaret A.Ş. 0123456789012345 +90 212 000 00 00"},
		{"type":"BUTTONS","buttons":[{"type":"QUICK_REPLY","text":"Durdur"},{"type":"QUICK_REPLY","text":"DUR"}]}]`)
	if f := CheckTemplate(qr, company, stop); len(f) != 0 {
		t.Fatalf("quick reply: %v", f)
	}
	// Not marketing: nothing.
	util := good
	util.Category, util.Components = "UTILITY", []byte(`[{"type":"BODY","text":"Siparişiniz yolda"}]`)
	if f := CheckTemplate(util, company, stop); len(f) != 0 {
		t.Fatalf("utility: %v", f)
	}
}

func TestEvidenceRange(t *testing.T) {
	if _, _, err := evidenceRange("2026-01-01", "2027-02-05"); err == nil {
		t.Fatal("a 400-day range was accepted")
	}
	if _, _, err := evidenceRange("2026-03-01", "2026-02-01"); err == nil {
		t.Fatal("an inverted range was accepted")
	}
	from, to, err := evidenceRange("2026-01-01", "2026-12-31")
	if err != nil || to.Sub(from).Hours() != 365*24 {
		t.Fatalf("%s %s %v", from, to, err)
	}
}

func TestEvidenceCSV(t *testing.T) {
	if len(EvidenceColumns) != 13 || EvidenceColumns[0] != "phone" || EvidenceColumns[6] != "channel" {
		t.Fatalf("columns %v", EvidenceColumns)
	}
	row := evidenceRecord(db.ListIysEvidenceRow{PhoneE164: ptr("+905320000001"), Name: "Ayşe", MarketingConsent: "opted_in",
		MarketingConsentSource: ptr("manual"), MarketingConsentReason: ptr("signed the form"), IysStatus: ptr("ONAY")})
	if len(row) != len(EvidenceColumns) || row[0] != "+905320000001" || row[6] != "whatsapp" || row[7] != "ONAY" || row[5] != "signed the form" {
		t.Fatalf("row %v", row)
	}
}
