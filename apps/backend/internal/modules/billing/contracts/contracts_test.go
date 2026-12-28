package contracts

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const website = "../../../../../website/src/content/legal"

// The backend's copy is the published text, and no language is missing.
func TestTextsAreCurrent(t *testing.T) {
	dirs, err := os.ReadDir(website)
	if err != nil {
		t.Fatal(err)
	}
	if len(dirs) != len(langs) {
		t.Fatalf("the website has %d languages, the backend %d", len(dirs), len(langs))
	}
	for _, l := range langs {
		for _, name := range fileOf {
			want, err := os.ReadFile(filepath.Join(website, l, name+".md"))
			if err != nil {
				t.Fatal(err)
			}
			got, err := files.ReadFile("texts/" + l + "/" + name + ".md")
			if err != nil || !bytes.Equal(got, want) {
				t.Errorf("%s/%s.md is not the website's text: run make contract-texts (%v)", l, name, err)
			}
		}
	}
}

func seller() Seller {
	return Seller{Name: "Örnek Yazılım A.Ş.", Mersis: "0123456789", TradeRegistry: "İstanbul / 1", TaxOffice: "Beşiktaş", TaxNumber: "1234567890",
		Address: "Örnek Mah. | No: 1 *A*", City: "İstanbul", KEP: "ornek@hs01.kep.tr", Phone: "+90 212 000 00 00"}
}

func TestRender(t *testing.T) {
	for _, l := range langs {
		for key := range fileOf {
			d, err := Render(key, l, seller())
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(d.Body, "{{") || strings.Contains(d.Body, "](/") || !strings.Contains(d.Body, "Örnek Yazılım A.Ş.") {
				t.Errorf("%s/%s is not filled in", l, key)
			}
			if d.Version == "" || d.Title == "" || !strings.HasPrefix(d.URL, Site) {
				t.Errorf("%s/%s: %+v", l, key, d)
			}
			other := seller()
			other.Phone = "+90 212 000 00 01"
			o, _ := Render(key, l, other)
			if len(d.SHA256()) != 64 || o.SHA256() == d.SHA256() {
				t.Errorf("%s/%s: the fingerprint does not cover the seller", l, key)
			}
		}
	}
	d, _ := Render(DistanceSales, "tr", Seller{})
	if !strings.Contains(d.Body, `\[KEP adresi\]`) {
		t.Error("a detail that is not set has no placeholder")
	}
	if _, err := Render("terms", "tr", Seller{}); err == nil {
		t.Error("an unknown document rendered")
	}
}

func TestLanguage(t *testing.T) {
	for in, want := range map[string]string{"tr": "tr", "de-DE": "de", "": "en", "pt": "en", "IT": "it"} {
		if got := Language(in); got != want {
			t.Errorf("Language(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestSpans(t *testing.T) {
	got := spans(`a **b [c](https://x.example/y)** \*d\* | [e`)
	want := []span{{text: "a "}, {text: "b ", bold: true}, {text: "c", bold: true, link: "https://x.example/y"}, {text: " *d* | [e"}}
	if len(got) != len(want) {
		t.Fatalf("%+v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("%d: %+v, want %+v", i, got[i], want[i])
		}
	}
	if c := cells(`| a \| b | c |`); len(c) != 2 || plain(c[0]) != "a | b" {
		t.Errorf("cells: %q", c)
	}
}

func TestWritePDF(t *testing.T) {
	for _, l := range langs {
		for key := range fileOf {
			d, err := Render(key, l, seller())
			if err != nil {
				t.Fatal(err)
			}
			var b bytes.Buffer
			if err := WritePDF(&b, d, Annex{Title: "Sipariş", Facts: []Fact{{"Ürün", "Büyüme planı"}, {"Toplam", "1.200,00 TL"}}}); err != nil {
				t.Fatal(err)
			}
			if !bytes.HasPrefix(b.Bytes(), []byte("%PDF-")) || b.Len() < 10_000 {
				t.Errorf("%s/%s: %d bytes", l, key, b.Len())
			}
			if dir := os.Getenv("CONTRACT_PDF_OUT"); dir != "" {
				if err := os.WriteFile(filepath.Join(dir, l+"-"+key+".pdf"), b.Bytes(), 0o600); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
}
