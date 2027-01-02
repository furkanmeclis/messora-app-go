package assistant

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// The assistant's own display tools (docs/ASSISTANT.md, "Charts, tables and
// questions"). They read and change nothing, need no approval and are not
// part of the MCP catalogue, so connected apps never see them. Values never
// come from the model: a chart or a table names a tool that ran in this chat
// and the fields of its answer, and the server fills in the figures.
const (
	toolChart    = "show_chart"
	toolTable    = "show_table"
	toolQuestion = "ask_member"
	// The two that work with files (reading.go, export.go).
	toolReadFile    = "read_file"
	toolPrepareFile = "prepare_file"
)

// Limits of what the assistant can show.
const (
	maxSources      = 10
	maxCategories   = 120
	maxSlices       = 8
	maxSeries       = 5
	maxPoints       = 12
	maxColumns      = 8
	maxTableRows    = 200
	maxOptions      = 8
	minOptions      = 2
	maxTitleRunes   = 120
	maxNoteRunes    = 300
	maxLabelRunes   = 80
	maxCellRunes    = 200
	maxOtherRunes   = 1000
	fallbackRows    = 20
	previewRows     = 5
	sourceLabelPath = "$source"
)

// Question states (Question.State).
const (
	QuestionOpen     = "open"
	QuestionAnswered = "answered"
	QuestionClosed   = "closed"
)

func isDisplayTool(name string) bool {
	return name == toolChart || name == toolTable || name == toolQuestion || name == toolReadFile || name == toolPrepareFile
}

// View is what a display tool shows, stored on its part.
type View struct {
	Chart    *Chart    `json:"chart,omitempty"`
	Table    *Table    `json:"table,omitempty"`
	Question *Question `json:"question,omitempty"`
	File     *FileRef  `json:"file,omitempty"`
}

// Chart is one drawing with one scale.
type Chart struct {
	Type         string        `json:"type"`
	Title        string        `json:"title"`
	Description  string        `json:"description,omitempty"`
	Unit         string        `json:"unit"` // number, ratio (0–1), money
	Currency     string        `json:"currency,omitempty"`
	CategoryKind string        `json:"category_kind"`
	Categories   []string      `json:"categories"`
	Series       []ChartSeries `json:"series"`
	// Partial: the tool's answer had more items than it returned.
	Partial bool `json:"partial"`
}

// ChartSeries is one measure; a nil value is a gap.
type ChartSeries struct {
	Label  string     `json:"label"`
	Values []*float64 `json:"values"`
}

// Table is a table the member can sort, search and page.
type Table struct {
	Title       string        `json:"title"`
	Description string        `json:"description,omitempty"`
	Columns     []TableColumn `json:"columns"`
	Rows        []TableRow    `json:"rows"`
	Partial     bool          `json:"partial"`
}

// TableColumn names a column and how its values are written.
type TableColumn struct {
	Label    string `json:"label"`
	Kind     string `json:"kind"`
	Currency string `json:"currency,omitempty"`
}

// TableRow is a row's cells (string, number, boolean or null) and the
// panel page of its record.
type TableRow struct {
	Cells []any  `json:"cells"`
	Href  string `json:"href,omitempty"`
}

// Question is a question with choices. Choosing is only an answer: it never
// approves a tool call.
type Question struct {
	Kind       string           `json:"kind"` // single, multiple, buttons
	Text       string           `json:"text"`
	Options    []QuestionOption `json:"options"`
	AllowOther bool             `json:"allow_other"`
	State      string           `json:"state"`
	Selected   []string         `json:"selected"`
	Other      string           `json:"other,omitempty"`
}

// QuestionOption is one choice.
type QuestionOption struct {
	ID          string `json:"id"`
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
	// Icon is one of Icons; empty when the model named none.
	Icon string `json:"icon,omitempty"`
}

// displayError is what the model reads when it asked for something that
// cannot be shown.
type displayError struct{ code, message string }

func (e *displayError) Error() string { return e.code + ": " + e.message }

func refuse(code, format string, a ...any) error {
	return &displayError{code, fmt.Sprintf(format, a...)}
}

// ── Reading the results of the chat's tools ───────────────────────────────

type sourceArg struct {
	Tool  string `json:"tool"`
	Label string `json:"label"`
	Path  string `json:"path"`
	With  []struct {
		Name  string `json:"name"`
		Value string `json:"value"`
	} `json:"with"`
}

// row is one item of a source.
type row struct {
	value any
	label string // the source's label
}

// results are the tool calls a display tool may point at: the chat's
// finished calls, oldest first, of tools the member may still use.
type results struct {
	parts   []Part
	allowed func(tool string) bool
}

// call finds the newest finished call of a source.
func (r results) call(s sourceArg) (map[string]any, error) {
	if !r.allowed(s.Tool) {
		return nil, refuse("UNKNOWN_SOURCE", "%s is not a tool of this member", quote(s.Tool))
	}
	for i := len(r.parts) - 1; i >= 0; i-- {
		p := r.parts[i]
		if p.Type != PartTool || p.Name != s.Tool || p.State != StateDone || !hasArgs(p.Args, s) {
			continue
		}
		dec := json.NewDecoder(strings.NewReader(p.Result))
		dec.UseNumber()
		var v map[string]any
		if err := dec.Decode(&v); err != nil {
			return nil, refuse("RESULT_CUT", "The answer of %s was too long to read whole: call it again for fewer items, then show it", s.Tool)
		}
		return v, nil
	}
	return nil, refuse("UNKNOWN_SOURCE", "No finished call of %s with these arguments in this chat: call it first", quote(s.Tool))
}

func hasArgs(raw json.RawMessage, s sourceArg) bool {
	if len(s.With) == 0 {
		return true
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var args map[string]any
	if dec.Decode(&args) != nil {
		return false
	}
	for _, w := range s.With {
		v, ok := args[w.Name]
		if !ok || fmt.Sprint(v) != w.Value {
			return false
		}
	}
	return true
}

// rows reads the items of every source. partial reports an answer that
// says it has more.
func (r results) rows(sources []sourceArg) (out []row, partial bool, err error) {
	if len(sources) == 0 || len(sources) > maxSources {
		return nil, false, refuse("VALIDATION_ERROR", "Name 1 to %d sources", maxSources)
	}
	for _, s := range sources {
		res, err := r.call(s)
		if err != nil {
			return nil, false, err
		}
		path := s.Path
		if path == "" {
			path = "data"
		}
		v, ok := lookup(res, path)
		if !ok || v == nil {
			return nil, false, refuse("UNKNOWN_FIELD", "The answer of %s has no %s; it has: %s", s.Tool, quote(path), fieldsOf(res))
		}
		if c, _ := res["next_cursor"].(string); c != "" {
			partial = true
		}
		label, err := text("the source's label", s.Label, maxLabelRunes, false)
		if err != nil {
			return nil, false, err
		}
		if list, ok := v.([]any); ok {
			for _, x := range list {
				out = append(out, row{x, label})
			}
			continue
		}
		out = append(out, row{v, label})
	}
	if len(out) == 0 {
		return nil, false, refuse("NO_ROWS", "There are no items to show: say so in words")
	}
	return out, partial, nil
}

var pathStep = regexp.MustCompile(`^([^\[\]]+)(?:\[([^\[\]=]+)=([^\[\]]*)\])?$`)

// lookup reads a field by its path: "name", "data.items", "costs.0.amount",
// or "rates[key=read].value" for the item of a list with that key.
func lookup(v any, path string) (any, bool) {
	for step := range strings.SplitSeq(path, ".") {
		m := pathStep.FindStringSubmatch(step)
		if m == nil {
			return nil, false
		}
		switch x := v.(type) {
		case map[string]any:
			next, ok := x[m[1]]
			if !ok {
				return nil, false
			}
			v = next
		case []any:
			i, err := strconv.Atoi(m[1])
			if err != nil || i < 0 || i >= len(x) {
				return nil, false
			}
			v = x[i]
		default:
			return nil, false
		}
		if m[2] != "" {
			list, ok := v.([]any)
			if !ok {
				return nil, false
			}
			i := slices.IndexFunc(list, func(e any) bool {
				o, ok := e.(map[string]any)
				return ok && o[m[2]] != nil && fmt.Sprint(o[m[2]]) == m[3]
			})
			if i < 0 {
				return nil, false
			}
			v = list[i]
		}
	}
	return v, true
}

// fieldsOf lists the fields the model can point at.
func fieldsOf(v any) string {
	var out []string
	var walk func(v any, prefix string, depth int)
	walk = func(v any, prefix string, depth int) {
		m, ok := v.(map[string]any)
		if !ok || depth > 2 {
			return
		}
		keys := make([]string, 0, len(m))
		for k := range m {
			keys = append(keys, k)
		}
		slices.Sort(keys)
		for _, k := range keys {
			if len(out) >= 60 {
				return
			}
			out = append(out, prefix+k)
			walk(m[k], prefix+k+".", depth+1)
		}
	}
	walk(v, "", 0)
	if len(out) == 0 {
		return "no named fields"
	}
	return strings.Join(out, ", ")
}

// ── Values ────────────────────────────────────────────────────────────────

// numericKinds are the kinds of a figure and what each is shown as. A
// percentage of 100, basis points and micros become a ratio and an amount.
var numericKinds = map[string]struct {
	shown string
	scale float64
}{
	"number":       {"number", 1},
	"ratio":        {"ratio", 1},
	"percent":      {"ratio", 100},
	"basis_points": {"ratio", 10_000},
	"money":        {"money", 1},
	"money_micros": {"money", 1_000_000},
}

var textKinds = []string{"text", "status", "date", "datetime", "boolean"}

// figure reads a number: a JSON number, or a decimal in a string (amounts).
func figure(v any) (float64, bool) {
	var s string
	switch x := v.(type) {
	case json.Number:
		s = x.String()
	case string:
		s = strings.TrimSpace(x)
	default:
		return 0, false
	}
	f, err := strconv.ParseFloat(s, 64)
	if err != nil || math.IsNaN(f) || math.IsInf(f, 0) {
		return 0, false
	}
	return f, true
}

func number(r row, field string) (*float64, bool, error) {
	v, ok := lookup(r.value, field)
	if !ok || v == nil {
		return nil, ok, nil
	}
	f, isNum := figure(v)
	if !isNum {
		return nil, true, refuse("NOT_A_NUMBER", "The field %s is not a number", quote(field))
	}
	return &f, true, nil
}

// word reads a field as text.
func word(r row, field string) (string, bool) {
	if field == sourceLabelPath {
		return r.label, r.label != ""
	}
	v, ok := lookup(r.value, field)
	if !ok {
		return "", false
	}
	switch x := v.(type) {
	case nil:
		return "", true
	case string:
		return clip(strings.Join(strings.Fields(x), " "), maxCellRunes), true
	case json.Number:
		return x.String(), true
	case bool:
		return strconv.FormatBool(x), true
	}
	return "", false
}

func clip(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n-1]) + "…"
}

// text checks a title, label or choice the model wrote: one line, no
// control characters, bounded. It is shown as plain text.
func text(what, s string, limit int, required bool) (string, error) {
	s = strings.Join(strings.Fields(strings.Map(func(r rune) rune {
		if r < ' ' || r == 0x7f {
			return ' '
		}
		return r
	}, s)), " ")
	if s == "" && required {
		return "", refuse("VALIDATION_ERROR", "Write %s", what)
	}
	if utf8.RuneCountInString(s) > limit {
		return "", refuse("VALIDATION_ERROR", "%s is longer than %d characters", what, limit)
	}
	return s, nil
}

var currencyCode = regexp.MustCompile(`^[A-Z]{3}$`)

// currencyOf reads the currency of the shown amounts from the answer: one
// currency, or the amounts cannot share a scale.
func currencyOf(rows []row, field string) (string, error) {
	if field == "" {
		return "", refuse("VALIDATION_ERROR", "Money needs currency_field: the field of the answer that holds the currency")
	}
	found := ""
	for _, r := range rows {
		c, ok := word(r, field)
		if !ok || c == "" {
			continue
		}
		if !currencyCode.MatchString(c) {
			return "", refuse("VALIDATION_ERROR", "The field %s is not a currency", quote(field))
		}
		if found != "" && found != c {
			return "", refuse("MIXED_CURRENCIES", "The amounts are in several currencies: show each currency on its own")
		}
		found = c
	}
	if found == "" {
		return "", refuse("UNKNOWN_FIELD", "The items have no currency in %s; they have: %s", quote(field), fieldsOf(rows[0].value))
	}
	return found, nil
}

// ── show_chart ────────────────────────────────────────────────────────────

type measureArg struct {
	Label     string `json:"label"`
	Field     string `json:"field"`
	DivideBy  string `json:"divide_by"`
	Aggregate string `json:"aggregate"`
}

type chartArgs struct {
	Type         string       `json:"type"`
	Title        string       `json:"title"`
	Description  string       `json:"description"`
	Sources      []sourceArg  `json:"sources"`
	Category     string       `json:"category"`
	CategoryKind string       `json:"category_kind"`
	Series       []measureArg `json:"series"`
	Points       []measureArg `json:"points"`
	Unit         string       `json:"unit"`
	Currency     string       `json:"currency_field"`
	Sort         string       `json:"sort"`
	Limit        int          `json:"limit"`
}

// measure is one value of a group of rows: the field itself, or its sum,
// average or count, divided by another field when asked.
func measure(rows []row, m measureArg) (*float64, bool, error) {
	if m.Aggregate == "count" {
		n := float64(len(rows))
		return &n, true, nil
	}
	total := func(field string) (sum *float64, n int, seen bool, err error) {
		for _, r := range rows {
			v, ok, err := number(r, field)
			if err != nil {
				return nil, 0, false, err
			}
			seen = seen || ok
			if v == nil {
				continue
			}
			if sum == nil {
				sum = new(float64)
			}
			*sum += *v
			n++
		}
		return sum, n, seen, nil
	}
	v, n, seen, err := total(m.Field)
	if err != nil || !seen {
		return nil, false, err
	}
	if m.DivideBy != "" {
		by, _, ok, err := total(m.DivideBy)
		if err != nil {
			return nil, false, err
		}
		if !ok {
			return nil, false, refuse("UNKNOWN_FIELD", "The items have no %s; they have: %s", quote(m.DivideBy), fieldsOf(rows[0].value))
		}
		if v == nil || by == nil || *by == 0 {
			return nil, true, nil
		}
		q := *v / *by
		return &q, true, nil
	}
	if m.Aggregate == "average" && v != nil {
		a := *v / float64(n)
		return &a, true, nil
	}
	return v, true, nil
}

func checkMeasures(what string, ms []measureArg, limit int) error {
	if len(ms) == 0 || len(ms) > limit {
		return refuse("VALIDATION_ERROR", "Give 1 to %d %s", limit, what)
	}
	seen := map[string]bool{}
	for i := range ms {
		var err error
		if ms[i].Label, err = text("the label", ms[i].Label, maxLabelRunes, true); err != nil {
			return err
		}
		if seen[ms[i].Label] {
			return refuse("VALIDATION_ERROR", "Two %s are called %s", what, quote(ms[i].Label))
		}
		seen[ms[i].Label] = true
		if !slices.Contains([]string{"", "sum", "average", "count"}, ms[i].Aggregate) {
			return refuse("VALIDATION_ERROR", "aggregate is sum, average or count")
		}
		if ms[i].Field == "" && ms[i].Aggregate != "count" {
			return refuse("VALIDATION_ERROR", "Name the field of %s", quote(ms[i].Label))
		}
		if ms[i].DivideBy != "" && (ms[i].Aggregate == "count" || ms[i].Aggregate == "average") {
			return refuse("VALIDATION_ERROR", "divide_by works with a field or its sum")
		}
	}
	return nil
}

// buildChart fills a chart with the values of the chat's tool results.
func buildChart(raw json.RawMessage, res results) (*Chart, error) {
	var a chartArgs
	if err := json.Unmarshal(raw, &a); err != nil {
		return nil, refuse("VALIDATION_ERROR", "The arguments do not match the tool's schema")
	}
	c := &Chart{Type: a.Type, CategoryKind: "text"}
	var err error
	if !slices.Contains([]string{"line", "bar", "stacked_bar", "donut"}, a.Type) {
		return nil, refuse("VALIDATION_ERROR", "type is line, bar, stacked_bar or donut")
	}
	if c.Title, err = text("the title", a.Title, maxTitleRunes, true); err != nil {
		return nil, err
	}
	if c.Description, err = text("the description", a.Description, maxNoteRunes, false); err != nil {
		return nil, err
	}
	if a.Unit == "" {
		a.Unit = "number"
	}
	kind, ok := numericKinds[a.Unit]
	if !ok {
		return nil, refuse("VALIDATION_ERROR", "unit is number, ratio, percent, basis_points, money or money_micros")
	}
	c.Unit = kind.shown
	if !slices.Contains([]string{"", "none", "asc", "desc"}, a.Sort) || a.Limit < 0 {
		return nil, refuse("VALIDATION_ERROR", "sort is none, asc or desc; limit is positive")
	}
	rows, partial, err := res.rows(a.Sources)
	if err != nil {
		return nil, err
	}
	c.Partial = partial
	if c.Unit == "money" {
		if c.Currency, err = currencyOf(rows, a.Currency); err != nil {
			return nil, err
		}
	}
	if len(a.Points) > 0 {
		err = c.fromPoints(a, rows)
	} else {
		err = c.fromRows(a, rows)
	}
	if err != nil {
		return nil, err
	}
	if err := c.checkRatio(append(slices.Clone(a.Points), a.Series...)); err != nil {
		return nil, err
	}
	for i := range c.Series {
		for _, v := range c.Series[i].Values {
			if v != nil {
				*v /= kind.scale
			}
		}
	}
	c.sort(a.Sort)
	if a.Limit > 0 && a.Limit < len(c.Categories) {
		if c.Type == "donut" {
			return nil, refuse("VALIDATION_ERROR", "A donut shows the whole: use a bar chart for the first %d", a.Limit)
		}
		c.Categories = c.Categories[:a.Limit]
		for i := range c.Series {
			c.Series[i].Values = c.Series[i].Values[:a.Limit]
		}
	}
	return c, c.check()
}

// checkRatio: a value divided by another is a share, and shares and other
// figures never stand on the same scale.
func (c *Chart) checkRatio(ms []measureArg) error {
	divided := 0
	for _, m := range ms {
		if m.DivideBy != "" {
			divided++
		}
	}
	if divided == 0 {
		return nil
	}
	if divided != len(ms) {
		return refuse("MIXED_UNITS", "Shares and other figures need a chart each")
	}
	if c.Unit == "money" {
		return nil // an amount per item
	}
	c.Unit = "ratio"
	return nil
}

// fromPoints draws fields of one record side by side: a category per
// field, a series per source.
func (c *Chart) fromPoints(a chartArgs, rows []row) error {
	if len(a.Series) > 0 || a.Category != "" {
		return refuse("VALIDATION_ERROR", "Use points, or category with series, not both")
	}
	if err := checkMeasures("points", a.Points, maxPoints); err != nil {
		return err
	}
	if len(rows) > maxSeries {
		return refuse("TOO_MANY", "points read one record per source (at most %d); for a list use category and series", maxSeries)
	}
	for _, p := range a.Points {
		if p.Aggregate != "" {
			return refuse("VALIDATION_ERROR", "points take no aggregate")
		}
		c.Categories = append(c.Categories, p.Label)
	}
	names := map[string]bool{}
	for _, r := range rows {
		label := r.label
		if label == "" {
			if len(rows) > 1 {
				return refuse("VALIDATION_ERROR", "Give every source a label")
			}
			label = c.Title
		}
		if names[label] {
			return refuse("VALIDATION_ERROR", "Two sources are called %s", quote(label))
		}
		names[label] = true
		s := ChartSeries{Label: label}
		for _, p := range a.Points {
			v, seen, err := measure([]row{r}, p)
			if err != nil {
				return err
			}
			if !seen {
				return refuse("UNKNOWN_FIELD", "The items have no %s; they have: %s", quote(p.Field), fieldsOf(r.value))
			}
			s.Values = append(s.Values, v)
		}
		c.Series = append(c.Series, s)
	}
	return nil
}

// fromRows draws a list: a category per item (or per group of items when a
// series is aggregated), a series per measure.
func (c *Chart) fromRows(a chartArgs, rows []row) error {
	if a.Category == "" {
		return refuse("VALIDATION_ERROR", "Name the category field (%s for the source's label), or use points", sourceLabelPath)
	}
	if err := checkMeasures("series", a.Series, maxSeries); err != nil {
		return err
	}
	if a.CategoryKind != "" {
		if !slices.Contains([]string{"text", "status", "date", "datetime"}, a.CategoryKind) {
			return refuse("VALIDATION_ERROR", "category_kind is text, status, date or datetime")
		}
		c.CategoryKind = a.CategoryKind
	}
	grouped := 0
	for _, s := range a.Series {
		if s.Aggregate != "" {
			grouped++
		}
	}
	if grouped > 0 && grouped < len(a.Series) {
		return refuse("VALIDATION_ERROR", "Give every series an aggregate, or none")
	}
	var groups [][]row
	at := map[string]int{}
	named := false
	for _, r := range rows {
		name, ok := word(r, a.Category)
		named = named || ok
		if i, dup := at[name]; dup && grouped > 0 {
			groups[i] = append(groups[i], r)
			continue
		}
		at[name] = len(groups)
		groups = append(groups, []row{r})
		c.Categories = append(c.Categories, name)
	}
	if !named {
		return refuse("UNKNOWN_FIELD", "The items have no text in %s; they have: %s", quote(a.Category), fieldsOf(rows[0].value))
	}
	for _, m := range a.Series {
		s := ChartSeries{Label: m.Label}
		found := false
		for _, g := range groups {
			v, seen, err := measure(g, m)
			if err != nil {
				return err
			}
			found = found || seen
			s.Values = append(s.Values, v)
		}
		if !found {
			return refuse("UNKNOWN_FIELD", "The items have no %s; they have: %s", quote(m.Field), fieldsOf(rows[0].value))
		}
		c.Series = append(c.Series, s)
	}
	return nil
}

// sort orders the categories by the first series; empty values stay last.
func (c *Chart) sort(order string) {
	if order != "asc" && order != "desc" {
		return
	}
	idx := make([]int, len(c.Categories))
	for i := range idx {
		idx[i] = i
	}
	first := c.Series[0].Values
	slices.SortStableFunc(idx, func(x, y int) int { return compareFigures(first[x], first[y], order == "desc") })
	c.Categories = pick(c.Categories, idx)
	for i := range c.Series {
		c.Series[i].Values = pick(c.Series[i].Values, idx)
	}
}

func compareFigures(x, y *float64, desc bool) int {
	switch {
	case x == nil && y == nil:
		return 0
	case x == nil:
		return 1
	case y == nil:
		return -1
	case *x == *y:
		return 0
	case (*x < *y) != desc:
		return -1
	}
	return 1
}

func pick[T any](s []T, idx []int) []T {
	out := make([]T, len(idx))
	for i, j := range idx {
		out[i] = s[j]
	}
	return out
}

func (c *Chart) check() error {
	if len(c.Categories) > maxCategories {
		return refuse("TOO_MANY", "%d categories; at most %d: use sort and limit, or a table", len(c.Categories), maxCategories)
	}
	filled := 0
	for _, s := range c.Series {
		for _, v := range s.Values {
			if v == nil {
				continue
			}
			filled++
			if *v < 0 && (c.Type == "donut" || c.Type == "stacked_bar") {
				return refuse("VALIDATION_ERROR", "Negative values have no share of a whole: use a bar chart")
			}
		}
	}
	if filled == 0 {
		return refuse("NO_ROWS", "Every value is empty: say so in words")
	}
	if c.Type == "donut" {
		if len(c.Series) != 1 || len(c.Categories) > maxSlices {
			return refuse("TOO_MANY", "A donut has one series and at most %d parts: use a bar chart", maxSlices)
		}
		if c.Unit == "ratio" {
			return refuse("VALIDATION_ERROR", "A donut works out the shares itself: give it the amounts")
		}
	}
	return nil
}

// ── show_table ────────────────────────────────────────────────────────────

type columnArg struct {
	Label    string `json:"label"`
	Field    string `json:"field"`
	Kind     string `json:"kind"`
	DivideBy string `json:"divide_by"`
	Currency string `json:"currency_field"`
}

type tableArgs struct {
	Title       string      `json:"title"`
	Description string      `json:"description"`
	Sources     []sourceArg `json:"sources"`
	Columns     []columnArg `json:"columns"`
	SortColumn  int         `json:"sort_column"`
	Sort        string      `json:"sort"`
	Limit       int         `json:"limit"`
	LinkTo      string      `json:"link_to"`
	LinkField   string      `json:"link_field"`
}

// recordPages are the panel's pages a row can open. The model names the
// record's kind and the field with its id; it never writes an address.
var recordPages = map[string]string{
	"contact":        "/contacts/%s",
	"conversation":   "/inbox?c=%s",
	"campaign":       "/campaigns/%s",
	"template":       "/templates/%s",
	"offer":          "/templates/offers?id=%s",
	"automation":     "/automations/%s",
	"ai_profile":     "/ai-profiles/%s",
	"ticket":         "/tickets/%s",
	"support_ticket": "/support/%s",
	"extension":      "/market/%s",
}

var extensionKey = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,63}$`)

func recordPage(kind, id string) string {
	page := recordPages[kind]
	if kind == "extension" {
		if !extensionKey.MatchString(id) {
			return ""
		}
		return fmt.Sprintf(page, id)
	}
	u, err := uuid.Parse(id)
	if page == "" || err != nil {
		return ""
	}
	return fmt.Sprintf(page, u)
}

func buildTable(raw json.RawMessage, res results) (*Table, error) {
	var a tableArgs
	if err := json.Unmarshal(raw, &a); err != nil {
		return nil, refuse("VALIDATION_ERROR", "The arguments do not match the tool's schema")
	}
	t := &Table{}
	var err error
	if t.Title, err = text("the title", a.Title, maxTitleRunes, true); err != nil {
		return nil, err
	}
	if t.Description, err = text("the description", a.Description, maxNoteRunes, false); err != nil {
		return nil, err
	}
	if len(a.Columns) == 0 || len(a.Columns) > maxColumns {
		return nil, refuse("VALIDATION_ERROR", "Give 1 to %d columns", maxColumns)
	}
	if a.LinkTo != "" && (recordPages[a.LinkTo] == "" || a.LinkField == "") {
		return nil, refuse("VALIDATION_ERROR", "link_to names a kind of record and link_field the field with its id")
	}
	if !slices.Contains([]string{"", "none", "asc", "desc"}, a.Sort) || a.Limit < 0 || a.SortColumn < 0 || a.SortColumn >= len(a.Columns) {
		return nil, refuse("VALIDATION_ERROR", "sort is none, asc or desc; sort_column is a column's position from 0; limit is positive")
	}
	rows, partial, err := res.rows(a.Sources)
	if err != nil {
		return nil, err
	}
	t.Partial = partial
	t.Rows = make([]TableRow, len(rows))
	for _, col := range a.Columns {
		if err := t.fill(col, rows); err != nil {
			return nil, err
		}
	}
	if a.LinkTo != "" {
		linked := false
		for i, r := range rows {
			if id, ok := word(r, a.LinkField); ok {
				t.Rows[i].Href = recordPage(a.LinkTo, id)
				linked = linked || t.Rows[i].Href != ""
			}
		}
		if !linked {
			return nil, refuse("UNKNOWN_FIELD", "No id of a %s in %s; the items have: %s", a.LinkTo, quote(a.LinkField), fieldsOf(rows[0].value))
		}
	}
	if a.Sort == "asc" || a.Sort == "desc" {
		slices.SortStableFunc(t.Rows, func(x, y TableRow) int {
			return compareCells(x.Cells[a.SortColumn], y.Cells[a.SortColumn], a.Sort == "desc")
		})
	}
	if a.Limit > 0 && a.Limit < len(t.Rows) {
		t.Rows = t.Rows[:a.Limit]
	}
	if len(t.Rows) > maxTableRows {
		return nil, refuse("TOO_MANY", "%d rows; at most %d: use sort and limit", len(t.Rows), maxTableRows)
	}
	return t, nil
}

// fill adds a column's cells to the rows.
func (t *Table) fill(col columnArg, rows []row) error {
	label, err := text("the column's label", col.Label, maxLabelRunes, true)
	if err != nil {
		return err
	}
	if col.Field == "" {
		return refuse("VALIDATION_ERROR", "Name the field of the column %s", quote(label))
	}
	if col.Kind == "" {
		col.Kind = "text"
	}
	kind, numeric := numericKinds[col.Kind]
	if !numeric && !slices.Contains(textKinds, col.Kind) {
		return refuse("VALIDATION_ERROR", "The kind %s is unknown", quote(col.Kind))
	}
	out := TableColumn{Label: label, Kind: col.Kind}
	if numeric {
		out.Kind = kind.shown
		if col.DivideBy != "" && out.Kind == "number" {
			out.Kind = "ratio"
		}
		if out.Kind == "money" {
			if out.Currency, err = currencyOf(rows, col.Currency); err != nil {
				return err
			}
		}
	}
	found := false
	for i, r := range rows {
		var cell any
		switch {
		case numeric:
			v, seen, err := measure([]row{r}, measureArg{Field: col.Field, DivideBy: col.DivideBy})
			if err != nil {
				return err
			}
			found = found || seen
			if v != nil {
				cell = *v / kind.scale
			}
		case col.Kind == "boolean":
			v, seen := lookup(r.value, col.Field)
			found = found || seen
			if b, ok := v.(bool); ok {
				cell = b
			} else if v != nil {
				return refuse("VALIDATION_ERROR", "The field %s is not yes or no", quote(col.Field))
			}
		default:
			v, seen := word(r, col.Field)
			found = found || seen
			if v != "" {
				cell = v
			}
		}
		t.Rows[i].Cells = append(t.Rows[i].Cells, cell)
	}
	if !found {
		return refuse("UNKNOWN_FIELD", "The items have no %s; they have: %s", quote(col.Field), fieldsOf(rows[0].value))
	}
	t.Columns = append(t.Columns, out)
	return nil
}

func compareCells(x, y any, desc bool) int {
	fx, okx := x.(float64)
	fy, oky := y.(float64)
	if okx || oky {
		var px, py *float64
		if okx {
			px = &fx
		}
		if oky {
			py = &fy
		}
		return compareFigures(px, py, desc)
	}
	switch {
	case x == nil && y == nil:
		return 0
	case x == nil:
		return 1
	case y == nil:
		return -1
	}
	c := strings.Compare(strings.ToLower(fmt.Sprint(x)), strings.ToLower(fmt.Sprint(y)))
	if desc {
		return -c
	}
	return c
}

// ── ask_member ────────────────────────────────────────────────────────────

type questionArgs struct {
	Kind    string `json:"kind"`
	Text    string `json:"question"`
	Options []struct {
		Label       string `json:"label"`
		Description string `json:"description"`
		Icon        string `json:"icon"`
	} `json:"options"`
	AllowOther bool `json:"allow_other"`
}

func buildQuestion(raw json.RawMessage) (*Question, error) {
	var a questionArgs
	if err := json.Unmarshal(raw, &a); err != nil {
		return nil, refuse("VALIDATION_ERROR", "The arguments do not match the tool's schema")
	}
	if !slices.Contains([]string{"single", "multiple", "buttons"}, a.Kind) {
		return nil, refuse("VALIDATION_ERROR", "kind is single, multiple or buttons")
	}
	q := &Question{Kind: a.Kind, AllowOther: a.AllowOther, State: QuestionOpen}
	var err error
	if q.Text, err = text("the question", a.Text, maxNoteRunes, true); err != nil {
		return nil, err
	}
	if len(a.Options) < minOptions || len(a.Options) > maxOptions {
		return nil, refuse("VALIDATION_ERROR", "Give %d to %d options", minOptions, maxOptions)
	}
	seen := map[string]bool{}
	for i, o := range a.Options {
		opt := QuestionOption{ID: strconv.Itoa(i + 1)}
		if opt.Label, err = text("the option", o.Label, maxLabelRunes, true); err != nil {
			return nil, err
		}
		if opt.Description, err = text("the option's description", o.Description, maxNoteRunes, false); err != nil {
			return nil, err
		}
		if seen[opt.Label] {
			return nil, refuse("VALIDATION_ERROR", "Two options are called %s", quote(opt.Label))
		}
		seen[opt.Label] = true
		if slices.Contains(Icons, o.Icon) {
			opt.Icon = o.Icon
		}
		q.Options = append(q.Options, opt)
	}
	return q, nil
}

// ── The display tools for the model ───────────────────────────────────────

func obj(required []string, props map[string]any) map[string]any {
	return map[string]any{"type": "object", "additionalProperties": false, "required": required, "properties": props}
}

func str(desc string) map[string]any {
	return map[string]any{"type": "string", "description": desc}
}

func enum(desc string, values ...string) map[string]any {
	return map[string]any{"type": "string", "enum": values, "description": desc}
}

func list(limit int, desc string, item any) map[string]any {
	return map[string]any{"type": "array", "minItems": 1, "maxItems": limit, "description": desc, "items": item}
}

const fieldHelp = "Path of the field inside an item, e.g. name, counts.sent, costs.0.amount or rates[key=read].value."

// displayTools are offered beside the member's catalogue tools; charts and
// tables only when there are tools whose answers they could show.
func displayTools(withData bool) []ai.Tool {
	question := ai.Tool{Name: toolQuestion,
		Description: "Ask the member one question with choices, when the answer decides what you do next. Your turn ends with it: their answer comes as their next message. Never use it to approve a change; tools that change something ask with their own card.",
		Parameters: obj([]string{"kind", "question", "options"}, map[string]any{
			"kind":     enum("single: one of a few; multiple: any number; buttons: short answers, sent with one tap", "single", "multiple", "buttons"),
			"question": str("The question, in the member's language."),
			"options": map[string]any{"type": "array", "minItems": minOptions, "maxItems": maxOptions,
				"items": obj([]string{"label"}, map[string]any{"label": str("Short choice."), "description": str("One line that explains it."),
					"icon": enum("Icon that fits the choice.", Icons...)})},
			"allow_other": map[string]any{"type": "boolean", "description": "Also let them write something else."},
		})}
	if !withData {
		return []ai.Tool{question}
	}
	sources := list(maxSources, "Finished tool calls of this chat to read. Call the tool first.", obj([]string{"tool"}, map[string]any{
		"tool":  str("Name of the tool that was called, e.g. list_campaigns. Its newest call is read."),
		"path":  str("Path of the list (or the one record) in its answer. Default: data."),
		"label": str("What this source is called, when several are compared."),
		"with": map[string]any{"type": "array", "description": "Arguments the call had, to tell several calls of the same tool apart.",
			"items": obj([]string{"name", "value"}, map[string]any{"name": str("Argument, e.g. campaignId."), "value": str("Its value.")})},
	}))
	sort := enum("Order by value.", "none", "asc", "desc")
	limit := map[string]any{"type": "integer", "minimum": 1, "description": "Show only the first items after sorting."}
	measureProps := map[string]any{"label": str("Name shown to the member."), "field": str(fieldHelp),
		"divide_by": str("Field to divide by, for a share.")}
	seriesProps := map[string]any{"label": measureProps["label"], "field": measureProps["field"], "divide_by": measureProps["divide_by"],
		"aggregate": enum("Combine the items of the same category.", "sum", "average", "count")}
	units := []string{"number", "ratio", "percent", "basis_points", "money", "money_micros"}
	const unitHelp = "What the field holds: ratio is 0–1, percent 0–100, basis_points 0–10000, money_micros millionths of the currency."
	return []ai.Tool{
		{Name: toolChart,
			Description: "Show the member a chart filled from the answers of tools you called in this chat. You name tools and fields; the values are filled in for you, so never write figures in titles or labels. Use category and series for a list, or points for several fields of one record. line for change over time, bar to compare, stacked_bar for parts per category, donut for the parts of one whole.",
			Parameters: obj([]string{"type", "title", "sources"}, map[string]any{
				"type": enum("", "line", "bar", "stacked_bar", "donut"), "title": str("Short title."), "description": str("One line on what it shows."),
				"sources": sources, "category": str("Field that names each item, or $source for the source's label. " + fieldHelp),
				"category_kind": enum("How categories are written.", "text", "status", "date", "datetime"),
				"series":        list(maxSeries, "One or more measures on the same scale.", obj([]string{"label"}, seriesProps)),
				"points":        list(maxPoints, "Instead of category and series: fields of one record, a bar or part each.", obj([]string{"label", "field"}, measureProps)),
				"unit":          enum(unitHelp, units...), "currency_field": str("For money: the field with the currency."), "sort": sort, "limit": limit,
			})},
		{Name: toolTable,
			Description: "Show the member a table they can sort and search, filled from the answers of tools you called in this chat. You name tools and fields; the values are filled in for you. Use it for more than a handful of rows; a short markdown table is fine for less.",
			Parameters: obj([]string{"title", "sources", "columns"}, map[string]any{
				"title": str("Short title."), "description": str("One line on what it shows."), "sources": sources,
				"columns": list(maxColumns, "The columns, in order.", obj([]string{"label", "field", "kind"}, map[string]any{
					"label": str("Heading."), "field": str("$source for the source's label. " + fieldHelp),
					"kind":      enum(unitHelp+" status is a state such as APPROVED.", append(slices.Clone(textKinds), units...)...),
					"divide_by": str("Field to divide by, for a share."), "currency_field": str("For money: the field with the currency.")})),
				"sort": sort, "sort_column": map[string]any{"type": "integer", "minimum": 0, "description": "Position of the column to sort by, from 0."}, "limit": limit,
				"link_to":    enum("Kind of record a row opens in the panel.", "contact", "conversation", "campaign", "template", "offer", "automation", "ai_profile", "ticket", "support_ticket", "extension"),
				"link_field": str("Field with that record's id (the key of an extension)."),
			})},
		question,
	}
}

// show runs a display tool: it fills the part's view, or tells the model
// why nothing is shown.
func show(p *Part, res results) {
	var v View
	var err error
	out := map[string]any{"ok": true}
	switch p.Name {
	case toolChart:
		if v.Chart, err = buildChart(p.Args, res); err == nil {
			out["shown"] = "The member sees the chart. Do not repeat every figure."
			out["partial"], out["categories"] = v.Chart.Partial, len(v.Chart.Categories)
			out["first"] = v.Chart.preview()
		}
	case toolTable:
		if v.Table, err = buildTable(p.Args, res); err == nil {
			out["shown"] = "The member sees the table. Do not repeat it in text."
			out["partial"], out["rows"] = v.Table.Partial, len(v.Table.Rows)
			out["first"] = v.Table.Rows[:min(previewRows, len(v.Table.Rows))]
		}
	case toolQuestion:
		if v.Question, err = buildQuestion(p.Args); err == nil {
			out["shown"] = "The member sees the question; the answer is their next message."
		}
	}
	if err != nil {
		code, msg := "VALIDATION_ERROR", err.Error()
		if d, ok := err.(*displayError); ok { //nolint:errorlint // never wrapped
			code, msg = d.code, d.message
		}
		p.State, p.Result = StateError, errorJSON(code, msg)
		return
	}
	b, _ := json.Marshal(out)
	p.State, p.Result, p.View = StateDone, string(b), &v
}

// preview is what the model reads back of a chart, to describe it rightly.
func (c *Chart) preview() []map[string]any {
	var out []map[string]any
	for i := range c.Categories[:min(previewRows, len(c.Categories))] {
		m := map[string]any{"category": c.Categories[i]}
		for _, s := range c.Series {
			m[s.Label] = s.Values[i]
		}
		out = append(out, m)
	}
	return out
}

// ── For apps that cannot draw a view ──────────────────────────────────────

// fallback writes a view as markdown: mobile apps from before the display
// tools show a part's text and skip what they do not know.
func (v *View) fallback() string {
	var b strings.Builder
	line := func(cells []string) {
		for i := range cells {
			cells[i] = plain(cells[i])
		}
		b.WriteString("| " + strings.Join(cells, " | ") + " |\n")
	}
	head := func(title string, cols []string) {
		b.WriteString("**" + plain(title) + "**\n\n")
		n := len(cols)
		line(cols)
		b.WriteString("|" + strings.Repeat(" --- |", n) + "\n")
	}
	switch {
	case v.Chart != nil:
		c := v.Chart
		cols := []string{" "}
		for _, s := range c.Series {
			cols = append(cols, s.Label)
		}
		head(c.Title, cols)
		for i, name := range c.Categories[:min(fallbackRows, len(c.Categories))] {
			cells := []string{name}
			for _, s := range c.Series {
				var x any
				if s.Values[i] != nil {
					x = *s.Values[i]
				}
				cells = append(cells, cellText(x, c.Unit, c.Currency))
			}
			line(cells)
		}
		if len(c.Categories) > fallbackRows {
			b.WriteString("\n…\n")
		}
	case v.Table != nil:
		t := v.Table
		var cols []string
		for _, c := range t.Columns {
			cols = append(cols, c.Label)
		}
		head(t.Title, cols)
		for _, r := range t.Rows[:min(fallbackRows, len(t.Rows))] {
			var cells []string
			for i, x := range r.Cells {
				cells = append(cells, cellText(x, t.Columns[i].Kind, t.Columns[i].Currency))
			}
			line(cells)
		}
		if len(t.Rows) > fallbackRows {
			b.WriteString("\n…\n")
		}
	case v.File != nil:
		b.WriteString("**" + plain(v.File.Name) + "**\n")
	case v.Question != nil:
		b.WriteString("**" + plain(v.Question.Text) + "**\n\n")
		for _, o := range v.Question.Options {
			b.WriteString("- " + plain(o.Label) + "\n")
		}
	}
	return b.String()
}

func cellText(x any, kind, currency string) string {
	switch v := x.(type) {
	case nil:
		return "—"
	case float64:
		switch kind {
		case "ratio":
			return strconv.FormatFloat(math.Round(v*1000)/10, 'f', -1, 64) + "%"
		case "money":
			return strings.TrimSpace(strconv.FormatFloat(math.Round(v*10_000)/10_000, 'f', -1, 64) + " " + currency)
		}
		return strconv.FormatFloat(math.Round(v*1000)/1000, 'f', -1, 64)
	case bool:
		if v {
			return "✓"
		}
		return "✗"
	case string:
		if kind == "date" || kind == "datetime" {
			if t, err := time.Parse(time.RFC3339, v); err == nil {
				if kind == "date" {
					return t.Format(time.DateOnly)
				}
				return t.UTC().Format("2006-01-02 15:04") + " UTC"
			}
		}
		return v
	}
	return fmt.Sprint(x)
}

// plain keeps a customer's or the model's words from being read as
// markdown (links, emphasis, table cells).
func plain(s string) string {
	return strings.NewReplacer("|", "¦", "[", "(", "]", ")", "*", "∗", "_", " ", "`", "'", "<", "‹", ">", "›", "~", "-", "://", ": //").Replace(s)
}
