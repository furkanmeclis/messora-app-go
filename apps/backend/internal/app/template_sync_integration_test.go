//go:build integration

package app

import (
	"sync"
	"testing"

	"github.com/google/uuid"
)

// Connecting an account imports its templates in the background while the
// person may press Sync: two first syncs of the same account, inserting the
// same new templates at once, both succeed (they used to collide on
// (account_id, meta_template_id) now and then, a 500 from Sync).
func TestConcurrentFirstTemplateSyncs(t *testing.T) {
	h := newHarness(t)
	token, _ := h.connect()
	r := h.do(call{method: "GET", path: "/api/v1/channels/accounts", token: token})
	h.expect(r, 200, "")
	id := uuid.MustParse(r.list()[0].(map[string]any)["id"].(string))
	for round := range 100 {
		// Each round starts as a first sync: no template stored yet.
		if _, err := h.pool.Exec(h.ctx(), "DELETE FROM message_templates"); err != nil {
			t.Fatal(err)
		}
		var wg sync.WaitGroup
		errs := make([]error, 2)
		for i := range errs {
			wg.Go(func() { _, errs[i] = h.svc.channels.SyncTemplates(h.ctx(), id) })
		}
		wg.Wait()
		for _, err := range errs {
			if err != nil {
				t.Fatalf("round %d: %v", round, err)
			}
		}
		if n := h.count("SELECT count(*) FROM message_templates"); n != 2 {
			t.Fatalf("round %d: %d templates", round, n)
		}
	}
}
