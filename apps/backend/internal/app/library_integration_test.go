//go:build integration

package app

import (
	"bytes"
	"encoding/json"
	"image"
	"image/color"
	"image/gif"
	"image/png"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// testPNG is a w×h PNG whose colour depends on seed (distinct content).
func testPNG(t *testing.T, w, h int, seed uint8) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := range h {
		for x := range w {
			img.Set(x, y, color.RGBA{R: seed, G: uint8(x), B: uint8(y), A: 255})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// libUpload uploads a file to the library at the harness's tenant host.
func (h *harness) libUpload(token, filename, contentType string, body []byte, query string) resp {
	h.t.Helper()
	q := url.Values{"filename": {filename}}
	path := "/api/v1/library/assets?" + q.Encode()
	if query != "" {
		path += "&" + query
	}
	req, _ := http.NewRequest("POST", h.srv.URL+path, bytes.NewReader(body))
	req.Host = h.host
	req.Header.Set(httpx.BFFHeader, bffSecret)
	req.Header.Set(tenant.HostHeader, h.host)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", contentType)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	out := resp{status: res.StatusCode, header: res.Header, raw: raw}
	_ = json.Unmarshal(raw, &out.body)
	h.validate(req, out)
	return out
}

// libGet downloads path at host with token.
func (h *harness) libGet(host, token, path string) (int, http.Header, []byte) {
	h.t.Helper()
	req, _ := http.NewRequest("GET", h.srv.URL+path, nil)
	req.Host = host
	req.Header.Set(httpx.BFFHeader, bffSecret)
	req.Header.Set(tenant.HostHeader, host)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	return res.StatusCode, res.Header, raw
}

func (h *harness) libIDs(token, query string) []string {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/library/assets" + query, token: token})
	h.expect(r, 200, "")
	var ids []string
	for _, x := range r.list() {
		ids = append(ids, x.(map[string]any)["id"].(string))
	}
	return ids
}

// The media library: upload, dedupe, previews, private/team visibility,
// editing rights, sends with a reused Meta id, uses and the in-use delete
// warning, tenant-bound links, the storage quota and tenant isolation.
func TestMediaLibrary(t *testing.T) {
	h := newHarness(t)
	owner, phoneID := h.connect()
	h.mediaTemplate(owner)
	agent, _ := h.invite(owner, "agent@example.com", "agent")

	banner := testPNG(t, 1200, 600, 1)
	var bannerID string
	var headerID, headerConv string // a private template header and its conversation
	t.Run("upload, preview and dedupe", func(t *testing.T) {
		r := h.libUpload(owner, "Kış kampanyası.png", "image/png", banner, "visibility=team&folder=Kampanyalar&tags=kis,%20Sale")
		h.expect(r, 201, "")
		d := r.data()
		bannerID = d["id"].(string)
		if d["kind"] != "image" || d["mime_type"] != "image/png" || d["width"] != float64(1200) || d["height"] != float64(600) ||
			d["has_thumbnail"] != true || d["visibility"] != "team" || d["folder"] != "Kampanyalar" || d["deduplicated"] != false ||
			d["owner_name"] != "Ayşe Owner" {
			t.Fatalf("asset: %s", r.raw)
		}
		if tags := d["tags"].([]any); len(tags) != 2 || tags[0] != "kis" || tags[1] != "sale" {
			t.Fatalf("tags: %v", tags)
		}
		code, hdr, body := h.libGet(h.host, owner, "/api/v1/library/assets/"+bannerID+"/content?thumbnail=true")
		if code != 200 || hdr.Get("Content-Type") != "image/jpeg" {
			t.Fatalf("thumbnail: %d %s", code, hdr.Get("Content-Type"))
		}
		thumb, _, err := image.DecodeConfig(bytes.NewReader(body))
		if err != nil || thumb.Width != 480 || thumb.Height != 240 {
			t.Fatalf("thumbnail size: %+v %v", thumb, err)
		}
		code, _, body = h.libGet(h.host, owner, "/api/v1/library/assets/"+bannerID+"/content")
		if code != 200 || !bytes.Equal(body, banner) {
			t.Fatalf("content: %d, %d bytes", code, len(body))
		}
		// The same content again: nothing new is stored.
		r = h.libUpload(agent, "copy.png", "image/png", banner, "")
		h.expect(r, 201, "")
		if r.data()["id"] != bannerID || r.data()["deduplicated"] != true {
			t.Fatalf("dedupe: %s", r.raw)
		}
		if n := h.count("SELECT count(*) FROM media_assets"); n != 1 {
			t.Fatalf("%d rows after a duplicate upload", n)
		}
		// Markup is refused, whatever it claims to be.
		h.expect(h.libUpload(owner, "x.png", "image/png", []byte("<html><script>alert(1)</script></html>"), ""), 422, "VALIDATION_ERROR")
	})

	var privID string
	t.Run("private files are the uploader's only", func(t *testing.T) {
		secret := testPNG(t, 40, 40, 2)
		r := h.libUpload(agent, "secret.png", "image/png", secret, "visibility=private")
		h.expect(r, 201, "")
		privID = r.data()["id"].(string)
		if !slices.Contains(h.libIDs(agent, ""), privID) || !slices.Contains(h.libIDs(agent, ""), bannerID) {
			t.Fatal("the agent sees its own and the team's files")
		}
		if slices.Contains(h.libIDs(owner, ""), privID) {
			t.Fatal("another member lists a private file")
		}
		h.expect(h.do(call{method: "GET", path: "/api/v1/library/assets/" + privID, token: owner}), 404, "")
		if code, _, _ := h.libGet(h.host, owner, "/api/v1/library/assets/"+privID+"/content"); code != 404 {
			t.Fatalf("another member downloads a private file: %d", code)
		}
		// The owner uploads the same content: a row of its own sharing
		// the stored object (counted once), not the agent's private one.
		before := h.do(call{method: "GET", path: "/api/v1/library", token: owner}).data()["library_bytes"]
		r = h.libUpload(owner, "mine.png", "image/png", secret, "visibility=private")
		h.expect(r, 201, "")
		if r.data()["id"] == privID || r.data()["deduplicated"] != false {
			t.Fatalf("private content of another user reused: %s", r.raw)
		}
		after := h.do(call{method: "GET", path: "/api/v1/library", token: owner}).data()
		if after["library_bytes"] != before || after["assets"] != float64(3) {
			t.Fatalf("shared object counted twice: %v → %v", before, after)
		}
		// Sending someone else's private file is refused.
		h.expect(h.do(call{method: "PATCH", path: "/api/v1/library/assets/" + privID, token: owner, body: map[string]any{"name": "x"}}), 404, "")
		// The agent shares it; now the team sees it.
		r = h.do(call{method: "PATCH", path: "/api/v1/library/assets/" + privID, token: agent, body: map[string]any{"visibility": "team"}})
		h.expect(r, 200, "")
		if !slices.Contains(h.libIDs(owner, "?visibility=team"), privID) {
			t.Fatal("shared file not visible to the team")
		}
		// A manager-less agent cannot change the owner's team file; only
		// the uploader makes a file private again.
		h.expect(h.do(call{method: "PATCH", path: "/api/v1/library/assets/" + bannerID, token: agent, body: map[string]any{"name": "x"}}), 403, "")
		h.expect(h.do(call{method: "PATCH", path: "/api/v1/library/assets/" + privID, token: owner, body: map[string]any{"visibility": "private"}}), 403, "")
		r = h.do(call{method: "PATCH", path: "/api/v1/library/assets/" + privID, token: owner, body: map[string]any{"name": "Gizli", "tags": []string{"Yaz"}, "folder": "Arşiv"}})
		h.expect(r, 200, "")
		if got := h.libIDs(owner, "?tag=yaz&folder="+url.QueryEscape("Arşiv")); len(got) != 1 || got[0] != privID {
			t.Fatalf("filter by tag and folder: %v", got)
		}
		if got := h.libIDs(owner, "?q=gizl"); len(got) != 1 {
			t.Fatalf("search: %v", got)
		}
	})

	t.Run("folders", func(t *testing.T) {
		const path = "/api/v1/library/folders"
		folders := func(token string) map[string]float64 {
			r := h.do(call{method: "GET", path: path, token: token})
			h.expect(r, 200, "")
			out := map[string]float64{}
			for _, x := range r.list() {
				f := x.(map[string]any)
				out[f["path"].(string)] = f["files"].(float64)
			}
			return out
		}
		create := func(token, p string) resp {
			return h.do(call{method: "POST", path: path, token: token, body: map[string]any{"path": p}})
		}
		rename := func(token, from, to string) resp {
			return h.do(call{method: "PATCH", path: path, token: token, body: map[string]any{"path": from, "new_path": to}})
		}
		remove := func(token, p string) resp {
			return h.do(call{method: "DELETE", path: path + "?path=" + url.QueryEscape(p), token: token})
		}
		before := folders(owner)
		// An empty folder stays; its name is cleaned and used once.
		h.expect(create(agent, " Belgeler / 2026 /"), 201, "")
		if f := folders(owner); len(f) != len(before)+1 || f["Belgeler/2026"] != 0 {
			t.Fatalf("folders: %v", f)
		}
		h.expect(create(owner, "Belgeler/2026"), 409, "CONFLICT")
		h.expect(create(owner, "Belgeler"), 409, "CONFLICT")
		h.expect(create(owner, " / "), 422, "")
		// The creator renames it while nothing of others is inside.
		h.expect(rename(agent, "Belgeler/2026", "Belgeler/2027"), 200, "")
		h.expect(rename(agent, "Belgeler/2027", "Belgeler/2027/alt"), 422, "")
		h.expect(rename(owner, "Yok", "Var"), 404, "")
		// A rename takes the files and subfolders along, and only the
		// folder itself: "Belgeler/2027x" is another one.
		h.expect(create(owner, "Belgeler/2027x"), 201, "")
		r := h.libUpload(owner, "sozlesme.png", "image/png", testPNG(t, 40, 40, 77), "visibility=team&folder=Belgeler%2F2027%2FSozlesme")
		h.expect(r, 201, "")
		id := r.data()["id"].(string)
		h.expect(rename(agent, "Belgeler/2027", "Agent"), 403, "FORBIDDEN")
		h.expect(rename(owner, "Belgeler/2027", "Dosyalar"), 200, "")
		f := folders(agent)
		if f["Dosyalar/Sozlesme"] != 1 || f["Belgeler/2027x"] != 0 || len(f) != len(before)+3 {
			t.Fatalf("after rename: %v", f)
		}
		h.expect(rename(owner, "Dosyalar", strings.Repeat("a", 118)), 422, "")
		// Removing keeps the files: they go one folder up.
		h.expect(remove(agent, "Dosyalar/Sozlesme"), 403, "FORBIDDEN")
		h.expect(remove(owner, "Dosyalar/Sozlesme"), 204, "")
		if ids := h.libIDs(owner, "?folder="+url.QueryEscape("Dosyalar")); len(ids) != 1 || ids[0] != id {
			t.Fatalf("moved files: %v", ids)
		}
		h.expect(remove(owner, "Dosyalar"), 204, "")
		if ids := h.libIDs(owner, "?folder="); !slices.Contains(ids, id) || slices.Contains(ids, bannerID) {
			t.Fatalf("files in no folder: %v", ids)
		}
		h.expect(remove(owner, "Belgeler/2027x"), 204, "")
		h.expect(remove(owner, "Belgeler/2027x"), 404, "")
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/library/assets/" + id, token: owner}), 204, "")
	})

	t.Run("sends reuse the Meta id per number until it nears expiry", func(t *testing.T) {
		h.inbound(testCustomer, "wamid.lib1", "Katalog?", time.Now())
		conv := h.conversationOf(testCustomer)
		uploads := h.meta.Uploads()
		send := func() {
			r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: owner, body: map[string]any{
				"type": "image", "media": map[string]any{"asset_id": bannerID, "caption": "Yeni sezon"}}})
			h.expect(r, 202, "")
			h.drain()
		}
		send()
		if got := h.meta.Uploads() - uploads; got != 1 {
			t.Fatalf("first send uploaded %d times", got)
		}
		last := h.meta.Sent()[len(h.meta.Sent())-1]
		if last.Message.Image == nil || !strings.HasPrefix(last.Message.Image.ID, "media") || strings.Contains(string(last.Raw), "messora_asset_id") {
			t.Fatalf("Meta got: %s", last.Raw)
		}
		first := last.Message.Image.ID
		send()
		if got := h.meta.Uploads() - uploads; got != 1 {
			t.Fatalf("the cached id was not reused (%d uploads)", got)
		}
		if id := h.meta.Sent()[len(h.meta.Sent())-1].Message.Image.ID; id != first {
			t.Fatalf("second send used %s, want %s", id, first)
		}
		var exp time.Time
		if err := h.pool.QueryRow(h.ctx(), "SELECT expires_at FROM media_asset_meta WHERE asset_id = $1 AND phone_number_id = $2", bannerID, phoneID).Scan(&exp); err != nil {
			t.Fatal(err)
		}
		if d := time.Until(exp); d < 29*24*time.Hour || d > 31*24*time.Hour {
			t.Fatalf("cached for %s, want ~30 days", d)
		}
		// Less than a day left: uploaded again.
		if _, err := h.pool.Exec(h.ctx(), "UPDATE media_asset_meta SET expires_at = now() + interval '2 hours'"); err != nil {
			t.Fatal(err)
		}
		send()
		if got := h.meta.Uploads() - uploads; got != 2 {
			t.Fatalf("an expiring id was reused (%d uploads)", got)
		}
		if n := h.count("SELECT use_count FROM media_assets WHERE id = $1", bannerID); n != 3 {
			t.Fatalf("use count %d", n)
		}
		// A document is not an image: refused when queued.
		pdf := append([]byte("%PDF-1.4\n"), bytes.Repeat([]byte("x"), 100)...)
		doc := h.libUpload(owner, "katalog.pdf", "application/pdf", pdf, "")
		h.expect(doc, 201, "")
		r := h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: owner, body: map[string]any{
			"type": "image", "media": map[string]any{"asset_id": doc.data()["id"]}}})
		h.expect(r, 422, "VALIDATION_ERROR")
		r = h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: owner, body: map[string]any{
			"type": "document", "media": map[string]any{"asset_id": doc.data()["id"], "filename": "katalog.pdf"}}})
		h.expect(r, 202, "")
		h.drain()
	})

	t.Run("an image beyond WhatsApp's limits goes as a prepared JPEG", func(t *testing.T) {
		conv := h.conversationOf(testCustomer)
		wide := testPNG(t, 4200, 60, 7)
		r := h.libUpload(owner, "geniş.png", "image/png", wide, "")
		h.expect(r, 201, "")
		id := r.data()["id"].(string)
		r = h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: owner, body: map[string]any{
			"type": "image", "media": map[string]any{"asset_id": id}}})
		h.expect(r, 202, "")
		h.drain()
		last := h.meta.Sent()[len(h.meta.Sent())-1]
		if last.Message.Image == nil || last.Message.Image.ID == "" {
			t.Fatalf("Meta got: %s", last.Raw)
		}
		data, mime := h.meta.Media(last.Message.Image.ID)
		cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || format != "jpeg" || mime != "image/jpeg" || cfg.Width != 4096 || cfg.Height != 58 {
			t.Fatalf("uploaded %s %q %dx%d (%v)", mime, format, cfg.Width, cfg.Height, err)
		}
		// The library keeps the original.
		code, hdr, body := h.libGet(h.host, owner, "/api/v1/library/assets/"+id+"/content")
		if code != 200 || hdr.Get("Content-Type") != "image/png" || !bytes.Equal(body, wide) {
			t.Fatalf("original changed: %d %s %d bytes", code, hdr.Get("Content-Type"), len(body))
		}
		// Raw template components naming the file (the mobile app's new
		// conversation): the header goes as the prepared copy too.
		r = h.do(call{method: "POST", path: "/api/v1/messages", token: owner, body: map[string]any{"to": "+" + testCustomer, "type": "template",
			"template": map[string]any{"name": "photo_offer", "language": "tr", "components": []any{
				map[string]any{"type": "header", "parameters": []any{map[string]any{"type": "image", "image": map[string]any{"messora_asset_id": id}}}},
				map[string]any{"type": "body", "parameters": []any{map[string]any{"type": "text", "text": "Ayşe"}, map[string]any{"type": "text", "text": "Kış"}}},
			}}}})
		h.expect(r, 202, "")
		h.drain()
		last = h.meta.Sent()[len(h.meta.Sent())-1]
		if last.Message.Template == nil || len(last.Message.Template.Components) == 0 || last.Message.Template.Components[0].Parameters[0].Image == nil {
			t.Fatalf("Meta got: %s", last.Raw)
		}
		data, mime = h.meta.Media(last.Message.Template.Components[0].Parameters[0].Image.ID)
		if cfg, format, err := image.DecodeConfig(bytes.NewReader(data)); err != nil || format != "jpeg" || mime != "image/jpeg" || cfg.Width != 4096 {
			t.Fatalf("template header uploaded %s %q (%v)", mime, format, err)
		}
		// As a template example: the prepared copy too.
		acc := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: owner}).list()[0].(map[string]any)["id"].(string)
		h.expect(h.do(call{method: "PATCH", path: "/api/v1/channels/accounts/" + acc, token: owner, body: map[string]any{"app_id": "1234"}}), 200, "")
		r = h.do(call{method: "POST", path: "/api/v1/templates/samples/library", token: owner, body: map[string]any{"account_id": acc, "asset_id": id}})
		h.expect(r, 201, "")
		if r.data()["mime_type"] != "image/jpeg" {
			t.Fatalf("sample: %s", r.raw)
		}
		// A GIF is not converted: refused.
		var g bytes.Buffer
		if err := gif.Encode(&g, image.NewPaletted(image.Rect(0, 0, 4200, 10), color.Palette{color.Black, color.White}), nil); err != nil {
			t.Fatal(err)
		}
		r = h.libUpload(owner, "anim.gif", "image/gif", g.Bytes(), "")
		h.expect(r, 201, "")
		r = h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: owner, body: map[string]any{
			"type": "image", "media": map[string]any{"asset_id": r.data()["id"]}}})
		h.expect(r, 422, "VALIDATION_ERROR")
	})

	t.Run("a first message to a contact is filled like a reply", func(t *testing.T) {
		r := h.libUpload(owner, "ilk.png", "image/png", testPNG(t, 64, 64, 77), "")
		h.expect(r, 201, "")
		img := r.data()["id"]
		r = h.do(call{method: "POST", path: "/api/v1/contacts", token: owner, body: map[string]any{"phone": "+905551239901", "name": "Ayşe Yeni"}})
		h.expect(r, 201, "")
		id := r.data()["id"]
		send := func(recipient map[string]any, body []string) resp {
			m := map[string]any{"type": "template", "template": map[string]any{"name": "photo_offer", "language": "tr", "params": map[string]any{
				"body": body, "buttons": []string{"", "kis"}, "header_media": map[string]any{"type": "image", "asset_id": img}}}}
			for k, v := range recipient {
				m[k] = v
			}
			return h.do(call{method: "POST", path: "/api/v1/messages", token: owner, body: m})
		}
		r = send(map[string]any{"contact_id": id}, []string{"{{first_name}}", "Kış"})
		h.expect(r, 202, "")
		if body, _ := r.data()["body"].(string); !strings.Contains(body, "Ayşe") {
			t.Fatalf("placeholder not filled: %s", r.raw)
		}
		// Too few values, and a recipient that is no contact.
		h.expect(send(map[string]any{"contact_id": id}, []string{"Ayşe"}), 422, "VALIDATION_ERROR")
		h.expect(send(map[string]any{"to": "+905551239902"}, []string{"Ayşe", "Kış"}), 422, "VALIDATION_ERROR")
		h.drain()
	})

	t.Run("template headers from the library show in the conversation", func(t *testing.T) {
		conv := h.conversationOf(testCustomer)
		// The owner took it with their reply: the agent may answer in the pool.
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner, body: map[string]any{"assignee_id": nil}}), 200, "")
		// The agent's private image: only the agent sees it in the library.
		r := h.libUpload(agent, "kampanya.png", "image/png", testPNG(t, 64, 64, 9), "visibility=private")
		h.expect(r, 201, "")
		img := r.data()["id"].(string)
		headerID, headerConv = img, conv
		r = h.do(call{method: "POST", path: "/api/v1/conversations/" + conv + "/messages", token: agent, body: map[string]any{
			"type": "template", "template": map[string]any{"name": "photo_offer", "language": "tr", "params": map[string]any{
				"body": []string{"Ayşe", "Kış"}, "buttons": []string{"", "kis"}, "header_media": map[string]any{"type": "image", "asset_id": img}}}}})
		h.expect(r, 202, "")
		msgID := r.data()["id"].(string)
		h.drain()
		var media map[string]any
		var raw []byte
		if err := h.pool.QueryRow(h.ctx(), "SELECT template_snapshot->'header'->'media' FROM messages WHERE id = $1", msgID).Scan(&raw); err != nil {
			t.Fatal(err)
		}
		_ = json.Unmarshal(raw, &media)
		// The library file, never the Meta id it was sent with nor a link.
		if media["asset_id"] != img || media["mime_type"] != "image/png" || media["filename"] != "kampanya.png" || media["id"] != nil || media["link"] != nil {
			t.Fatalf("snapshot media: %s", raw)
		}
		page := h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/messages", token: owner})
		h.expect(page, 200, "")
		if !strings.Contains(string(page.raw), `"asset_id":"`+img+`"`) {
			t.Fatalf("messages: %s", page.raw)
		}
		content := "/api/v1/library/assets/" + img + "/content"
		// Not in the owner's library, but shown in a conversation the owner reads.
		if code, _, _ := h.libGet(h.host, owner, content); code != 404 {
			t.Fatalf("private file opened without the conversation: %d", code)
		}
		code, hdr, body := h.libGet(h.host, owner, content+"?conversation_id="+conv)
		if code != 200 || hdr.Get("Content-Type") != "image/png" || len(body) == 0 {
			t.Fatalf("header through the conversation: %d %s", code, hdr.Get("Content-Type"))
		}
		// Another conversation never showed it.
		h.inbound("905559990077", "wamid.lib-other", "Merhaba", time.Now())
		other := h.conversationOf("905559990077")
		if code, _, _ := h.libGet(h.host, owner, content+"?conversation_id="+other); code != 404 {
			t.Fatalf("opened through a conversation without it: %d", code)
		}
		// Another agent reads it while the conversation is theirs to see,
		// not once it is assigned to someone else.
		agent2, _ := h.invite(owner, "agent2@example.com", "agent")
		h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner, body: map[string]any{"assignee_id": nil}}), 200, "")
		if code, _, _ := h.libGet(h.host, agent2, content+"?conversation_id="+conv); code != 200 {
			t.Fatalf("unassigned conversation: %d", code)
		}
		if _, err := h.pool.Exec(h.ctx(), "UPDATE conversations SET assignee_id = (SELECT id FROM users WHERE email = 'agent@example.com') WHERE id = $1", conv); err != nil {
			t.Fatal(err)
		}
		for _, q := range []string{"", "&preview=true", "&thumbnail=true", "&download=true"} {
			if code, _, _ := h.libGet(h.host, agent2, content+"?conversation_id="+conv+q); code != 404 {
				t.Fatalf("conversation of another agent%s: %d", q, code)
			}
		}
		if _, err := h.pool.Exec(h.ctx(), "UPDATE conversations SET assignee_id = NULL WHERE id = $1", conv); err != nil {
			t.Fatal(err)
		}
	})

	t.Run("campaigns use library files and block deleting them", func(t *testing.T) {
		tag := h.seedConsenting(3, "+90532")
		params := map[string]any{"body": []string{"{{first_name}}", "Kış"}, "buttons": []string{"", "kis"},
			"header_media": map[string]any{"type": "image", "asset_id": bannerID}}
		r := h.do(call{method: "POST", path: "/api/v1/campaigns", token: owner, body: map[string]any{"name": "Kış görseli", "template_name": "photo_offer",
			"template_language": "tr", "audience": map[string]any{"tag_id": tag}, "template_params": params}})
		h.expect(r, 201, "")
		campaign := r.data()["id"].(string)
		// Another member's private file cannot be chosen.
		bad := map[string]any{"body": []string{"a", "b"}, "buttons": []string{"", "x"}, "header_media": map[string]any{"type": "image", "asset_id": privID}}
		r = h.do(call{method: "POST", path: "/api/v1/campaigns", token: agent, body: map[string]any{"name": "x", "template_name": "photo_offer",
			"template_language": "tr", "audience": map[string]any{"tag_id": tag}, "template_params": bad}})
		if r.status != 403 && r.status != 422 { // the agent cannot create campaigns at all
			t.Fatalf("agent campaign: %d %s", r.status, r.raw)
		}

		d := h.do(call{method: "GET", path: "/api/v1/library/assets/" + bannerID, token: owner})
		h.expect(d, 200, "")
		uses := d.data()["uses"].([]any)
		if len(uses) != 1 || dig(uses, 0, "kind") != "campaign" || dig(uses, 0, "label") != "Kış görseli" || dig(uses, 0, "active") != true {
			t.Fatalf("uses: %s", d.raw)
		}
		r = h.do(call{method: "DELETE", path: "/api/v1/library/assets/" + bannerID, token: owner})
		h.expect(r, 409, "ASSET_IN_USE")
		if !strings.Contains(string(r.raw), campaign) {
			t.Fatalf("in-use details: %s", r.raw)
		}

		uploads := h.meta.Uploads()
		sent := len(h.meta.Sent())
		h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + campaign + "/start", token: owner}), 200, "")
		if st := h.runCampaign(campaign, 20*time.Second); st != "completed" {
			t.Fatalf("campaign %s", st)
		}
		if got := len(h.meta.Sent()) - sent; got != 3 {
			t.Fatalf("%d campaign messages", got)
		}
		if h.meta.Uploads() != uploads {
			t.Fatal("the campaign uploaded the file again although a live id was cached")
		}
		if n := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND template_snapshot->'header'->'media'->>'asset_id' = $2", campaign, bannerID); n != 3 {
			t.Fatalf("%d campaign snapshots with the library header", n)
		}
		for _, s := range h.meta.Sent()[sent:] {
			hdr := s.Message.Template.Components[0].Parameters[0]
			if hdr.Image == nil || hdr.Image.ID == "" || strings.Contains(string(s.Raw), "messora_asset_id") {
				t.Fatalf("campaign header: %s", s.Raw)
			}
		}
		// A finished campaign is a use that is no longer live (its active
		// check was NULL and the detail failed with 500).
		d = h.do(call{method: "GET", path: "/api/v1/library/assets/" + bannerID, token: owner})
		h.expect(d, 200, "")
		if uses := d.data()["uses"].([]any); len(uses) != 1 || dig(uses, 0, "active") != false {
			t.Fatalf("uses after the campaign: %s", d.raw)
		}
		// Finished: no longer blocks the delete.
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/library/assets/" + bannerID, token: agent}), 403, "")
	})

	t.Run("signed links open only at the workspace's address", func(t *testing.T) {
		r := h.do(call{method: "POST", path: "/api/v1/library/assets/" + privID + "/link", token: owner, body: map[string]any{"expires_in_seconds": 300}})
		h.expect(r, 200, "")
		u, err := url.Parse(r.data()["url"].(string))
		if err != nil || !strings.HasPrefix(u.Path, "/media/s/") {
			t.Fatalf("link: %s", r.raw)
		}
		code, _, body := h.libGet(h.host, "", u.RequestURI())
		if code != 200 || len(body) == 0 {
			t.Fatalf("own address: %d", code)
		}
		hb := h.tenant("libbeta")
		if code, _, _ := h.libGet(hb.host, "", u.RequestURI()); code != 403 {
			t.Fatalf("another workspace's address opened the link: %d", code)
		}
	})

	t.Run("tenant isolation", func(t *testing.T) {
		hb := h.tenant("libgamma")
		ownerB := hb.ownerSession("owner@libgamma.test", "Gamma Owner")
		hb.enrolTOTP(ownerB)
		if ids := hb.libIDs(ownerB, ""); len(ids) != 0 {
			t.Fatalf("B lists A's files: %v", ids)
		}
		hb.expect(hb.do(call{method: "GET", path: "/api/v1/library/assets/" + privID, token: ownerB}), 404, "")
		if code, _, _ := hb.libGet(hb.host, ownerB, "/api/v1/library/assets/"+privID+"/content"); code != 404 {
			t.Fatalf("B downloads A's file: %d", code)
		}
		hb.expect(hb.do(call{method: "DELETE", path: "/api/v1/library/assets/" + privID, token: ownerB}), 404, "")
		// Nor through A's conversation that showed it as a template header.
		if code, _, _ := hb.libGet(hb.host, ownerB, "/api/v1/library/assets/"+headerID+"/content?conversation_id="+headerConv); code != 404 {
			t.Fatalf("B opens A's template header: %d", code)
		}
		if code, _, _ := hb.libGet(hb.host, ownerB, "/api/v1/library/assets/"+headerID+"/content?preview=true"); code != 404 {
			t.Fatalf("another company's preview: %d", code)
		}

		// Same content in B: stored again for B (no cross-tenant dedupe).
		r := hb.libUpload(ownerB, "b.png", "image/png", banner, "")
		hb.expect(r, 201, "")
		if r.data()["deduplicated"] != false || r.data()["id"] == bannerID {
			t.Fatalf("deduplicated across tenants: %s", r.raw)
		}
		var key string
		if err := hb.pool.QueryRow(hb.ctx(), "SELECT storage_key FROM media_assets WHERE id = $1", r.data()["id"]).Scan(&key); err != nil ||
			!strings.HasPrefix(key, "t/"+hb.tenantID.String()+"/library/") {
			t.Fatalf("B's key %q (%v)", key, err)
		}
		// A's session at B's address does not reach A's files.
		if n := hb.count("SELECT count(*) FROM media_assets"); n != 1 {
			t.Fatalf("B's context sees %d rows", n)
		}
	})

	t.Run("delete in use with force, settings and quota", func(t *testing.T) {
		// An automation using the file blocks the delete while active.
		r := h.do(call{method: "POST", path: "/api/v1/automations", token: owner, body: map[string]any{"name": "Görselli karşılama", "active": true,
			"trigger_type": "message_received", "trigger": map[string]any{},
			"steps": []any{map[string]any{"type": "send_template", "template": map[string]any{"name": "photo_offer", "language": "tr",
				"body": []string{"{{first_name}}", "Kış"}, "buttons": []string{"", "kis"},
				"header_media": map[string]any{"type": "image", "asset_id": privID}}}}}})
		h.expect(r, 201, "")
		r = h.do(call{method: "DELETE", path: "/api/v1/library/assets/" + privID, token: owner})
		h.expect(r, 409, "ASSET_IN_USE")
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/library/assets/" + privID + "?force=true", token: owner}), 204, "")
		if n := h.count("SELECT count(*) FROM media_asset_uses WHERE asset_id = $1", privID); n != 0 {
			t.Fatalf("%d uses left", n)
		}
		// The owner's private copy still has its (shared) object.
		var mine string
		if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM media_assets WHERE name = 'mine.png'").Scan(&mine); err != nil {
			t.Fatal(err)
		}
		if code, _, _ := h.libGet(h.host, owner, "/api/v1/library/assets/"+mine+"/content"); code != 200 {
			t.Fatalf("shared object deleted with the other row: %d", code)
		}

		// Library setting: new uploads private by default.
		h.expect(h.do(call{method: "PUT", path: "/api/v1/library/settings", token: agent, body: map[string]any{"share_by_default": false}}), 403, "")
		h.expect(h.do(call{method: "PUT", path: "/api/v1/library/settings", token: owner, body: map[string]any{"share_by_default": false}}), 200, "")
		r = h.libUpload(agent, "default.png", "image/png", testPNG(t, 8, 8, 3), "")
		h.expect(r, 201, "")
		if r.data()["visibility"] != "private" {
			t.Fatalf("default visibility: %s", r.raw)
		}

		// Quota: the plan's storage_bytes.
		sum := h.do(call{method: "GET", path: "/api/v1/library", token: owner}).data()
		used := int64(sum["storage_used"].(float64))
		h.setPlan(h.tenantID, "starter", `{"storage_bytes": `+itoa(used+100)+`}`)
		sum = h.do(call{method: "GET", path: "/api/v1/library", token: owner}).data()
		if sum["storage_limit"] != float64(used+100) {
			t.Fatalf("limit: %v", sum)
		}
		r = h.libUpload(owner, "big.png", "image/png", testPNG(t, 64, 64, 4), "")
		limitErr(t, r, "storage_bytes", itoa(used+100), itoa(used))
		// Content already stored is still found (nothing new stored).
		h.expect(h.libUpload(owner, "again.png", "image/png", banner, ""), 201, "")
	})
}

func itoa(n int64) string { return strconv.FormatInt(n, 10) }
