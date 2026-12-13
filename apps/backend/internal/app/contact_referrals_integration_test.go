//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

func adReferral(sourceID, headline string) map[string]any {
	return map[string]any{"source_url": "https://fb.me/ad/" + sourceID, "source_id": sourceID, "source_type": "ad",
		"headline": headline, "body": "Summer offer", "media_type": "image", "image_url": "https://scontent.example/i.jpg",
		"video_url": "https://scontent.example/v.mp4", "thumbnail_url": "https://scontent.example/t.jpg",
		"ctwa_clid": "AR-click-1", "welcome_message": map[string]any{"text": "Hi, how can we help?"}}
}

// An ad message stores every referral field and the contact read returns it.
func TestReferralStoredOnInbound(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110001", "wamid.ad-1", "Merhaba", adReferral("120001", "Summer sale"), time.Now()))

	var typ, id, url, headline, body, media, img, vid, thumb, clid, welcome string
	if err := h.pool.QueryRow(h.ctx(), `SELECT source_type, source_id, source_url, headline, body, media_type, image_url, video_url,
		thumbnail_url, ctwa_clid, welcome_text FROM contact_referrals`).Scan(&typ, &id, &url, &headline, &body, &media, &img, &vid, &thumb, &clid, &welcome); err != nil {
		t.Fatal(err)
	}
	if typ != "ad" || id != "120001" || url != "https://fb.me/ad/120001" || headline != "Summer sale" || body != "Summer offer" ||
		media != "image" || img != "https://scontent.example/i.jpg" || vid != "https://scontent.example/v.mp4" ||
		thumb != "https://scontent.example/t.jpg" || clid != "AR-click-1" || welcome != "Hi, how can we help?" {
		t.Fatalf("stored: %s %s %s %s %s %s %s %s %s %s %s", typ, id, url, headline, body, media, img, vid, thumb, clid, welcome)
	}
	if h.count("SELECT count(*) FROM contact_referrals WHERE message_id IS NOT NULL") != 1 {
		t.Fatal("referral not linked to its message")
	}

	// A retry of the same wamid is a duplicate delivery: still one row.
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110001", "wamid.ad-1", "Merhaba", adReferral("120001", "Summer sale"), time.Now()))
	if n := h.count("SELECT count(*) FROM contact_referrals"); n != 1 {
		t.Fatalf("retry made %d rows", n)
	}

	r := h.do(call{method: "GET", path: "/api/v1/contacts/" + h.contactID("+905321110001"), token: token})
	h.expect(r, 200, "")
	refs, _ := r.data()["referrals"].([]any)
	if len(refs) != 1 {
		t.Fatalf("referrals: %s", r.raw)
	}
	first := refs[0].(map[string]any)
	if first["headline"] != "Summer sale" || first["source_id"] != "120001" || first["thumbnail_url"] != "https://scontent.example/t.jpg" ||
		first["source_url"] != "https://fb.me/ad/120001" || first["welcome_text"] != "Hi, how can we help?" {
		t.Fatalf("api referral: %v", first)
	}
}

// Every ad message is kept, not only the first; messages without a
// referral add nothing.
func TestReferralKeptForEveryAdMessage(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110002", "wamid.ad-a", "one", adReferral("120001", "Summer sale"), time.Now()))
	h.webhook(whatsapptest.InboundText(testPNID, "905321110002", "wamid.plain", "plain", "", time.Now()))
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110002", "wamid.ad-b", "two", adReferral("120002", "Winter sale"), time.Now()))
	if n := h.count("SELECT count(*) FROM contact_referrals"); n != 2 {
		t.Fatalf("rows = %d, want 2", n)
	}
	r := h.do(call{method: "GET", path: "/api/v1/contacts/" + h.contactID("+905321110002"), token: token})
	h.expect(r, 200, "")
	refs := r.data()["referrals"].([]any)
	if len(refs) != 2 || refs[0].(map[string]any)["source_id"] != "120002" {
		t.Fatalf("newest first expected: %s", r.raw)
	}
}

// The segment fields came_from_ad / ad_source_id select ad contacts.
func TestSegmentCameFromAd(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110003", "wamid.s-ad", "hi", adReferral("120009", "Spring"), time.Now()))
	h.webhook(whatsapptest.InboundText(testPNID, "905321110004", "wamid.s-plain", "hi", "", time.Now()))

	count := func(def map[string]any) float64 {
		r := h.do(call{method: "POST", path: "/api/v1/segments/preview", token: token, body: map[string]any{"definition": def}})
		h.expect(r, 200, "")
		return r.data()["count"].(float64)
	}
	if n := count(map[string]any{"field": "came_from_ad", "operator": "is_true"}); n != 1 {
		t.Fatalf("came_from_ad true = %v", n)
	}
	if n := count(map[string]any{"field": "came_from_ad", "operator": "is_false"}); n != 1 {
		t.Fatalf("came_from_ad false = %v", n)
	}
	if n := count(map[string]any{"field": "ad_source_id", "operator": "eq", "value": "120009"}); n != 1 {
		t.Fatalf("ad_source_id = %v", n)
	}
	if n := count(map[string]any{"field": "ad_source_id", "operator": "eq", "value": "nope"}); n != 0 {
		t.Fatalf("ad_source_id nope = %v", n)
	}
}

// The automation conditions contact.came_from_ad / contact.ad_source_id save
// and decide a branch.
func TestAutomationConditionCameFromAd(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	auto := h.automation(token, map[string]any{"name": "Ad welcome", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "condition", "if": map[string]any{"field": "contact.came_from_ad", "operator": "is_true"},
			"then": []any{map[string]any{"type": "add_tag", "tag": "from-ad"}},
			"else": []any{map[string]any{"type": "add_tag", "tag": "organic"}}}}})
	_ = auto
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110005", "wamid.c-ad", "hi", adReferral("120010", "Spring"), time.Now()))
	h.webhook(whatsapptest.InboundText(testPNID, "905321110006", "wamid.c-plain", "hi", "", time.Now()))
	h.drain()
	tagged := func(phone, tag string) int {
		return h.count(`SELECT count(*) FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id JOIN contacts c ON c.id = ct.contact_id
			WHERE c.phone_e164 = $1 AND t.name = $2`, phone, tag)
	}
	if tagged("+905321110005", "from-ad") != 1 || tagged("+905321110006", "organic") != 1 {
		t.Fatal("condition did not branch on the ad")
	}
}

// ad_source_id means "any ad the contact ever came from": clicking ad A and
// later ad B still matches A; "is not A" means never clicked A.
func TestSegmentAdSourceMatchesAnyAd(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110007", "wamid.m-a", "hi", adReferral("A", "Ad A"), time.Now()))
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110007", "wamid.m-b", "again", adReferral("B", "Ad B"), time.Now()))
	h.webhook(whatsapptest.InboundText(testPNID, "905321110008", "wamid.m-none", "hi", "", time.Now()))
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110009", "wamid.m-b2", "hi", adReferral("B", "Ad B"), time.Now()))

	count := func(op string, v any) float64 {
		r := h.do(call{method: "POST", path: "/api/v1/segments/preview", token: token, body: map[string]any{
			"definition": map[string]any{"field": "ad_source_id", "operator": op, "value": v}}})
		h.expect(r, 200, "")
		return r.data()["count"].(float64)
	}
	if n := count("eq", "A"); n != 1 {
		t.Fatalf("eq A = %v, want 1", n)
	}
	if n := count("eq", "B"); n != 2 {
		t.Fatalf("eq B = %v, want 2 (the contact that clicked A then B matches)", n)
	}
	// Never clicked A: the contact without ads and the one that only clicked B.
	if n := count("neq", "A"); n != 2 {
		t.Fatalf("neq A = %v, want 2", n)
	}
	if n := count("in", []string{"A", "zzz"}); n != 1 {
		t.Fatalf("in = %v", n)
	}
	if n := count("not_in", []string{"A", "B"}); n != 1 {
		t.Fatalf("not_in = %v, want 1 (no ads)", n)
	}
	r := h.do(call{method: "POST", path: "/api/v1/segments/preview", token: token, body: map[string]any{
		"definition": map[string]any{"field": "ad_source_id", "operator": "contains", "value": "A"}}})
	h.expect(r, 422, "VALIDATION_ERROR")
}

// The automation condition matches any ad ever clicked too.
func TestAutomationConditionAdSourceAnyAd(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	h.automation(token, map[string]any{"name": "Ad A", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "condition", "if": map[string]any{"field": "contact.ad_source_id", "operator": "equals", "value": "A"},
			"then": []any{map[string]any{"type": "add_tag", "tag": "clicked-a"}},
			"else": []any{map[string]any{"type": "add_tag", "tag": "never-a"}}}}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/automations", token: token, body: map[string]any{"name": "bad", "active": true, "trigger_type": "message_received",
		"steps": []any{map[string]any{"type": "condition", "if": map[string]any{"field": "contact.ad_source_id", "operator": "contains", "value": "A"},
			"then": []any{map[string]any{"type": "add_tag", "tag": "x"}}}}}}), 422, "VALIDATION_ERROR")
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110010", "wamid.x-a", "hi", adReferral("A", "Ad A"), time.Now()))
	h.webhook(whatsapptest.InboundAdText(testPNID, "905321110010", "wamid.x-b", "hi", adReferral("B", "Ad B"), time.Now()))
	h.webhook(whatsapptest.InboundText(testPNID, "905321110011", "wamid.x-n", "hi", "", time.Now()))
	h.drain()
	tagged := func(phone, tag string) int {
		return h.count(`SELECT count(*) FROM contact_tags ct JOIN tags t ON t.id = ct.tag_id JOIN contacts c ON c.id = ct.contact_id
			WHERE c.phone_e164 = $1 AND t.name = $2`, phone, tag)
	}
	// The second message (ad B) runs the automation again: A is still matched.
	if tagged("+905321110010", "clicked-a") != 1 || tagged("+905321110010", "never-a") != 0 || tagged("+905321110011", "never-a") != 1 {
		t.Fatal("ad_source_id condition did not match any clicked ad")
	}
}
