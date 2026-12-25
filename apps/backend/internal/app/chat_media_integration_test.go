//go:build integration

package app

import (
	"bytes"
	"context"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/linkpreview"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
)

// What was sent shows in the thread like the customer sees it: a library
// file (an offer's image) and a file uploaded in the composer.
func TestSentMediaShowsInTheThread(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	agent, agentID := h.invite(owner, "agent@example.com", "agent")
	h.inbound(testCustomer, "wamid.m1", "Merhaba", time.Now().Add(-time.Minute))
	conv := h.conversationOf(testCustomer)
	h.expect(h.do(call{method: "PUT", path: "/api/v1/conversations/" + conv + "/assignment", token: owner, body: map[string]any{"assignee_id": agentID}}), 200, "")
	path := "/api/v1/conversations/" + conv + "/messages"

	png := testPNG(t, 300, 200, 7)
	// Private to the owner: the thread shows it to whoever reads the thread.
	a := h.libUpload(owner, "teklif.png", "image/png", png, "visibility=private")
	h.expect(a, 201, "")
	asset := a.data()["id"].(string)
	b := h.libUpload(owner, "baska.png", "image/png", testPNG(t, 300, 200, 8), "visibility=private")
	h.expect(b, 201, "")

	r := h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"type": "image",
		"media": map[string]any{"asset_id": asset, "caption": "*Teklif*"}}})
	h.expect(r, 202, "")
	_, byID := h.history(agent, conv)
	m := byID[r.data()["id"].(string)]
	media, _ := m["media"].(map[string]any)
	if media == nil || media["id"] != asset || media["status"] != "stored" || media["mime_type"] != "image/png" || m["body"] != "*Teklif*" {
		t.Fatalf("library file: %v", m)
	}
	d, got := h.download("/api/v1/conversations/"+conv+"/media/"+asset, agent)
	if d.StatusCode != 200 || !bytes.Equal(got, png) {
		t.Fatalf("library file: %d, %d bytes", d.StatusCode, len(got))
	}
	// Not a way to read the rest of the library.
	if d, _ := h.download("/api/v1/conversations/"+conv+"/media/"+b.data()["id"].(string), agent); d.StatusCode != 404 {
		t.Fatalf("a file nobody sent here: %d", d.StatusCode)
	}
	// The file is deleted: the caption stays.
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/library/assets/" + asset + "?force=true", token: owner}), 204, "")
	if _, byID = h.history(agent, conv); byID[r.data()["id"].(string)]["media"] != nil {
		t.Fatal("a deleted file is still listed")
	}

	up := h.rawUpload("POST", "/api/v1/media?filename=foto.png", owner, "image/png", png)
	h.expect(up, 201, "")
	r = h.do(call{method: "POST", path: path, token: owner, body: map[string]any{"type": "image", "media": map[string]any{"id": up.data()["id"]}}})
	h.expect(r, 202, "")
	id := r.data()["id"].(string)
	_, byID = h.history(agent, conv)
	media = byID[id]["media"].(map[string]any)
	if media["status"] != "pending" {
		t.Fatalf("before the download: %v", media)
	}
	if err := h.svc.messaging.DownloadMedia(h.ctx(), uuid.MustParse(media["id"].(string))); err != nil {
		t.Fatal(err)
	}
	_, byID = h.history(agent, conv)
	media = byID[id]["media"].(map[string]any)
	if media["status"] != "stored" || media["mime_type"] != "image/png" {
		t.Fatalf("after the download: %v", media)
	}
	if h.changedEvents(conv, id, realtime.ChangedMedia) != 1 {
		t.Fatal("open threads were not told")
	}
}

func (h *harness) changedEvents(conversation, message, changed string) int {
	h.t.Helper()
	n := 0
	for _, e := range h.rtEvents() {
		if e.channel == realtime.ConversationChannel(uuid.MustParse(conversation)) && e.body["type"] == realtime.TypeMessageUpdated &&
			e.body["message_id"] == message && e.body["changed"] == changed {
			n++
		}
	}
	return n
}

type fakePages struct {
	asked []string
	image []byte
}

func (f *fakePages) Fetch(_ context.Context, link string) (linkpreview.Preview, error) {
	f.asked = append(f.asked, link)
	if link == "https://example.com/down" {
		return linkpreview.Preview{}, linkpreview.ErrNone
	}
	return linkpreview.Preview{Title: "Kış indirimi", Description: "Yüzde 30", SiteName: "Örnek", Image: f.image, ImageWidth: 300, ImageHeight: 200}, nil
}

func TestLinkPreviews(t *testing.T) {
	h := newHarness(t)
	owner, _ := h.connect()
	pages := &fakePages{image: []byte("\xff\xd8\xff jpeg")}
	h.svc.messaging.SetLinkFetcher(pages)
	// The worker's task of a message.
	run := func(wamid string) {
		t.Helper()
		var id uuid.UUID
		if err := h.pool.QueryRow(h.ctx(), "SELECT id FROM messages WHERE wamid = $1", wamid).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if err := h.svc.messaging.FetchLinkPreview(h.ctx(), id); err != nil {
			t.Fatal(err)
		}
	}
	at := time.Now().Add(-time.Minute)
	const link = "https://example.com/kampanya?utm=1"
	h.inbound(testCustomer, "wamid.l1", "Bakar mısınız: "+link+".", at)
	if n := h.count("SELECT count(*) FROM outbox_events WHERE topic = $1", "task:"+messaging.TypeLinkPreview); n != 1 {
		t.Fatalf("%d look-ups scheduled", n)
	}
	run("wamid.l1")
	run("wamid.l1")
	h.inbound(testCustomer, "wamid.l2", "Yine "+link, at.Add(time.Second))
	run("wamid.l2")
	h.inbound(testCustomer, "wamid.l3", "https://example.com/down", at.Add(2*time.Second))
	run("wamid.l3")
	run("wamid.l3")
	if len(pages.asked) != 2 || pages.asked[0] != link || pages.asked[1] != "https://example.com/down" {
		t.Fatalf("each page is read once: %v", pages.asked)
	}

	// A signed address is not looked up, and no address is stored outside
	// the messages.
	h.inbound(testCustomer, "wamid.l4", "https://b.example.com/x.png?X-Amz-Signature=ff", at.Add(3*time.Second))
	run("wamid.l4")
	if len(pages.asked) != 2 || h.count("SELECT count(*) FROM outbox_events WHERE topic = $1", "task:"+messaging.TypeLinkPreview) != 3 {
		t.Fatalf("a signed address was looked up: %v", pages.asked)
	}
	if h.count("SELECT count(*) FROM link_previews") != 2 || h.count("SELECT count(*) FROM outbox_events WHERE payload::text LIKE '%example.com%' AND topic LIKE 'task:whatsapp:link%'") != 0 {
		t.Fatal("stored previews")
	}

	conv := h.conversationOf(testCustomer)
	list, _ := h.history(owner, conv)
	var with int
	var image string
	for _, m := range list {
		p, ok := m["link_preview"].(map[string]any)
		if !ok {
			continue
		}
		with++
		if p["url"] != link || p["title"] != "Kış indirimi" || p["site_name"] != "Örnek" || p["description"] != "Yüzde 30" {
			t.Fatalf("preview: %v", p)
		}
		image = p["image"].(map[string]any)["id"].(string)
		if h.changedEvents(conv, m["id"].(string), realtime.ChangedLinkPreview) == 0 {
			t.Fatal("open threads were not told")
		}
	}
	if with != 2 {
		t.Fatalf("%d messages show a preview", with)
	}
	d, b := h.download("/api/v1/conversations/"+conv+"/media/"+image, owner)
	if d.StatusCode != 200 || d.Header.Get("Content-Type") != "image/jpeg" || !bytes.Equal(b, pages.image) {
		t.Fatalf("picture: %d %v", d.StatusCode, d.Header)
	}
}
