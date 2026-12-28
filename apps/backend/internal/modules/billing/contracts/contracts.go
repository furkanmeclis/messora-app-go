// Package contracts holds the texts a buyer accepts with an order: the
// distance sales agreement and the pre-information form in the panel's six
// languages. The Markdown files are copies of the website's
// (apps/website/src/content/legal; `make contract-texts`), so the panel
// shows, records and e-mails the published text. The seller's details are
// filled in from the platform's billing settings, as on the website.
package contracts

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
	"time"
)

//go:embed texts
var files embed.FS

// Keys of the documents.
const (
	DistanceSales  = "distance_sales"
	PreInformation = "pre_information"
)

// Site is where the texts are published; their relative links lead there.
const Site = "https://messora.tech"

var (
	fileOf = map[string]string{DistanceSales: "distance-sales", PreInformation: "pre-information"}
	pathOf = map[string]string{DistanceSales: "/legal/distance-sales-agreement", PreInformation: "/legal/pre-information-form"}
	langs  = []string{"tr", "en", "de", "fr", "it", "es"}
)

// Languages are the languages of the texts, Turkish (the original) first.
func Languages() []string { return slices.Clone(langs) }

// Language is the texts' language for a panel language: itself when there
// is a text in it, else English.
func Language(locale string) string {
	l, _, _ := strings.Cut(strings.ToLower(strings.TrimSpace(locale)), "-")
	if slices.Contains(langs, l) {
		return l
	}
	return "en"
}

// Seller are the seller's details the texts name. An empty one shows a
// visible placeholder, as on the website.
type Seller struct {
	Name, Mersis, TradeRegistry, TaxOffice, TaxNumber, Address, City, KEP, Phone string
}

// Document is a text as a buyer reads it: the seller's details are filled
// in and every link is absolute.
type Document struct {
	Key      string
	Language string
	// Version and Updated are the text's own (its front matter).
	Version string
	Updated time.Time
	Title   string
	// Body is Markdown.
	Body string
	// URL is the published text.
	URL string
}

// SHA256 identifies the document's content: its version, language, title
// and every character of the text with the seller's details.
func (d Document) SHA256() string {
	sum := sha256.Sum256([]byte(strings.Join([]string{d.Key, d.Language, d.Version, d.Updated.Format(time.DateOnly), d.Title, d.Body}, "\x00")))
	return hex.EncodeToString(sum[:])
}

func siteURL(lang, path string) string {
	if lang == "tr" {
		return Site + path
	}
	return Site + "/" + lang + path
}

var (
	tokenRE = regexp.MustCompile(`\{\{([a-zA-Z]+)\}\}`)
	linkRE  = regexp.MustCompile(`\]\((/[^)\s]*)\)`)
)

// Render is the document key in lang with the seller's details.
func Render(key, lang string, s Seller) (Document, error) {
	name, ok := fileOf[key]
	if !ok || !slices.Contains(langs, lang) {
		return Document{}, fmt.Errorf("contracts: no text %q in %q", key, lang)
	}
	raw, err := fs.ReadFile(files, "texts/"+lang+"/"+name+".md")
	if err != nil {
		return Document{}, fmt.Errorf("contracts: %w", err)
	}
	head, body, ok := strings.Cut(strings.TrimPrefix(string(raw), "---\n"), "\n---\n")
	if !ok {
		return Document{}, fmt.Errorf("contracts: %s/%s has no front matter", lang, name)
	}
	d := Document{Key: key, Language: lang, URL: siteURL(lang, pathOf[key])}
	for l := range strings.Lines(head) {
		k, v, _ := strings.Cut(strings.TrimSpace(l), ":")
		v = strings.Trim(strings.TrimSpace(v), `"`)
		switch k {
		case "title":
			d.Title = v
		case "version":
			d.Version = v
		case "updated":
			if d.Updated, err = time.Parse(time.DateOnly, v); err != nil {
				return Document{}, fmt.Errorf("contracts: %s/%s: %w", lang, name, err)
			}
		}
	}
	if d.Title == "" || d.Version == "" || d.Updated.IsZero() {
		return Document{}, fmt.Errorf("contracts: %s/%s needs a title, a version and a date", lang, name)
	}
	values := s.tokens(lang)
	var unknown string
	body = tokenRE.ReplaceAllStringFunc(body, func(m string) string {
		v, ok := values[m[2:len(m)-2]]
		if !ok {
			unknown = m
		}
		return v
	})
	if unknown != "" {
		return Document{}, fmt.Errorf("contracts: %s/%s: unknown token %s", lang, name, unknown)
	}
	d.Body = strings.TrimSpace(linkRE.ReplaceAllString(body, "]("+Site+"$1)")) + "\n"
	return d, nil
}

// tokens are the values of the texts' {{tokens}} (the website's
// src/config/company.ts and server/company-core.mjs).
func (s Seller) tokens(lang string) map[string]string {
	field := func(key, v string) string {
		if v = strings.Join(strings.Fields(v), " "); v == "" {
			return `\[` + unset[lang][key] + `\]`
		}
		return Escape(v)
	}
	link := func(path string) string {
		return "[messora.tech" + strings.TrimPrefix(siteURL(lang, path), Site) + "](" + siteURL(lang, path) + ")"
	}
	return map[string]string{
		"marka": "Messora", "web": link(""),
		// No public e-mail address: people write through the contact form.
		"eposta": link("/contact"),
		"unvan":  field("unvan", s.Name), "mersis": field("mersis", s.Mersis), "ticaretSicil": field("ticaretSicil", s.TradeRegistry),
		"vergiDairesi": field("vergiDairesi", s.TaxOffice), "vergiNo": field("vergiNo", s.TaxNumber), "adres": field("adres", s.Address), //nolint:misspell // a placeholder of the Turkish texts
		"sehir": field("sehir", s.City), "kep": field("kep", s.KEP), "telefon": field("telefon", s.Phone),
	}
}

// Escape makes v plain text inside Markdown.
func Escape(v string) string {
	var b strings.Builder
	for _, r := range v {
		if strings.ContainsRune("\\`*_[]<>|#~", r) {
			b.WriteByte('\\')
		}
		b.WriteRune(r)
	}
	return b.String()
}

// unset names a detail the platform has not entered yet (the website's
// words).
var unset = map[string]map[string]string{
	"tr": {"unvan": "Şirket unvanı", "mersis": "MERSİS numarası", "ticaretSicil": "Ticaret sicil müdürlüğü ve sicil numarası",
		"vergiDairesi": "Vergi dairesi", "vergiNo": "Vergi numarası", "adres": "Merkez adresi", "sehir": "Merkezin bulunduğu il", //nolint:misspell // a placeholder of the Turkish texts
		"kep": "KEP adresi", "telefon": "Telefon"},
	"en": {"unvan": "Company legal name", "mersis": "MERSIS number", "ticaretSicil": "Trade registry office and number",
		"vergiDairesi": "Tax office", "vergiNo": "Tax number", "adres": "Registered address", "sehir": "City of the registered seat", //nolint:misspell // a placeholder of the Turkish texts
		"kep": "Registered e-mail (KEP) address", "telefon": "Phone"},
	"de": {"unvan": "Firmenname", "mersis": "MERSIS-Nummer", "ticaretSicil": "Handelsregisteramt und -nummer",
		"vergiDairesi": "Finanzamt", "vergiNo": "Steuernummer", "adres": "Eingetragene Anschrift", "sehir": "Stadt des Unternehmenssitzes", //nolint:misspell // a placeholder of the Turkish texts
		"kep": "KEP-Adresse (türkische registrierte E-Mail)", "telefon": "Telefon"},
	"fr": {"unvan": "Raison sociale", "mersis": "Numéro MERSIS", "ticaretSicil": "Greffe et numéro au registre du commerce",
		"vergiDairesi": "Centre des impôts", "vergiNo": "Numéro fiscal", "adres": "Adresse du siège", "sehir": "Ville du siège social", //nolint:misspell // a placeholder of the Turkish texts
		"kep": "Adresse e-mail recommandée (KEP)", "telefon": "Téléphone"},
	"it": {"unvan": "Ragione sociale", "mersis": "Numero MERSIS", "ticaretSicil": "Ufficio e numero del registro delle imprese",
		"vergiDairesi": "Ufficio delle imposte", "vergiNo": "Codice fiscale", "adres": "Sede legale", "sehir": "Città della sede legale", //nolint:misspell // a placeholder of the Turkish texts
		"kep": "Indirizzo di posta elettronica certificata (KEP)", "telefon": "Telefono"},
	"es": {"unvan": "Razón social", "mersis": "Número MERSIS", "ticaretSicil": "Registro mercantil y número de inscripción",
		"vergiDairesi": "Oficina tributaria", "vergiNo": "Número de identificación fiscal", "adres": "Domicilio social", "sehir": "Ciudad del domicilio social", //nolint:misspell // a placeholder of the Turkish texts
		"kep": "Dirección de correo electrónico certificado (KEP)", "telefon": "Teléfono"},
}
