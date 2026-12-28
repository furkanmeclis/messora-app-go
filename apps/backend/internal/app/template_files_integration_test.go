//go:build integration

package app

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

func (h *harness) templateFile(token, name string) map[string]any {
	h.t.Helper()
	files := h.templateNamed(token, name)["files"].([]any)
	switch len(files) {
	case 0:
		return nil
	case 1:
		return files[0].(map[string]any)
	}
	h.t.Fatalf("files of %s: %v", name, files)
	return nil
}

func (h *harness) fillTemplateFiles() {
	h.t.Helper()
	if err := h.svc.library.FillTemplateFiles(h.ctx(), h.waAccount()); err != nil {
		h.t.Fatal(err)
	}
}

// The library file used as a template's example stays with the template:
// through syncs and edits, until it is deleted.
func TestTemplateOwnFile(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	account := h.waAccount().String()
	h.exec("UPDATE whatsapp_accounts SET app_id = '1234'")
	sample := func(name string, seed uint8) string {
		t.Helper()
		r := h.rawUpload("POST", "/api/v1/templates/samples?account_id="+account+"&filename="+name, owner, "image/png", testPNG(t, 60, 30, seed))
		h.expect(r, 201, "")
		return r.data()["handle"].(string)
	}
	body := map[string]any{"type": "BODY", "text": "Kış indirimi başladı."}
	header := func(handle string) map[string]any {
		return map[string]any{"type": "HEADER", "format": "IMAGE", "example": map[string]any{"header_handle": []string{handle}}}
	}
	// A file uploaded directly goes to the library, once per content.
	first := sample("kis.png", 1)
	_ = sample("kis.png", 1)
	if n := h.count("SELECT count(*) FROM media_assets WHERE visibility = 'team'"); n != 1 {
		t.Fatalf("%d files in the library", n)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/templates", token: owner, body: map[string]any{"account_id": account, "name": "kis", "language": "tr",
		"category": "MARKETING", "components": []any{header(first), body}}}), 201, "")
	file := h.templateFile(owner, "kis")
	if file == nil || file["kind"] != "image" || file["name"] != "kis.png" {
		t.Fatalf("file of the new template: %v", file)
	}
	h.syncTemplates()
	h.fillTemplateFiles()
	if again := h.templateFile(owner, "kis"); again == nil || again["asset_id"] != file["asset_id"] {
		t.Fatalf("after a sync: %v", again)
	}
	// An edit with another file from the library.
	lib := h.rawUpload("POST", "/api/v1/library/assets?filename=yaz.png&visibility=team", owner, "image/png", testPNG(t, 60, 30, 2))
	h.expect(lib, 201, "")
	r := h.do(call{method: "POST", path: "/api/v1/templates/samples/library", token: owner, body: map[string]any{"account_id": account, "asset_id": lib.data()["id"]}})
	h.expect(r, 201, "")
	h.exec("UPDATE message_templates SET status = 'APPROVED'")
	id := h.templateNamed(owner, "kis")["id"].(string)
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/templates/" + id, token: owner, body: map[string]any{"components": []any{header(r.data()["handle"].(string)), body}}}), 200, "")
	if f := h.templateFile(owner, "kis"); f == nil || f["asset_id"] != lib.data()["id"] {
		t.Fatalf("after an edit: %v", f)
	}
	// A deleted file is not offered, and not brought back.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/library/assets/" + lib.data()["id"].(string) + "?force=true", token: owner}), 204, "")
	h.fillTemplateFiles()
	if f := h.templateFile(owner, "kis"); f != nil {
		t.Fatalf("a deleted file: %v", f)
	}
}

// Templates that were there before get the file of their last campaign,
// else a copy of the example Meta serves; nothing is copied twice.
func TestTemplateFilesFound(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	served, version := 0, uint8(1)
	cdn := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/gone.png" {
			http.Error(w, "URL signature expired", http.StatusForbidden)
			return
		}
		served++
		_, _ = w.Write(testPNG(t, 60, 30, version))
	}))
	defer cdn.Close()
	h.svc.library.SetTemplateImageClient(safehttp.New(safehttp.Options{AllowPrivate: true, AllowHTTP: true, Timeout: 5 * time.Second, MaxResponseBytes: 1 << 20}))
	header := func(path string) string {
		return `{"type":"HEADER","format":"IMAGE","example":{"header_handle":["` + cdn.URL + path + `"]}}`
	}
	add := func(id, name, components, updated string) {
		h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: id, Name: name, Language: "tr", Category: "MARKETING", Status: "APPROVED",
			Components: []byte(components), LastUpdatedTime: updated})
	}
	add("9201", "sent_before", `[`+header("/a.png?sig=1")+`]`, "2026-11-01T10:00:00+0000")
	add("9202", "cards", `[{"type":"BODY","text":"x"},{"type":"CAROUSEL","cards":[{"components":[`+header("/gone.png")+`]},{"components":[`+header("/b.png?sig=1")+`]}]}]`, "2026-11-01T10:00:00+0000")
	h.syncTemplates()
	lib := h.rawUpload("POST", "/api/v1/library/assets?filename=kampanya.png&visibility=team", owner, "image/png", testPNG(t, 60, 30, 9))
	h.expect(lib, 201, "")
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns", token: owner, body: map[string]any{"name": "Kış", "template_name": "sent_before",
		"template_language": "tr", "audience": map[string]any{"all": true}, "template_params": map[string]any{"header_media": map[string]any{"type": "image", "asset_id": lib.data()["id"]}}}}), 201, "")
	h.fillTemplateFiles()
	if f := h.templateFile(owner, "sent_before"); f == nil || f["asset_id"] != lib.data()["id"] {
		t.Fatalf("the last campaign's file: %v", f)
	}
	card := h.templateFile(owner, "cards")
	if card == nil || card["card"] != float64(1) || served != 1 {
		t.Fatalf("the copied card: %v (%d downloads)", card, served)
	}
	// Meta signs its addresses anew every time: that is no new file.
	add("9202", "cards", `[{"type":"BODY","text":"x"},{"type":"CAROUSEL","cards":[{"components":[`+header("/gone.png")+`]},{"components":[`+header("/b.png?sig=2")+`]}]}]`, "2026-11-01T10:00:00+0000")
	h.syncTemplates()
	h.fillTemplateFiles()
	if served != 1 {
		t.Fatalf("%d downloads", served)
	}
	// A template changed on Meta has another one.
	version = 2
	add("9202", "cards", `[{"type":"BODY","text":"x"},{"type":"CAROUSEL","cards":[{"components":[`+header("/gone.png")+`]},{"components":[`+header("/c.png?sig=3")+`]}]}]`,
		time.Now().Add(time.Hour).UTC().Format("2006-01-02T15:04:05-0700"))
	h.syncTemplates()
	h.fillTemplateFiles()
	if f := h.templateFile(owner, "cards"); f == nil || f["asset_id"] == card["asset_id"] || served != 2 {
		t.Fatalf("a file changed on Meta: %v (%d downloads)", f, served)
	}
	// Another member does not see a private file.
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	h.exec("UPDATE media_assets SET visibility = 'private' WHERE id = '" + lib.data()["id"].(string) + "'")
	if h.templateFile(agent, "sent_before") != nil || h.templateFile(owner, "sent_before") == nil {
		t.Fatal("a private file is offered to its owner only")
	}
}

// Lists say when a template was last used and how old it is.
func TestTemplateUseAndAge(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: "9301", Name: "old_one", Language: "tr", Category: "UTILITY", Status: "APPROVED",
		Components: []byte(`[{"type":"BODY","text":"Merhaba"}]`), LastUpdatedTime: "2025-01-02T10:00:00+0000"})
	h.syncTemplates()
	before := h.templateNamed(owner, "old_one")
	if before["last_used_at"] != nil || before["newest_at"] != "2025-01-02T10:00:00Z" {
		t.Fatalf("never used: %v", before)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/messages", token: owner, headers: map[string]string{"Idempotency-Key": uuid.NewString()}, body: map[string]any{"to": "+905551112233", "type": "template",
		"template": map[string]any{"name": "old_one", "language": "tr"}}}), 202, "")
	live := h.templateNamed(owner, "old_one")["last_used_at"]
	if live == nil {
		t.Fatal("a send is not seen before the hourly count")
	}
	account := h.waAccount()
	if err := h.svc.channels.SyncAccountTemplates(h.ctx(), &account); err != nil {
		t.Fatal(err)
	}
	if n := h.count("SELECT count(*) FROM message_templates WHERE last_used_at IS NOT NULL"); n != 1 {
		t.Fatalf("%d templates counted", n)
	}
	h.exec("UPDATE whatsapp_accounts SET template_use_counted_at = now() + interval '1 hour'")
	if again := h.templateNamed(owner, "old_one")["last_used_at"]; again != live {
		t.Fatalf("counted %v, was %v", again, live)
	}
}
