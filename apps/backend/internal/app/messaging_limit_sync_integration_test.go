//go:build integration

package app

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// metaReportsLimit makes Meta report the given messaging limit for the test
// number from now on and syncs the account once.
func (h *harness) metaReportsLimit(token, tier string) {
	h.t.Helper()
	h.meta.RemovePhoneNumber(testWABA, testPNID)
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: testPNID, DisplayPhoneNumber: "+1 555-010-0000", VerifiedName: "Acme",
		QualityRating: "GREEN", MessagingLimit: tier})
	var account string
	if err := h.pool.QueryRow(h.ctx(), "SELECT account_id::text FROM phone_numbers WHERE phone_number_id = $1", testPNID).Scan(&account); err != nil {
		h.t.Fatal(err)
	}
	h.expect(h.do(call{method: "POST", path: "/api/v1/channels/accounts/" + account + "/sync", token: token}), 200, "")
}

func (h *harness) storedLimit() string {
	h.t.Helper()
	var tier string
	if err := h.pool.QueryRow(h.ctx(), "SELECT messaging_limit FROM phone_numbers WHERE phone_number_id = $1", testPNID).Scan(&tier); err != nil {
		h.t.Fatal(err)
	}
	return tier
}

// Meta sometimes leaves the messaging limit out; the account sync must not
// wipe the tier it knew, while any limit Meta does report overwrites it.
func TestSyncKeepsKnownMessagingLimitWhenMetaReportsNone(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_1K")
	if got := h.storedLimit(); got != "TIER_1K" {
		t.Fatalf("after connect: %q", got)
	}
	h.metaReportsLimit(token, "")
	if got := h.storedLimit(); got != "TIER_1K" {
		t.Fatalf("an empty limit wiped the tier: %q", got)
	}
	h.metaReportsLimit(token, "TIER_10K")
	if got := h.storedLimit(); got != "TIER_10K" {
		t.Fatalf("a new limit did not change the tier: %q", got)
	}
	h.metaReportsLimit(token, "")
	h.metaReportsLimit(token, "TIER_UNLIMITED")
	if got := h.storedLimit(); got != "TIER_UNLIMITED" {
		t.Fatalf("TIER_UNLIMITED did not overwrite: %q", got)
	}
}

// A number whose limit was never known stays unknown after an empty sync.
func TestSyncLeavesUnknownMessagingLimitEmpty(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("")
	h.metaReportsLimit(token, "")
	if got := h.storedLimit(); got != "" {
		t.Fatalf("limit appeared from nowhere: %q", got)
	}
}

// The campaign cap that depends on the tier still applies after a sync in
// which Meta reported no limit.
func TestCampaignLimitStillAppliesAfterEmptyLimitSync(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("TIER_250")
	h.metaReportsLimit(token, "")
	if got := h.storedLimit(); got != "TIER_250" {
		t.Fatalf("empty sync wiped the tier: %q", got)
	}
	h.svc.campaigns.TickInterval = 0
	ctx := h.ctx()
	tag := h.seedTagged(300, "+90563", "limit")
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	deadline := time.Now().Add(time.Minute)
	for h.status(id) != "paused_limit" {
		if time.Now().After(deadline) {
			t.Fatalf("not paused by the limit: %s", h.status(id))
		}
		if h.pump(ctx, 16) == 0 {
			time.Sleep(10 * time.Millisecond)
		}
	}
	h.pump(ctx, 16)
	if sent := h.count("SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id); sent != 250 {
		t.Fatalf("sent %d, want exactly the 250 the tier allows", sent)
	}
}
