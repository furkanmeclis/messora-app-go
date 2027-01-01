//go:build integration

package app

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/pricewatch"
	"github.com/furkanmeclis/messora-app-go/internal/platform/queue"
)

// The price checks read a fake of the official pages: they change no price,
// an admin applies one, an unusual one needs its own confirmation, and a
// page that cannot be read is told and keeps everything as it was.
func TestPriceChecks(t *testing.T) {
	h := newHarness(t)
	var mu sync.Mutex
	change := map[string][2]string{} // path → text replaced in the page
	down := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		if down {
			http.Error(w, "maintenance", http.StatusServiceUnavailable)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/")
		raw, err := os.ReadFile("../modules/pricewatch/testdata/" + name + ".md")
		if err != nil {
			http.NotFound(w, r)
			return
		}
		// The prices the pages announce stay ahead, whatever the day of the run.
		page := strings.ReplaceAll(string(raw), "January 1, 2027", "January 1, 2099")
		if c, ok := change[name]; ok {
			page = strings.Replace(page, c[0], c[1], 1)
		}
		_, _ = w.Write([]byte(page))
	}))
	t.Cleanup(srv.Close)
	urls := map[pricewatch.Source]string{}
	for _, s := range pricewatch.Sources {
		urls[s] = srv.URL + "/" + string(s)
	}
	h.svc.prices.SetURLs(urls)
	if !queue.IsPlatformTask(pricewatch.TypeCheck) {
		t.Fatal("the price check is not a platform task")
	}

	provider := func(d map[string]any, kind string) map[string]any {
		for _, p := range d["providers"].([]any) {
			if p := p.(map[string]any); p["provider_kind"] == kind {
				return p
			}
		}
		t.Fatalf("no provider %s", kind)
		return nil
	}
	find := func(d map[string]any, kind, model string) map[string]any {
		for _, c := range provider(d, kind)["changes"].([]any) {
			if c := c.(map[string]any); c["model"] == model {
				return c
			}
		}
		return nil
	}
	run := func(sources ...string) map[string]any {
		t.Helper()
		r := h.adminDo(call{method: "POST", path: "/price-checks/run", body: map[string]any{"sources": sources}})
		h.expect(r, 200, "")
		return r.data()
	}
	apply := func(kind string, c map[string]any, held bool) resp {
		return h.adminDo(call{method: "POST", path: "/price-checks/apply", body: map[string]any{"changes": []any{
			map[string]any{"provider_kind": kind, "model": c["model"], "digest": c["digest"], "confirm_held": held}}}})
	}
	prices := func() string { return fmt.Sprint(h.adminDo(call{method: "GET", path: "/ai-prices"}).list()) }

	// Nothing was read yet; the daily check is off outside production.
	r := h.adminDo(call{method: "GET", path: "/price-checks"})
	h.expect(r, 200, "")
	if d := r.data(); d["scheduled"] != false || provider(d, "openai")["status"].(map[string]any)["last_checked_at"] != nil {
		t.Fatalf("before the first check: %s", r.raw)
	}
	h.expect(h.adminDo(call{method: "POST", path: "/price-checks/run", body: map[string]any{"sources": []string{"litellm"}}}), 422, "")

	for model, kind := range map[string]string{"claude-haiku-5-5": "anthropic", "gpt-6.2-sol": "openai"} {
		in, out := "0.10", "0.50"
		if kind == "openai" {
			in, out = "2", "10"
		}
		h.expect(h.adminDo(call{method: "POST", path: "/ai-prices", body: map[string]any{"provider_kind": kind, "model_pattern": model,
			"input": in, "output": out, "effective_from": "2026-11-25"}}), 201, "")
	}

	// A check changes no price. Meta's current card is not imported.
	before := h.adminDo(call{method: "GET", path: "/ai-prices"}).list()
	d := run("meta", "openai", "anthropic", "gemini")
	if after := h.adminDo(call{method: "GET", path: "/ai-prices"}).list(); len(after) != len(before) {
		t.Fatalf("a check wrote prices: %d → %d", len(before), len(after))
	}
	cards := d["meta"].(map[string]any)["cards"].([]any)
	if len(cards) != 2 || cards[0].(map[string]any)["effective_from"] != "2026-10-01" || cards[0].(map[string]any)["imported"] != false {
		t.Fatalf("cards: %v", cards)
	}

	// Our Haiku price lacks the price of long prompts and cache writes.
	haiku := find(d, "anthropic", "claude-haiku-5-5")
	if haiku == nil || haiku["change"] != "changed" || len(haiku["next"].(map[string]any)["thresholds"].([]any)) != 1 {
		t.Fatalf("haiku: %v", haiku)
	}
	h.expect(apply("anthropic", haiku, false), 200, "")
	if c := find(run("anthropic"), "anthropic", "claude-haiku-5-5"); c != nil {
		t.Fatalf("applied, still different: %v", c)
	}
	if !strings.Contains(prices(), srv.URL+"/anthropic") {
		t.Fatal("the price does not name its source")
	}
	h.expect(apply("anthropic", haiku, false), 409, "PRICE_CHECK_CHANGED")

	// Ten times the price is held: only its own confirmation applies it.
	mu.Lock()
	change["openai"] = [2]string{"| gpt-6.2-sol | $2.00 |", "| gpt-6.2-sol | $20.00 |"}
	mu.Unlock()
	sol := find(run("openai"), "openai", "gpt-6.2-sol")
	if sol == nil || len(sol["held"].([]any)) == 0 {
		t.Fatalf("not held: %v", sol)
	}
	h.expect(apply("openai", sol, false), 409, "PRICE_HELD")
	h.expect(apply("openai", sol, true), 200, "")

	// A page that cannot be read: an error, the last reading and the prices
	// stay, and the third failure in a row raises an alert.
	mu.Lock()
	down = true
	mu.Unlock()
	old := prices()
	for range 3 {
		d = run("gemini")
	}
	st := provider(d, "gemini")["status"].(map[string]any)
	if !strings.Contains(st["error"].(string), "503") || st["last_read_at"] == nil || st["failing_since"] == nil {
		t.Fatalf("status: %v", st)
	}
	if prices() != old {
		t.Fatal("a failed check changed prices")
	}
	var failed int
	if err := h.pool.QueryRow(h.ctx(), `SELECT count(*) FROM alert_events WHERE kind = 'price_check' AND dedup_key = 'price_check:gemini'`).Scan(&failed); err != nil || failed != 1 {
		t.Fatalf("failure alerts: %d %v", failed, err)
	}
	mu.Lock()
	down = false
	mu.Unlock()
	if st := provider(run("gemini"), "gemini")["status"].(map[string]any); st["error"] != "" || st["failing_since"] != nil {
		t.Fatalf("recovered: %v", st)
	}
}
