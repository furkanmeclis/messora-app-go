package assistant

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/platform/paper"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

// Preparing Excel and PDF files (docs/ASSISTANT.md "Excel and PDF"). The
// model names a reading tool with its arguments (the filter), the columns
// and the formulas; the server reads every page of that tool as the member
// and fills the rows in, so no figure of the model reaches a file.

const (
	formatXLSX = "xlsx"
	formatPDF  = "pdf"

	maxExportColumns = 20
	maxExportRows    = 20_000
	maxPDFRows       = 2_000
	// exportWait is how long the chat waits for a file; one that takes
	// longer is finished in the background.
	exportWait = 8 * time.Second
	exportTime = 10 * time.Minute
	// maxPreparing is how many files a member may have in work.
	maxPreparing = 3
	// maxText is the longest text of a cell.
	maxText = 5000
	// pagePause keeps a long read from using up the member's request
	// budget (600 a minute).
	pagePause = 150 * time.Millisecond
	// quickPages are read without a pause.
	quickPages = 20
)

// exportSlots bounds the files one process prepares at the same time.
var exportSlots = make(chan struct{}, 2)

type exportColumn struct {
	columnArg
	Total   string `json:"total"`
	Formula *struct {
		Op string `json:"op"`
		Of []int  `json:"of"`
	} `json:"formula"`
	Names []struct {
		Value string `json:"value"`
		Label string `json:"label"`
	} `json:"names"`
}

type exportArgs struct {
	Format      string         `json:"format"`
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Tool        string         `json:"tool"`
	Arguments   map[string]any `json:"arguments"`
	Path        string         `json:"path"`
	Columns     []exportColumn `json:"columns"`
	SortColumn  int            `json:"sort_column"`
	Sort        string         `json:"sort"`
	Limit       int            `json:"limit"`
}

func prepareFileTool() ai.Tool {
	units := []string{"number", "ratio", "percent", "basis_points", "money", "money_micros"}
	return ai.Tool{Name: toolPrepareFile,
		Description: "Prepare an Excel (xlsx) or PDF file with the workspace's letterhead for the member to download. You name a tool that lists records, its arguments as the filter, and the columns; the server reads every page of that list and fills in the rows, so never write figures in the title or labels. Works out sums, averages, counts, differences and shares. Try the tool once first to see its fields. Needs the member's permission to export.",
		Parameters: obj([]string{"format", "title", "tool", "columns"}, map[string]any{
			"format": enum("xlsx to work with the data (up to 20,000 rows), pdf to read or print (up to 2,000 rows).", formatXLSX, formatPDF),
			"title":  str("Title and file name, in the member's language."), "description": str("One line under the title, e.g. which filter was used."),
			"tool":      str("The reading tool whose list fills the rows, e.g. search_contacts."),
			"arguments": map[string]any{"type": "object", "description": "Its arguments: the filter. Leave out cursor and limit."},
			"path":      str("Path of the list in its answer. Default: data."),
			"columns": list(maxExportColumns, "The columns, in order.", obj([]string{"label", "kind"}, map[string]any{
				"label": str("Heading, in the member's language."), "field": str(fieldHelp + " Not for a column with a formula."),
				"kind":      enum("What the field holds: ratio is 0–1, percent 0–100, basis_points 0–10000, money_micros millionths of the currency; status is a state such as APPROVED.", append(slices.Clone(textKinds), units...)...),
				"divide_by": str("Field to divide by, for a share."), "currency_field": str("For money: the field with the currency."),
				"formula": obj([]string{"op", "of"}, map[string]any{"op": enum("sum of columns, difference of two, ratio of two (a share).", paper.OpSum, paper.OpDifference, paper.OpRatio),
					"of": map[string]any{"type": "array", "minItems": 2, "maxItems": 10, "items": map[string]any{"type": "integer", "minimum": 0}, "description": "Positions of columns with figures, from 0."}}),
				"total": enum("What stands under the column.", paper.Sum, paper.Average, paper.Count),
				"names": map[string]any{"type": "array", "maxItems": 30, "description": "For a status: what its values are called in the member's language.",
					"items": obj([]string{"value", "label"}, map[string]any{"value": str("The value, e.g. APPROVED."), "label": str("Its name.")})},
			})),
			"sort": enum("Order by a column.", "none", "asc", "desc"), "sort_column": map[string]any{"type": "integer", "minimum": 0, "description": "Position of that column, from 0."},
			"limit": map[string]any{"type": "integer", "minimum": 1, "description": "Only the first rows after sorting."},
		})}
}

// exportPermission is what the panel's own exports of this data need: a
// campaign's reports campaigns.read, everything else contacts.export.
func exportPermission(category string) string {
	if category == "campaigns" {
		return "campaigns.read"
	}
	return "contacts.export"
}

// export is a file being prepared.
type export struct {
	a      exportArgs
	tool   *mcp.Tool
	limit  int // rows asked for in one page; 0: the tool takes none
	paged  bool
	doc    *paper.Doc
	rows   []row
	next   string
	capped bool // reading stopped before the end
}

func (e *export) maxRows() int {
	if e.a.Format == formatPDF {
		return maxPDFRows
	}
	return maxExportRows
}

func (s *Service) checkExport(sess *session, raw json.RawMessage) (*export, error) {
	e := &export{}
	if err := json.Unmarshal(raw, &e.a); err != nil {
		return nil, refuse("VALIDATION_ERROR", "The arguments do not match the tool's schema")
	}
	a := &e.a
	if a.Format != formatXLSX && a.Format != formatPDF {
		return nil, refuse("VALIDATION_ERROR", "format is xlsx or pdf")
	}
	e.tool = sess.byName[a.Tool]
	if e.tool == nil || !e.tool.ReadOnly() {
		return nil, refuse("UNKNOWN_SOURCE", "%s is not a reading tool of this member", quote(a.Tool))
	}
	if perm := exportPermission(e.tool.Category); !sess.p.Has(perm) {
		return nil, refuse("EXPORT_FORBIDDEN", "The member's role may not export this data (permission %s): tell them to ask an admin", perm)
	}
	var err error
	if a.Title, err = text("the title", a.Title, maxTitleRunes, true); err != nil {
		return nil, err
	}
	if a.Description, err = text("the description", a.Description, maxNoteRunes, false); err != nil {
		return nil, err
	}
	if len(a.Columns) == 0 || len(a.Columns) > maxExportColumns {
		return nil, refuse("VALIDATION_ERROR", "Give 1 to %d columns", maxExportColumns)
	}
	if !slices.Contains([]string{"", "none", "asc", "desc"}, a.Sort) || a.Limit < 0 || a.SortColumn < 0 || a.SortColumn >= len(a.Columns) {
		return nil, refuse("VALIDATION_ERROR", "sort is none, asc or desc; sort_column is a column's position from 0; limit is positive")
	}
	if a.Path == "" {
		a.Path = "data"
	}
	if a.Arguments == nil {
		a.Arguments = map[string]any{}
	}
	for i := range a.Columns {
		if err := a.Columns[i].check(); err != nil {
			return nil, err
		}
	}
	var schema struct {
		Properties map[string]struct {
			Maximum float64 `json:"maximum"`
		} `json:"properties"`
	}
	_ = json.Unmarshal(e.tool.Schema(), &schema)
	delete(a.Arguments, "limit")
	if p, ok := schema.Properties["limit"]; ok {
		e.limit = 100
		if p.Maximum > 0 {
			e.limit = int(p.Maximum)
		}
	}
	_, e.paged = schema.Properties["cursor"]
	if e.paged {
		delete(a.Arguments, "cursor")
	}
	return e, nil
}

func (c *exportColumn) check() error {
	var err error
	if c.Label, err = text("the column's label", c.Label, maxLabelRunes, true); err != nil {
		return err
	}
	if c.Kind == "" {
		c.Kind = "text"
	}
	_, numeric := numericKinds[c.Kind]
	switch {
	case !numeric && !slices.Contains(textKinds, c.Kind):
		return refuse("VALIDATION_ERROR", "The kind %s is unknown", quote(c.Kind))
	case c.Formula == nil && c.Field == "":
		return refuse("VALIDATION_ERROR", "Name the field of the column %s, or give it a formula", quote(c.Label))
	case c.Formula != nil && (!numeric || c.Field != ""):
		return refuse("VALIDATION_ERROR", "The column %s has a formula: it holds a figure and has no field", quote(c.Label))
	case !slices.Contains([]string{"", paper.Sum, paper.Average, paper.Count}, c.Total):
		return refuse("VALIDATION_ERROR", "total is sum, average or count")
	case c.Total != "" && c.Total != paper.Count && !numeric:
		return refuse("VALIDATION_ERROR", "The column %s holds no figures: only count works under it", quote(c.Label))
	}
	for i := range c.Names {
		n := &c.Names[i]
		if n.Label, err = text("the name of a value", n.Label, maxLabelRunes, true); err != nil {
			return err
		}
		// A name says what a state is called; a figure comes from the data.
		if strings.ContainsFunc(n.Label, unicode.IsDigit) {
			return refuse("VALIDATION_ERROR", "The name of a value has no digits")
		}
	}
	return nil
}

// page reads the next page of the source as the member.
func (s *Service) page(ctx context.Context, sess *session, e *export) error {
	for {
		args := map[string]any{}
		for k, v := range e.a.Arguments {
			args[k] = v
		}
		if e.limit > 0 {
			args["limit"] = float64(e.limit)
		}
		if e.next != "" {
			args["cursor"] = e.next
		}
		out := s.o.Tools.Invoke(asMember(ctx, sess), e.tool, args)
		if out.IsError {
			if out.Code == "RESULT_TOO_LARGE" && e.limit > 10 {
				e.limit /= 2
				continue
			}
			return &displayError{out.Code, "The tool did not answer: " + cut(out.Text, 500)}
		}
		if out.Structured == nil { // cut: fewer at a time
			if e.limit > 10 {
				e.limit /= 2
				continue
			}
			return refuse("RESULT_CUT", "The records of %s are too long to read", e.a.Tool)
		}
		b, err := json.Marshal(out.Structured)
		if err != nil {
			return err
		}
		dec := json.NewDecoder(strings.NewReader(string(b)))
		dec.UseNumber()
		var res map[string]any
		if err := dec.Decode(&res); err != nil {
			return err
		}
		v, ok := lookup(res, e.a.Path)
		items, isList := v.([]any)
		if !ok || !isList && v != nil {
			return refuse("UNKNOWN_FIELD", "The answer of %s has no list at %s; it has: %s", e.a.Tool, quote(e.a.Path), fieldsOf(res))
		}
		for _, x := range items {
			if len(e.rows) > 0 { // the first stays whole: it names the fields there are
				x = e.slim(x)
			}
			e.rows = append(e.rows, row{value: x})
		}
		next, _ := res["next_cursor"].(string)
		if next != "" && next == e.next {
			next = "" // the same page again: do not go round in circles
		}
		if next != "" && !e.paged {
			e.capped, next = true, ""
		}
		e.next = next
		if len(e.rows) >= maxExportRows && (e.next != "" || len(e.rows) > maxExportRows) {
			e.rows, e.capped, e.next = e.rows[:maxExportRows], true, ""
		}
		return nil
	}
}

// slim keeps of a record what the columns ask for: a large file would hold
// every field of every record in memory otherwise.
func (e *export) slim(v any) any {
	whole, ok := v.(map[string]any)
	if !ok {
		return v
	}
	out := map[string]any{}
	for _, c := range e.a.Columns {
		for _, path := range []string{c.Field, c.DivideBy, c.Currency} {
			if path != "" {
				keepField(out, whole, strings.Split(path, "."))
			}
		}
	}
	return out
}

// keepField copies the field at steps from one record to another, with only
// the records around it; a list on the way is kept as it is.
func keepField(to, from map[string]any, steps []string) {
	name, _, _ := strings.Cut(steps[0], "[")
	v, ok := from[name]
	if !ok {
		return
	}
	inner, isRecord := v.(map[string]any)
	if len(steps) == 1 || !isRecord {
		to[name] = v
		return
	}
	next, ok := to[name].(map[string]any)
	if !ok {
		next = map[string]any{}
		to[name] = next
	}
	keepField(next, inner, steps[1:])
}

// fill makes the table of what was read.
func (e *export) fill() error {
	if len(e.rows) == 0 {
		return refuse("NO_ROWS", "There are no records to put into a file: say so in words")
	}
	d := e.doc
	d.Columns, d.Rows = nil, make([][]any, len(e.rows))
	for i := range d.Rows {
		d.Rows[i] = make([]any, len(e.a.Columns))
	}
	for i, c := range e.a.Columns {
		col, err := e.column(i, c)
		if err != nil {
			return err
		}
		d.Columns = append(d.Columns, col)
	}
	if err := d.Prepare(); err != nil {
		return refuse("VALIDATION_ERROR", "%s", strings.TrimPrefix(err.Error(), "paper: "))
	}
	if e.a.Sort == "asc" || e.a.Sort == "desc" {
		slices.SortStableFunc(d.Rows, func(x, y []any) int {
			return compareValues(x[e.a.SortColumn], y[e.a.SortColumn], e.a.Sort == "desc")
		})
	}
	d.Partial = e.capped
	keep := e.maxRows()
	if e.a.Limit > 0 && e.a.Limit <= keep {
		keep = e.a.Limit
	} else if len(d.Rows) > keep {
		d.Partial = true
	}
	if len(d.Rows) > keep {
		d.Rows = d.Rows[:keep]
	}
	return d.Prepare() // the totals are those of the rows that stay
}

func (e *export) column(i int, c exportColumn) (paper.Column, error) {
	out := paper.Column{Label: c.Label, Kind: c.Kind, Total: c.Total}
	kind, numeric := numericKinds[c.Kind]
	if c.Kind == "status" {
		out.Kind = paper.Text
	}
	if numeric {
		out.Kind = kind.shown
	}
	if c.Formula != nil {
		out.Formula = &paper.Formula{Op: c.Formula.Op, Of: c.Formula.Of}
		if c.Formula.Op == paper.OpRatio {
			out.Kind = paper.Ratio
			return out, nil
		}
		if out.Kind == paper.Money { // the currency of the columns it adds
			for _, j := range c.Formula.Of {
				if j < 0 || j >= len(e.a.Columns) || e.a.Columns[j].Currency == "" {
					return out, refuse("VALIDATION_ERROR", "The formula of %s adds up amounts: name columns of money", quote(c.Label))
				}
				cur, err := currencyOf(e.rows, e.a.Columns[j].Currency)
				if err != nil {
					return out, err
				}
				if out.Currency != "" && out.Currency != cur {
					return out, refuse("MIXED_CURRENCIES", "The amounts are in several currencies: prepare a file for each")
				}
				out.Currency = cur
			}
		}
		return out, nil
	}
	if numeric && c.DivideBy != "" && out.Kind == paper.Number {
		out.Kind = paper.Ratio
	}
	var err error
	if out.Kind == paper.Money {
		if out.Currency, err = currencyOf(e.rows, c.Currency); err != nil {
			return out, err
		}
	}
	found := false
	for n, r := range e.rows {
		var cell any
		var seen bool
		if numeric {
			var v *float64
			if v, seen, err = measure([]row{r}, measureArg{Field: c.Field, DivideBy: c.DivideBy}); err != nil {
				return out, err
			}
			if v != nil {
				cell = *v / kind.scale
			}
		} else if cell, seen, err = c.value(r); err != nil {
			return out, err
		}
		found = found || seen
		e.doc.Rows[n][i] = cell
	}
	if !found {
		return out, refuse("UNKNOWN_FIELD", "The items have no %s; they have: %s", quote(c.Field), fieldsOf(e.rows[0].value))
	}
	return out, nil
}

// value reads a field that is no figure.
func (c exportColumn) value(r row) (any, bool, error) {
	v, ok := lookup(r.value, c.Field)
	if !ok || v == nil {
		return nil, ok, nil
	}
	if c.Kind == "boolean" {
		b, isBool := v.(bool)
		if !isBool {
			return nil, true, refuse("VALIDATION_ERROR", "The field %s is not yes or no", quote(c.Field))
		}
		return b, true, nil
	}
	var s string
	switch x := v.(type) {
	case string:
		s = strings.TrimSpace(x)
	case json.Number:
		s = x.String()
	case bool:
		s = strconv.FormatBool(x)
	case []any: // a list of words or of records with a name, such as tags
		var words []string
		for _, i := range x {
			if m, ok := i.(map[string]any); ok {
				i = m["name"]
			}
			if w, ok := i.(string); ok && w != "" {
				words = append(words, w)
			}
		}
		if len(words) == 0 && len(x) > 0 {
			return nil, true, refuse("UNKNOWN_FIELD", "The field %s holds a list without names: point at one of its fields, e.g. %s.0", quote(c.Field), c.Field)
		}
		s = strings.Join(words, ", ")
	default:
		return nil, true, refuse("UNKNOWN_FIELD", "The field %s holds a record: point at one of its fields: %s", quote(c.Field), fieldsOf(v))
	}
	if s == "" {
		return nil, true, nil
	}
	for _, n := range c.Names {
		if n.Value == s {
			return n.Label, true, nil
		}
	}
	switch c.Kind {
	case "date", "datetime":
		if t, err := time.Parse(time.RFC3339, s); err == nil {
			return t, true, nil
		}
		if t, err := time.Parse(time.DateOnly, s); err == nil {
			return t.Add(12 * time.Hour), true, nil // noon: the same day in every reader's time zone
		}
		return nil, true, refuse("VALIDATION_ERROR", "The field %s is not a date", quote(c.Field))
	}
	return clip(s, maxText), true, nil
}

func compareValues(x, y any, desc bool) int {
	tx, okx := x.(time.Time)
	ty, oky := y.(time.Time)
	if okx && oky {
		if desc {
			return ty.Compare(tx)
		}
		return tx.Compare(ty)
	}
	return compareCells(x, y, desc)
}

// prepareFile answers a prepare_file call. The first page is read at once,
// so the model hears of a wrong field; the rest goes on while the chat
// waits, and in the background when it takes longer.
func (s *Service) prepareFile(ctx context.Context, sess *session, part *Part) error {
	fail := func(err error) error {
		var d *displayError
		if !errors.As(err, &d) {
			return err
		}
		part.State, part.Result = StateError, errorJSON(d.code, d.message)
		return nil
	}
	if s.o.Files == nil {
		return fail(refuse("UNAVAILABLE", "Files cannot be prepared here"))
	}
	e, err := s.checkExport(sess, part.Args)
	if err != nil {
		return fail(err)
	}
	n, err := s.o.Files.q.CountAssistantFilesInWork(ctx, db.CountAssistantFilesInWorkParams{UserID: &sess.p.ID, Kind: KindExport})
	if err != nil {
		return err
	}
	if n >= maxPreparing {
		return fail(refuse("TOO_MANY", "%d files are being prepared already: wait until one is ready", n))
	}
	if e.doc, err = s.letterhead(ctx, sess, e); err != nil {
		return err
	}
	if err := s.page(ctx, sess, e); err != nil {
		return fail(err)
	}
	if err := e.fill(); err != nil {
		return fail(err)
	}
	ref, err := s.o.Files.startExport(ctx, sess, e)
	if err != nil {
		return err
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		// It goes on when the member closes the chat.
		bg, cancel := context.WithTimeout(context.WithoutCancel(ctx), exportTime)
		defer cancel()
		s.finishFile(bg, sess, e, ref.ID)
	}()
	wait := time.NewTimer(exportWait)
	defer wait.Stop()
	select {
	case <-done:
	case <-wait.C:
	case <-ctx.Done():
	}
	bctx := context.WithoutCancel(ctx)
	if _, err := s.o.Files.q.WaitForAssistantFile(bctx, ref.ID); err != nil {
		return err
	}
	r, err := s.o.Files.q.GetAssistantFile(bctx, db.GetAssistantFileParams{ID: ref.ID, UserID: &sess.p.ID})
	if err != nil {
		return err
	}
	ref = refOf(r)
	out := map[string]any{"ok": true, "file": ref.Name, "status": ref.Status}
	switch ref.Status {
	case FileReady:
		out["rows"], out["partial"] = ref.Rows, ref.Partial
		out["shown"] = "The member sees the file with a download button. Write no link."
	case FilePreparing:
		out["shown"] = "The file is large and is still being prepared: the member sees that and gets a notification when it is ready. Do not wait for it."
	default:
		part.State, part.Result = StateError, errorJSON("NOT_PREPARED", "The file could not be prepared ("+ref.Problem+")")
		return nil
	}
	b, _ := json.Marshal(out)
	part.State, part.Result, part.View = StateDone, string(b), &View{File: &ref}
	return nil
}

// letterhead is an empty table with the workspace's letterhead.
func (s *Service) letterhead(ctx context.Context, sess *session, e *export) (*paper.Doc, error) {
	d := &paper.Doc{Title: e.a.Title, Description: e.a.Description, Author: sess.p.Name, At: s.o.Now(), Zone: time.UTC, Lang: sess.fileLocale}
	d.Company, d.Logo = settings.Brand(ctx, s.q, s.o.Files.o.Stores)
	if d.Company == "" {
		d.Company = s.workspaceName(ctx)
	}
	raw, err := s.q.GetSetting(ctx, "workspace")
	if errors.Is(err, pgx.ErrNoRows) {
		return d, nil
	}
	if err != nil {
		return nil, err
	}
	var v struct {
		Timezone string `json:"default_timezone"`
	}
	if json.Unmarshal(raw, &v) == nil && v.Timezone != "" {
		if z, err := time.LoadLocation(v.Timezone); err == nil {
			d.Zone = z
		}
	}
	return d, nil
}

// startExport records a file that is being prepared.
func (f *Files) startExport(ctx context.Context, sess *session, e *export) (FileRef, error) {
	mime, perm := extract.XLSX, exportPermission(e.tool.Category)
	if e.a.Format == formatPDF {
		mime = extract.PDF
	}
	id, name := uuid.Must(uuid.NewV7()), exportName(e.a.Title, e.doc.At.In(e.doc.Zone), e.a.Format)
	var out FileRef
	err := f.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		r, err := q.InsertAssistantFile(ctx, db.InsertAssistantFileParams{ID: id, UserID: &sess.p.ID, ThreadID: &sess.thread.ID, Kind: KindExport,
			Status: FilePreparing, Name: name, MimeType: mime, Permission: &perm})
		if err != nil {
			return err
		}
		out = refOf(db.GetAssistantFileRow(r))
		return audit.Record(ctx, q, audit.Entry{Action: "assistant.file_export", EntityType: entityFile, EntityID: &id,
			Changes: map[string]any{"name": name, "format": e.a.Format, "tool": e.a.Tool, "filters": filterNames(e.a.Arguments)}})
	})
	return out, err
}

// filterNames are the arguments' names: their values may be a customer's
// name or number.
func filterNames(args map[string]any) []string {
	out := []string{}
	for k := range args {
		out = append(out, k)
	}
	slices.Sort(out)
	return out
}

// exportName is a safe file name: the title and the day.
func exportName(title string, at time.Time, format string) string {
	var b strings.Builder
	for _, r := range fold.Text(title) {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' {
			b.WriteRune(r)
		} else if s := b.String(); s != "" && !strings.HasSuffix(s, "-") {
			b.WriteByte('-')
		}
	}
	s := strings.Trim(clipBytes(b.String(), 80), "-")
	if s == "" {
		s = "messora"
	}
	return s + "-" + at.Format(time.DateOnly) + "." + format
}

func clipBytes(s string, n int) string {
	if len(s) > n {
		return s[:n]
	}
	return s
}

// finishFile reads the remaining pages and writes the file.
func (s *Service) finishFile(ctx context.Context, sess *session, e *export, id uuid.UUID) {
	f := s.o.Files
	key, size, err := s.writeFile(ctx, sess, e)
	done := db.FinishAssistantExportParams{ID: id, Status: FileReady, StorageKey: key, SizeBytes: size, Partial: e.doc.Partial}
	if err != nil {
		problem := problemInternal
		var d *displayError
		switch {
		case errors.As(err, &d) && d.code == "NO_ROWS":
			problem = problemNoRows
		case errors.As(err, &d) && d.code == "FORBIDDEN":
			problem = problemForbidden
		}
		// The error may quote the data: its code is enough.
		f.o.Logger.WarnContext(ctx, "assistant file not prepared", "file_id", id, "tool", e.a.Tool, "problem", problem, "code", codeOf(err))
		done.Status, done.Problem, done.StorageKey, done.SizeBytes, done.Partial = FileFailed, &problem, nil, 0, false
	} else {
		n, expires := int64(len(e.doc.Rows)), f.o.Now().Add(exportFor)
		done.RowCount, done.ExpiresAt = &n, &expires
	}
	ctx = context.WithoutCancel(ctx)
	if err := f.finishExport(ctx, done); err != nil {
		if !errors.Is(err, errGone) {
			f.o.Logger.ErrorContext(ctx, "assistant file not recorded", "file_id", id, "err", err)
		}
		if key != nil {
			_ = f.o.Stores.Private.Delete(ctx, *key)
		}
	}
}

func codeOf(err error) string {
	var d *displayError
	if errors.As(err, &d) {
		return d.code
	}
	return "INTERNAL"
}

func (s *Service) writeFile(ctx context.Context, sess *session, e *export) (*string, int64, error) {
	select {
	case exportSlots <- struct{}{}:
		defer func() { <-exportSlots }()
	case <-ctx.Done():
		return nil, 0, ctx.Err()
	}
	for n := 1; e.next != ""; n++ {
		if e.a.Limit > 0 && len(e.rows) >= e.a.Limit && e.a.Sort != "asc" && e.a.Sort != "desc" {
			break // the first rows are there
		}
		if n > quickPages {
			select {
			case <-time.After(pagePause):
			case <-ctx.Done():
				return nil, 0, ctx.Err()
			}
		}
		if err := s.page(ctx, sess, e); err != nil {
			return nil, 0, err
		}
	}
	if err := e.fill(); err != nil {
		return nil, 0, err
	}
	e.rows = nil // the table holds what the file needs
	stores := s.o.Files.o.Stores
	key, err := storage.Key(storage.TenantKey(ctx), "exports", e.a.Format)
	if err != nil {
		return nil, 0, err
	}
	tmp := filepath.Join(stores.Scratch, "exports")
	if err := os.MkdirAll(tmp, 0o750); err != nil {
		return nil, 0, err
	}
	mime := extract.XLSX
	if e.a.Format == formatPDF {
		mime = extract.PDF
	}
	size, err := storage.PutFunc(ctx, stores.Private, key, mime, storage.PutOptions{}, func(w io.Writer) error {
		if e.a.Format == formatPDF {
			return e.doc.WritePDF(w)
		}
		return e.doc.WriteXLSX(w, tmp)
	})
	if err != nil {
		return nil, 0, fmt.Errorf("write the file: %w", err)
	}
	return &key, size, nil
}
