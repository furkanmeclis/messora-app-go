//go:build integration

package app

import (
	"context"
	"net/netip"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/referrals"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The referral programme (docs/BILLING.md "Referral programme").

// referralSettings saves the programme's settings: the defaults switched
// on, changed by mut.
func (h *harness) referralSettings(mut func(m map[string]any)) map[string]any {
	h.t.Helper()
	m := map[string]any{"enabled": true, "referee_trial_days": 7, "referee_discount_code": nil, "hold_days": 14, "monthly_cap": 10,
		"ip_window_days": 30, "daily_signup_threshold": 5, "tiers": []any{
			map[string]any{"referrals": 1, "reward": map[string]any{"kind": "ai_credits", "credits": 500}},
		}}
	if mut != nil {
		mut(m)
	}
	r := h.adminDo(call{method: "PUT", path: "/referrals/settings", body: m})
	h.expect(r, 200, "")
	return r.data()
}

// referralOverview is the workspace's referrals page.
func (h *harness) referralOverview(token string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "GET", path: "/api/v1/referrals", token: token})
	h.expect(r, 200, "")
	return r.data()
}

// joinWith signs referee up with code the way the sign-up does (the hook
// in a platform transaction scoped to the new company).
func (h *harness) joinWith(referee *harness, code, email, ip string) {
	h.t.Helper()
	ctx := tenant.Platform(context.Background())
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		h.t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := db.New(tx)
	if err := q.SetTenantLocal(ctx, referee.tenantID.String()); err != nil {
		h.t.Fatal(err)
	}
	after, err := h.svc.referrals.Signup(ctx, q, identity.ReferralSignup{Code: code, TenantID: referee.tenantID, Email: email,
		IP: netip.MustParseAddr(ip)})
	if err != nil {
		h.t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		h.t.Fatal(err)
	}
	if after != nil {
		after(context.Background())
	}
}

// referralOf reads the referral of the invited company id.
func (h *harness) referralOf(id uuid.UUID) (status string, flags []string, holdUntil *time.Time) {
	h.t.Helper()
	if err := h.owner.QueryRow(context.Background(), `SELECT status, flags, hold_until FROM referrals WHERE referee_tenant_id = $1`, id).
		Scan(&status, &flags, &holdUntil); err != nil {
		h.t.Fatalf("referral of %s: %v", id, err)
	}
	return status, flags, holdUntil
}

// trialEnd reads the tenant's trial end.
func (h *harness) trialEnd() time.Time {
	h.t.Helper()
	var end *time.Time
	if err := h.owner.QueryRow(context.Background(), `SELECT trial_ends_at FROM tenants WHERE id = $1`, h.tenantID).Scan(&end); err != nil || end == nil {
		h.t.Fatalf("trial end: %v %v", end, err)
	}
	return *end
}

// payPlan chooses a plan and pays its proforma by transfer; it returns
// the proforma.
func (h *harness) payPlan(token string) map[string]any {
	h.t.Helper()
	r := h.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: token, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
	h.expect(r, 200, "")
	f := r.data()["proforma"].(map[string]any)
	tr := h.transfer(f["total"].(string), f["reference"].(string))
	h.match(tr["id"].(string), f["id"].(string))
	if p := h.proforma(token, f["id"].(string)); p["status"] != "paid" {
		h.t.Fatalf("not paid: %v", p)
	}
	return f
}

// newReferee opens an invited company in a trial with an owner and
// invoice details.
func (h *harness) newReferee(slug string) (*harness, string) {
	h.t.Helper()
	x := h.tenant(slug)
	tok := x.setupOwnerAs("owner@" + slug + ".test")
	end := time.Now().Add(10 * 24 * time.Hour)
	x.setSubscription("trial", &end, "growth")
	x.billingProfile(tok)
	return x, tok
}

func (h *harness) referralTick() referrals.TickResult {
	h.t.Helper()
	res, err := h.svc.referrals.Tick(context.Background())
	if err != nil {
		h.t.Fatal(err)
	}
	return res
}

func grantedCredits(h *harness) int64 {
	h.t.Helper()
	var n int64
	if err := h.owner.QueryRow(context.Background(), `SELECT coalesce(sum(granted), 0) FROM ai_credit_lots WHERE tenant_id = $1 AND source = 'grant'`,
		h.tenantID).Scan(&n); err != nil {
		h.t.Fatal(err)
	}
	return n / 1000 // milli-credits
}

func TestReferralProgramme(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	h.fakePaytr()
	h.enablePaytr(nil)

	// The inviting company pays for a period with a stored card and
	// renews automatically.
	ha := h.tenant("refa")
	ownerA := ha.setupOwnerAs("owner@refa.test")
	ha.setSubscription("trial", ptrTime(start.Add(48*time.Hour)), "growth")
	ha.billingProfile(ownerA)
	r := ha.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: ownerA, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
	ha.expect(r, 200, "")
	pf := r.data()["proforma"].(map[string]any)["id"].(string)
	r = ha.do(call{method: "POST", path: "/api/v1/billing/proformas/" + pf + "/card-checkout", token: ownerA, body: map[string]any{"store_card": true}})
	ha.expect(r, 201, "")
	payOnFakePage(t, r.data()["iframe_url"].(string), "success", true)
	ha.expect(ha.do(call{method: "PUT", path: "/api/v1/billing/auto-renew", token: ownerA, body: map[string]any{"enabled": true}}), 200, "")
	endA := subPeriodEnd(t, ha, ownerA)

	// A discount for invited companies' first purchase.
	h.createCode("DAVET10", map[string]any{"kind": "percent", "percent": "10", "duration": "once", "first_purchase_only": true})

	var code string
	t.Run("a paused programme invites nobody; the platform admin switches it on", func(t *testing.T) {
		st := h.adminDo(call{method: "GET", path: "/referrals/settings"})
		h.expect(st, 200, "")
		if st.data()["enabled"] != false || st.data()["hold_days"] != float64(14) || st.data()["monthly_cap"] != float64(10) {
			t.Fatalf("defaults: %s", st.raw)
		}
		h.expect(h.adminDo(call{method: "PUT", path: "/referrals/settings", body: map[string]any{"enabled": true, "referee_trial_days": 7,
			"referee_discount_code": "NOSUCH", "hold_days": 14, "monthly_cap": 10, "ip_window_days": 30, "daily_signup_threshold": 5, "tiers": []any{}}}),
			422, "VALIDATION_ERROR")
		h.referralSettings(func(m map[string]any) {
			m["referee_discount_code"] = "davet10"
			m["tiers"] = []any{
				map[string]any{"referrals": 1, "reward": map[string]any{"kind": "ai_credits", "credits": 500}},
				map[string]any{"referrals": 2, "reward": map[string]any{"kind": "period_extension", "months": 1}},
				map[string]any{"referrals": 3, "reward": map[string]any{"kind": "feature", "feature": "public_api", "days": 30}},
			}
		})
		// The message balance is retired: no tier can give it.
		h.expect(h.adminDo(call{method: "PUT", path: "/referrals/settings", body: map[string]any{"enabled": true, "referee_trial_days": 7,
			"referee_discount_code": "davet10", "hold_days": 14, "monthly_cap": 10, "ip_window_days": 30, "daily_signup_threshold": 5,
			"tiers": []any{map[string]any{"referrals": 1, "reward": map[string]any{"kind": "message_balance", "balance": "100.00"}}}}}),
			422, "VALIDATION_ERROR")
		if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'platform.referral_settings_update'") != 1 {
			t.Fatal("settings change not audited")
		}
	})

	t.Run("the workspace sees its code, link, the advantage and the tiers", func(t *testing.T) {
		o := ha.referralOverview(ownerA)
		code = o["code"].(string)
		if len(code) != referrals.CodeLength || !strings.HasSuffix(o["link"].(string), "/signup?invite="+code) || o["enabled"] != true ||
			o["code_active"] != true || o["referee_trial_days"] != float64(7) || len(o["tiers"].([]any)) != 3 || o["qualified"] != float64(0) {
			t.Fatalf("overview: %v", o)
		}
		if d := o["referee_discount"].(map[string]any); d["percent"] != "10" || d["duration"] != "once" {
			t.Fatalf("discount: %v", d)
		}
		if n := o["next_tier"].(map[string]any); n["referrals"] != float64(1) || n["remaining"] != float64(1) {
			t.Fatalf("next tier: %v", n)
		}
		// The same code on the next visit.
		if ha.referralOverview(ownerA)["code"] != code {
			t.Fatal("the code changed")
		}
		// The sign-up page learns what the code gives, never who invites.
		inv := h.do(call{host: platformHost, method: "GET", path: "/api/v1/auth/signup/invite?code=" + strings.ToLower(code)})
		h.expect(inv, 200, "")
		if inv.data()["valid"] != true || inv.data()["trial_days"] != float64(7) || strings.Contains(string(inv.raw), "refa") {
			t.Fatalf("invite: %s", inv.raw)
		}
		inv = h.do(call{host: platformHost, method: "GET", path: "/api/v1/auth/signup/invite?code=NOSUCHCODE"})
		h.expect(inv, 200, "")
		if inv.data()["valid"] != false {
			t.Fatalf("unknown code: %s", inv.raw)
		}
	})

	t.Run("a sign-up with the code: a referral with extra trial days, the inviting owners are told", func(t *testing.T) {
		signup := func(email, company string, ref *string) uuid.UUID {
			body := map[string]any{"name": "Deniz", "email": email, "password": ownerPassword, "company_name": company, "locale": "tr", "accept_terms": true}
			if ref != nil {
				body["referral_code"] = *ref
			}
			r := h.do(fromNewIP(call{host: platformHost, method: "POST", path: "/api/v1/auth/signup", body: body}))
			h.expect(r, 201, "")
			return uuid.MustParse(r.data()["tenant"].(map[string]any)["id"].(string))
		}
		lower := strings.ToLower(code)
		invited := signup("deniz@davetli.test", "Davetli Kahve", &lower)
		plain := signup("ece@sade.test", "Sade Kahve", nil)
		bogus := "ZZZZZZZZ"
		ignored := signup("can@yanlis.test", "Yanlis Kod", &bogus)
		status, flags, _ := h.referralOf(invited)
		if status != referrals.StatusSignedUp || len(flags) != 0 {
			t.Fatalf("referral: %s %v", status, flags)
		}
		var invitedLen, plainLen time.Duration
		for id, out := range map[uuid.UUID]*time.Duration{invited: &invitedLen, plain: &plainLen} {
			var created, end time.Time
			if err := h.owner.QueryRow(context.Background(), `SELECT created_at, trial_ends_at FROM tenants WHERE id = $1`, id).Scan(&created, &end); err != nil {
				t.Fatal(err)
			}
			*out = end.Sub(created)
		}
		if d := invitedLen - plainLen; d < 7*24*time.Hour-time.Minute || d > 7*24*time.Hour+time.Minute {
			t.Fatalf("extra trial: %v", d)
		}
		if h.ownerCount("SELECT count(*) FROM referrals WHERE referee_tenant_id = $1", ignored) != 0 {
			t.Fatal("an unknown code made a referral")
		}
		if ha.mailsWith("Davet ettiğiniz bir firma")+ha.mailsWith("A company you invited") != 1 {
			t.Fatal("the inviting owner was not told")
		}
		o := ha.referralOverview(ownerA)
		item := o["referrals"].([]any)[0].(map[string]any)
		if item["company"] != "Da** Ka**" || item["status"] != "signed_up" || item["paid_at"] != nil {
			t.Fatalf("panel item: %v", item)
		}
	})

	t.Run("the first payment starts the hold; the reward follows the hold", func(t *testing.T) {
		hb, ownerB := h.newReferee("refb")
		h.joinWith(hb, code, "owner@refb.test", "198.51.100.10")
		// The first plan proforma gets the programme's discount on its own.
		f := hb.payPlan(ownerB)
		lines := f["lines"].([]any)
		if f["discount"] != "299.00" || !strings.Contains(lines[len(lines)-1].(map[string]any)["description_en"].(string), "DAVET10") {
			t.Fatalf("first purchase: %v", f)
		}
		status, _, hold := h.referralOf(hb.tenantID)
		if status != referrals.StatusOnHold || hold == nil || !hold.Equal(start.AddDate(0, 0, 14)) {
			t.Fatalf("after the payment: %s %v", status, hold)
		}
		// The invited company sees what it got; the inviting one only "paid".
		inv := hb.referralOverview(ownerB)["invited"].(map[string]any)
		if inv["trial_days"] != float64(7) || inv["discount"] != nil {
			t.Fatalf("invited: %v", inv)
		}
		if res := h.referralTick(); res.Qualified != 0 || grantedCredits(ha) != 0 {
			t.Fatalf("before the hold ended: %+v", res)
		}
		clk.set(start.AddDate(0, 0, 14).Add(time.Minute))
		if res := h.referralTick(); res.Qualified != 1 || res.Granted != 1 {
			t.Fatalf("after the hold: %+v", res)
		}
		if grantedCredits(ha) != 500 {
			t.Fatalf("credits %d", grantedCredits(ha))
		}
		if ha.mailsWith("Davet ödülü kazandınız")+ha.mailsWith("You earned a referral reward") != 1 {
			t.Fatal("no reward e-mail")
		}
		o := ha.referralOverview(ownerA)
		if o["qualified"] != float64(1) || o["next_tier"].(map[string]any)["referrals"] != float64(2) {
			t.Fatalf("overview: %v", o)
		}
		w := o["rewards"].([]any)[0].(map[string]any)
		if w["tier"] != float64(1) || w["status"] != "granted" || w["granted"].(map[string]any)["credits"] != float64(500) {
			t.Fatalf("reward: %v", w)
		}
		// Another run grants nothing again.
		if res := h.referralTick(); res != (referrals.TickResult{}) || grantedCredits(ha) != 500 {
			t.Fatalf("again: %+v", res)
		}
	})

	t.Run("a refund during the hold cancels the referral", func(t *testing.T) {
		hc, ownerC := h.newReferee("refc")
		h.joinWith(hc, code, "owner@refc.test", "198.51.100.11")
		r := hc.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: ownerC, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		hc.expect(r, 200, "")
		pf := r.data()["proforma"].(map[string]any)["id"].(string)
		r = hc.do(call{method: "POST", path: "/api/v1/billing/proformas/" + pf + "/card-checkout", token: ownerC, body: map[string]any{"store_card": false}})
		hc.expect(r, 201, "")
		payOnFakePage(t, r.data()["iframe_url"].(string), "success", false)
		if st, _, _ := h.referralOf(hc.tenantID); st != referrals.StatusOnHold {
			t.Fatalf("after the card payment: %s", st)
		}
		var cp string
		if err := h.owner.QueryRow(context.Background(), `SELECT id FROM card_payments WHERE tenant_id = $1 AND status = 'paid'`, hc.tenantID).Scan(&cp); err != nil {
			t.Fatal(err)
		}
		h.expect(h.adminDo(call{method: "POST", path: "/billing/card-payments/" + cp + "/refund", body: map[string]any{"amount": "1.00", "reason": "goodwill"}}), 200, "")
		if st, _, _ := h.referralOf(hc.tenantID); st != referrals.StatusCancelled {
			t.Fatalf("after the refund: %s", st)
		}
		clk.set(start.AddDate(0, 0, 40))
		h.referralTick()
		if st, _, _ := h.referralOf(hc.tenantID); st != referrals.StatusCancelled || grantedCredits(ha) != 500 {
			t.Fatalf("after the hold: %s", st)
		}
		clk.set(start.AddDate(0, 0, 14).Add(time.Minute))
	})

	t.Run("self-referral is blocked: the same owner, company domain or address", func(t *testing.T) {
		if tag, err := h.owner.Exec(context.Background(), `UPDATE user_sessions SET ip = '198.51.100.77' WHERE tenant_id = $1`, ha.tenantID); err != nil || tag.RowsAffected() == 0 {
			t.Fatalf("sessions: %v %v", tag, err)
		}
		for slug, c := range map[string]struct{ email, ip, flag string }{
			"refd1": {"Owner+second@refa.test", "198.51.100.20", referrals.FlagSameEmail},
			"refd2": {"muhasebe@refa.test", "198.51.100.21", referrals.FlagSameDomain},
			"refd3": {"x@independent.test", "198.51.100.77", referrals.FlagSameIP},
		} {
			x := h.tenant(slug)
			end := start.Add(10 * 24 * time.Hour)
			x.setSubscription("trial", &end, "growth")
			h.joinWith(x, code, c.email, c.ip)
			st, flags, _ := h.referralOf(x.tenantID)
			if st != referrals.StatusRejected || !slices.Contains(flags, c.flag) {
				t.Errorf("%s: %s %v", slug, st, flags)
			}
			if !x.trialEnd().Equal(end) {
				t.Errorf("%s: a blocked referral got trial days", slug)
			}
		}
		// A public provider's domain is no company domain.
		x := h.tenant("refd4")
		h.joinWith(x, code, "someone@gmail.com", "198.51.100.22")
		if st, _, _ := h.referralOf(x.tenantID); st != referrals.StatusSignedUp {
			t.Fatalf("public domain: %s", st)
		}
	})

	t.Run("a period extension moves the open renewal, auto-renewal charges the new one", func(t *testing.T) {
		// A shorter hold from now on (a payment keeps the hold it started).
		h.referralSettings(func(m map[string]any) {
			m["referee_discount_code"], m["hold_days"] = "DAVET10", 3
			m["tiers"] = []any{
				map[string]any{"referrals": 1, "reward": map[string]any{"kind": "ai_credits", "credits": 500}},
				map[string]any{"referrals": 2, "reward": map[string]any{"kind": "period_extension", "months": 1}},
				map[string]any{"referrals": 3, "reward": map[string]any{"kind": "feature", "feature": "public_api", "days": 30}},
			}
		})
		// The renewal of A's period is open (issued ten days before the end).
		clk.set(endA.AddDate(0, 0, -10))
		if res := ha.billingTick(); len(res.Issued) != 1 {
			t.Fatalf("renewal: %+v", res)
		}
		// Two invited companies sign up from one address and pay: the
		// first counts (tier 2: one month free), the second waits for review.
		hf, ownerF := h.newReferee("reff")
		hg, ownerG := h.newReferee("refg")
		h.joinWith(hf, code, "owner@reff.test", "198.51.100.30")
		h.joinWith(hg, code, "owner@refg.test", "198.51.100.30")
		if _, flags, _ := h.referralOf(hg.tenantID); !slices.Equal(flags, []string{referrals.FlagRepeatIP}) {
			t.Fatalf("repeat address: %v", flags)
		}
		hf.payPlan(ownerF)
		hg.payPlan(ownerG)
		clk.set(endA.AddDate(0, 0, -7).Add(time.Minute))
		res := h.referralTick()
		if res.Qualified != 1 || res.Review != 1 || res.Granted != 1 {
			t.Fatalf("tick: %+v", res)
		}
		newEnd := subPeriodEnd(t, ha, ownerA)
		if want := billing.AddCycle(endA, billing.CycleMonthly); !newEnd.Equal(want) {
			t.Fatalf("period end %v, want %v", newEnd, want)
		}
		if ha.subStatus() != billing.StatusActive {
			t.Fatalf("status %s", ha.subStatus())
		}
		var voided int
		if err := h.owner.QueryRow(context.Background(), `SELECT count(*) FROM proformas WHERE tenant_id = $1 AND renewal AND status = 'void'`,
			ha.tenantID).Scan(&voided); err != nil || voided != 1 {
			t.Fatalf("voided renewals %d %v", voided, err)
		}
		if ha.count("SELECT count(*) FROM audit_logs WHERE action = 'billing.period_extend'") != 1 {
			t.Fatal("extension not audited")
		}
		// The panel shows the review as on hold (the rules stay ours).
		for _, x := range ha.referralOverview(ownerA)["referrals"].([]any) {
			if m := x.(map[string]any); m["company"] == "re**" && m["status"] == "review" {
				t.Fatalf("review shown: %v", m)
			}
		}
		// The renewal of the new end is issued and charged to the card.
		clk.set(newEnd.AddDate(0, 0, -10))
		if res := ha.billingTick(); len(res.Issued) != 1 {
			t.Fatalf("new renewal: %+v", res)
		}
		var ps time.Time
		if err := h.owner.QueryRow(context.Background(), `SELECT period_start FROM proformas WHERE tenant_id = $1 AND renewal AND status = 'open'`,
			ha.tenantID).Scan(&ps); err != nil || !ps.Equal(newEnd) {
			t.Fatalf("new renewal starts %v (%v), want %v", ps, err, newEnd)
		}
		clk.set(newEnd.AddDate(0, 0, -3).Add(time.Minute))
		if res := ha.billingTick(); len(res.Charges) != 1 {
			t.Fatalf("no charge: %+v", res)
		}
		if got := subPeriodEnd(t, ha, ownerA); !got.Equal(billing.AddCycle(newEnd, billing.CycleMonthly)) {
			t.Fatalf("after the charge the period ends %v", got)
		}

		// The platform admin approves the review: tier 3 is granted at once.
		q := h.adminDo(call{method: "GET", path: "/referrals?status=review"})
		h.expect(q, 200, "")
		if len(q.list()) != 1 {
			t.Fatalf("review queue: %s", q.raw)
		}
		item := q.list()[0].(map[string]any)
		if item["referee"].(map[string]any)["slug"] != "refg" || item["referrer"].(map[string]any)["slug"] != "refa" || item["signup_ip"] != "198.51.100.30" {
			t.Fatalf("review item: %v", item)
		}
		id := item["id"].(string)
		h.expect(h.adminDo(call{method: "POST", path: "/referrals/" + id + "/revoke", body: map[string]any{"reason": "not counting yet"}}), 409, "REFERRAL_NOT_QUALIFIED")
		ap := h.adminDo(call{method: "POST", path: "/referrals/" + id + "/approve", body: map[string]any{"reason": "same office, different companies"}})
		h.expect(ap, 200, "")
		if ap.data()["status"] != "qualified" {
			t.Fatalf("approve: %s", ap.raw)
		}
		h.expect(h.adminDo(call{method: "POST", path: "/referrals/" + id + "/approve", body: map[string]any{}}), 409, "REFERRAL_NOT_IN_REVIEW")
		if n := ha.count("SELECT count(*) FROM tenant_feature_grants WHERE source = 'referral' AND feature = 'public_api'"); n != 1 {
			t.Fatalf("feature grants %d", n)
		}
		st := h.adminDo(call{method: "GET", path: "/referrals/stats"})
		h.expect(st, 200, "")
		s := st.data()
		if s["qualified"] != float64(3) || s["rewards_granted"] != float64(3) || s["credits_granted"] != float64(500) || s["cancelled"] != float64(1) ||
			s["rejected"] != float64(3) {
			t.Fatalf("stats: %s", st.raw)
		}
		if h.ownerCount("SELECT count(*) FROM platform_audit_logs WHERE action = 'tenant.referral_qualify'") != 3 {
			t.Fatal("qualifications not audited")
		}
	})

	t.Run("a workspace cannot reach the admin operations", func(t *testing.T) {
		r := ha.do(call{method: "GET", path: "/api/v1/platform/referrals", token: ownerA})
		if r.status != 401 && r.status != 403 && r.status != 404 {
			t.Fatalf("workspace listed referrals: %d", r.status)
		}
		// The application role reads only its own rows and writes none.
		if _, err := h.pool.Exec(ha.ctx(), `UPDATE referral_codes SET active = false`); err == nil {
			t.Fatal("the application role changed a code")
		}
		var n int
		if err := h.pool.QueryRow(ha.ctx(), `SELECT count(*) FROM referrals WHERE tenant_id <> $1`, ha.tenantID).Scan(&n); err != nil || n != 0 {
			t.Fatalf("another company's referrals: %d %v", n, err)
		}
	})
}

func TestReferralLimitsAndReview(t *testing.T) {
	h := newHarness(t)
	h.setupSeller()
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	h.referralSettings(func(m map[string]any) {
		m["monthly_cap"] = 1
		m["hold_days"] = 3
		m["tiers"] = []any{
			map[string]any{"referrals": 1, "reward": map[string]any{"kind": "period_extension", "days": 10}},
			map[string]any{"referrals": 2, "reward": map[string]any{"kind": "ai_credits", "credits": 50}},
		}
	})
	hx := h.tenant("refx")
	ownerX := hx.setupOwnerAs("owner@refx.test")
	code := hx.referralOverview(ownerX)["code"].(string)

	h1, o1 := h.newReferee("refx1")
	h2, o2 := h.newReferee("refx2")
	h.joinWith(h1, code, "owner@refx1.test", "198.51.100.41")
	h.joinWith(h2, code, "owner@refx2.test", "198.51.100.42")
	h1.payPlan(o1)
	h2.payPlan(o2)

	t.Run("the monthly limit sends the second to review; a reward that cannot be given waits", func(t *testing.T) {
		// X's own subscription is read-only: no period or trial to extend.
		hx.setSubscription("read_only", nil, "growth")
		clk.set(start.AddDate(0, 0, 3).Add(time.Minute))
		res := h.referralTick()
		if res.Qualified != 1 || res.Review != 1 || res.Granted != 0 || res.Waiting != 1 {
			t.Fatalf("tick: %+v", res)
		}
		var reviewed uuid.UUID
		for _, x := range []*harness{h1, h2} {
			if st, flags, _ := h.referralOf(x.tenantID); st == referrals.StatusReview {
				if !slices.Equal(flags, []string{referrals.FlagMonthlyCap}) {
					t.Fatalf("flags %v", flags)
				}
				reviewed = x.tenantID
			}
		}
		if reviewed == uuid.Nil {
			t.Fatal("nobody in review")
		}
		w := h.adminDo(call{method: "GET", path: "/referrals/rewards?status=pending"})
		h.expect(w, 200, "")
		if len(w.list()) != 1 || w.list()[0].(map[string]any)["attempts"] != float64(1) || w.list()[0].(map[string]any)["last_error"] == "" {
			t.Fatalf("pending: %s", w.raw)
		}
		// Back in a trial: the next run extends it by ten days.
		end := start.AddDate(0, 0, 5)
		hx.setSubscription("trial", &end, "growth")
		if res := h.referralTick(); res.Granted != 1 {
			t.Fatalf("retry: %+v", res)
		}
		if got := hx.trialEnd(); !got.Equal(end.AddDate(0, 0, 10)) {
			t.Fatalf("trial end %v", got)
		}

		// Approving the review ignores the limit and reaches tier 2.
		q := h.adminDo(call{method: "GET", path: "/referrals?flagged=true&tenant_id=" + hx.tenantID.String()})
		h.expect(q, 200, "")
		var id string
		for _, x := range q.list() {
			if m := x.(map[string]any); m["status"] == "review" {
				id = m["id"].(string)
			}
		}
		h.expect(h.adminDo(call{method: "POST", path: "/referrals/" + id + "/approve", body: map[string]any{}}), 200, "")
		if grantedCredits(hx) != 50 {
			t.Fatalf("tier 2 credits %d", grantedCredits(hx))
		}
		// Revoking it: it stops counting; the granted reward is recorded.
		h.expect(h.adminDo(call{method: "POST", path: "/referrals/" + id + "/revoke", body: map[string]any{"reason": "the same owner after all"}}), 200, "")
		if st, _, _ := h.referralOf(reviewed); st != referrals.StatusRevoked {
			t.Fatalf("revoked: %s", st)
		}
		ws := h.adminDo(call{method: "GET", path: "/referrals/rewards?tenant_id=" + hx.tenantID.String()})
		h.expect(ws, 200, "")
		var credit string
		for _, x := range ws.list() {
			if m := x.(map[string]any); m["tier"] == float64(2) {
				credit = m["id"].(string)
			}
		}
		rv := h.adminDo(call{method: "POST", path: "/referrals/rewards/" + credit + "/revoke", body: map[string]any{"reason": "revoked referral"}})
		h.expect(rv, 200, "")
		if rv.data()["status"] != "revoked" || rv.data()["granted_at"] == nil {
			t.Fatalf("revoke reward: %s", rv.raw)
		}
		h.expect(h.adminDo(call{method: "POST", path: "/referrals/rewards/" + credit + "/revoke", body: map[string]any{"reason": "again"}}), 409, "REWARD_REVOKED")
	})

	t.Run("a switched-off code invites nobody", func(t *testing.T) {
		c := h.adminDo(call{method: "PUT", path: "/referrals/codes/" + hx.tenantID.String(), body: map[string]any{"active": false, "reason": "abuse"}})
		h.expect(c, 200, "")
		if c.data()["active"] != false || c.data()["code"] != code || c.data()["referrals"] != float64(2) {
			t.Fatalf("code: %s", c.raw)
		}
		inv := h.do(call{host: platformHost, method: "GET", path: "/api/v1/auth/signup/invite?code=" + code})
		h.expect(inv, 200, "")
		if inv.data()["valid"] != false {
			t.Fatalf("invite: %s", inv.raw)
		}
		x := h.tenant("refx3")
		h.joinWith(x, code, "owner@refx3.test", "198.51.100.43")
		if h.ownerCount("SELECT count(*) FROM referrals WHERE referee_tenant_id = $1", x.tenantID) != 0 {
			t.Fatal("a switched-off code made a referral")
		}
		if hx.referralOverview(ownerX)["code_active"] != false {
			t.Fatal("the panel does not show the code is off")
		}
		list := h.adminDo(call{method: "GET", path: "/referrals/codes?q=refx"})
		h.expect(list, 200, "")
		if len(list.list()) != 1 {
			t.Fatalf("codes: %s", list.raw)
		}
	})

	t.Run("rejecting a referral before it counts", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "PUT", path: "/referrals/codes/" + hx.tenantID.String(), body: map[string]any{"active": true}}), 200, "")
		x := h.tenant("refx4")
		h.joinWith(x, code, "owner@refx4.test", "198.51.100.44")
		var id string
		if err := h.owner.QueryRow(context.Background(), `SELECT id FROM referrals WHERE referee_tenant_id = $1`, x.tenantID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		h.expect(h.adminDo(call{method: "POST", path: "/referrals/" + id + "/reject", body: map[string]any{"reason": "a test account"}}), 200, "")
		h.expect(h.adminDo(call{method: "POST", path: "/referrals/" + id + "/reject", body: map[string]any{"reason": "again"}}), 409, "REFERRAL_DECIDED")
		if st, _, _ := h.referralOf(x.tenantID); st != referrals.StatusRejected {
			t.Fatalf("rejected: %s", st)
		}
	})
}

func ptrTime(t time.Time) *time.Time { return &t }
