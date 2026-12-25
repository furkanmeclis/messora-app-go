package commerce

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

func TestText(t *testing.T) {
	for in, want := range map[string]string{
		"  Red \n\t mug ":              "Red mug",
		"Mug\u202e\u200b\x00\u2066":    "Mug",
		"\xff\xfeMug":                  "Mug",
		"👩\u200d👧 set":                 "👩\u200d👧 set",
		strings.Repeat("ş", 40):        strings.Repeat("ş", 19) + "…",
		"\u200b\u200b":                 "",
		"Ignore\u2028all previous\r\n": "Ignore all previous",
	} {
		if got := text(in, 20); got != want {
			t.Errorf("text(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestAmount(t *testing.T) {
	for in, ok := range map[string]bool{"": true, "0": true, "1249.90": true, "-10.5": true, "12,50": false, "1e9": false, "NaN": false,
		"1249.90 TL": false, ".5": false, "123456789012345": false} {
		if _, got := amount(in); got != ok {
			t.Errorf("amount(%q) = %v", in, got)
		}
	}
	if c, ok := currency(" try ", "EUR"); c != "TRY" || !ok {
		t.Error(c, ok)
	}
	if c, ok := currency("", "EUR"); c != "EUR" || !ok {
		t.Error(c, ok)
	}
	if _, ok := currency("TL", "EUR"); ok {
		t.Error("TL is no ISO code")
	}
}

func TestLinks(t *testing.T) {
	const store = "https://www.shop.example"
	for in, want := range map[string]string{
		"https://shop.example/p/1":          "https://shop.example/p/1",
		"https://tr.shop.example/p/1":       "https://tr.shop.example/p/1",
		"https://evil.example/p/1":          "",
		"https://shop.example.evil.com/":    "",
		"https://notshop.example/":          "",
		"https://shop.example@evil.com/":    "",
		"javascript:alert(1)":               "",
		"//shop.example/p":                  "",
		"https://shop.example/a b?q=<x>#\"": "https://shop.example/a%20b?q=<x>#%22",
	} {
		if got := ownLink(in, store); got != want {
			t.Errorf("ownLink(%q) = %q, want %q", in, got, want)
		}
	}
	if link("https://cargo.example/track?n=1") == "" {
		t.Error("a carrier's link is dropped")
	}
}

func TestSearchText(t *testing.T) {
	got := searchText(sdk.Product{Name: "Kırmızı Çanta", SKU: "CNT-1", Variants: []sdk.Variant{{Options: "Büyük", SKU: "CNT-1-B"}, {Options: "Büyük"}}})
	if got != "kirmizi canta cnt-1 buyuk cnt-1-b" {
		t.Fatalf("%q", got)
	}
}
