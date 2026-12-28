//go:build integration

package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
)

// Ended workspaces (docs/PURGE.md "Ended workspaces"): warned, listed,
// approved one by one, checked again when they are deleted.
func TestWorkspaceDeletions(t *testing.T) {
	h := newHarness(t)
	h.runPrivacy()
	h.setupSeller()
	ctx := context.Background()
	const day = 24 * time.Hour
	start := time.Now().UTC().Truncate(time.Second)
	clk := h.useBillingClock(start)
	h.svc.privacy.SetClock(clk.Now)
	defer h.svc.privacy.SetClock(time.Now)
	var queued []uuid.UUID
	h.svc.privacy.SetEnqueuePurge(func(_ context.Context, id uuid.UUID) error { queued = append(queued, id); return nil })
	run := func() {
		t.Helper()
		for _, id := range queued {
			if err := h.svc.privacy.RunPurge(ctx, id); err != nil {
				t.Fatal(err)
			}
		}
		queued = nil
	}
	list := func() map[string]map[string]any {
		t.Helper()
		r := h.adminDo(call{method: "GET", path: "/workspace-deletions"})
		h.expect(r, 200, "")
		out := map[string]map[string]any{}
		for _, x := range r.body["data"].([]any) {
			m := x.(map[string]any)
			out[m["slug"].(string)] = m
		}
		return out
	}
	purge := func(c *harness, body map[string]any) resp {
		t.Helper()
		b := map[string]any{"kind": "company", "target_id": c.tenantID, "ended": true}
		for k, v := range body {
			b[k] = v
		}
		return h.adminDo(call{method: "POST", path: "/purges", body: b})
	}
	outcome := func(r resp) map[string]any {
		t.Helper()
		h.expect(r, 202, "")
		run()
		r = h.adminDo(call{method: "GET", path: "/purges/" + r.data()["id"].(string)})
		h.expect(r, 200, "")
		return r.data()
	}
	status := func(c *harness) string {
		t.Helper()
		var s string
		if err := h.owner.QueryRow(ctx, `SELECT coalesce((SELECT status FROM tenants WHERE id = $1), 'gone')`, c.tenantID).Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	confirmOf := func(c *harness) string {
		t.Helper()
		v := outcome(purge(c, nil))
		rep := v["report"].(map[string]any)
		if v["status"] != "completed" || len(rep["blockers"].([]any)) != 0 {
			t.Fatalf("check: %v", v)
		}
		return rep["confirm"].(string)
	}
	const subject = "will be deleted after"
	trial := func(slug string) (*harness, string) {
		t.Helper()
		c := h.tenant(slug)
		token := c.setupOwnerAs("owner@" + slug + ".test")
		ends := clk.Now().Add(-time.Minute)
		c.setSubscription("trial", &ends, "growth")
		c.billingTick()
		if c.subStatus() != "read_only" {
			t.Fatalf("%s: %s", slug, c.subStatus())
		}
		return c, token
	}
	order := func(c *harness, token string) map[string]any {
		t.Helper()
		c.billingProfile(token)
		r := c.do(call{method: "POST", path: "/api/v1/billing/plan-change", token: token, body: map[string]any{"plan_key": "growth", "billing_cycle": "monthly"}})
		h.expect(r, 200, "")
		return r.data()["proforma"].(map[string]any)
	}
	pay := func(f map[string]any) {
		t.Helper()
		tr := h.transfer(f["total"].(string), f["reference_display"].(string))
		h.match(tr["id"].(string), f["id"].(string))
	}

	quiet, quietOwner := trial("quiet")
	back, backOwner := trial("back")
	late, lateOwner := trial("late")
	all := []*harness{quiet, back, late}
	tick := func() {
		for _, c := range all {
			c.billingTick()
		}
	}

	t.Run("warned two weeks and three days before, never by itself deleted", func(t *testing.T) {
		if at := sub(quiet.billingOverview(quietOwner))["data_deletion_at"]; at == nil {
			t.Fatal("the billing page does not know the date")
		}
		clk.set(start.Add(15 * day))
		tick()
		if len(list()) != 0 || h.mailsWith(subject) != 0 {
			t.Fatal("warned too early")
		}
		clk.set(start.Add(16*day + time.Hour))
		tick()
		tick()
		l := list()
		first := h.mailsWith(subject)
		if len(l) != 3 || first == 0 || l["quiet"]["due"] != false || l["quiet"]["reason"] != "trial" || l["quiet"]["keeps_records"] != false {
			t.Fatalf("after the first warning: %d mails, %v", first, l)
		}
		h.expect(purge(quiet, map[string]any{"execute": true, "confirm": "x"}), 409, "DELETION_NOT_DUE")
		clk.set(start.Add(27*day + time.Hour))
		tick()
		tick()
		if n := h.mailsWith(subject); n != 2*first {
			t.Fatalf("%d mails after the reminder, first %d", n, first)
		}
	})

	t.Run("a plan bought cancels the deletion", func(t *testing.T) {
		pay(order(back, backOwner))
		if back.subStatus() != "active" {
			t.Fatal(back.subStatus())
		}
		if _, ok := list()["back"]; ok {
			t.Fatal("still listed")
		}
		if sub(back.billingOverview(backOwner))["data_deletion_at"] != nil {
			t.Fatal("the billing page still shows a date")
		}
		h.expect(purge(back, map[string]any{"execute": true, "confirm": "x"}), 409, "DELETION_NOT_DUE")
	})

	clk.set(start.Add(31 * day))
	tick()

	t.Run("nothing goes without an approval", func(t *testing.T) {
		l := list()
		if l["quiet"]["due"] != true || l["late"]["due"] != true || status(quiet) != "active" || status(late) != "active" {
			t.Fatalf("%v", l)
		}
		h.expect(purge(quiet, map[string]any{"execute": true, "confirm": "something else"}), 422, "")
	})

	t.Run("paid between the approval and the deletion", func(t *testing.T) {
		confirm := confirmOf(late)
		f := order(late, lateOwner)
		// The transfer waits for the admin: money is on its way.
		tr := h.transfer(f["total"].(string), "EFT "+f["reference_display"].(string))
		v := outcome(purge(late, map[string]any{"execute": true, "confirm": confirm}))
		if v["status"] != "refused" || v["report"].(map[string]any)["blockers"].([]any)[0].(map[string]any)["code"] != "payment_pending" {
			t.Fatalf("a payment on its way: %v", v)
		}
		// Approved, and paid before the worker starts.
		r := purge(late, map[string]any{"execute": true, "confirm": confirm})
		h.match(tr["id"].(string), f["id"].(string))
		v = outcome(r)
		if v["status"] != "refused" || v["report"].(map[string]any)["blockers"].([]any)[0].(map[string]any)["code"] != "not_due" {
			t.Fatalf("paid: %v", v)
		}
		if status(late) != "active" || late.subStatus() != "active" {
			t.Fatalf("the paid workspace is %s, %s", status(late), late.subStatus())
		}
	})

	t.Run("approved twice, deleted once", func(t *testing.T) {
		confirm := confirmOf(quiet)
		body := map[string]any{"execute": true, "confirm": confirm}
		r := purge(quiet, body)
		h.expect(r, 202, "")
		h.expect(purge(quiet, body), 409, "PURGE_RUNNING")
		queued = append(queued, queued...)
		if v := outcome(r); v["status"] != "completed" || v["ended"] != true || v["report"].(map[string]any)["keeps_records"] != false {
			t.Fatalf("%v", v)
		}
		if status(quiet) != "gone" || h.countRows(`SELECT count(*) FROM users WHERE email = 'owner@quiet.test'`) != 0 {
			t.Fatal("something is left")
		}
		if n := h.countRows(`SELECT count(*) FROM platform_audit_logs WHERE action = 'tenant.purged' AND entity_id = $1 AND actor_id IS NOT NULL`, quiet.tenantID); n != 1 {
			t.Fatalf("%d audit entries", n)
		}
		h.expect(purge(quiet, body), 404, "NOT_FOUND")
	})

	t.Run("a workspace that paid keeps its invoices and contracts", func(t *testing.T) {
		h.expect(h.adminDo(call{method: "POST", path: "/tenants/" + back.tenantID.String() + "/billing/actions",
			body: map[string]any{"action": "set_status", "status": "canceled", "reason": "contract ended"}}), 200, "")
		clk.set(clk.Now().Add(17 * day))
		back.billingTick()
		if l := list()["back"]; l["reason"] != "subscription" || l["keeps_records"] != true {
			t.Fatalf("%v", l)
		}
		clk.set(clk.Now().Add(14 * day))
		back.billingTick()
		h.expect(back.do(call{method: "POST", path: "/api/v1/contacts", token: backOwner, body: map[string]any{"phone": "+905321234567"}}), 402, "")
		h.ownerExec(`INSERT INTO tags (tenant_id, name) VALUES ($1, 'vip')`, back.tenantID)
		v := outcome(purge(back, map[string]any{"execute": true, "confirm": confirmOf(back)}))
		if v["status"] != "completed" || v["report"].(map[string]any)["keeps_records"] != true {
			t.Fatalf("%v", v)
		}
		if status(back) != "deleted" || h.countRows(`SELECT count(*) FROM tags WHERE tenant_id = $1`, back.tenantID) != 0 {
			t.Fatal("data is left")
		}
		for _, table := range []string{"proformas", "billing_payments", "contract_acceptances"} {
			if h.countRows(`SELECT count(*) FROM `+table+` WHERE tenant_id = $1`, back.tenantID) == 0 {
				t.Errorf("%s were not kept", table)
			}
		}
		if h.countRows(`SELECT count(*) FROM contract_acceptances WHERE tenant_id = $1 AND user_email <> 'anonymized@invalid'`, back.tenantID) != 0 {
			t.Error("the e-mail address is left")
		}
		if _, ok := list()["back"]; ok {
			t.Error("still listed")
		}
	})
}
