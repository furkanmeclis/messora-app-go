//go:build integration

package app

import (
	"bytes"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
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

// campaignLimits reads the number's limit wherever the API shows it for a
// campaign: the forecast, and the list of numbers.
func (h *harness) campaignLimits(token, phone string, audience map[string]any) (forecast, number map[string]any) {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/campaigns/forecast", token: token, body: map[string]any{"audience": audience,
		"phone_number_id": phone, "template_name": "order_update", "template_language": "en"}})
	h.expect(r, 200, "")
	forecast = r.data()["limit"].(map[string]any)
	r = h.do(call{method: "GET", path: "/api/v1/channels/phone-numbers", token: token})
	h.expect(r, 200, "")
	for _, x := range r.list() {
		if n := x.(map[string]any); n["id"] == phone {
			number, _ = n["campaign_limit"].(map[string]any)
		}
	}
	return forecast, number
}

func (h *harness) wantLimit(where string, got map[string]any, tier string, limit int, assumed bool) {
	h.t.Helper()
	if got["tier"] != tier || got["limit"] != float64(limit) || got["assumed"] != assumed {
		h.t.Fatalf("%s: %v, want tier %q, limit %d, assumed %v", where, got, tier, limit, assumed)
	}
}

// pumpUntil works the queues until the campaign has the status.
func (h *harness) pumpUntil(id, status string) {
	h.t.Helper()
	deadline := time.Now().Add(time.Minute)
	for h.status(id) != status {
		if time.Now().After(deadline) {
			h.t.Fatalf("status %s, want %s", h.status(id), status)
		}
		if h.pump(h.ctx(), 16) == 0 {
			time.Sleep(10 * time.Millisecond)
		}
	}
	h.pump(h.ctx(), 16)
}

func (h *harness) startToAll(token, tag string) string {
	h.t.Helper()
	id := h.newCampaign(token, map[string]any{"audience": map[string]any{"tag_id": tag}})
	h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/start", token: token}), 200, "")
	return id
}

// Until Meta reports a number's limit a campaign writes to 250 people a
// day: the rest waits and goes out the next day, nobody is dropped, and the
// forecast, the queue, the resume preview and the engine say the same.
func TestCampaignUnknownLimitIs250(t *testing.T) {
	h := newHarness(t)
	token, phone := h.connectWithLimit("")
	h.svc.campaigns.TickInterval = 0
	tag := h.seedTagged(300, "+90563", "limit")
	forecast, number := h.campaignLimits(token, phone, map[string]any{"tag_id": tag})
	h.wantLimit("forecast", forecast, "", 250, true)
	h.wantLimit("number", number, "", 250, true)
	if forecast["remaining"] != float64(250) || forecast["windows"] != float64(2) {
		t.Fatalf("forecast: %v", forecast)
	}
	id := h.startToAll(token, tag)
	h.pumpUntil(id, "paused_limit")
	h.want(250, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id)
	h.want(50, "SELECT count(*) FROM campaign_recipients WHERE campaign_id = $1 AND state = 'pending'", id)

	r := h.do(call{method: "GET", path: "/api/v1/campaigns/queue", token: token})
	h.expect(r, 200, "")
	h.wantLimit("queue", r.list()[0].(map[string]any)["limit"].(map[string]any), "", 250, true)
	r = h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume-preview", token: token})
	h.expect(r, 200, "")
	h.wantLimit("resume preview", r.data()["limit"].(map[string]any), "", 250, true)
	r = h.do(call{method: "GET", path: "/api/v1/campaigns/" + id + "/pauses", token: token})
	h.expect(r, 200, "")
	pause := r.list()[0].(map[string]any)
	if pause["reason"] != "messaging_limit" {
		t.Fatalf("pause: %v", pause)
	}
	h.wantLimit("pause", pause["detail"].(map[string]any), "", 250, true)

	// A day later the counted people age out.
	h.exec("UPDATE portfolio_reach SET last_at = last_at - interval '25 hours'")
	h.exec("UPDATE campaigns SET resume_at = now() - interval '1 second' WHERE id = $1", id)
	if _, err := h.svc.campaigns.StartDue(h.ctx()); err != nil {
		t.Fatal(err)
	}
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, 300)
	h.want(300, "SELECT count(*) FROM messages WHERE campaign_id = $1 AND status = 'sent'", id)
	// The default is never stored as if Meta had said it.
	if got := h.storedLimit(); got != "" {
		t.Fatalf("stored limit %q", got)
	}
}

// What Meta answers decides the limit; an answer Messora cannot read counts
// as unknown, and TIER_UNLIMITED stays without a cap.
func TestCampaignLimitByReportedTier(t *testing.T) {
	h := newHarness(t)
	token, phone := h.connectWithLimit("TIER_NOT_SET")
	for _, c := range []struct {
		tier    string
		limit   int
		assumed bool
	}{{"TIER_NOT_SET", 250, true}, {"SOMETHING_NEW", 250, true}, {"TIER_250", 250, false}, {"TIER_2K", 2000, false}, {"TIER_UNLIMITED", 0, false}} {
		h.metaReportsLimit(token, c.tier)
		forecast, number := h.campaignLimits(token, phone, map[string]any{"all": true})
		h.wantLimit("forecast of "+c.tier, forecast, c.tier, c.limit, c.assumed)
		h.wantLimit("number with "+c.tier, number, c.tier, c.limit, c.assumed)
		if got := h.storedLimit(); got != c.tier {
			t.Fatalf("stored %q, want %q", got, c.tier)
		}
	}
}

// A running campaign uses the limit Meta reports from the next tick on.
func TestReportedLimitReplacesTheDefaultWhileRunning(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connectWithLimit("")
	h.svc.campaigns.TickInterval = 0
	id := h.startToAll(token, h.seedTagged(300, "+90563", "limit"))
	for i := 0; i < 500 && h.count("SELECT count(*) FROM messages WHERE campaign_id = $1", id) == 0; i++ {
		h.pump(h.ctx(), 8)
	}
	h.webhook(whatsapptest.AccountChange(testWABA, "business_capability_update", map[string]any{"max_daily_conversations_per_business": 2000}))
	if st := h.runCampaign(id, time.Minute); st != "completed" {
		t.Fatalf("status %s", st)
	}
	h.assertExactlyOnce(id, 300)
	h.want(0, "SELECT count(*) FROM campaign_pauses WHERE campaign_id = $1", id)
}

// A campaign that already waits keeps its resume time when a higher limit
// arrives, whether it waits for a limit Meta reported or for the default;
// resumed by a person it goes on with the new limit at once.
func TestHigherLimitWhileWaiting(t *testing.T) {
	for _, tier := range []string{"TIER_250", ""} {
		t.Run("from "+tier, func(t *testing.T) {
			h := newHarness(t)
			token, _ := h.connectWithLimit(tier)
			h.svc.campaigns.TickInterval = 0
			id := h.startToAll(token, h.seedTagged(300, "+90563", "limit"))
			h.pumpUntil(id, "paused_limit")
			h.metaReportsLimit(token, "TIER_2K")
			if _, err := h.svc.campaigns.StartDue(h.ctx()); err != nil {
				t.Fatal(err)
			}
			if st := h.status(id); st != "paused_limit" {
				t.Fatalf("status %s after the limit rose", st)
			}
			r := h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume-preview", token: token})
			h.expect(r, 200, "")
			h.wantLimit("resume preview", r.data()["limit"].(map[string]any), "TIER_2K", 2000, false)
			h.expect(h.do(call{method: "POST", path: "/api/v1/campaigns/" + id + "/resume", token: token}), 200, "")
			if st := h.runCampaign(id, time.Minute); st != "completed" {
				t.Fatalf("status %s", st)
			}
			h.assertExactlyOnce(id, 300)
		})
	}
}

// The limit is the portfolio's: a number Meta reported none for uses what
// another number of its account knows, and both give the same answer.
func TestUnknownLimitUsesTheAccountsOtherNumber(t *testing.T) {
	h := newHarness(t)
	token, phone := h.connectWithLimit("")
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: "999000111", DisplayPhoneNumber: "+1 555-010-0001", VerifiedName: "Acme 2",
		QualityRating: "GREEN", MessagingLimit: "TIER_2K"})
	h.metaReportsLimit(token, "")
	var other string
	if err := h.pool.QueryRow(h.ctx(), "SELECT id::text FROM phone_numbers WHERE phone_number_id = '999000111'").Scan(&other); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{phone, other} {
		forecast, number := h.campaignLimits(token, id, map[string]any{"all": true})
		h.wantLimit("forecast", forecast, "TIER_2K", 2000, false)
		h.wantLimit("number", number, "TIER_2K", 2000, false)
	}
	if got := h.storedLimit(); got != "" {
		t.Fatalf("stored limit %q", got)
	}
}

// A tier Messora cannot read is logged also when another number's limit is
// used instead, and once however often it is read.
func TestUnreadableLimitIsLoggedWhenBorrowed(t *testing.T) {
	h := newHarness(t)
	token, phone := h.connectWithLimit("TIER_NOT_SET")
	h.meta.AddPhoneNumber(testWABA, whatsapp.PhoneNumber{ID: "999000111", DisplayPhoneNumber: "+1 555-010-0001", VerifiedName: "Acme 2",
		QualityRating: "GREEN", MessagingLimit: "TIER_2K"})
	h.metaReportsLimit(token, "TIER_NOT_SET")
	var out bytes.Buffer
	svc := campaigns.New(h.pool, h.svc.contacts, slog.New(slog.NewTextHandler(&out, nil)))
	id := uuid.MustParse(phone)
	for range 3 {
		f, err := svc.Forecast(h.ctx(), campaigns.ForecastInput{Audience: campaigns.Audience{All: true}, PhoneNumberID: &id,
			TemplateName: "order_update", TemplateLanguage: "en"})
		if err != nil {
			t.Fatal(err)
		}
		if f.Limit.Limit != 2000 || f.Limit.Assumed {
			t.Fatalf("limit: %+v", f.Limit)
		}
	}
	if n := strings.Count(out.String(), "messaging_limit=TIER_NOT_SET"); n != 1 {
		t.Fatalf("%d lines, want 1:\n%s", n, out.String())
	}
}
