//go:build integration

package app

import (
	"bytes"
	"context"
	"encoding/csv"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/ledongthuc/pdf"
	"github.com/xuri/excelize/v2"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
)

// ranCampaign writes a finished campaign to the contacts with the numbers
// from+1 … from+n of the prefix. Of them, sent got it, read read it after 30
// minutes, early replied after 50 minutes and late after 30 hours; the rest
// failed. Every sent message cost 0.01.
type ranCampaign struct {
	name, status            string
	started                 time.Duration // ago
	prefix                  string
	from, n                 int
	sent, read, early, late int
	currency                string
}

func (h *harness) ran(c ranCampaign) string {
	h.t.Helper()
	ctx := h.ctx()
	if c.status == "" {
		c.status = "completed"
	}
	if c.currency == "" {
		c.currency = "USD"
	}
	start := time.Now().Add(-c.started)
	var id string
	if err := h.pool.QueryRow(ctx, `INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, audience, started_at, finished_at)
		SELECT $1, $2, id, 'order_update', 'en', '{"all":true}', $3::timestamptz, $3::timestamptz + interval '10 minutes' FROM phone_numbers LIMIT 1 RETURNING id`,
		c.name, c.status, start).Scan(&id); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.pool.Exec(ctx, `
		INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164, state, msg_status, attempted_at, sent_at, delivered_at, read_at, replied_at,
			reaction, reaction_source, reaction_at, failed_at, error_code, failure_class, cost_amount, cost_currency)
		SELECT $1, c.id, c.phone_e164, 'queued', CASE WHEN i <= $5::int THEN 'read' WHEN i <= $4::int THEN 'delivered' ELSE 'failed' END,
			$2::timestamptz, CASE WHEN i <= $4::int THEN $2::timestamptz END, CASE WHEN i <= $4::int THEN $2::timestamptz + interval '1 minute' END,
			CASE WHEN i <= $5::int THEN $2::timestamptz + interval '30 minutes' END,
			CASE WHEN i <= $6::int THEN $2::timestamptz + interval '50 minutes' WHEN i <= $6::int + $7::int THEN $2::timestamptz + interval '30 hours' END,
			CASE WHEN i <= $6::int THEN 'positive' END, CASE WHEN i <= $6::int THEN 'quick_reply' END, CASE WHEN i <= $6::int THEN $2::timestamptz + interval '50 minutes' END,
			CASE WHEN i > $4::int THEN $2::timestamptz END, CASE WHEN i > $4::int THEN '131026' END, CASE WHEN i > $4::int THEN 'undeliverable' END,
			CASE WHEN i <= $4::int THEN 0.01 END, CASE WHEN i <= $4::int THEN $8::text END
		FROM (SELECT id, phone_e164, row_number() OVER (ORDER BY phone_e164) AS i FROM contacts
			WHERE phone_e164 > $3::text || lpad(($9::int)::text, 8, '0') AND phone_e164 <= $3::text || lpad(($9::int + $10::int)::text, 8, '0')) c`,
		id, start, c.prefix, c.sent, c.read, c.early, c.late, c.currency, c.from, c.n); err != nil {
		h.t.Fatal(err)
	}
	if _, err := h.pool.Exec(ctx, "SELECT campaign_counters_recompute($1)", id); err != nil {
		h.t.Fatal(err)
	}
	return id
}

func (h *harness) label(token, name, group string) string {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/campaign-labels", token: token, body: map[string]any{"name": name, "group": group, "color": "blue"}})
	h.expect(r, 201, "")
	return r.data()["id"].(string)
}

func (h *harness) assign(token string, campaigns, add, remove []string) float64 {
	h.t.Helper()
	body := map[string]any{"campaign_ids": campaigns}
	if add != nil {
		body["add"] = add
	}
	if remove != nil {
		body["remove"] = remove
	}
	r := h.do(call{method: "POST", path: "/api/v1/campaign-labels/assign", token: token, body: body})
	h.expect(r, 200, "")
	return r.data()["changed"].(float64)
}

func (h *harness) compare(token, query string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/compare?" + query, token: token})
	h.expect(r, 200, "")
	return r.data()
}

func (h *harness) listed(token, query string) []string {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/campaigns?" + query, token: token})
	h.expect(r, 200, "")
	var out []string
	for _, c := range r.list() {
		out = append(out, c.(map[string]any)["name"].(string))
	}
	slices.Sort(out)
	return out
}

func rateIn(column any, key string) (count, of float64) {
	for _, r := range column.(map[string]any)["figures"].(map[string]any)["rates"].([]any) {
		if m := r.(map[string]any); m["key"] == key {
			return m["count"].(float64), m["of"].(float64)
		}
	}
	return -1, -1
}

func TestCampaignLabels(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	ctx := h.ctx()
	h.seedTagged(4, "+90581", "labels")
	price, plain := h.label(token, "Fiyatlı", "Fiyat"), h.label(token, "Fiyatsız", "Fiyat")
	old := h.label(token, "Eski", "")

	// The same name in other letters is the same label.
	r := h.do(call{method: "POST", path: "/api/v1/campaign-labels", token: token, body: map[string]any{"name": "  FİYATLI "}})
	h.expect(r, 201, "")
	if r.data()["id"] != price || r.data()["name"] != "Fiyatlı" {
		t.Fatalf("a second label: %s", r.raw)
	}

	// Every status can be labelled; nothing else about the campaign changes.
	var all []string
	for _, st := range []string{"draft", "scheduled", "running", "paused", "completed", "cancelled", "failed"} {
		all = append(all, h.ran(ranCampaign{name: "K " + st, status: st, started: 100 * time.Hour, prefix: "+90581", n: 4, sent: 3}))
	}
	snapshot := func() (s string) {
		if err := h.pool.QueryRow(ctx, "SELECT string_agg(to_jsonb(c)::text, '' ORDER BY id) FROM campaigns c").Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	before := snapshot()
	if n := h.assign(token, all, []string{price, old}, nil); n != 14 {
		t.Fatalf("%v labels added, want 2 on each of 7", n)
	}
	for _, id := range all {
		r := h.do(call{method: "PUT", path: "/api/v1/campaigns/" + id + "/labels", token: token, body: map[string]any{"label_ids": []string{price, plain}}})
		h.expect(r, 200, "")
		if got := r.data()["labels"].([]any); len(got) != 2 || got[0].(map[string]any)["group"] != "Fiyat" {
			t.Fatalf("labels %s", r.raw)
		}
	}
	if snapshot() != before {
		t.Fatal("labelling changed a campaign")
	}
	h.expect(h.do(call{method: "PUT", path: "/api/v1/campaigns/" + all[0] + "/labels", token: token, body: map[string]any{"label_ids": []string{uuid.NewString()}}}), 422, "VALIDATION_ERROR")

	// The list: any, all, none, with the other filters and the text.
	h.assign(token, all[4:5], []string{old}, []string{plain})
	h.assign(token, all[5:], nil, []string{price, plain})
	for _, tc := range []struct {
		query string
		want  []string
	}{
		{"label_ids=" + old + "," + plain, []string{"K completed", "K draft", "K paused", "K running", "K scheduled"}},
		{"label_ids=" + old + "," + price + "&label_match=all", []string{"K completed"}},
		{"label_match=none", []string{"K cancelled", "K failed"}},
		{"label_match=none&status=failed", []string{"K failed"}},
		{"label_ids=" + price + "&status=paused", []string{"K paused"}},
		{"q=eski", []string{"K completed"}},
		{"q=" + url.QueryEscape("fıyatsız"), []string{"K draft", "K paused", "K running", "K scheduled"}},
		{"q=canc", []string{"K cancelled"}},
		{"q=%25", nil},
	} {
		if got := h.listed(token, tc.query); !slices.Equal(got, tc.want) {
			t.Errorf("%s: %v, want %v", tc.query, got, tc.want)
		}
	}

	// Rename, merge and delete; the counts say how many campaigns it touches.
	r = h.do(call{method: "PATCH", path: "/api/v1/campaign-labels/" + old, token: token, body: map[string]any{"name": "fiyatsız"}})
	h.expect(r, 409, "LABEL_EXISTS")
	r = h.do(call{method: "PATCH", path: "/api/v1/campaign-labels/" + old, token: token, body: map[string]any{"name": "Yaz", "color": "green", "group": "Dönem"}})
	h.expect(r, 200, "")
	if r.data()["campaigns"] != float64(1) || r.data()["color"] != "green" || r.data()["group"] != "Dönem" {
		t.Fatalf("updated %s", r.raw)
	}
	r = h.do(call{method: "POST", path: "/api/v1/campaign-labels/" + old + "/merge", token: token, body: map[string]any{"into_label_id": plain}})
	h.expect(r, 200, "")
	if r.data()["campaigns"] != float64(5) {
		t.Fatalf("merged %s", r.raw)
	}
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/campaign-labels/" + old, token: token}), 404, "NOT_FOUND")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/campaign-labels/" + plain, token: token}), 204, "")
	if got := h.listed(token, "label_ids="+plain); len(got) != 0 {
		t.Fatalf("campaigns of a deleted label: %v", got)
	}
	for _, a := range []string{"campaign_label.create", "campaign_label.update", "campaign_label.merge", "campaign_label.delete", "campaign.labels_set", "campaign.labels_assign"} {
		if h.count("SELECT count(*) FROM audit_logs WHERE action = $1", a) == 0 {
			t.Errorf("no audit entry %s", a)
		}
	}

	// A new campaign and a changed draft take labels.
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"all": true}, "label_ids": []string{price}})
	r = h.do(call{method: "GET", path: "/api/v1/campaigns/" + id, token: token})
	if len(r.data()["labels"].([]any)) != 1 {
		t.Fatalf("a new campaign's labels %s", r.raw)
	}

	// Labels follow the campaigns' own permissions.
	agent, _ := h.invite(token, "reader@example.com", "agent")
	h.expect(h.do(call{method: "GET", path: "/api/v1/campaign-labels", token: agent}), 403, "FORBIDDEN")
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaign-labels", token: agent, body: map[string]any{"name": "x"}}), 403, "FORBIDDEN")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/campaigns/" + id + "/labels", token: agent, body: map[string]any{"label_ids": []string{}}}), 403, "FORBIDDEN")

	// Another workspace sees and changes nothing of it.
	other := h.tenant("other-labels")
	stranger := other.setupOwnerAs("owner@other-labels.test")
	r = other.do(call{method: "GET", path: "/api/v1/campaign-labels", token: stranger})
	other.expect(r, 200, "")
	if len(r.list()) != 0 {
		t.Fatalf("another workspace's labels: %s", r.raw)
	}
	other.expect(other.do(call{method: "PATCH", path: "/api/v1/campaign-labels/" + price, token: stranger, body: map[string]any{"name": "x"}}), 404, "NOT_FOUND")
	other.expect(other.do(call{method: "GET", path: "/api/v1/campaigns/compare?label_ids=" + price, token: stranger}), 404, "NOT_FOUND")
	r = other.do(call{method: "GET", path: "/api/v1/campaigns/compare?campaign_ids=" + all[4] + "," + all[5], token: stranger})
	other.expect(r, 200, "")
	if len(r.data()["columns"].([]any)) != 0 || r.data()["left_out"] != float64(2) {
		t.Fatalf("another workspace's campaigns: %s", r.raw)
	}
}

func TestCompareCampaignsAndExports(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	ctx := h.ctx()
	h.seedTagged(3000, "+90582", "people")
	priced, plain, life := h.label(token, "Fiyatlı", "Fiyat"), h.label(token, "=Fiyatsız ğüşıöç", "Fiyat"), h.label(token, "Ömür boyu", "Teklif")
	day := 24 * time.Hour
	a1 := h.ran(ranCampaign{name: "A1", started: 10 * day, prefix: "+90582", n: 1000, sent: 900, read: 500, early: 30, late: 15})
	a2 := h.ran(ranCampaign{name: "A2", started: 8 * day, prefix: "+90582", from: 1000, n: 200, sent: 200, read: 100, early: 8, late: 0})
	b1 := h.ran(ranCampaign{name: "B1", started: 9 * day, prefix: "+90582", from: 1100, n: 1000, sent: 1000, read: 600, early: 110, late: 20})
	young := h.ran(ranCampaign{name: "B2", started: 5 * time.Hour, prefix: "+90582", from: 2200, n: 100, sent: 100, read: 50, early: 90})
	other := h.ran(ranCampaign{name: "C", started: 9 * day, prefix: "+90582", from: 2300, n: 100, sent: 100, currency: "TRY"})
	h.assign(token, []string{a1, a2}, []string{priced, life}, nil)
	h.assign(token, []string{b1, young}, []string{plain, life}, nil)
	h.assign(token, []string{other}, []string{plain}, nil)

	labels := "label_ids=" + priced + "," + plain
	c := h.compare(token, labels+"&within="+life+"&window_hours=24&tz=Europe/Istanbul")
	cols := c["columns"].([]any)
	// Rates come from the summed counts: 38 of 1,100, not the mean of two rates.
	if n, of := rateIn(cols[0], "reply"); n != 38 || of != 1100 {
		t.Errorf("replies within a day %v of %v, want 38 of 1100", n, of)
	}
	if n, of := rateIn(cols[1], "reply"); n != 110 || of != 1000 {
		t.Errorf("replies within a day %v of %v, want 110 of 1000", n, of)
	}
	if w := cols[1].(map[string]any)["waiting_ids"].([]any); len(w) != 1 || w[0] != young {
		t.Errorf("the young campaign waits: %v", w)
	}
	if c["people"] != float64(2000) || c["in_several"] != float64(100) {
		t.Errorf("people %v, in several %v; want 2000 and 100", c["people"], c["in_several"])
	}
	verdicts := map[string]string{}
	for _, x := range c["chances"].([]any) {
		m := x.(map[string]any)
		verdicts[m["metric"].(string)] = m["verdict"].(string)
	}
	if v := verdicts["reply"]; v != campaigns.VerdictFewCampaigns {
		t.Errorf("reply difference %q", v)
	}
	if cost := cols[0].(map[string]any)["figures"].(map[string]any)["costs"].([]any)[0].(map[string]any); cost["amount"] != "11.000000" && cost["amount"] != "11" {
		t.Errorf("cost %v", cost)
	}
	// Equal time: later replies count once the window is longer, and an hour
	// counts what came in the first hour.
	for window, want := range map[string]float64{"1": 38, "72": 53, "0": 53} {
		if n, _ := rateIn(h.compare(token, labels+"&window_hours="+window)["columns"].([]any)[0], "reply"); n != want {
			t.Errorf("window %s: %v replies, want %v", window, n, want)
		}
	}
	// Two currencies are never added up.
	if costs := h.compare(token, labels+"&window_hours=24")["columns"].([]any)[1].(map[string]any)["figures"].(map[string]any)["costs"].([]any); len(costs) != 2 {
		t.Errorf("costs %v, want one per currency", costs)
	}
	// The kept results follow a change of the counters.
	if _, err := h.pool.Exec(ctx, `UPDATE campaign_recipients SET replied_at = sent_at + interval '10 minutes'
		WHERE id = (SELECT id FROM campaign_recipients WHERE campaign_id = $1 AND sent_at IS NOT NULL AND replied_at IS NULL LIMIT 1)`, a1); err != nil {
		t.Fatal(err)
	}
	if n, _ := rateIn(h.compare(token, labels+"&window_hours=24")["columns"].([]any)[0], "reply"); n != 39 {
		t.Errorf("after a new reply %v, want 39", n)
	}
	// Campaigns side by side, in the asked order.
	c = h.compare(token, "campaign_ids="+b1+","+a1+","+uuid.NewString())
	if cols = c["columns"].([]any); len(cols) != 2 || cols[0].(map[string]any)["name"] != "B1" || c["left_out"] != float64(1) {
		t.Errorf("campaigns %v", c["columns"])
	}
	for _, q := range []string{"", "window_hours=24", "campaign_ids=" + a1 + "&label_ids=" + priced, "campaign_ids=" + a1 + "&within=" + life,
		"campaign_ids=" + a1[:35], labels + "&tz=Nowhere/Land"} {
		if r := h.do(call{method: "GET", path: "/api/v1/campaigns/compare?" + q, token: token}); r.status != 400 && r.status != 422 {
			t.Errorf("%q: %d", q, r.status)
		}
	}

	// Files: what the screen says, in the member's language.
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/settings", token: token, body: map[string]any{"organization_name": "Örnek Çiçekçilik"}}), 200, "")
	export := func(token string, body map[string]any) (string, []byte) {
		t.Helper()
		r := h.do(call{method: "POST", path: "/api/v1/campaigns/compare/exports", token: token, body: body})
		h.expect(r, 202, "")
		id := r.data()["id"].(string)
		if err := h.svc.campaigns.RunComparisonExport(ctx, uuid.MustParse(id)); err != nil {
			t.Fatal(err)
		}
		code, _, raw := h.downloadAs(token, "/api/v1/campaigns/compare/exports/"+id+"/download")
		if code != 200 {
			t.Fatalf("download %d %s", code, raw)
		}
		return id, raw
	}
	sel := func(format string) map[string]any {
		return map[string]any{"label_ids": []string{priced, plain}, "within": []string{life}, "window_hours": 24, "format": format, "locale": "tr", "timezone": "Europe/Istanbul"}
	}
	id, raw := export(token, sel("xlsx"))
	f, err := excelize.OpenReader(bytes.NewReader(raw))
	if err != nil {
		t.Fatal(err)
	}
	rows, _ := f.GetRows("Gruplar", excelize.Options{RawCellValue: true})
	if len(rows) != 3 || rows[2][0] != "=Fiyatsız ğüşıöç" {
		t.Fatalf("groups %v", rows)
	}
	at := slices.Index(rows[0], "Cevap veren")
	if rows[1][at] != "39" || rows[2][at] != "110" {
		t.Errorf("replies in the file %q and %q, want 39 and 110", rows[1][at], rows[2][at])
	}
	if fx, _ := f.GetCellFormula("Gruplar", "A3"); fx != "" {
		t.Errorf("a formula: %q", fx)
	}
	for _, sheet := range f.GetSheetList() {
		rows, _ := f.GetRows(sheet)
		for _, r := range rows {
			if strings.Contains(strings.Join(r, " "), "90582") {
				t.Errorf("%s holds a recipient's number", sheet)
			}
		}
	}
	_, raw = export(token, sel("csv"))
	cr := csv.NewReader(bytes.NewReader(bytes.TrimPrefix(raw, []byte("\ufeff"))))
	cr.Comma = ';'
	if rows, err := cr.ReadAll(); err != nil || len(rows) != 1+2+4 || rows[2][1] != "'=Fiyatsız ğüşıöç" {
		t.Errorf("csv %v %v", err, rows)
	}
	_, raw = export(token, map[string]any{"campaign_ids": []string{a1}, "format": "pdf", "locale": "tr"})
	p, err := pdf.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatal(err)
	}
	text, _ := p.Page(1).GetPlainText(nil)
	if !strings.Contains(text, "Örnek Çiçekçilik") || !strings.Contains(text, "Kampanya analizi") {
		t.Errorf("the PDF's first page: %s", text)
	}
	// A member's files are their own, and need the right to export.
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/compare/exports", token: token, body: map[string]any{"campaign_ids": []string{uuid.NewString()}, "format": "csv"}}), 409, "COMPARE_EMPTY")
	admin, _ := h.invite(token, "second@example.com", "admin")
	if code, _, _ := h.downloadAs(admin, "/api/v1/campaigns/compare/exports/"+id+"/download"); code != 404 {
		t.Errorf("somebody else's file: %d", code)
	}
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/compare/exports", token: admin})
	h.expect(r, 200, "")
	if len(r.list()) != 0 {
		t.Errorf("somebody else's files: %s", r.raw)
	}
	// Expired files are deleted.
	if _, err := h.pool.Exec(ctx, "UPDATE campaign_comparison_exports SET expires_at = now() - interval '1 hour'"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.svc.campaigns.ReconcileCounters(ctx); err != nil {
		t.Fatal(err)
	}
	if code, _, _ := h.downloadAs(token, "/api/v1/campaigns/compare/exports/"+id+"/download"); code != 409 {
		t.Errorf("an expired file: %d", code)
	}
}

// The comparison stays quick with hundreds of campaigns.
func TestCompareManyCampaigns(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.seedTagged(500, "+90583", "many")
	var l [2]string
	for i := range l {
		l[i] = h.label(token, fmt.Sprintf("Etiket %d", i), "")
	}
	ids := [2][]string{}
	for i := range 300 {
		ids[i%2] = append(ids[i%2], h.ran(ranCampaign{name: fmt.Sprintf("K%d", i), started: time.Duration(100+i) * time.Hour, prefix: "+90583", n: 500, sent: 480, read: 200, early: 20 + 5*(i%2)}))
	}
	for i := range l {
		h.assign(token, ids[i], []string{l[i]}, nil)
	}
	if _, err := h.owner.Exec(h.ctx(), "ANALYZE campaign_recipients, campaigns, campaign_counters, campaign_label_links"); err != nil {
		t.Fatal(err)
	}
	for _, step := range []string{"first", "kept"} {
		start := time.Now()
		c := h.compare(token, "label_ids="+l[0]+","+l[1]+"&window_hours=72")
		took := time.Since(start)
		t.Logf("%s: 300 campaigns with 150,000 recipients in %v", step, took)
		if n, of := rateIn(c["columns"].([]any)[1], "reply"); n != 150*25 || of != 150*480 {
			t.Errorf("%v of %v", n, of)
		}
		if limit := map[string]time.Duration{"first": 20 * time.Second, "kept": 5 * time.Second}[step]; took > limit {
			t.Errorf("%s took %v, more than %v", step, took, limit)
		}
	}
}

// A kept result is used while the campaign's counters say the same, and
// never after they changed: also when the change that began first is
// committed last.
func TestCompareKeepsResultsWhileTrue(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	ctx := h.ctx()
	h.seedTagged(10, "+90584", "kept")
	id := h.ran(ranCampaign{name: "K", started: 100 * time.Hour, prefix: "+90584", n: 10, sent: 10, read: 2})
	read := func() (n float64, at time.Time) {
		t.Helper()
		n, _ = rateIn(h.compare(token, "campaign_ids="+id+"&window_hours=72")["columns"].([]any)[0], "read")
		if err := h.pool.QueryRow(ctx, "SELECT computed_at FROM campaign_result_stats WHERE campaign_id = $1", id).Scan(&at); err != nil {
			t.Fatal(err)
		}
		return n, at
	}
	mark := func(q interface {
		Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
	}) {
		t.Helper()
		if _, err := q.Exec(ctx, `UPDATE campaign_recipients SET msg_status = 'read', read_at = sent_at + interval '1 hour'
			WHERE id = (SELECT id FROM campaign_recipients WHERE campaign_id = $1 AND read_at IS NULL ORDER BY id LIMIT 1)`, id); err != nil {
			t.Fatal(err)
		}
	}
	n, first := read()
	if n != 2 {
		t.Fatalf("%v read, want 2", n)
	}
	// Checking the counters changes no number, so nothing is counted again.
	if _, err := h.pool.Exec(ctx, "SELECT campaign_counters_recompute($1)", id); err != nil {
		t.Fatal(err)
	}
	if n, at := read(); n != 2 || !at.Equal(first) {
		t.Errorf("after a check: %v read, counted again at %v (first %v)", n, at, first)
	}
	early, err := h.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = early.Rollback(ctx) }()
	if _, err := early.Exec(ctx, "SELECT now()"); err != nil {
		t.Fatal(err)
	}
	mark(h.pool)
	if n, _ := read(); n != 3 {
		t.Errorf("%v read after the later transaction, want 3", n)
	}
	mark(early)
	if err := early.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if n, _ := read(); n != 4 {
		t.Errorf("%v read after the earlier transaction was committed last, want 4", n)
	}
	// Moving the differences into the counters' row changes no number.
	_, before := read()
	if _, err := h.pool.Exec(ctx, "SELECT campaign_counters_fold($1)", id); err != nil {
		t.Fatal(err)
	}
	if n, at := read(); n != 4 || !at.Equal(before) {
		t.Errorf("after moving the differences: %v read, counted again at %v (before %v)", n, at, before)
	}
}

// A comparison that takes too long is stopped and says so.
func TestCompareTooSlow(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	ctx := h.ctx()
	h.seedTagged(10, "+90585", "slow")
	id := h.ran(ranCampaign{name: "K", started: 100 * time.Hour, prefix: "+90585", n: 10, sent: 10, read: 2})
	limit := h.svc.campaigns.CompareLimit
	h.svc.campaigns.CompareLimit = 500 * time.Millisecond
	lock, err := h.owner.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = lock.Rollback(ctx) }()
	if _, err := lock.Exec(ctx, "LOCK TABLE campaign_result_stats IN ACCESS EXCLUSIVE MODE"); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "GET", path: "/api/v1/campaigns/compare?campaign_ids=" + id, token: token}), 409, "COMPARE_TOO_SLOW")
	if err := lock.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
	h.svc.campaigns.CompareLimit = limit
	h.compare(token, "campaign_ids="+id)
}
