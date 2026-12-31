package assistant

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/paper"
)

// pagedTools answers a list page by page; big pages are cut.
type pagedTools struct {
	recordingTools
	total, cutAbove int
	args            []map[string]any
	endless         bool
}

func (p *pagedTools) Invoke(_ context.Context, _ *mcp.Tool, args map[string]any) mcp.Outcome {
	p.args = append(p.args, args)
	limit, from := int(args["limit"].(float64)), 0
	if c, ok := args["cursor"].(string); ok {
		_, _ = fmt.Sscan(c, &from)
	}
	if p.cutAbove > 0 && limit > p.cutAbove {
		return mcp.Outcome{Status: 200, Text: "{cut"}
	}
	var items []any
	for i := from; i < min(from+limit, p.total); i++ {
		items = append(items, map[string]any{"name": fmt.Sprintf("=Kişi %d", i+1), "sent": i + 1, "read": i, "cost": "1.25", "currency": "TRY",
			"status": "APPROVED", "created_at": "2026-03-05T21:30:00Z", "tags": []any{map[string]any{"name": "vip"}, map[string]any{"name": "yeni"}}})
	}
	out := map[string]any{"data": items}
	if from+limit < p.total || p.endless {
		out["next_cursor"] = fmt.Sprint(from + limit)
	}
	return mcp.Outcome{Status: 200, Text: "x", Structured: out}
}

const exportCall = `{"format":"xlsx","title":"Şubat gönderimleri","tool":"search_contacts","arguments":{"q":"a","limit":5,"cursor":"9"},"sort":"desc","sort_column":1,
	"columns":[{"label":"Ad","field":"name","kind":"text","total":"count"},{"label":"Gönderilen","field":"sent","kind":"number","total":"sum"},
	{"label":"Okunan","field":"read","kind":"number"},{"label":"Oran","kind":"ratio","formula":{"op":"ratio","of":[2,1]},"total":"average"},
	{"label":"Ücret","field":"cost","kind":"money","currency_field":"currency","total":"sum"},{"label":"Durum","field":"status","kind":"status","names":[{"value":"APPROVED","label":"Onaylı"}]},
	{"label":"Tarih","field":"created_at","kind":"datetime"},{"label":"Etiketler","field":"tags","kind":"text"}]}`

func readExport(t *testing.T, tools *pagedTools, args string) (*export, error) {
	t.Helper()
	h, sess := newHarness(t)
	tools.cat = h.tools.cat
	h.svc.o.Tools = tools
	sess.p.Permissions = append(sess.p.Permissions, "contacts.export")
	slices.Sort(sess.p.Permissions)
	e, err := h.svc.checkExport(sess, json.RawMessage(args))
	if err != nil {
		return nil, err
	}
	e.doc = &paper.Doc{Title: e.a.Title, Lang: "tr", At: time.Now()}
	for first := true; first || e.next != ""; first = false {
		if err := h.svc.page(context.Background(), sess, e); err != nil {
			return e, err
		}
	}
	return e, e.fill()
}

// Every page of the source is read, with the model's filter and the
// server's own paging, and the figures are the source's.
func TestExportReadsEveryPage(t *testing.T) {
	tools := &pagedTools{total: 450, cutAbove: 60}
	e, err := readExport(t, tools, exportCall)
	if err != nil {
		t.Fatal(err)
	}
	if len(e.doc.Rows) != 450 || e.doc.Partial {
		t.Fatalf("%d rows, partial %v", len(e.doc.Rows), e.doc.Partial)
	}
	first := e.doc.Rows[0]
	if first[0] != "=Kişi 450" || first[1] != 450.0 || first[3] != 449.0/450 || first[4] != 1.25 || first[5] != "Onaylı" || first[7] != "vip, yeni" {
		t.Errorf("row %v", first)
	}
	if _, ok := first[6].(time.Time); !ok {
		t.Errorf("date %v", first[6])
	}
	if a := tools.args[0]; a["q"] != "a" || a["cursor"] != nil || a["limit"] == 5.0 {
		t.Errorf("arguments %v", a)
	}
}

func TestExportLimits(t *testing.T) {
	e, err := readExport(t, &pagedTools{total: maxExportRows + 700}, exportCall)
	if err != nil || len(e.doc.Rows) != maxExportRows || !e.doc.Partial {
		t.Fatalf("%d rows, partial %v, %v", len(e.doc.Rows), e.doc.Partial, err)
	}
	e, err = readExport(t, &pagedTools{total: maxPDFRows + 1}, strings.Replace(exportCall, "xlsx", "pdf", 1))
	if err != nil || len(e.doc.Rows) != maxPDFRows || !e.doc.Partial {
		t.Fatalf("pdf: %d rows, partial %v, %v", len(e.doc.Rows), e.doc.Partial, err)
	}
	e, err = readExport(t, &pagedTools{total: 300}, strings.Replace(exportCall, `"sort":"desc"`, `"sort":"desc","limit":10`, 1))
	if err != nil || len(e.doc.Rows) != 10 || e.doc.Partial || e.doc.Rows[0][1] != 300.0 {
		t.Fatalf("the first ten: %d rows, partial %v, %v", len(e.doc.Rows), e.doc.Partial, err)
	}
}

func TestExportRefusals(t *testing.T) {
	change := func(from, to string) string {
		out := strings.Replace(exportCall, from, to, 1)
		if out == exportCall {
			t.Fatalf("nothing to replace: %s", from)
		}
		return out
	}
	for name, c := range map[string]struct{ args, code string }{
		"a changing tool":       {change("search_contacts", "create_contact"), "UNKNOWN_SOURCE"},
		"an unknown tool":       {change("search_contacts", "delete_everything"), "UNKNOWN_SOURCE"},
		"an unknown field":      {change(`"field":"sent"`, `"field":"revenue"`), "UNKNOWN_FIELD"},
		"text as a figure":      {change(`"field":"sent"`, `"field":"name"`), "NOT_A_NUMBER"},
		"a figure of the model": {change(`"label":"Onaylı"`, `"label":"1250 TL"`), "VALIDATION_ERROR"},
		"a free formula":        {change(`"op":"ratio"`, `"op":"WEBSERVICE(\"http://x.example\")"`), "VALIDATION_ERROR"},
		"another format":        {change("xlsx", "xlsm"), "VALIDATION_ERROR"},
	} {
		_, err := readExport(t, &pagedTools{total: 3}, c.args)
		var d *displayError
		if !errors.As(err, &d) || d.code != c.code {
			t.Errorf("%s: %v, want %s", name, err, c.code)
		}
	}
	if _, err := readExport(t, &pagedTools{}, exportCall); codeOf(err) != "NO_ROWS" {
		t.Errorf("no records: %v", err)
	}
	h, sess := newHarness(t)
	sess.p.Permissions = slices.DeleteFunc(sess.p.Permissions, func(p string) bool { return p == "contacts.export" })
	if _, err := h.svc.checkExport(sess, json.RawMessage(exportCall)); codeOf(err) != "EXPORT_FORBIDDEN" {
		t.Errorf("without the permission: %v", err)
	}
}
