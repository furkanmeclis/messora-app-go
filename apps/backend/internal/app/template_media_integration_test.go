//go:build integration

package app

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// The images of synced templates become team files: each content once,
// linked to its template, a broken one without harm to the others.
func TestTemplateMediaImport(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, _ := h.invite(owner, "agent@example.com", "agent")
	summer, winter := testPNG(t, 60, 30, 1), testPNG(t, 60, 30, 2)
	var replaced atomic.Bool
	cdn := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/summer.png":
			_, _ = w.Write(summer)
		case "/winter.png":
			if replaced.Load() {
				_, _ = w.Write(testPNG(t, 60, 30, 3))
				return
			}
			_, _ = w.Write(winter)
		case "/page.png":
			_, _ = w.Write([]byte("<html><script>alert(1)</script></html>"))
		default:
			http.Error(w, "URL signature expired", http.StatusForbidden)
		}
	}))
	defer cdn.Close()
	header := func(path string) string {
		return `{"type":"HEADER","format":"IMAGE","example":{"header_handle":["` + cdn.URL + path + `"]}}`
	}
	add := func(id, name, lang, components string) {
		h.meta.AddTemplate(testWABA, whatsapp.TemplateInfo{ID: id, Name: name, Language: lang, Category: "MARKETING", Status: "APPROVED",
			Components: []byte(components)})
	}
	add("9101", "summer", "tr", `[`+header("/summer.png")+`,{"type":"BODY","text":"x"}]`)
	add("9102", "summer", "en", `[`+header("/summer.png")+`,{"type":"BODY","text":"x"}]`)
	add("9103", "cards", "tr", `[{"type":"BODY","text":"x"},{"type":"CAROUSEL","cards":[{"components":[`+header("/winter.png")+`]},{"components":[`+header("/gone.png")+`]}]}]`)
	add("9104", "page", "tr", `[`+header("/page.png")+`]`)

	r := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: owner})
	h.expect(r, 200, "")
	account := r.list()[0].(map[string]any)["id"].(string)
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/accounts/" + account + "/sync", token: owner}), 200, "")

	path := "/api/v1/library/template-media"
	run := func(saved, existing, failed float64) {
		t.Helper()
		r := h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"account_id": account, "folder": "Templates"}})
		h.expect(r, 200, "")
		d := r.data()
		if d["saved"] != saved || d["existing"] != existing || d["failed"] != failed || d["remaining"] != float64(0) || d["storage_full"] != false {
			t.Fatalf("import: %s", r.raw)
		}
	}
	h.expect(h.do(call{method: "POST", path: path, token: agent, body: map[string]any{}}), 403, "FORBIDDEN")

	// Production reaches Meta's CDN only: the local server is refused.
	run(0, 0, 5)
	h.svc.library.SetTemplateImageClient(safehttp.New(safehttp.Options{AllowPrivate: true, AllowHTTP: true, Timeout: 5 * time.Second,
		MaxResponseBytes: 1 << 20}))
	run(2, 1, 2)
	files := h.do(call{method: "GET", path: "/api/v1/library/assets?folder=Templates", token: agent})
	h.expect(files, 200, "")
	if len(files.list()) != 2 {
		t.Fatalf("files: %s", files.raw)
	}
	for _, x := range files.list() {
		a := x.(map[string]any)
		if a["visibility"] != "team" || a["kind"] != "image" {
			t.Fatalf("file: %v", a)
		}
		uses := h.do(call{method: "GET", path: "/api/v1/library/assets/" + a["id"].(string), token: owner}).data()["uses"].([]any)
		if want := map[bool]int{true: 1, false: 2}[a["name"] == "cards_tr_1.png"]; len(uses) != want {
			t.Fatalf("uses of %v: %v", a["name"], uses)
		}
	}
	// Again: nothing new, until an image is replaced at Meta.
	run(0, 3, 2)
	replaced.Store(true)
	run(1, 2, 2)
	// A template deleted at Meta uses nothing any more.
	h.exec("DELETE FROM message_templates WHERE name = 'summer'")
	for _, x := range h.do(call{method: "GET", path: "/api/v1/library/assets?q=summer", token: owner}).list() {
		if u := h.do(call{method: "GET", path: "/api/v1/library/assets/" + x.(map[string]any)["id"].(string), token: owner}).data()["uses"].([]any); len(u) != 0 {
			t.Fatalf("uses of a deleted template: %v", u)
		}
	}
}
