//go:build integration

package app

import (
	"reflect"
	"strings"
	"testing"
	"time"
)

// An erased contact leaves no number behind in the campaigns, whose totals
// stay; what it had refused holds for whoever is added with that number.
func TestErasedContactInCampaigns(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_UNLIMITED")
	tag := h.seedConsenting(3, "+90562")
	campaign := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + campaign + "/start", token: token, body: map[string]any{}}), 200, "")
	if st := h.runCampaign(campaign, 30*time.Second); st != "completed" {
		t.Fatal(st)
	}
	counts := func() any {
		t.Helper()
		r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + campaign, token: token})
		h.expect(r, 200, "")
		return r.data()["counts"]
	}
	var refused, silent, refusedPhone, silentPhone string
	if err := h.pool.QueryRow(h.ctx(), `SELECT min(contact_id::text), max(contact_id::text) FROM campaign_recipients WHERE campaign_id = $1`, campaign).Scan(&refused, &silent); err != nil {
		t.Fatal(err)
	}
	for id, phone := range map[string]*string{refused: &refusedPhone, silent: &silentPhone} {
		if err := h.pool.QueryRow(h.ctx(), `SELECT phone_e164 FROM contacts WHERE id = $1`, id).Scan(phone); err != nil {
			t.Fatal(err)
		}
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + refused + "/consent", token: token,
		body: map[string]any{"category": "marketing", "status": "opted_out"}}), 200, "")
	before := counts()
	for _, id := range []string{refused, silent} {
		h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id + "?erase=true", token: token}), 204, "")
	}

	h.want(1, `SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND phone_e164 IS NOT NULL`, campaign)
	h.want(3, `SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1`, campaign)
	if after := counts(); !reflect.DeepEqual(before, after) {
		t.Fatalf("totals changed: %v, before %v", after, before)
	}
	// The recount by the job must not take the erased messages away either.
	if c := h.countersMatchRecompute(campaign); c["m_sent"] != 3 || c["recipients"] != 3 {
		t.Fatalf("counters: %v", c)
	}
	r := h.do(call{method: "GET", path: "/api/v1/campaigns/" + campaign + "/recipients", token: token})
	h.expect(r, 200, "")
	if len(r.list()) != 3 || strings.Contains(string(r.raw), refusedPhone) || strings.Contains(string(r.raw), silentPhone) {
		t.Fatalf("recipients: %s", r.raw)
	}
	h.want(1, `SELECT count(*) FROM erased_opt_outs`)
	h.want(0, `SELECT count(*) FROM erased_opt_outs e WHERE e::text LIKE '%' || $1 || '%'`, strings.TrimPrefix(refusedPhone, "+"))

	// Added again, with a yes from a file: the refusal holds.
	h.want(1, `WITH x AS (INSERT INTO contacts (phone_e164, marketing_consent) VALUES ($1, 'opted_in') RETURNING marketing_consent) SELECT count(*) FROM x WHERE marketing_consent = 'opted_out'`, refusedPhone)
	h.want(0, `SELECT count(*) FROM erased_opt_outs`)
	again := h.contactID(refusedPhone)
	if c := h.contactConsent(token, again); c["marketing"].(map[string]any)["status"] != "opted_out" {
		t.Fatalf("consent: %v", c)
	}
	if id := h.contact(token, map[string]any{"phone": silentPhone}); h.contactConsent(token, id)["marketing"].(map[string]any)["status"] == "opted_out" {
		t.Fatal("somebody who refused nothing is opted out")
	}

	// The person says yes later and is erased again: nothing is refused.
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + again + "/consent", token: token,
		body: map[string]any{"category": "marketing", "status": "opted_in", "note": "asked for it"}}), 200, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + again + "?erase=true", token: token}), 204, "")
	h.want(0, `SELECT count(*) FROM erased_opt_outs`)

	// Refused, erased, and the number is given to another contact.
	id := h.contact(token, map[string]any{"phone": refusedPhone})
	h.expect(h.do(call{method: "POST", path: "/api/v1/contacts/" + id + "/consent", token: token, body: map[string]any{"status": "opted_out"}}), 200, "")
	h.expect(h.do(call{method: "DELETE", path: "/api/v1/contacts/" + id + "?erase=true", token: token}), 204, "")
	other := h.contact(token, map[string]any{"phone": "+905629999999"})
	h.expect(h.do(call{method: "PATCH", path: "/api/v1/contacts/" + other, token: token, body: map[string]any{"phone": refusedPhone}}), 200, "")
	h.want(1, `SELECT count(*) FROM contacts WHERE id = $1 AND marketing_consent = 'opted_out' AND service_consent = 'opted_out' AND opted_out_at IS NOT NULL`, other)
}
