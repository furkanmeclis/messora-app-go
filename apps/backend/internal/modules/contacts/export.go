package contacts

import (
	"context"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Export ──────────────────────────────────────────────────────────────────

// ExportColumns is the header of exported CSV files (re-importable).
var ExportColumns = []string{"phone", "name", "profile_name", "email", "var1", "var2", "var3", "var4", "var5", "tags", "opted_out", "created_at",
	"wa_user_id", "wa_username", "marketing_consent", "service_consent"}

// Positions in ExportColumns whose values an export for people words.
const (
	optedOutColumn  = 10
	createdColumn   = 11
	marketingColumn = 14
	serviceColumn   = 15
)

// ExportContacts implements api.ServerInterface. Rows are streamed.
func (h *Handler) ExportContacts(w http.ResponseWriter, r *http.Request, p api.ExportContactsParams) {
	f, err := h.filter(r, p.Q, p.TagId, p.GroupId, p.SegmentId, p.OptedOut, p.MarketingConsent, p.ServiceConsent, p.Reachability)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	f.AIProfile, f.ImportID = p.AiProfile, p.ImportId
	// Validate before the first byte so errors can still be JSON.
	if _, _, err := f.where(); err != nil {
		h.fail(w, r, err)
		return
	}
	headers := ExportColumns
	var people *peopleExport
	if p.Lang != nil {
		if people, err = h.svc.peopleExport(r.Context(), string(*p.Lang)); err != nil {
			h.fail(w, r, err)
			return
		}
		headers = people.headers
	}
	var out rowWriter
	var xw *xlsxWriter
	if p.Format != nil && *p.Format == api.ExportContactsParamsFormatXlsx {
		if xw, err = newXLSXWriter(h.svc.imp.tmpDir(), people); err != nil {
			h.fail(w, r, err)
			return
		}
		out = xw
		w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
		w.Header().Set("Content-Disposition", `attachment; filename="messora-contacts.xlsx"`)
	} else {
		cw := csv.NewWriter(w)
		out = csvRowWriter{cw, people}
		w.Header().Set("Content-Type", "text/csv; charset=utf-8")
		w.Header().Set("Content-Disposition", `attachment; filename="messora-contacts.csv"`)
		if p.Lang != nil { // a file for a person: Excel needs the mark
			_, _ = io.WriteString(w, utf8BOM)
			cw.Comma = excelComma(people.lang)
		}
	}
	_ = out.Write(texts(headers))
	var batch []db.Contact
	total := 0
	flush := func() error {
		total += len(batch)
		ids := make([]uuid.UUID, len(batch))
		for i, c := range batch {
			ids[i] = c.ID
		}
		tags, err := h.svc.TagsFor(r.Context(), ids)
		if err != nil {
			return err
		}
		wa, err := h.svc.WhatsAppIDs(r.Context(), ids)
		if err != nil {
			return err
		}
		groups := map[uuid.UUID][]string{}
		if people != nil {
			rows, err := h.svc.q.GroupNamesForContacts(r.Context(), ids)
			if err != nil {
				return err
			}
			for _, g := range rows {
				groups[g.ContactID] = append(groups[g.ContactID], g.Name)
			}
		}
		for _, c := range batch {
			names := make([]string, len(tags[c.ID]))
			for i, t := range tags[c.ID] {
				names[i] = t.Name
			}
			opted := "false"
			if c.OptedOutAt != nil {
				opted = "true"
			}
			st := consent.StateOf(c)
			row := safeCSV([]string{c.Phone(), c.Name, c.ProfileName, s(c.Email), s(c.Var1), s(c.Var2), s(c.Var3), s(c.Var4), s(c.Var5),
				strings.Join(names, ";"), opted, c.CreatedAt.UTC().Format("2006-01-02T15:04:05Z"), wa[c.ID].WaUserID, wa[c.ID].WaUsername,
				string(st.Marketing.Status), string(st.Service.Status)})
			cells := texts(row)
			if people != nil {
				cells = people.row(cells, c, groups[c.ID])
			}
			if err := out.Write(cells); err != nil {
				return err
			}
		}
		batch = batch[:0]
		return out.Flush()
	}
	err = h.svc.Each(r.Context(), f, func(c db.Contact) error {
		batch = append(batch, c)
		if len(batch) == 500 {
			return flush()
		}
		return nil
	})
	if err == nil {
		err = flush()
	}
	if err == nil && xw != nil {
		// A workbook is a zip: it is assembled on disk and sent at the end.
		err = xw.Finish(w)
	}
	if err != nil {
		// Headers are gone; the truncated file is the signal.
		h.log.ErrorContext(r.Context(), "contact export aborted", "error", err)
		return
	}
	_ = audit.Record(r.Context(), h.svc.q, audit.Entry{Action: "contact.export", EntityType: "contact",
		// How many people left, and whether a filter chose them (not the
		// filter itself: it may hold a name or a number).
		Changes: map[string]any{"contacts": total, "filtered": filtered(r.URL.Query())}})
}

// filtered reports whether an export was narrowed by anything but its
// format and language.
func filtered(q url.Values) bool {
	for k, v := range q {
		if k != "format" && k != "lang" && strings.Join(v, "") != "" {
			return true
		}
	}
	return false
}

// rowWriter writes rows of strings and, in an export for people, times.
type rowWriter interface {
	Write([]any) error
	Flush() error
}

type csvRowWriter struct {
	w      *csv.Writer
	people *peopleExport
}

func (c csvRowWriter) Write(row []any) error {
	out := make([]string, len(row))
	for i, v := range row {
		switch v := v.(type) {
		case string:
			out[i] = v
		case time.Time:
			out[i] = v.Format(c.people.words.date)
		}
	}
	return c.w.Write(out)
}
func (c csvRowWriter) Flush() error { c.w.Flush(); return c.w.Error() }

func texts(row []string) []any {
	out := make([]any, len(row))
	for i, v := range row {
		out[i] = v
	}
	return out
}

// safeCSV neutralises spreadsheet formulas (CSV injection); a phone number
// is none.
func safeCSV(row []string) []string {
	for i, v := range row {
		if v != "" && strings.ContainsRune("=+-@\t\r", rune(v[0])) && !phoneLike(v) {
			row[i] = "'" + v
		}
	}
	return row
}

// peopleExport is what an export in a language has instead of technical
// values, and beside the columns of ExportColumns.
type peopleExport struct {
	lang       string
	words      exportWords
	zone       *time.Location
	headers    []string
	attributes []string // keys of the custom field columns
}

func (s *Service) peopleExport(ctx context.Context, lang string) (*peopleExport, error) {
	var member *uuid.UUID
	if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser {
		member = &p.ID
	}
	x := &peopleExport{lang: lang, words: wordsOf[lang], headers: slices.Clone(exportHeaders[lang])}
	_, x.zone = s.member(ctx, member)
	keys, err := s.q.ListContactAttributeKeys(ctx)
	if err != nil {
		return nil, err
	}
	// Two columns must not have the same name when the file is imported.
	used := map[string]bool{}
	for _, h := range x.headers {
		used[fold.Text(h)] = true
	}
	for _, k := range keys {
		name := k
		for n := 2; used[fold.Text(name)]; n++ {
			name = fmt.Sprintf("%s (%d)", k, n)
		}
		used[fold.Text(name)] = true
		x.attributes = append(x.attributes, k)
		x.headers = append(x.headers, safeCSV([]string{name})[0])
	}
	return x, nil
}

// row translates the cells of ExportColumns and adds the further columns.
func (x *peopleExport) row(cells []any, c db.Contact, groups []string) []any {
	for _, i := range []int{optedOutColumn, marketingColumn, serviceColumn} {
		if v, ok := x.words.values[cells[i].(string)]; ok {
			cells[i] = v
		}
	}
	// The wall clock of the member: a cell has no time zone.
	t := c.CreatedAt.In(x.zone)
	cells[createdColumn] = time.Date(t.Year(), t.Month(), t.Day(), t.Hour(), t.Minute(), 0, 0, time.UTC)
	source := c.Source
	if v, ok := x.words.values[source]; ok {
		source = v
	}
	more := []string{source, strings.Join(groups, ";")}
	var attrs map[string]string
	_ = json.Unmarshal(c.Attributes, &attrs)
	for _, k := range x.attributes {
		more = append(more, attrs[k])
	}
	return append(cells, texts(safeCSV(more))...)
}
