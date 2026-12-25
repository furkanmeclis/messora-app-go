package contacts

import (
	"context"
	"encoding/csv"
	"fmt"
	"io"
	"slices"
	"strconv"
	"strings"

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
	reasonLimit        = "the plan's contact limit is reached (%d of %d this period)"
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
		reasonLimit:        "planın kişi sınırına ulaşıldı (bu dönem %d / %d)",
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
		reasonLimit:        "das Kontaktlimit des Tarifs ist erreicht (%d von %d in diesem Zeitraum)",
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
		reasonLimit:        "la limite de contacts de l’offre est atteinte (%d sur %d pour cette période)",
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
		reasonLimit:        "raggiunto il limite di contatti del piano (%d di %d in questo periodo)",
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
		reasonLimit:        "se alcanzó el límite de contactos del plan (%d de %d en este período)",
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

// reportColumns head the two columns an error report adds to the file's
// own, by language. The panel leaves them out of the suggested mapping, so
// a corrected report can be imported again.
var reportColumns = map[string][2]string{
	"tr": {"Satır", "Hata"},
	"en": {"Line", "Error"},
	"de": {"Zeile", "Fehler"},
	"fr": {"Ligne", "Erreur"},
	"it": {"Riga", "Errore"},
	"es": {"Línea", "Motivo del error"},
}

// importReport collects the rows an import could not take.
type importReport struct {
	headers []string
	comma   rune
	lang    string
	rows    []rowError
}

// locale is the two-letter language of a member ("en" when unknown).
func (s *Service) locale(ctx context.Context, id *uuid.UUID) string {
	if id == nil {
		return "en"
	}
	rs, err := s.q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: []uuid.UUID{*id}})
	if err != nil || len(rs) == 0 || len(rs[0].Locale) < 2 {
		return "en"
	}
	if l := strings.ToLower(rs[0].Locale[:2]); reportColumns[l][0] != "" {
		return l
	}
	return "en"
}

// newImportReport reads the language and delimiter of the import's report.
// A workbook has no delimiter: the report gets the one Excel expects in
// the language.
func (s *Service) newImportReport(ctx context.Context, imp db.ContactImport, headers []string, comma rune) *importReport {
	r := &importReport{headers: headers, comma: comma, lang: s.locale(ctx, imp.CreatedBy)}
	if strings.HasSuffix(strings.ToLower(imp.Filename), ".xlsx") && r.lang != "en" {
		r.comma = ';'
	}
	return r
}

// isReport reports whether headers are those of an earlier error report.
func isReport(headers []string) bool {
	if len(headers) < 3 {
		return false
	}
	for _, c := range reportColumns {
		if headers[0] == c[0] && headers[len(headers)-1] == c[1] {
			return true
		}
	}
	return false
}

func (s *Service) writeErrors(ctx context.Context, key string, r *importReport) error {
	_, err := storage.PutFunc(ctx, s.imp.st, key, "text/csv; charset=utf-8", storage.PutOptions{}, func(out io.Writer) error {
		return r.write(out)
	})
	return err
}

// write writes the faulty rows as they were in the file, between the line
// and the reason. The columns of an earlier report are replaced.
func (r *importReport) write(out io.Writer) error {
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
	if err := row(label(0), slices.Clone(own), label(1)); err != nil {
		return err
	}
	for _, e := range r.rows {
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
