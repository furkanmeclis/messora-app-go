package tcmb

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestParse2016(t *testing.T) {
	f, err := os.Open("testdata/today-2016-12-09.xml")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	b, err := Parse(f)
	if err != nil {
		t.Fatal(err)
	}
	if !b.Day.Equal(time.Date(2016, 12, 9, 0, 0, 0, 0, time.UTC)) || b.Number != "2016/234" {
		t.Fatalf("bulletin %v %s", b.Day, b.Number)
	}
	usd := b.Rates["USD"]
	if usd.ForexSelling != "3.4586" || usd.ForexBuying != "3.4524" || usd.BanknoteSelling != "3.4638" || usd.BanknoteBuying != "3.45" {
		t.Fatalf("USD %+v", usd)
	}
	if b.Rates["EUR"].ForexSelling != "3.6699" {
		t.Fatalf("EUR %+v", b.Rates["EUR"])
	}
}

func TestParse2026UnitsAndEmpty(t *testing.T) {
	f, err := os.Open("testdata/today-2026-11-27.xml")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	b, err := Parse(f)
	if err != nil {
		t.Fatal(err)
	}
	if !b.Day.Equal(time.Date(2026, 11, 27, 0, 0, 0, 0, time.UTC)) {
		t.Fatal(b.Day)
	}
	if b.Rates["USD"].ForexSelling != "42.3833" || b.Rates["EUR"].ForexSelling != "49.0985" {
		t.Fatalf("%+v", b.Rates)
	}
	// JPY is quoted per 100 yen: stored per one.
	if j := b.Rates["JPY"]; j.Unit != 100 || j.ForexSelling != "0.272975" {
		t.Fatalf("JPY %+v", j)
	}
	if x := b.Rates["XDR"]; x.ForexSelling != "" || x.ForexBuying != "57.6128" {
		t.Fatalf("XDR %+v", x)
	}
}

func TestParseRejects(t *testing.T) {
	for _, s := range []string{"", "<html>maintenance</html>", `<Tarih_Date Tarih="x"></Tarih_Date>`,
		`<Tarih_Date Tarih="01.12.2026"></Tarih_Date>`,
		`<Tarih_Date Tarih="01.12.2026"><Currency CurrencyCode="USD"><Unit>1</Unit><ForexSelling>-1</ForexSelling></Currency></Tarih_Date>`} {
		if _, err := Parse(strings.NewReader(s)); !errors.Is(err, ErrBulletin) {
			t.Errorf("%q: %v", s, err)
		}
	}
	// Date (MM/DD/YYYY) when Tarih is missing.
	b, err := Parse(strings.NewReader(`<Tarih_Date Date="12/01/2026"><Currency Kod="USD"><Unit>1</Unit><ForexSelling>42.5</ForexSelling></Currency></Tarih_Date>`))
	if err != nil || b.Day.Day() != 1 || b.Day.Month() != 12 || b.Rates["USD"].ForexSelling != "42.5" {
		t.Fatalf("%+v %v", b, err)
	}
}

func TestFetch(t *testing.T) {
	raw, _ := os.ReadFile("testdata/today-2026-11-27.xml")
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/down" {
			http.Error(w, "x", http.StatusServiceUnavailable)
			return
		}
		_, _ = w.Write(raw)
	}))
	defer srv.Close()
	b, err := Fetch(context.Background(), srv.Client(), srv.URL+"/today.xml")
	if err != nil || b.Rates["USD"].ForexSelling != "42.3833" {
		t.Fatal(b, err)
	}
	if _, err := Fetch(context.Background(), srv.Client(), srv.URL+"/down"); err == nil {
		t.Fatal("a failed download parsed")
	}
}
