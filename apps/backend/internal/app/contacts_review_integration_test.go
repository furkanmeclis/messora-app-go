//go:build integration

package app

import (
	"bytes"
	"net/url"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/xuri/excelize/v2"

	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

func (h *harness) contact(token string, body map[string]any) string {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/contacts", token: token, body: body})
	h.expect(r, 201, "")
	return r.data()["id"].(string)
}

// phones are the numbers of the contacts matching a query of GET /contacts.
func (h *harness) phones(token, query string) string {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/contacts?" + query, token: token})
	h.expect(r, 200, "")
	var out []string
	for _, c := range r.list() {
		out = append(out, c.(map[string]any)["phone"].(string))
	}
	return strings.Join(out, " ")
}

// matching counts the contacts of a segment definition.
func (h *harness) matching(token string, def map[string]any) float64 {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/segments/preview", token: token, body: map[string]any{"definition": def}})
	h.expect(r, 200, "")
	return r.data()["count"].(float64)
}

func (h *harness) runImport(token, id string, body map[string]any) map[string]any {
	h.t.Helper()
	h.expect(h.do(call{method: "POST", path: "/api/v1/contact-imports/" + id + "/start", token: token, body: body}), 202, "")
	if err := h.svc.contacts.Run(h.ctx(), uuid.MustParse(id)); err != nil {
		h.t.Fatal(err)
	}
	return h.do(call{method: "GET", path: "/api/v1/contact-imports/" + id, token: token}).data()
}

// A bulk opt-in never turns a refusal into permission.
func TestBulkOptInKeepsRefusals(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	consent := func(id, category, status string) {
		h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + id + "/consent", token: owner,
			body: map[string]any{"category": category, "status": status}}), 200, "")
	}
	free := h.contact(owner, map[string]any{"phone": "+905550000001"})
	marketing := h.contact(owner, map[string]any{"phone": "+905550000002"})
	consent(marketing, "marketing", "opted_out")
	asked := h.contact(owner, map[string]any{"phone": "+905550000003"})
	consent(asked, "service", "opt_out_requested")
	all := h.contact(owner, map[string]any{"phone": "+905550000004"})
	consent(all, "all", "opted_out")
	stopped := h.contact(owner, map[string]any{"phone": "+905550000005"})
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET meta_marketing_stopped_at = now() WHERE id = $1", stopped); err != nil {
		t.Fatal(err)
	}

	r := h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: owner, body: map[string]any{
		"action": "opt_in", "note": "signed the form in the shop", "filter": map[string]any{}}})
	h.expect(r, 200, "")
	if d := r.data(); d["matched"] != float64(5) || d["affected"] != float64(1) || d["skipped_opted_out"] != float64(4) {
		t.Fatalf("opt_in: %s", r.raw)
	}
	if sk := r.data()["skipped_contacts"].([]any); len(sk) != 4 || sk[0].(map[string]any)["name"] != "+905550000002" || sk[0].(map[string]any)["id"] != marketing {
		t.Fatalf("skipped contacts: %s", r.raw)
	}
	if n := h.count("SELECT count(*) FROM contacts WHERE marketing_consent = 'opted_in' AND service_consent = 'opted_in' AND marketing_consent_reason = 'signed the form in the shop' AND id = '" + free + "'"); n != 1 {
		t.Fatal("the undecided contact was not opted in with its reason")
	}
	if n := h.count("SELECT count(*) FROM consent_events WHERE source = 'bulk' AND note = 'signed the form in the shop'"); n != 1 {
		t.Fatalf("%d consent events, want 1", n)
	}
	// Marketing alone: who refused only service messages is not left out, and
	// their refusal stays.
	r = h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: owner, body: map[string]any{
		"action": "opt_in", "category": "marketing", "note": "newsletter form", "filter": map[string]any{}}})
	h.expect(r, 200, "")
	if d := r.data(); d["affected"] != float64(1) || d["skipped_opted_out"] != float64(3) {
		t.Fatalf("marketing opt_in: %s", r.raw)
	}
	if n := h.count("SELECT count(*) FROM contacts c JOIN consent_events e ON e.contact_id = c.id WHERE c.id = '" + asked + "' AND marketing_consent = 'opted_in' AND service_consent = 'opt_out_requested' AND e.category = 'marketing' AND e.note = 'newsletter form'"); n != 1 {
		t.Fatal("the marketing opt-in changed the wrong category")
	}
	// Opting out of one category after the other ends in the flag for both.
	for i, category := range []string{"marketing", "service"} {
		h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: owner, body: map[string]any{
			"action": "opt_out", "category": category, "ids": []string{free}}}), 200, "")
		if n := h.count("SELECT count(*) FROM contacts WHERE id = '" + free + "' AND opted_out_at IS NOT NULL"); n != i {
			t.Fatalf("opted_out_at after %s: %d", category, n)
		}
	}
	consent(free, "all", "opted_in")
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: owner, body: map[string]any{
		"action": "opt_in", "category": "x", "filter": map[string]any{}}}), 422, "VALIDATION_ERROR")
	// One contact at a time stays possible.
	consent(marketing, "marketing", "opted_in")

	// Who may get marketing, as segment rules.
	for op, want := range map[string]float64{"allowed": 3, "not_allowed": 2} {
		if n := h.matching(owner, map[string]any{"field": "marketing_consent", "operator": op}); n != want {
			t.Errorf("marketing_consent %s: %v, want %v", op, n, want)
		}
	}
	if n := h.matching(owner, map[string]any{"field": "service_consent", "operator": "in", "value": []string{"opted_out", "opt_out_requested"}}); n != 2 {
		t.Errorf("service_consent in: %v", n)
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET marketing_consent = 'opted_in' WHERE id = $1", all); err != nil {
		t.Fatal(err)
	}
	if n := h.matching(owner, map[string]any{"field": "marketing_consent", "operator": "eq", "value": "opted_out"}); n != 1 {
		t.Errorf("legacy opted_out_at does not count as opted_out: %v", n)
	}
}

func TestLocalPhonesAndSearch(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	dogan := h.contact(owner, map[string]any{"phone": "0532 777 10 07", "name": "Doğan İnce", "attributes": map[string]string{"şehir": "İzmir"}, "tags": []string{"Şikayet"}})
	h.contact(owner, map[string]any{"phone": "5324100137", "name": "Ece"})
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905324100137"}}), 409, "CONTACT_EXISTS")
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "0532 41"}}), 422, "VALIDATION_ERROR")
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "05324100138", "email": "mehmet@ornek"}}), 422, "VALIDATION_ERROR")

	for _, q := range []string{"dogan", "INCE", "DOĞAN", "0532 777 10 07", "+90 (532) 777-10-07", "0090532777", "7771007"} {
		if got := h.phones(owner, "q="+url.QueryEscape(q)); got != "+905327771007" {
			t.Errorf("search %q: %q", q, got)
		}
	}
	for _, def := range []map[string]any{
		{"field": "attr:şehir", "operator": "eq", "value": "izmir"},
		{"field": "attr:şehir", "operator": "in", "value": []string{"IZMIR", "Ankara"}},
		{"field": "attr:şehir", "operator": "is_set"},
		{"field": "name", "operator": "starts_with", "value": "dogan"},
		{"field": "name", "operator": "contains", "value": "ince"},
		{"field": "tag", "operator": "has", "value": "sikâyet"},
		{"field": "tag", "operator": "has_any", "value": []string{"ŞİKAYET", "x"}},
		{"field": "tag", "operator": "is_set"},
		{"field": "tag", "operator": "is_not_set"},
		{"field": "attr:şehir", "operator": "neq", "value": "izmir"},
	} {
		if n := h.matching(owner, def); n != 1 {
			t.Errorf("segment %v: %v contacts, want 1", def, n)
		}
	}

	// A name that differs in accents only is the same tag.
	r := h.do(call{method: "POST", path: "/api/v1/tags", token: owner, body: map[string]any{"name": "Şikâyet"}})
	h.expect(r, 201, "")
	if r.data()["name"] != "Şikayet" || h.count("SELECT count(*) FROM tags") != 1 {
		t.Fatalf("a second tag was created: %s", r.raw)
	}

	// The database folds as internal/shared/fold does.
	for _, s := range []string{"İIıŞşĞğÜüÖöÇçÂâÎîÛû", "ÉéÈèÊêËëÁáÀàÄäÃãÅåÑñÓóÒòÔôÕõÚúÙùÍíÌìÏïÝýÿß", "I\u0307zmir S\u0327", "50%_off \\"} {
		var got string
		if err := h.pool.QueryRow(h.ctx(), "SELECT fold_text($1)", s).Scan(&got); err != nil || got != fold.Text(s) {
			t.Errorf("fold_text(%q) = %q, want %q (%v)", s, got, fold.Text(s), err)
		}
	}

	// Correcting a number nobody wrote to leaves nothing of the old one.
	r = h.do(call{method: "PATCH", path: "/api/v1/contacts/" + dogan, token: owner, body: map[string]any{"phone": "0532 777 10 08"}})
	h.expect(r, 200, "")
	if r.data()["phone"] != "+905327771008" || h.count("SELECT count(*) FROM contact_identities WHERE value = '+905327771007'") != 0 {
		t.Fatalf("corrected number: %s", r.raw)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/contacts/" + dogan, token: owner, body: map[string]any{"phone": "05324100137"}}), 409, "CONTACT_EXISTS")
	if h.count("SELECT count(*) FROM audit_logs WHERE action = 'contact.phone_changed' AND changes::text NOT LIKE '%532777%'") != 1 {
		t.Fatal("the change is not audited, or with the number")
	}
}

func TestCorrectedPhoneKeepsOldNumberAfterMessages(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	id := h.contact(owner, map[string]any{"phone": "+905550000001"})
	if _, err := h.pool.Exec(h.ctx(), `INSERT INTO messages (contact_id, phone_number_id, direction, type, status, source, occurred_at)
		SELECT $1, id, 'inbound', 'text', 'received', 'webhook', now() FROM phone_numbers LIMIT 1`, id); err != nil {
		t.Fatal(err)
	}
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/contacts/" + id, token: owner, body: map[string]any{"phone": "05550000002", "name": "Ada"}}), 200, "")
	if h.count("SELECT count(*) FROM contact_identities WHERE kind = 'phone' AND contact_id = '"+id+"'") != 2 {
		t.Fatal("the number the person wrote from is no longer theirs")
	}
}

func TestMergeContactsAndTagsByHand(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	keep := h.contact(owner, map[string]any{"phone": "+905550000001", "name": "Ece", "tags": []string{"Şikayet"}})
	drop := h.contact(owner, map[string]any{"phone": "+905550000002", "email": "ece@example.com", "tags": []string{"Destek"}})
	path := "/api/v1/contacts/" + keep + "/merge"
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	h.expect(h.do(call{method: "POST", path: path, token: agent, body: map[string]any{"contact_id": drop}}), 403, "")
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"contact_id": keep}}), 422, "VALIDATION_ERROR")
	h.expect(h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"contact_id": uuid.NewString()}}), 404, "NOT_FOUND")
	r := h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"contact_id": drop}})
	h.expect(r, 200, "")
	if d := r.data(); d["id"] != keep || d["email"] != "ece@example.com" || d["phone"] != "+905550000001" || len(d["tags"].([]any)) != 2 {
		t.Fatalf("merged: %s", r.raw)
	}
	if h.count("SELECT count(*) FROM contacts") != 1 || h.count("SELECT count(*) FROM audit_logs WHERE action = 'contact.merged' AND changes->>'reason' = 'manual'") != 1 {
		t.Fatal("the other contact is still there, or the merge is not audited")
	}

	// Tags: what names the merged one names the other from then on.
	tagID := func(name string) (id string) {
		if err := h.pool.QueryRow(h.ctx(), "SELECT id::text FROM tags WHERE name = $1", name).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	from, into := tagID("Şikayet"), tagID("Destek")
	h.contact(owner, map[string]any{"phone": "+905550000003", "tags": []string{"Şikayet"}})
	r = h.do(call{method: "POST", path: "/api/v1/segments", token: owner, body: map[string]any{"name": "S", "definition": map[string]any{
		"op": "and", "rules": []any{map[string]any{"field": "tag", "operator": "has_any", "value": []string{"şikâyet", "Destek"}}}}}})
	h.expect(r, 201, "")
	seg := r.data()["id"].(string)
	r = h.do(call{method: "POST", path: "/api/v1/automations", token: owner, body: map[string]any{"name": "A", "trigger_type": "tag_added",
		"trigger": map[string]any{"tag": "Şikayet"}, "steps": []any{map[string]any{"type": "add_tag", "tag": "Şikayet"}}}})
	h.expect(r, 201, "")
	automation := r.data()["id"].(string)
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/tags/" + from, token: owner, body: map[string]any{"name": "Destek"}}), 409, "TAG_EXISTS")
	h.expect(h.do(call{method: "POST", path: "/api/v1/tags/" + from + "/merge", token: owner, body: map[string]any{"into_tag_id": from}}), 422, "VALIDATION_ERROR")
	r = h.do(call{method: "POST", path: "/api/v1/tags/" + from + "/merge", token: owner, body: map[string]any{"into_tag_id": into}})
	h.expect(r, 200, "")
	if r.data()["name"] != "Destek" || h.count("SELECT count(*) FROM tags") != 1 || h.count("SELECT count(*) FROM contact_tags") != 2 {
		t.Fatalf("tag merge: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/segments/" + seg, token: owner})
	if strings.Contains(string(r.raw), "ikâyet") || r.data()["contact_count"] != float64(2) {
		t.Fatalf("segment: %s", r.raw)
	}
	r = h.do(call{method: "GET", path: "/api/v1/automations/" + automation, token: owner})
	if strings.Contains(string(r.raw), "Şikayet") || strings.Count(string(r.raw), "Destek") < 2 {
		t.Fatalf("automation: %s", r.raw)
	}
	if h.count("SELECT count(*) FROM automations WHERE program::text LIKE '%Destek%' AND version = 1") != 1 {
		t.Fatal("the compiled program still names the old tag")
	}
}

// Try the mapping, import, look at what came in, take it back.
func TestImportCheckReportAndUndo(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.setupOwner()
	if _, err := h.pool.Exec(h.ctx(), "UPDATE users SET locale = 'tr'"); err != nil {
		t.Fatal(err)
	}
	h.contact(owner, map[string]any{"phone": "+905324100001", "name": "Eski"})
	imp := uploadCSV(h, owner, "kisiler.csv", "Telefon;Ad;E-posta\n0532 410 00 01;Var olan;\n\n532-410-00-02;Yeni;\n5324100002;Tekrar;\n0532;Kısa;\n05324100003;Hatalı;mehmet@ornek\n05324100004;=1+1;\n")
	id := imp["id"].(string)
	body := map[string]any{"mapping": map[string]string{"phone": "Telefon", "name": "Ad", "email": "E-posta"}}
	path := "/api/v1/contact-imports/" + id
	h.expect(h.do(call{method: "POST", path: path + "/check", token: owner, body: map[string]any{"mapping": map[string]string{"phone": "Yok"}}}), 422, "VALIDATION_ERROR")
	r := h.do(call{method: "POST", path: path + "/check", token: owner, body: body})
	h.expect(r, 200, "")
	d := r.data()
	if d["new"] != float64(2) || d["existing"] != float64(1) || d["duplicates"] != float64(1) || d["faulty"] != float64(2) {
		t.Fatalf("check: %s", r.raw)
	}
	if ex := d["existing_rows"].([]any); d["different_names"] != float64(1) || len(ex) != 1 || ex[0].(map[string]any)["line"] != float64(2) ||
		ex[0].(map[string]any)["stored_name"] != "Eski" || ex[0].(map[string]any)["name"] != "Var olan" || ex[0].(map[string]any)["different"] != true {
		t.Fatalf("existing rows: %s", r.raw)
	}
	if rep := d["repeated_rows"].([]any); len(rep) != 1 || rep[0].(map[string]any)["line"] != float64(5) || rep[0].(map[string]any)["first_line"] != float64(4) {
		t.Fatalf("repeated rows: %s", r.raw)
	}
	if ex := d["examples"].([]any); len(ex) != 2 || ex[0].(map[string]any)["line"] != float64(6) || ex[0].(map[string]any)["reason"] != "telefon numarası geçerli değil" {
		t.Fatalf("examples: %s", r.raw)
	}
	if h.count("SELECT count(*) FROM contacts") != 1 {
		t.Fatal("the check imported something")
	}

	d = h.runImport(owner, id, body)
	if d["created_count"] != float64(2) || d["skipped_count"] != float64(2) || d["failed_count"] != float64(2) {
		t.Fatalf("import: %v", d)
	}
	if h.count("SELECT count(*) FROM outbox_events WHERE topic = 'task:notify:deliver' AND payload->'params'->>'skipped' = '2'") != 1 {
		t.Fatal("the notification does not say how many existed")
	}
	h.expect(h.do(call{method: "POST", path: path + "/check", token: owner, body: body}), 409, "IMPORT_STARTED")
	_, report, _ := h.raw("GET", path+"/errors", owner, "", nil)
	want := "\uFEFFSatır;Telefon;Ad;E-posta;Hata\n6;0532;Kısa;;telefon numarası geçerli değil\n7;05324100003;Hatalı;mehmet@ornek;e-posta adresi geçerli değil\n"
	if string(report) != want {
		t.Fatalf("report:\n%s\nwant\n%s", report, want)
	}
	_, report, _ = h.raw("GET", path+"/skipped", owner, "", nil)
	want = "\uFEFFSatır;Telefon;Ad;E-posta;Neden\n2;0532 410 00 01;Var olan;;“Eski” adıyla zaten kayıtlı\n5;5324100002;Tekrar;;bu numara dosyada daha önce de var (4. satır)\n"
	if string(report) != want || d["has_skipped_report"] != true {
		t.Fatalf("skipped rows:\n%s\nwant\n%s", report, want)
	}
	_, report, _ = h.raw("GET", path+"/errors", owner, "", nil)

	// Corrected and imported again; the report of that one has no second
	// pair of columns.
	again := uploadCSV(h, owner, "hatalar.csv", strings.Replace(string(report), "mehmet@ornek", "mehmet@ornek.com", 1))["id"].(string)
	d = h.runImport(owner, again, body)
	if d["created_count"] != float64(1) || d["failed_count"] != float64(1) {
		t.Fatalf("corrected report: %v", d)
	}
	_, report, _ = h.raw("GET", "/api/v1/contact-imports/"+again+"/errors", owner, "", nil)
	if !strings.HasPrefix(string(report), "\uFEFFSatır;Telefon;Ad;E-posta;Hata\n2;0532;") {
		t.Fatalf("second report: %s", report)
	}

	// Only what the import added, in the list, the export and in bulk.
	if got := h.phones(owner, "sort=oldest&import_id="+id); got != "+905324100002 +905324100004" {
		t.Fatalf("list of the import: %s", got)
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE users SET timezone = 'Europe/Istanbul'"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.pool.Exec(h.ctx(), "UPDATE contacts SET created_at = '2026-03-01 21:30Z', attributes = '{\"şehir\": \"İzmir\", \"ad\": \"x\"}' WHERE phone_e164 = '+905324100004'"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.pool.Exec(h.ctx(), "WITH g AS (INSERT INTO contact_groups (tenant_id, name) SELECT tenant_id, 'Bayiler' FROM contacts LIMIT 1 RETURNING tenant_id, id) INSERT INTO contact_group_members (tenant_id, group_id, contact_id) SELECT g.tenant_id, g.id, c.id FROM g, contacts c WHERE c.phone_e164 = '+905324100004'"); err != nil {
		t.Fatal(err)
	}
	_, csv, _ := h.raw("GET", "/api/v1/contact-exports?format=csv&lang=tr&import_id="+id, owner, "", nil)
	if s := string(csv); strings.Count(s, "\n") != 3 || !strings.HasPrefix(s, "\uFEFFTelefon;Ad;") || !strings.Contains(s, ";Pazarlama izni;Hizmet izni;Kaynak;Gruplar;ad (2);şehir\n") ||
		!strings.Contains(s, "+905324100004;'=1+1;") || !strings.Contains(s, ";Hayır;02.03.2026 00:30;;;Bilinmiyor;Bilinmiyor;Dosyadan içe aktarıldı;Bayiler;x;İzmir\n") {
		t.Fatalf("export: %s", s)
	}
	_, book, _ := h.raw("GET", "/api/v1/contact-exports?format=xlsx&lang=tr&import_id="+id, owner, "", nil)
	f, err := excelize.OpenReader(bytes.NewReader(book))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = f.Close() }()
	shown, _ := f.GetCellValue("Sheet1", "L3")
	stored, _ := f.GetCellValue("Sheet1", "L3", excelize.Options{RawCellValue: true})
	if shown != "02.03.2026 00:30" || !strings.HasPrefix(stored, "46083.02") {
		t.Fatalf("date cell: %q, stored as %q", shown, stored)
	}
	_, csv, _ = h.raw("GET", "/api/v1/contact-exports", owner, "", nil)
	if !strings.HasPrefix(string(csv), "phone,name,") {
		t.Fatalf("export without lang: %s", csv)
	}
	// The export can be imported again, formulas included.
	back := uploadCSV(h, owner, "geri.csv", string(csv))["id"].(string)
	if d = h.runImport(owner, back, map[string]any{"mapping": map[string]string{"phone": "phone", "name": "name"}, "duplicate_policy": "update"}); d["updated_count"] != float64(4) {
		t.Fatalf("import of an export: %v", d)
	}
	if h.count("SELECT count(*) FROM contacts WHERE name = '=1+1'") != 1 {
		t.Fatal("the export's quote became part of the name")
	}
	r = h.do(call{method: "POST", path: "/api/v1/contacts/bulk", token: owner, body: map[string]any{"action": "delete", "filter": map[string]any{"import_id": id}}})
	h.expect(r, 200, "")
	if r.data()["affected"] != float64(2) || h.count("SELECT count(*) FROM contacts") != 2 {
		t.Fatalf("undo: %s", r.raw)
	}
	// The import goes after its retention period; its contacts stay.
	if _, err := h.pool.Exec(h.ctx(), "DELETE FROM contact_imports WHERE id = $1", again); err != nil {
		t.Fatal(err)
	}
	if h.count("SELECT count(*) FROM contacts WHERE phone_e164 = '+905324100003' AND import_id IS NULL") != 1 {
		t.Fatal("the contact did not outlive its import")
	}
}
