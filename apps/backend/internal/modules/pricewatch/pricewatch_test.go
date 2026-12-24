package pricewatch

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// The pages are excerpts of what the owners served on 2026-12-23.
func page(t *testing.T, src Source) string {
	t.Helper()
	b, err := os.ReadFile("testdata/" + string(src) + ".md")
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func on(s string) time.Time {
	d, err := time.Parse(time.DateOnly, s)
	if err != nil {
		panic(err)
	}
	return d
}

var today = on("2026-12-23")

func val(s *string) string {
	if s == nil {
		return "-"
	}
	return *s
}

func line(m ModelPrice) string {
	f := func(r ai.Rates) string {
		return strings.Join([]string{val(r.Input), val(r.Output), val(r.CachedInput), val(r.CacheWrite5m), val(r.CacheWrite1h)}, " ")
	}
	out := f(m.Rates)
	for _, t := range m.Thresholds {
		out += " >" + time.Duration(t.InputTokensOver).String() + " " + f(t.Rates)
	}
	return out
}

func TestParseModels(t *testing.T) {
	for _, c := range []struct {
		src   Source
		day   time.Time
		count int
		want  map[string]string
	}{
		{Anthropic, today, 23, map[string]string{
			"claude-opus-5-5":  "4 20 0.20 5 8",
			"claude-opus-4-1":  "15 75 1.50 18.75 30",
			"claude-sonnet-5":  "2 10 0.20 2.50 4",
			"claude-haiku-5-5": "0.10 0.50 0.01 0.125 0.20 >100µs 0.50 2.50 0.05 0.625 1",
		}},
		{OpenAI, today, 24, map[string]string{
			"gpt-6.2-sol": "2.00 10.00 0.10 2.50 - >272µs 4.00 15.00 0.20 5.00 -",
			"gpt-5.5-pro": "30.00 180.00 - - - >272µs 60.00 270.00 - - -",
			"gpt-5.4":     "2.50 15.00 0.25 - - >272µs 5.00 22.50 0.50 - -",
			"gpt-4o-mini": "0.15 0.60 0.075 - -",
		}},
		{Gemini, today, 5, map[string]string{
			"gemini-4-hydrogen":                  "1.50 7.50 0.075 - -",
			"gemini-3.8-flash":                   "0.75 3.75 0.075 - -",
			"gemini-3.1-flash-lite":              "0.25 1.50 0.025 - -",
			"gemini-3.1-pro-preview-customtools": "2.00 12.00 0.20 - - >200µs 4.00 18.00 0.40 - -",
		}},
		// The announced price takes over on its day.
		{Gemini, on("2027-01-01"), 5, map[string]string{"gemini-3.8-flash": "1.50 7.50 0.15 - -"}},
	} {
		models, unread, err := parseModels(c.src, page(t, c.src), c.day)
		if err != nil {
			t.Fatalf("%s: %v", c.src, err)
		}
		got := map[string]string{}
		for _, m := range models {
			got[m.Model] = line(m)
		}
		if len(got) != c.count {
			t.Errorf("%s: %d models: %v", c.src, len(got), got)
		}
		for id, want := range c.want {
			if got[id] != want {
				t.Errorf("%s %s: %q, want %q", c.src, id, got[id], want)
			}
		}
		// A price per minute is no price per token.
		if c.src == Gemini && !slices.Contains(unread, "gemini-4-live-translate") {
			t.Errorf("unread: %v", unread)
		}
	}
}

// A page that changed its shape is an error, never a guess.
func TestChangedPageIsAnError(t *testing.T) {
	for name, c := range map[string]struct {
		src      Source
		old, new string
	}{
		"renamed column":     {Anthropic, "Base input tokens", "Input"},
		"swapped unit":       {Anthropic, "$4 / MTok", "$4 / KTok"},
		"not a price":        {Anthropic, "$20 / MTok |", "Contact sales |"},
		"not a model":        {Anthropic, "Claude Opus 5.6 |", "New: Opus |"},
		"no section":         {OpenAI, "### Standard pricing data", "### Prices"},
		"no input":           {OpenAI, "| gpt-4o | $2.50", "| gpt-4o | -"},
		"no short limit":     {OpenAI, "Above 272,000 input tokens", "For long prompts"},
		"gemini without USD": {Gemini, "per 1M tokens in USD", "in EUR"},
	} {
		p := strings.ReplaceAll(page(t, c.src), c.old, c.new)
		if m, _, err := parseModels(c.src, p, today); !errors.Is(err, ErrPage) {
			t.Errorf("%s: %v, %d models", name, err, len(m))
		}
	}
	for _, src := range []Source{OpenAI, Anthropic, Gemini} {
		if _, _, err := parseModels(src, "<html>Sign in</html>", today); !errors.Is(err, ErrPage) {
			t.Errorf("%s: a login page: %v", src, err)
		}
	}
}

func TestGeminiCell(t *testing.T) {
	for cell, want := range map[string]string{
		"$0.30 (text / image / video) $1.00 (audio)": "0.30",
		"$1.25 or $0.0019/min* (audio)":              "",
		"$1.00 $2.00":                                "",
		"$2.00 per request":                          "",
		"$2.00, prompts <= 200k tokens":              "",
		"Not available":                              "",
	} {
		b, _, _, ok := geminiCell(cell, today)
		if got := val(b); ok != (want != "") || ok && got != want {
			t.Errorf("%q: %s %v", cell, got, ok)
		}
	}
}

func TestParseMeta(t *testing.T) {
	got, err := parseMeta(page(t, Meta))
	if err != nil || len(got) != 2 || !got[0].Equal(on("2026-10-01")) || !got[1].Equal(on("2027-01-01")) {
		t.Fatalf("%v %v", got, err)
	}
	for _, p := range []string{"", "Rate cards", strings.Replace(page(t, Meta), "effective October 1, 2026", "effective October 9, 2026", 1)} {
		if _, err := parseMeta(p); !errors.Is(err, ErrPage) {
			t.Errorf("%v", err)
		}
	}
}

func row(kind, pattern, in, out, cached string) db.GetAIPriceRow {
	return db.GetAIPriceRow{ID: uuid.New(), ProviderKind: kind, ModelPattern: pattern, Currency: "USD", Input: in, Output: out, CachedInput: cached,
		Rules: []byte("{}"), EffectiveFrom: pgtype.Date{Time: on("2026-11-25"), Valid: true}}
}

func price(id, in, out, cached string) ModelPrice {
	return ModelPrice{Model: id, Rates: ai.Rates{Input: &in, Output: &out, CachedInput: &cached}}
}

func TestCompare(t *testing.T) {
	rows := []db.GetAIPriceRow{
		row("openai", "same", "2.000000", "10.000000", "0.100000"),
		row("openai", "dearer", "2.000000", "10.000000", "0.100000"),
		row("openai", "jump", "2.000000", "10.000000", "0.100000"),
		row("openai", "free", "2.000000", "10.000000", "0.100000"),
		row("openai", "gone", "2.000000", "10.000000", "0.100000"),
		row("openai", "fam-*", "1.000000", "4.000000", ""),
		row("gemini", "other", "1.000000", "4.000000", ""),
	}
	rows[1].CacheWrite5m = "3.000000"
	models := []ModelPrice{price("same", "2.00", "10", "0.1"), price("dearer", "3", "12", "0.15"), price("jump", "20", "10", "0.1"),
		price("free", "0", "10", "0.1"), price("fam-1", "1", "5", "0.1"), price("called", "1", "2", "0.1"), price("unused", "1", "2", "0.1")}
	got, unchecked := compare(OpenAI, "https://example.test", models, rows, []string{"called-2026-10-01", "mystery"}, today)
	want := map[string]string{"dearer": "changed", "jump": "changed big_change output_below_input", "free": "changed big_change cache_above_input zero",
		"fam-1": "changed", "called-2026-10-01": "new"}
	digests := map[string]string{}
	for _, p := range got {
		s := strings.TrimSpace(p.Change + " " + strings.Join(slices.Sorted(slices.Values(p.Held)), " "))
		if s != want[p.Model] {
			t.Errorf("%s: %q, want %q", p.Model, s, want[p.Model])
		}
		digests[p.Model] = p.Digest
		if p.Model == "dearer" && val(p.Next.CacheWrite5m) != "3" && val(p.Next.CacheWrite5m) != "3.000000" {
			t.Errorf("a price the page does not name was dropped: %v", val(p.Next.CacheWrite5m))
		}
	}
	if len(got) != len(want) || !slices.Equal(unchecked, []string{"gone"}) {
		t.Fatalf("%d changes, unchecked %v", len(got), unchecked)
	}
	// Another price is another difference.
	models[1] = price("dearer", "3.5", "12", "0.15")
	again, _ := compare(OpenAI, "https://example.test", models, rows, nil, today)
	for _, p := range again {
		if p.Model == "dearer" && p.Digest == digests["dearer"] {
			t.Error("the digest does not name the price")
		}
	}
}

func TestFetchStaysOnTheHost(t *testing.T) {
	other := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("elsewhere")) }))
	defer other.Close()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/ok":
			_, _ = w.Write([]byte("page"))
		case "/moved":
			http.Redirect(w, r, "/ok", http.StatusFound)
		case "/away":
			http.Redirect(w, r, other.URL, http.StatusFound)
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	for path, ok := range map[string]bool{"/ok": true, "/moved": true, "/away": false, "/none": false} {
		if p, err := fetch(context.Background(), srv.Client(), srv.URL+path); (err == nil) != ok || ok && p != "page" {
			t.Errorf("%s: %q %v", path, p, err)
		}
	}
}
