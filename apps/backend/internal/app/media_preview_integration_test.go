//go:build integration

package app

import (
	"bytes"
	"errors"
	"image"
	"image/jpeg"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// mediaGet reads path with If-None-Match.
func (h *harness) mediaGet(token, path, etag string) int {
	h.t.Helper()
	req, _ := http.NewRequest("GET", h.srv.URL+path, nil)
	req.Header.Set(httpx.BFFHeader, bffSecret)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("If-None-Match", etag)
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatal(err)
	}
	defer res.Body.Close()
	return res.StatusCode
}

func testPhoto(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 1600, 1200))
	n := uint32(3)
	for i := range img.Pix {
		n = n*1664525 + 1013904223
		img.Pix[i] = uint8(n >> 24)
	}
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, nil); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// The small copies of customers' photos and library images: who gets them,
// what a browser may keep, and that a member of another department gets
// nothing, not even a 304 for a file they loaded before.
func TestMediaPreviews(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	seller, sellerID := h.invite(owner, "satis@example.com", "agent")
	photo := testPhoto(t)
	h.meta.AddMedia("media-1", "image/jpeg", photo)
	h.meta.AddMedia("media-2", "application/pdf", []byte("%PDF-1.7"))
	h.webhook(whatsapptest.InboundMedia(testPNID, testCustomer, "wamid.img", "image", "media-1", "image/jpeg", "", time.Now()))
	h.webhook(whatsapptest.InboundMedia(testPNID, testCustomer, "wamid.doc", "document", "media-2", "application/pdf", "", time.Now()))
	conv := h.conversationOf(testCustomer)
	media := map[string]string{}
	for _, m := range h.do(call{method: "GET", path: "/api/v1/conversations/" + conv + "/messages", token: owner}).list() {
		id := m.(map[string]any)["media"].(map[string]any)["id"].(string)
		media[m.(map[string]any)["type"].(string)] = id
		if err := h.svc.messaging.DownloadMedia(h.ctx(), uuid.MustParse(id)); err != nil {
			t.Fatal(err)
		}
	}
	path := "/api/v1/conversations/" + conv + "/media/"

	res, body := h.download(path+media["image"]+"?preview=true", seller)
	etag := res.Header.Get("ETag")
	cfg, err := jpeg.DecodeConfig(bytes.NewReader(body))
	if err != nil || res.StatusCode != 200 || cfg.Width != 640 || cfg.Height != 480 || etag == "" ||
		res.Header.Get("Cache-Control") != "private, max-age=86400, immutable" || res.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("preview: %d %dx%d %v %v", res.StatusCode, cfg.Width, cfg.Height, err, res.Header)
	}
	if code := h.mediaGet(seller, path+media["image"]+"?preview=true", etag); code != 304 {
		t.Fatalf("known preview: %d", code)
	}
	res, body = h.download(path+media["image"], seller)
	if res.StatusCode != 200 || !bytes.Equal(body, photo) || res.Header.Get("ETag") == etag {
		t.Fatalf("original: %d %d bytes %v", res.StatusCode, len(body), res.Header)
	}
	res, body = h.download(path+media["document"]+"?preview=true", seller)
	if res.StatusCode != 200 || string(body) != "%PDF-1.7" || res.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("document: %d %q %v", res.StatusCode, body, res.Header)
	}

	// The library: one address for every conversation, downloads never kept.
	r := h.libUpload(owner, "kampanya.png", "image/png", testPNG(t, 2000, 2000, 1), "visibility=team")
	h.expect(r, 201, "")
	content := "/api/v1/library/assets/" + r.data()["id"].(string) + "/content"
	res, body = h.download(content+"?preview=true", seller)
	if res.StatusCode != 200 || res.Header.Get("Cache-Control") != "private, max-age=86400, immutable" || res.Header.Get("Content-Type") != "image/jpeg" {
		t.Fatalf("library preview: %d %d bytes %v", res.StatusCode, len(body), res.Header)
	}
	if code := h.mediaGet(seller, content+"?preview=true", res.Header.Get("ETag")); code != 304 {
		t.Fatalf("known library preview: %d", code)
	}
	if res, _ = h.download(content+"?download=true&preview=true", seller); res.Header.Get("Cache-Control") != "no-store" || res.Header.Get("Content-Type") != "image/png" {
		t.Fatalf("download: %v", res.Header)
	}

	// Departments mode: the conversation is Support's, the member Sales'.
	sales := h.createDepartment(owner, "Satış", "sales")
	support := h.createDepartment(owner, "Destek", "support")
	h.expect(h.do(call{method: "PUT", path: "/api/v1/departments/" + sales + "/members", token: owner,
		body: map[string]any{"members": []map[string]any{{"user_id": sellerID, "role": "member"}}}}), 200, "")
	h.placeIn(conv, support)
	h.enterDepartmentsMode(owner)
	for _, q := range []string{"", "?preview=true"} {
		if code := h.mediaGet(seller, path+media["image"]+q, etag); code != 404 {
			t.Fatalf("another department's photo%s: %d", q, code)
		}
	}
	if code := h.mediaGet(owner, path+media["image"]+"?preview=true", etag); code != 304 {
		t.Fatalf("owner: %d", code)
	}

	// The preview goes with the file.
	var key string
	if err := h.pool.QueryRow(h.ctx(), "SELECT storage_key FROM media_files WHERE id = $1", media["image"]).Scan(&key); err != nil {
		t.Fatal(err)
	}
	st := h.svc.inbox.MediaStore().Store()
	if _, err := st.Stat(h.ctx(), storage.PreviewKey(key)); err != nil {
		t.Fatalf("stored preview: %v", err)
	}
	if err := h.svc.messaging.DeleteMedia(h.ctx(), key); err != nil {
		t.Fatal(err)
	}
	if _, err := st.Stat(h.ctx(), storage.PreviewKey(key)); !errors.Is(err, storage.ErrNotFound) {
		t.Fatalf("the preview outlived its photo: %v", err)
	}
}
