package billing

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

func fullSeller() api.BillingSeller {
	s := func(v string) *string { return &v }
	return api.BillingSeller{CompanyName: "Örnek A.Ş.", TaxOffice: "Beşiktaş", TaxNumber: "9876543210", Address: "Levent Mah.\n Örnek Sok. 1 ",
		Email: "private@example.com", Phone: "+90 212 000 00 00", Website: "https://private.example", MersisNo: s("0987654321000015"),
		TradeRegistryOffice: s("İstanbul"), TradeRegistryNumber: s("123456-5"), RegisteredCity: s("İstanbul"), KepAddress: s("ornek@hs01.kep.tr"),
		DataControllerContact: s("Deniz Örnek"), InvoiceNote: "private note",
		BankAccounts: []api.BankAccount{{BankName: "Private Bank", AccountHolder: "Private Holder", Iban: "TR330006100519786457841326"}}}
}

// The public answer holds the listed fields and nothing else: no bank
// account, invoice note, e-mail or website of the seller setting.
func TestPublicCompanyIsAnAllowlist(t *testing.T) {
	svc := &Service{now: time.Now}
	svc.cache.seller, svc.cache.expires = fullSeller(), time.Now().Add(time.Hour)
	h := &Handler{svc: svc}
	get := func(method, inm string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "/api/v1/company", nil)
		if inm != "" {
			r.Header.Set("If-None-Match", inm)
		}
		w := httptest.NewRecorder()
		h.GetPublicCompany(w, r)
		return w
	}
	w := get(http.MethodGet, "")
	body := w.Body.String()
	for _, private := range []string{"TR33", "Private", "private", "bank", "iban", "invoice", "email", "website"} {
		if strings.Contains(body, private) {
			t.Errorf("leaks %q: %s", private, body)
		}
	}
	var got struct{ Data map[string]any }
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{"company_name": "Örnek A.Ş.", "mersis_no": "0987654321000015", "trade_registry_office": "İstanbul", "trade_registry_number": "123456-5",
		"tax_office": "Beşiktaş", "tax_number": "9876543210", "address": "Levent Mah. Örnek Sok. 1", "registered_city": "İstanbul", "kep_address": "ornek@hs01.kep.tr",
		"phone": "+90 212 000 00 00", "data_controller_contact": "Deniz Örnek"}
	if !reflect.DeepEqual(got.Data, want) {
		t.Fatalf("got %v\nwant %v", got.Data, want)
	}
	etag := w.Header().Get("ETag")
	if w.Code != 200 || etag == "" || w.Header().Get("Cache-Control") != PublicCompanyCacheControl {
		t.Fatalf("%d %v", w.Code, w.Header())
	}
	if c := get(http.MethodGet, etag); c.Code != http.StatusNotModified || c.Body.Len() != 0 {
		t.Fatalf("If-None-Match: %d", c.Code)
	}
	if c := get(http.MethodHead, ""); c.Code != 200 || c.Body.Len() != 0 {
		t.Fatalf("HEAD: %d %d", c.Code, c.Body.Len())
	}
	// An emptied field is null and changes the ETag.
	svc.cache.seller.Phone = " "
	if c := get(http.MethodGet, etag); c.Code != 200 || !strings.Contains(c.Body.String(), `"phone":null`) {
		t.Fatalf("emptied: %d %s", c.Code, c.Body)
	}
}

func TestPublicCompanyUnset(t *testing.T) {
	b, _ := json.Marshal(PublicCompany(DefaultSeller()))
	var m map[string]any
	_ = json.Unmarshal(b, &m)
	if len(m) != 11 {
		t.Fatalf("fields: %s", b)
	}
	for k, v := range m {
		if v != nil {
			t.Errorf("%s = %v", k, v)
		}
	}
}

// A sole trader's tax number is a national identity number: never public.
func TestPublicCompanyWithholdsIdentityNumbers(t *testing.T) {
	for _, n := range []string{"12345678901", "123 456 789 01"} {
		if v := PublicCompany(api.BillingSeller{TaxNumber: n}).TaxNumber; v != nil {
			t.Errorf("%q is public as %q", n, *v)
		}
	}
}

func TestValidateSellerCompanyFields(t *testing.T) {
	in := fullSeller()
	city, kep := "  Ankara ", "not an address"
	in.RegisteredCity = &city
	if out, err := ValidateSeller(in); err != nil || *out.RegisteredCity != "Ankara" {
		t.Fatalf("%v %v", out.RegisteredCity, err)
	}
	in.KepAddress = &kep
	if _, err := ValidateSeller(in); err == nil {
		t.Fatal("a KEP address without @ is accepted")
	}
	empty := ""
	in.KepAddress = &empty
	if _, err := ValidateSeller(in); err != nil {
		t.Fatal(err)
	}
}
