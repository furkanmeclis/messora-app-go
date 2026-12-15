//go:build integration

package messaging_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// The send scheduler keeps its state under the tenant's Redis prefix: one
// tenant's backoff, buckets and shares never touch another's, and every
// key of a send shares the tenant's hash tag.
func TestSendSchedulerKeysAreTenantScoped(t *testing.T) {
	rdb := testutil.Redis(t)
	a, b := uuid.New(), uuid.New()
	ctxA, ctxB := tenant.WithID(context.Background(), a), tenant.WithID(context.Background(), b)
	th := messaging.NewThrottle(rdb, 80)
	pn, camp := uuid.New(), uuid.New() // the same IDs in both tenants: no shared state

	th.Backoff(ctxA, pn)
	th.SetShare(ctxA, pn, camp, 5)
	_ = th.Wait(ctxA, pn)
	_ = th.WaitCampaign(ctxA, pn, camp)
	if r := th.Rate(ctxA, pn); r != 40 {
		t.Fatalf("A's rate after a backoff: %d", r)
	}
	if r := th.Rate(ctxB, pn); r != 80 {
		t.Fatalf("A's backoff reached B: rate %d", r)
	}
	if s := th.Share(ctxB, pn, camp); s != 0 {
		t.Fatalf("A's share reached B: %v", s)
	}
	keys, err := rdb.Keys(context.Background(), "*").Result()
	if err != nil {
		t.Fatal(err)
	}
	if len(keys) == 0 {
		t.Fatal("no keys written")
	}
	for _, k := range keys {
		if !strings.HasPrefix(k, tenant.RedisPrefix(a)) {
			t.Errorf("key %q is not under tenant A's prefix %q", k, tenant.RedisPrefix(a))
		}
	}
}

// The per-tenant campaign cap (fairness setting) bounds all of a tenant's
// campaign sends together, across numbers, and leaves other tenants and
// non-campaign sends alone.
func TestTenantCampaignCap(t *testing.T) {
	rdb := testutil.Redis(t)
	a, b := uuid.New(), uuid.New()
	ctxA, ctxB := tenant.WithID(context.Background(), a), tenant.WithID(context.Background(), b)
	th := messaging.NewThrottle(rdb, 80).WithTenantCampaignCap(func(context.Context) float64 { return 2 })

	// Two campaigns on two numbers of tenant A: the tenant bucket (2/s,
	// burst 2) refuses the third send although each number has room.
	pn1, pn2, c1, c2 := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	if w := th.WaitCampaign(ctxA, pn1, c1); w != 0 {
		t.Fatalf("first send waits %s", w)
	}
	if w := th.WaitCampaign(ctxA, pn2, c2); w != 0 {
		t.Fatalf("second send waits %s", w)
	}
	w := th.WaitCampaign(ctxA, pn1, c1)
	if w <= 0 || w > time.Second {
		t.Fatalf("third send of tenant A: wait %s, want up to 500 ms", w)
	}
	// Tenant B and A's inbox sends are not limited by A's cap.
	if w := th.WaitCampaign(ctxB, pn1, c1); w != 0 {
		t.Fatalf("tenant B waits %s", w)
	}
	if w := th.Wait(ctxA, pn2); w != 0 {
		t.Fatalf("A's inbox send waits %s", w)
	}
	// 0 turns the cap off.
	off := messaging.NewThrottle(rdb, 80).WithTenantCampaignCap(func(context.Context) float64 { return 0 })
	for range 5 {
		if w := off.WaitCampaign(ctxB, uuid.New(), uuid.New()); w != 0 {
			t.Fatalf("no cap: wait %s", w)
		}
	}
}

// A coexistence number sends 20 messages per second at most, whatever
// throughput Meta reports for it later.
func TestCeilingOfACoexistenceNumber(t *testing.T) {
	tdb := testutil.TenantDB(t)
	var tid, acc, pn uuid.UUID
	if err := tdb.Owner.QueryRow(context.Background(), `INSERT INTO tenants (slug, name) VALUES ('ceiling', 'Ceiling') RETURNING id`).Scan(&tid); err != nil {
		t.Fatal(err)
	}
	ctx, pool := tenant.WithID(context.Background(), tid), tdb.App
	if err := pool.QueryRow(ctx, `INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc) VALUES ('A', '1', '\x00') RETURNING id`).Scan(&acc); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, coexistence, throughput_cap_mps)
		VALUES ($1, '2', '+1', true, 20) RETURNING id`, acc).Scan(&pn); err != nil {
		t.Fatal(err)
	}
	ceiling := func() int { // a new throttle: the old one remembers for a minute
		return messaging.NewThrottle(testutil.Redis(t), 80).WithCeilings(messaging.NumberCeiling(db.New(pool))).CeilingFor(ctx, pn)
	}
	if v := ceiling(); v != 20 {
		t.Fatalf("throughput unknown: %d", v)
	}
	for _, mps := range []int32{80, 1000} {
		if _, err := db.New(pool).UpsertPhoneNumber(ctx, db.UpsertPhoneNumberParams{AccountID: acc, PhoneNumberID: "2", DisplayPhoneNumber: "+1",
			QualityRating: "GREEN", ThroughputMps: &mps}); err != nil {
			t.Fatal(err)
		}
		if v := ceiling(); v != 20 {
			t.Fatalf("Meta reports %d: %d", mps, v)
		}
	}
	if _, err := pool.Exec(ctx, `UPDATE phone_numbers SET throughput_cap_mps = NULL`); err != nil {
		t.Fatal(err)
	}
	if v := ceiling(); v != 1000 {
		t.Fatalf("without a limit: %d", v)
	}
	// In the phone app, but not connected with coexistence: Meta's limit is
	// the same.
	if _, err := pool.Exec(ctx, `UPDATE phone_numbers SET coexistence = false, is_on_biz_app = true`); err != nil {
		t.Fatal(err)
	}
	if v := ceiling(); v != 20 {
		t.Fatalf("another number in the phone app: %d", v)
	}
}

// A failed lookup never raises a number's rate: the last known ceiling
// stays, and an unknown number gets the lowest one Meta has.
func TestCeilingAfterAFailedLookup(t *testing.T) {
	ctx, pn := tenant.WithID(context.Background(), uuid.New()), uuid.New()
	var v int
	var fail bool
	th := messaging.NewThrottle(testutil.Redis(t), 80).WithCeilings(func(context.Context, uuid.UUID) (int, error) {
		if fail {
			return 0, errors.New("database is away")
		}
		return v, nil
	})
	fail = true
	if got := th.CeilingFor(ctx, pn); got != 20 {
		t.Fatalf("never known: %d", got)
	}
	fail, v = false, 1000
	if got := th.CeilingFor(ctx, pn); got != 1000 {
		t.Fatalf("a failure was remembered: %d", got)
	}
	messaging.ExpireCeilings(th)
	fail = true
	if got := th.CeilingFor(ctx, pn); got != 1000 {
		t.Fatalf("known before: %d", got)
	}
}

// A number that gets a limit has it at once, in every process.
func TestLimitToCountsAtOnce(t *testing.T) {
	ctx, pn := tenant.WithID(context.Background(), uuid.New()), uuid.New()
	v := 80
	fn := func(context.Context, uuid.UUID) (int, error) { return v, nil }
	rdb := testutil.Redis(t)
	here, there := messaging.NewThrottle(rdb, 80).WithCeilings(fn), messaging.NewThrottle(rdb, 80).WithCeilings(fn)
	if here.CeilingFor(ctx, pn) != 80 || there.Rate(ctx, pn) != 80 {
		t.Fatal("not at Meta's default")
	}
	v = 20
	here.LimitTo(ctx, pn, 20)
	if got := here.CeilingFor(ctx, pn); got != 20 {
		t.Fatalf("here: %d", got)
	}
	there.Succeeded(ctx, pn)
	if got := there.Rate(ctx, pn); got != 20 {
		t.Fatalf("another process: %d", got)
	}
}

// A throughput error right after a new limit does not end the time in which
// other processes may still remember the old ceiling.
func TestBackoffKeepsTheLongerCoolDown(t *testing.T) {
	rdb := testutil.Redis(t)
	ctx := tenant.WithID(context.Background(), uuid.New())
	th := messaging.NewThrottle(rdb, 80)
	pn := uuid.New()
	cool := func() time.Duration {
		return rdb.TTL(ctx, tenant.RedisKey(ctx, "aimd:"+pn.String()+":cool")).Val()
	}
	th.Backoff(ctx, pn)
	if d := cool(); d <= 0 || d > 5*time.Second {
		t.Fatalf("after a backoff: %s", d)
	}
	th.LimitTo(ctx, pn, 20)
	th.Backoff(ctx, pn)
	if d := cool(); d < time.Minute {
		t.Fatalf("after a limit and a backoff: %s", d)
	}
}
