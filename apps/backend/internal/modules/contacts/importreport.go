package contacts

import (
	"context"
	"encoding/csv"
	"fmt"
	"io"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// utf8BOM makes spreadsheet programs read a CSV file as UTF-8.
const utf8BOM = "\uFEFF"

// rowReason is why a row was not imported: one of the texts of rowReasons
// and what fills it.
type rowReason struct {
	key  string
	args []any
}

const (
	reasonPhoneMissing = "phone number is missing"
	reasonPhone        = "phone number is not valid"
	reasonCell         = "a cell is longer than 2000 characters"
	reasonUTF8         = "the row is not valid UTF-8"
	reasonName         = "name is longer than 200 characters"
	reasonEmail        = "e-mail address is not valid"
	reasonVar          = "variable %d is longer than 500 characters"
	reasonTag          = "a tag is longer than 60 characters"
	reasonConsent      = "marketing consent is neither yes nor no"
	reasonLimit        = "the plan's contact limit is reached (%d of %d this period)"
	// Why a row was skipped, which is no fault.
	reasonStored       = "already stored as \u201c%s\u201d"
	reasonStoredNoName = "already stored, without a name"
	reasonRepeated     = "this number is already in the file (line %d)"
)

// rowReasons are the reasons in the panel's languages (English is the key).
var rowReasons = map[string]map[string]string{
	"tr": {
		reasonPhoneMissing: "telefon numarası yok",
		reasonPhone:        "telefon numarası geçerli değil",
		reasonCell:         "bir hücre 2000 karakterden uzun",
		reasonUTF8:         "satır UTF-8 olarak okunamıyor",
		reasonName:         "ad 200 karakterden uzun",
		reasonEmail:        "e-posta adresi geçerli değil",
		reasonVar:          "Değişken %d 500 karakterden uzun",
		reasonTag:          "bir etiket 60 karakterden uzun",
		reasonConsent:      "pazarlama izni evet ya da hayır değil",
		reasonLimit:        "planın kişi sınırına ulaşıldı (bu dönem %d / %d)",
		reasonStored:       "“%s” adıyla zaten kayıtlı",
		reasonStoredNoName: "zaten kayıtlı, adı yok",
		reasonRepeated:     "bu numara dosyada daha önce de var (%d. satır)",
	},
	"de": {
		reasonPhoneMissing: "Telefonnummer fehlt",
		reasonPhone:        "Telefonnummer ist ungültig",
		reasonCell:         "eine Zelle ist länger als 2000 Zeichen",
		reasonUTF8:         "die Zeile ist kein gültiges UTF-8",
		reasonName:         "der Name ist länger als 200 Zeichen",
		reasonEmail:        "E-Mail-Adresse ist ungültig",
		reasonVar:          "Variable %d ist länger als 500 Zeichen",
		reasonTag:          "ein Tag ist länger als 60 Zeichen",
		reasonConsent:      "Marketing-Einwilligung ist weder Ja noch Nein",
		reasonLimit:        "das Kontaktlimit des Tarifs ist erreicht (%d von %d in diesem Zeitraum)",
		reasonStored:       "bereits gespeichert als „%s“",
		reasonStoredNoName: "bereits gespeichert, ohne Namen",
		reasonRepeated:     "diese Nummer steht schon weiter oben in der Datei (Zeile %d)",
	},
	"fr": {
		reasonPhoneMissing: "numéro de téléphone manquant",
		reasonPhone:        "numéro de téléphone non valide",
		reasonCell:         "une cellule dépasse 2000 caractères",
		reasonUTF8:         "la ligne n’est pas en UTF-8 valide",
		reasonName:         "le nom dépasse 200 caractères",
		reasonEmail:        "adresse e-mail non valide",
		reasonVar:          "la variable %d dépasse 500 caractères",
		reasonTag:          "un tag dépasse 60 caractères",
		reasonConsent:      "le consentement marketing n’est ni oui ni non",
		reasonLimit:        "la limite de contacts de l’offre est atteinte (%d sur %d pour cette période)",
		reasonStored:       "déjà enregistré sous « %s »",
		reasonStoredNoName: "déjà enregistré, sans nom",
		reasonRepeated:     "ce numéro figure déjà plus haut dans le fichier (ligne %d)",
	},
	"it": {
		reasonPhoneMissing: "numero di telefono mancante",
		reasonPhone:        "numero di telefono non valido",
		reasonCell:         "una cella supera i 2000 caratteri",
		reasonUTF8:         "la riga non è in UTF-8 valido",
		reasonName:         "il nome supera i 200 caratteri",
		reasonEmail:        "indirizzo e-mail non valido",
		reasonVar:          "la variabile %d supera i 500 caratteri",
		reasonTag:          "un tag supera i 60 caratteri",
		reasonConsent:      "il consenso marketing non è né sì né no",
		reasonLimit:        "raggiunto il limite di contatti del piano (%d di %d in questo periodo)",
		reasonStored:       "già salvato come “%s”",
		reasonStoredNoName: "già salvato, senza nome",
		reasonRepeated:     "questo numero compare già prima nel file (riga %d)",
	},
	"es": {
		reasonPhoneMissing: "falta el número de teléfono",
		reasonPhone:        "número de teléfono no válido",
		reasonCell:         "una celda supera los 2000 caracteres",
		reasonUTF8:         "la fila no es UTF-8 válido",
		reasonName:         "el nombre supera los 200 caracteres",
		reasonEmail:        "dirección de correo electrónico no válida",
		reasonVar:          "la variable %d supera los 500 caracteres",
		reasonTag:          "una etiqueta supera los 60 caracteres",
		reasonConsent:      "el consentimiento de marketing no es ni sí ni no",
		reasonLimit:        "se alcanzó el límite de contactos del plan (%d de %d en este período)", //nolint:misspell // Spanish
		reasonStored:       "ya guardado como «%s»",
		reasonStoredNoName: "ya guardado, sin nombre",
		reasonRepeated:     "este número ya aparece antes en el archivo (línea %d)",
	},
}

func (r rowReason) text(lang string) string {
	format := r.key
	if t, ok := rowReasons[lang][r.key]; ok {
		format = t
	}
	if len(r.args) == 0 {
		return format
	}
	return fmt.Sprintf(format, r.args...)
}

// reportColumns head the two columns a report adds to the file's own, by
// language: the line and the fault, or the reason of a skipped row. The
// panel leaves them out of the suggested mapping, so a corrected report can
// be imported again.
var reportColumns = map[string][3]string{
	"tr": {"Satır", "Hata", "Neden"},
	"en": {"Line", "Error", "Reason"},
	"de": {"Zeile", "Fehler", "Grund"},
	"fr": {"Ligne", "Erreur", "Motif"},
	"it": {"Riga", "Errore", "Motivo"},
	"es": {"Línea", "Motivo del error", "Motivo"},
}

// importReport collects the rows an import could not take, and those it
// skipped.
type importReport struct {
	headers       []string
	comma         rune
	lang          string
	rows, skipped []rowError
}

// maxReportRows bounds each list of a report.
const maxReportRows = 100_000

func (r *importReport) skip(row importRow, why rowReason) {
	if len(r.skipped) < maxReportRows {
		r.skipped = append(r.skipped, rowError{line: row.line, reason: why, rec: row.rec})
	}
}

// member is the two-letter language and the time zone of a member ("en"
// and UTC when unknown).
func (s *Service) member(ctx context.Context, id *uuid.UUID) (lang string, zone *time.Location) {
	lang, zone = "en", time.UTC
	if id == nil {
		return lang, zone
	}
	rs, err := s.q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: []uuid.UUID{*id}})
	if err != nil || len(rs) == 0 {
		return lang, zone
	}
	if loc, err := time.LoadLocation(rs[0].Timezone); err == nil {
		zone = loc
	}
	if l := strings.ToLower(rs[0].Locale); len(l) >= 2 && reportColumns[l[:2]][0] != "" {
		lang = l[:2]
	}
	return lang, zone
}

// newImportReport reads the language and delimiter of the import's report.
// A workbook has no delimiter: the report gets the one Excel expects in
// the language.
func (s *Service) newImportReport(ctx context.Context, imp db.ContactImport, headers []string, comma rune) *importReport {
	lang, _ := s.member(ctx, imp.CreatedBy)
	r := &importReport{headers: headers, comma: comma, lang: lang}
	if strings.HasSuffix(strings.ToLower(imp.Filename), ".xlsx") {
		r.comma = excelComma(lang)
	}
	return r
}

// excelComma separates the cells of a CSV file as Excel expects it in a
// language: a semicolon where the comma is the decimal sign.
func excelComma(lang string) rune {
	if lang == "en" {
		return ','
	}
	return ';'
}

// isReport reports whether headers are those of an earlier report.
func isReport(headers []string) bool {
	if len(headers) < 3 {
		return false
	}
	for _, c := range reportColumns {
		if last := headers[len(headers)-1]; headers[0] == c[0] && (last == c[1] || last == c[2]) {
			return true
		}
	}
	return false
}

// writeReport stores rows as a file and returns its key (nil without rows).
// reason is the reportColumns index of the last column.
func (s *Service) writeReport(ctx context.Context, r *importReport, rows []rowError, reason int) (*string, error) {
	if len(rows) == 0 {
		return nil, nil
	}
	key, err := newKey(ctx, "import-errors")
	if err != nil {
		return nil, err
	}
	_, err = storage.PutFunc(context.WithoutCancel(ctx), s.imp.st, key, "text/csv; charset=utf-8", storage.PutOptions{}, func(out io.Writer) error {
		return r.write(out, rows, reason)
	})
	return &key, err
}

// write writes rows as they were in the file, between the line and the
// reason. The columns of an earlier report are replaced.
func (r *importReport) write(out io.Writer, rows []rowError, reason int) error {
	if _, err := io.WriteString(out, utf8BOM); err != nil {
		return err
	}
	w := csv.NewWriter(out)
	w.Comma = r.comma
	from, to := 0, len(r.headers)
	if isReport(r.headers) {
		from, to = 1, to-1
	}
	own := r.headers[from:to]
	label := func(i int) string {
		l := reportColumns[r.lang][i]
		if slices.ContainsFunc(own, func(h string) bool { return strings.EqualFold(h, l) }) {
			l += " (2)" // headers are unique
		}
		return l
	}
	row := func(first string, cells []string, last string) error {
		return w.Write(append(append([]string{first}, safeCSV(cells)...), last))
	}
	if err := row(label(0), slices.Clone(own), label(reason)); err != nil {
		return err
	}
	for _, e := range rows {
		cells := make([]string, len(own)) // rows may be shorter or longer than the header
		if from < len(e.rec) {
			copy(cells, e.rec[from:])
		}
		if err := row(strconv.FormatInt(e.line, 10), cells, e.reason.text(r.lang)); err != nil {
			return err
		}
	}
	w.Flush()
	return w.Error()
}
