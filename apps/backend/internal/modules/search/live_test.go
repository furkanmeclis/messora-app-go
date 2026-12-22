package search

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"go.yaml.in/yaml/v4"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func TestMatchEntries(t *testing.T) {
	entries := []Entry{
		{Key: "a", URL: "/a", Title: "Takip mesajı", Subtitle: "Yanıtsız kalan müşteriye (24 saat) hatırlatma"},
		{Key: "b", URL: "/b", Title: "Işık'ın karşılaması", Subtitle: "İlk mesaj", Also: []string{"Welcome message"}, Status: "installed"},
		{Key: "c", URL: "/c", Title: "Müşteri bilgisi", Subtitle: "Form"},
	}
	keys := func(q string, limit int) []string {
		var out []string
		for _, h := range matchEntries(KindPresets, entries, q, limit).Hits {
			out = append(out, strings.TrimPrefix(h.URL, "/"))
		}
		return out
	}
	for q, want := range map[string][]string{
		"isik":          {"b"},      // Turkish letters are optional
		"karsi":         {"b"},      // the start of a word
		"silama":        nil,        // not its middle
		"WELCOME mess":  {"b"},      // a text that is not shown
		"mesaj":         {"a", "b"}, // title and subtitle
		"musteri":       {"c", "a"}, // a title before a subtitle
		"24":            {"a"},      // behind a bracket
		"/takip":        {"a"},      // punctuation is not searched
		"takip welcome": nil,        // every word of one entry
		"***":           nil,
		"":              nil,
	} {
		if got := keys(q, 5); !slices.Equal(got, want) {
			t.Errorf("%q: %v, want %v", q, got, want)
		}
	}
	g := matchEntries(KindPresets, entries, "mesaj", 1)
	if g.Kind != KindPresets || g.Total != 2 || len(g.Hits) != 1 {
		t.Fatalf("limit: %+v", g)
	}
	h := matchEntries(KindPresets, entries, "isik", 5).Hits[0]
	if h.Kind != KindPresets || h.Title != "Işık'ın karşılaması" || h.Subtitle != "İlk mesaj" || h.Status != "installed" ||
		len(h.TitleRanges) != 1 || h.TitleRanges[0] != (Range{0, 4}) {
		t.Fatalf("hit: %+v", h)
	}
	// The id is stable and differs between kinds.
	if h.ID == uuid.Nil || h.ID != matchEntries(KindPresets, entries, "welcome", 5).Hits[0].ID ||
		h.ID == matchEntries(KindExtensions, entries, "isik", 5).Hits[0].ID {
		t.Fatalf("id: %v", h.ID)
	}
}

// The live kinds need what their pages need, and a key finds none of them.
func TestNewKindsFollowTheirPages(t *testing.T) {
	kinds := []Kind{KindPresets, KindExtensions, KindSupportTickets, KindHelp, KindQuickReplies}
	all := []string{"automations.read", "extensions.manage", "quick_replies.read", "support.manage"}
	key := user(all...)
	key.Kind = principal.KindAPIKey
	for _, c := range []struct {
		name string
		p    *principal.Principal
		want []Kind
	}{
		{"any member", user(), []Kind{KindSupportTickets, KindHelp}},
		{"automations", user("automations.read"), []Kind{KindPresets, KindSupportTickets, KindHelp}},
		{"market", user("extensions.manage"), []Kind{KindExtensions, KindSupportTickets, KindHelp}},
		{"quick replies", user("quick_replies.read"), []Kind{KindSupportTickets, KindHelp, KindQuickReplies}},
		{"a key with every scope", key, nil},
	} {
		var got []Kind
		for _, k := range kinds {
			if allowed(c.p, entitlements.Plan{}, k) {
				got = append(got, k)
			}
		}
		if !slices.Equal(got, c.want) {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
		}
	}
}

func TestLiveKinds(t *testing.T) {
	s := NewService(nil, nil, nil, nil)
	asked := 0
	s.languageOf = func(context.Context, *principal.Principal) string { asked++; return "de" }
	var mu sync.Mutex
	var langs []string
	welcome := func(_ context.Context, _ *principal.Principal, lang string) ([]Entry, error) {
		mu.Lock()
		defer mu.Unlock()
		langs = append(langs, lang)
		return []Entry{{Key: "welcome", URL: "/automations/presets#welcome", Title: "Karşılama"}}, nil
	}
	kinds := []Kind{KindContacts, KindPresets, KindExtensions, KindHelp}
	find := func() []Group { return s.live(context.Background(), user(), "karsilama", kinds, 5)() }
	s.SetSource(KindHelp, welcome)
	s.SetSource(KindPresets, welcome)
	release := make(chan struct{})
	defer close(release)
	for name, broken := range map[string]Source{
		"none":  nil,
		"fails": func(context.Context, *principal.Principal, string) ([]Entry, error) { return nil, errors.New("down") },
		"panics": func(context.Context, *principal.Principal, string) ([]Entry, error) {
			panic("nil map")
		},
		"deaf": func(context.Context, *principal.Principal, string) ([]Entry, error) { <-release; return nil, nil },
	} {
		if broken != nil {
			s.SetSource(KindExtensions, broken)
		}
		start := time.Now()
		got := find()
		if len(got) != 2 || got[0].Kind != KindPresets || got[1].Kind != KindHelp || got[0].Hits[0].URL != "/automations/presets#welcome" {
			t.Errorf("%s: one source leaves the others: %+v", name, got)
		}
		if took := time.Since(start); took > 3*liveTimeout {
			t.Errorf("%s: took %s", name, took)
		}
	}
	if len(langs) != 8 || slices.ContainsFunc(langs, func(l string) bool { return l != "de" }) || asked != 4 {
		t.Fatalf("the language is read once per search: %d, %v", asked, langs)
	}
	kinds = []Kind{KindContacts}
	if got := find(); got != nil || asked != 4 {
		t.Fatalf("no live kind: %v, %d", got, asked)
	}
}

func TestHelpArticleLinks(t *testing.T) {
	base := "https://messora.tech/help"
	src := HelpArticles(func(context.Context) string { return base })
	find := func(p *principal.Principal, lang, q string) []Hit {
		t.Helper()
		entries, err := src(context.Background(), p, lang)
		if err != nil {
			t.Fatal(err)
		}
		return matchEntries(KindHelp, entries, q, 20).Hits
	}
	has := func(hits []Hit, title, url string) bool {
		return slices.ContainsFunc(hits, func(h Hit) bool { return h.Title == title && h.URL == url })
	}
	const tr, en = "API anahtarları ve webhook'lar", "API keys and webhooks"
	const trURL, enURL = "https://messora.tech/help/api-keys-and-webhooks", "https://messora.tech/en/help/api-keys-and-webhooks"
	// Both languages find it; the person's language is shown.
	for _, q := range []string{"anahtarlari", "api keys"} {
		if !has(find(user(), "tr", q), tr, trURL) {
			t.Errorf("%q in Turkish: %+v", q, find(user(), "tr", q))
		}
		for _, lang := range []string{"en", "de"} {
			if !has(find(user(), lang, q), en, enURL) {
				t.Errorf("%q in %s: %+v", q, lang, find(user(), lang, q))
			}
		}
	}
	// Nothing about plans and payments in the mobile app.
	app := user()
	app.DeviceID = uuid.New()
	for _, q := range []string{"billing", "discount", "referral"} {
		if len(find(user(), "en", q)) == 0 {
			t.Errorf("%q: the panel finds it", q)
		}
		for _, h := range find(app, "en", q) {
			if slices.ContainsFunc(notInApp, func(s string) bool { return strings.HasSuffix(h.URL, "/"+s) }) {
				t.Errorf("%q in the app: %s", q, h.URL)
			}
		}
	}
	if len(find(app, "en", "campaigns")) == 0 {
		t.Error("the app finds the other articles")
	}
	// A brand with another help center, or none, has no articles of ours.
	for _, base = range []string{"", "https://help.example.com"} {
		if hits := find(user(), "en", "webhooks"); len(hits) != 0 {
			t.Errorf("%q: %+v", base, hits)
		}
	}
	base = "https://messora.tech/en/help/"
	if len(find(user(), "en", "webhooks")) == 0 {
		t.Error("the help center's English address is ours too")
	}
}

var update = flag.Bool("update", false, "write help_articles.json from the website's articles (make help-articles)")

// help_articles.json is generated from the front matter of the website's
// help articles; `make help-articles` writes it.
func TestHelpArticlesAreCurrent(t *testing.T) {
	const dir = "../../../../website/src/content/help"
	files, err := filepath.Glob(filepath.Join(dir, "en", "*.md"))
	if err != nil || len(files) == 0 {
		t.Fatalf("no articles in %s: %v", dir, err)
	}
	if turkish, _ := filepath.Glob(filepath.Join(dir, "tr", "*.md")); len(turkish) != len(files) {
		t.Fatalf("%d Turkish and %d English articles", len(turkish), len(files))
	}
	type frontMatter struct {
		articleText `yaml:",inline"`
		Category    string `yaml:"category"`
	}
	front := func(path string) frontMatter {
		t.Helper()
		raw, err := os.ReadFile(path) //nolint:gosec // a file of this repository
		if err != nil {
			t.Fatal(err)
		}
		parts := strings.SplitN(string(raw), "---\n", 3)
		var a frontMatter
		if len(parts) != 3 || yaml.Unmarshal([]byte(parts[1]), &a) != nil || a.Title == "" || a.Description == "" {
			t.Fatalf("%s: no title and description", path)
		}
		return a
	}
	var list []article
	for _, f := range files {
		name := filepath.Base(f)
		list = append(list, article{Slug: strings.TrimSuffix(name, ".md"), TR: front(filepath.Join(dir, "tr", name)).articleText, EN: front(f).articleText})
	}
	want, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	want = append(want, '\n')
	if *update {
		if err := os.WriteFile("help_articles.json", want, 0o644); err != nil { //nolint:gosec // a generated source file
			t.Fatal(err)
		}
		return
	}
	if got, err := os.ReadFile("help_articles.json"); err != nil || string(got) != string(want) {
		t.Fatalf("help_articles.json is stale: run make help-articles (%v)", err)
	}
	// An article about the account is about money until somebody decides
	// that it is not: leave it out of the app (notInApp) or name it here.
	allowedInApp := []string{"account-security", "company-data-requests", "data-deletion-kvkk"}
	for _, f := range files {
		slug := strings.TrimSuffix(filepath.Base(f), ".md")
		if front(f).Category == "account" && slices.Contains(notInApp, slug) == slices.Contains(allowedInApp, slug) {
			t.Errorf("%s: name it in notInApp when it is about plans or payments, else in allowedInApp", slug)
		}
	}
	for _, slug := range notInApp {
		if !slices.ContainsFunc(list, func(a article) bool { return a.Slug == slug }) {
			t.Errorf("notInApp names %s, which is no article", slug)
		}
	}
}

func TestTicketNumberForms(t *testing.T) {
	if n, forms := ticketNumber(123); n != "MSR-T-000123" || !slices.Equal(forms, []string{"MSR-T-000123", "123"}) {
		t.Fatal(n, forms)
	}
}

// A connected app searches a kind with the tool pack that shows the same
// records, whatever its member may see. A new kind without a decision
// fails here.
func TestKindsFollowTheConnectionsPacks(t *testing.T) {
	packs := map[Kind]string{KindContacts: "contacts", KindGroups: "contacts", KindSegments: "contacts", KindTags: "contacts",
		KindConversations: "inbox", KindMessages: "inbox", KindQuickReplies: "inbox", KindPhoneNumbers: "messaging", KindCampaigns: "campaigns",
		KindTemplates: "templates", KindOffers: "templates", KindAutomations: "automations", KindPresets: "automations",
		KindWebhooks: "webhooks", KindLibrary: "library", KindHelp: "insights", KindExtensions: "market", KindAIProfiles: "ai_profiles",
		KindSupportTickets: "support"}
	// No pack shows these, so no connected app finds them.
	never := []Kind{KindUsers}
	all := []string{"contacts", "inbox", "messaging", "templates", "campaigns", "automations", "webhooks", "library", "insights", "market",
		"ai_profiles", "support", "", "none"}
	features := map[entitlements.Feature]bool{}
	for _, f := range entitlements.AllFeatures {
		features[f] = true
	}
	plan := entitlements.Plan{Features: features}
	for _, k := range AllKinds {
		pack := packs[k]
		if (pack == "") != slices.Contains(never, k) {
			t.Errorf("%s: decide which pack shows it to connected apps, or none", k)
		}
		p := user(rules[k].anyOf...)
		if !allowed(p, plan, k) {
			t.Errorf("%s: the member", k)
		}
		p.Assistant = &principal.Assistant{}
		if !allowed(p, plan, k) {
			t.Errorf("%s: the assistant acts as the member", k)
		}
		p = user(rules[k].anyOf...)
		p.MCP = &principal.MCP{}
		if allowed(p, plan, k) {
			t.Errorf("%s: a connection without packs", k)
		}
		p.MCP.Scopes = slices.DeleteFunc(slices.Clone(all), func(s string) bool { return s == pack && s != "" })
		if allowed(p, plan, k) {
			t.Errorf("%s: a connection with every other pack", k)
		}
		p.MCP.Scopes = []string{pack}
		if allowed(p, plan, k) != (pack != "") {
			t.Errorf("%s: a connection with %q", k, pack)
		}
		if pack != "" && len(rules[k].anyOf) > 0 {
			bare := user()
			bare.MCP = p.MCP
			if allowed(bare, plan, k) {
				t.Errorf("%s: the member's role still decides", k)
			}
		}
	}
}

// An API key finds a kind with the scope its list takes; lists for
// signed-in members only are closed to keys.
func TestKeysFollowTheLists(t *testing.T) {
	lists := map[Kind]string{KindContacts: "contacts.read", KindConversations: "conversations.read", KindMessages: "conversations.read",
		KindGroups: "contacts.read", KindSegments: "segments.read", KindTags: "contacts.read", KindCampaigns: "campaigns.read",
		KindTemplates: "templates.read", KindAutomations: "automations.read", KindOffers: "templates.read", KindPhoneNumbers: "messages.send",
		KindWebhooks: "webhooks.manage"}
	plan := entitlements.Plan{Features: map[entitlements.Feature]bool{entitlements.Webhooks: true, entitlements.AIAgents: true}}
	for _, k := range AllKinds {
		key := user(lists[k])
		if lists[k] == "" {
			key = user(rules[k].anyOf...)
		}
		key.Kind = principal.KindAPIKey
		if got := allowed(key, plan, k); got != (lists[k] != "") {
			t.Errorf("%s: %v with %v", k, got, key.Permissions)
		}
	}
}

// not_granted names only kinds a connection could be granted: the team's
// members are in no pack, so asking for them is never "not granted".
func TestNotGrantedLeavesOutKindsWithoutAPack(t *testing.T) {
	features := map[entitlements.Feature]bool{}
	for _, f := range entitlements.AllFeatures {
		features[f] = true
	}
	plan := entitlements.Plan{Features: features}
	p := user("users.manage", "contacts.read", "ai.read")
	p.MCP = &principal.MCP{Scopes: []string{"insights"}}
	got := notGranted(p, plan, []Kind{KindUsers, KindContacts, KindAIProfiles})
	if !slices.Equal(got, []Kind{KindContacts, KindAIProfiles}) {
		t.Errorf("not granted: %v", got)
	}
}
