package notify

import (
	"context"
	"errors"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func TestCatalogIsComplete(t *testing.T) {
	seen := map[Kind]bool{}
	for _, d := range Defs() {
		if seen[d.Kind] {
			t.Fatalf("%s twice", d.Kind)
		}
		seen[d.Kind] = true
		if d.TR.Title == "" || d.EN.Title == "" {
			t.Errorf("%s: missing words", d.Kind)
		}
		found := false
		for _, c := range Categories {
			found = found || c == d.Category
		}
		if !found {
			t.Errorf("%s: unknown category %q", d.Kind, d.Category)
		}
		// The migration's CHECK on kind.
		if !strings.Contains(string(d.Kind), ".") || strings.ToLower(string(d.Kind)) != string(d.Kind) {
			t.Errorf("%s: kind must be <area>.<event>", d.Kind)
		}
	}
	if len(seen) != 56 {
		t.Fatalf("%d kinds", len(seen))
	}
}

// An AI helper reads only notifications about what it was given: a
// connected app those of its packs, nobody's app or assistant the ones
// about payments, the plan or sign-ins. A new category must be placed.
func TestNotificationsAnAIHelperReads(t *testing.T) {
	for _, c := range Categories {
		if _, ok := categoryPack[c]; !ok {
			t.Errorf("category %s is not placed in categoryPack", c)
		}
	}
	member := principal.Principal{Kind: principal.KindUser}
	if got := readableCategories(&member); got != nil {
		t.Errorf("a member's own list is cut to %v", got)
	}
	for _, c := range []struct {
		packs, want []string
	}{
		{[]string{"insights"}, []string{}},
		{[]string{"insights", "inbox"}, []string{"inbox"}},
		{[]string{"contacts", "campaigns", "automations", "messaging"}, []string{"campaigns", "contacts", "automations", "channels"}},
		{[]string{"", "billing", "security"}, []string{}},
		{[]string{"insights", "support"}, []string{"support"}},
		{[]string{"templates"}, []string{"approvals", "templates"}},
	} {
		p := member
		p.MCP = &principal.MCP{Scopes: c.packs}
		if got := readableCategories(&p); got == nil || !slices.Equal(got, c.want) {
			t.Errorf("packs %v: %v, want %v", c.packs, got, c.want)
		}
	}
	p := member
	p.Assistant = &principal.Assistant{}
	if got := readableCategories(&p); !slices.Equal(got, []string{"inbox", "campaigns", "contacts", "automations", "channels", "support", "approvals", "templates"}) {
		t.Errorf("the assistant reads %v", got)
	}
	// A category nobody placed yet is read by neither.
	old := Categories
	defer func() { Categories = old }()
	Categories = append(slices.Clone(old), "brand_new")
	if got := readableCategories(&p); slices.Contains(got, "brand_new") {
		t.Errorf("the assistant reads an unplaced category: %v", got)
	}
	p.Assistant, p.MCP = nil, &principal.MCP{Scopes: []string{"insights", "inbox"}}
	if got := readableCategories(&p); slices.Contains(got, "brand_new") {
		t.Errorf("a connected app reads an unplaced category: %v", got)
	}
}

func TestRender(t *testing.T) {
	d, _ := Lookup(ConversationMessage)
	title, body := d.Render("tr-TR", map[string]string{"contact": "Deniz  Kaya", "preview": "Siparişim\nnerede?"}, 1)
	if title != "Deniz Kaya kişisinden yeni mesaj" || body != "Siparişim nerede?" {
		t.Fatalf("tr: %q %q", title, body)
	}
	// Coalesced: the count form.
	title, _ = d.Render("en", map[string]string{"contact": "Deniz"}, 4)
	if title != "4 new messages from Deniz" {
		t.Fatalf("many: %q", title)
	}
	// Unknown locale falls back to English; missing params leave no braces.
	d, _ = Lookup(SecurityNewLogin)
	title, body = d.Render("ja", map[string]string{"ip": "203.0.113.9"}, 1)
	if title != "New sign-in from another device" || body != "203.0.113.9" {
		t.Fatalf("fallback: %q %q", title, body)
	}
	// Long values are clipped to the table's limits.
	d, _ = Lookup(CampaignFailed)
	title, body = d.Render("en", map[string]string{"campaign": strings.Repeat("x", 300), "reason": strings.Repeat("y", 2000)}, 1)
	if len([]rune(title)) != 200 || len([]rune(body)) != 1000 || !strings.HasSuffix(title, "…") {
		t.Fatalf("clip: %d %d", len([]rune(title)), len([]rune(body)))
	}
}

func TestResolvePreferences(t *testing.T) {
	ws := Overrides{CampaignFinished: {Email: false}, ConversationMessage: {Email: true}}
	person := Overrides{ConversationMessage: {Push: false}, SecurityNewLogin: {InApp: false}}
	p := Resolve(person, ws, nil, "daily", QuietHours{}, "Europe/Istanbul")
	if p.Digest != Daily || p.Location.String() != "Europe/Istanbul" {
		t.Fatalf("digest %v loc %v", p.Digest, p.Location)
	}
	// Catalogue ← workspace ← person.
	if c := p.Channels(ConversationMessage); !c.InApp || c.Push || !c.Email {
		t.Fatalf("message %+v", c)
	}
	if c := p.Channels(CampaignFinished); !c.InApp || c.Push || c.Email {
		t.Fatalf("campaign %+v", c)
	}
	// Locked: security in-app cannot be turned off.
	if c := p.Channels(SecurityNewLogin); !c.InApp {
		t.Fatalf("locked %+v", c)
	}
	if c := p.Channels("nope.nope"); c.InApp || c.Push || c.Email {
		t.Fatal("unknown kind has channels")
	}
	hourly := "hourly"
	if Resolve(nil, nil, &hourly, "daily", QuietHours{}, "Not/AZone").Digest != Hourly {
		t.Fatal("the person's digest wins")
	}
	bad := "weekly"
	if p := Resolve(nil, nil, &bad, "bogus", QuietHours{}, ""); p.Digest != Immediate || p.Location != time.UTC {
		t.Fatalf("fallbacks %v %v", p.Digest, p.Location)
	}
}

func TestParseOverridesIgnoresUnknown(t *testing.T) {
	o := ParseOverrides([]byte(`{"conversation.assigned":{"push":false,"sms":true},"x.y":{"email":true}}`))
	if len(o) != 1 || len(o[ConversationAssigned]) != 1 || o[ConversationAssigned][Push] {
		t.Fatalf("%v", o)
	}
	if len(ParseOverrides([]byte("not json"))) != 0 || string(Overrides(nil).JSON()) != "{}" {
		t.Fatal("bad input")
	}
	back := ParseOverrides(o.JSON())
	if back[ConversationAssigned][Push] != false || len(back) != 1 {
		t.Fatalf("round trip %v", back)
	}
}

func TestQuietHours(t *testing.T) {
	ist, _ := time.LoadLocation("Europe/Istanbul")
	night := QuietHours{Enabled: true, Start: 22 * 60, End: 8 * 60}
	at := func(h, m int) time.Time { return time.Date(2026, 11, 29, h, m, 0, 0, ist) }
	for _, tc := range []struct {
		h, m  int
		quiet bool
	}{{21, 59, false}, {22, 0, true}, {23, 30, true}, {0, 0, true}, {7, 59, true}, {8, 0, false}, {12, 0, false}} {
		if got := night.Contains(at(tc.h, tc.m), ist); got != tc.quiet {
			t.Errorf("%02d:%02d quiet=%v", tc.h, tc.m, got)
		}
	}
	// The same instant in UTC is 3 hours earlier: 19:30 UTC = 22:30 here.
	if !night.Contains(time.Date(2026, 11, 29, 19, 30, 0, 0, time.UTC), ist) {
		t.Error("time zone ignored")
	}
	day := QuietHours{Enabled: true, Start: 12 * 60, End: 13 * 60}
	if !day.Contains(at(12, 30), ist) || day.Contains(at(13, 0), ist) {
		t.Error("same-day window")
	}
	if (QuietHours{Start: 0, End: 1439}).Contains(at(3, 0), ist) || (QuietHours{Enabled: true, Start: 60, End: 60}).Contains(at(1, 0), ist) {
		t.Error("disabled or empty window")
	}
	if e := night.Ends(at(23, 0), ist); !e.Equal(at(8, 0).AddDate(0, 0, 1)) {
		t.Errorf("ends %v", e)
	}
	if e := night.Ends(at(3, 0), ist); !e.Equal(at(8, 0)) {
		t.Errorf("ends after midnight %v", e)
	}
	if e := night.Ends(at(9, 0), ist); !e.Equal(at(9, 0)) {
		t.Errorf("outside %v", e)
	}
	if m, err := Minutes("07:05"); err != nil || m != 425 || Clock(m) != "07:05" {
		t.Fatalf("minutes %d %v", m, err)
	}
	for _, bad := range []string{"7:05", "24:00", "12:60", "ab:cd", ""} {
		if _, err := Minutes(bad); err == nil {
			t.Errorf("%q accepted", bad)
		}
	}
}

func TestDigestDue(t *testing.T) {
	ist, _ := time.LoadLocation("Europe/Istanbul")
	at := func(h int) time.Time { return time.Date(2026, 11, 29, h, 0, 0, 0, ist) }
	ago := func(d time.Duration, from time.Time) *time.Time { v := from.Add(-d); return &v }
	hourly := Prefs{Digest: Hourly, Location: ist}
	if !hourly.DigestDue(at(10), nil) || hourly.DigestDue(at(10), ago(30*time.Minute, at(10))) || !hourly.DigestDue(at(10), ago(time.Hour, at(10))) {
		t.Error("hourly")
	}
	daily := Prefs{Digest: Daily, Location: ist}
	if daily.DigestDue(at(7), nil) || !daily.DigestDue(at(8), nil) || daily.DigestDue(at(9), ago(time.Hour, at(9))) || !daily.DigestDue(at(9), ago(24*time.Hour, at(9))) {
		t.Error("daily")
	}
	// Held-back immediate e-mails go out as soon as quiet hours end.
	quiet := Prefs{Digest: Immediate, Location: ist, Quiet: QuietHours{Enabled: true, Start: 22 * 60, End: 8 * 60}}
	if quiet.DigestDue(at(23), nil) || !quiet.DigestDue(at(8), ago(time.Minute, at(8))) {
		t.Error("quiet hours")
	}
}

func TestMentioned(t *testing.T) {
	ayse, ali, can := uuid.New(), uuid.New(), uuid.New()
	cands := []Candidate{{ID: ayse, Name: "Ayşe Yılmaz", Email: "ayse.y@acme.com"}, {ID: ali, Name: "Ali", Email: "ali@acme.com"},
		{ID: can, Name: "Can Demir", Email: "cd@acme.com"}}
	got := Mentioned("@AYŞE bakar mısın? cc @ali. Ayrıca mail: can@acme.com @ayse.y", cands)
	if len(got) != 2 || got[0] != ayse || got[1] != ali {
		t.Fatalf("mentioned %v", got)
	}
	if got := Mentioned("@candemir @cd", cands); len(got) != 1 || got[0] != can {
		t.Fatalf("full name / local part %v", got)
	}
	if Mentioned("no mentions here, x@ali", cands) != nil {
		t.Fatal("e-mail address counted as mention")
	}
	if Handle(cands[0]) != "ayşe" || Handle(Candidate{Email: "zed@x.io"}) != "zed" {
		t.Fatal("handle")
	}
}

func TestEventValidate(t *testing.T) {
	u := uuid.New()
	ok := Event{Kind: ConversationAssigned, Users: []uuid.UUID{u}, Link: "/inbox?c=1"}
	if err := ok.Validate(); err != nil {
		t.Fatal(err)
	}
	for name, e := range map[string]Event{
		"kind":     {Kind: "x.y", Users: []uuid.UUID{u}},
		"audience": {Kind: ConversationAssigned},
		"link":     {Kind: ConversationAssigned, Users: []uuid.UUID{u}, Link: "https://evil.example"},
		"protocol": {Kind: ConversationAssigned, Users: []uuid.UUID{u}, Link: "//evil.example"},
		"key":      {Kind: ConversationAssigned, Users: []uuid.UUID{u}, Key: strings.Repeat("k", 151)},
	} {
		if e.Validate() == nil {
			t.Errorf("%s accepted", name)
		}
	}
	if !errors.Is(Event{Kind: "x.y", Users: []uuid.UUID{u}}.Validate(), ErrUnknownKind) {
		t.Error("unknown kind error")
	}
	// Send needs a tenant.
	if err := Send(context.Background(), nil, ok); err == nil {
		t.Error("Send without a tenant")
	}
	if got := Users(nil, &u, &uuid.Nil); len(got) != 1 || got[0] != u {
		t.Errorf("users %v", got)
	}
	a, b := topic("conversation.message:0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f"), topic("conversation.message:0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e90")
	if len(a) != 32 || a == b || a != topic("conversation.message:0193a6c4-7f2e-7b3c-9d1e-4a5b6c7d8e9f") {
		t.Errorf("topics %q %q", a, b)
	}
}

func TestOverridesFromKeepsOnlyDifferences(t *testing.T) {
	f, tr := false, true
	o, err := overridesFrom(nil, nil)
	if err != nil || len(o) != 0 {
		t.Fatal(o, err)
	}
	base := func(k Kind) Channels { return byKind[k].Defaults }
	o, err = overridesFrom([]api.NotificationEventInput{
		{Kind: string(ConversationAssigned), InApp: &tr, Push: &f},
		{Kind: string(SecurityNewLogin), InApp: &f},
	}, base)
	if err != nil {
		t.Fatal(err)
	}
	if len(o) != 1 || len(o[ConversationAssigned]) != 1 || o[ConversationAssigned][Push] {
		t.Fatalf("%v", o)
	}
	if _, err := overridesFrom([]api.NotificationEventInput{{Kind: "x.y"}}, base); err == nil {
		t.Fatal("unknown kind accepted")
	}
}

// Every kind that reading a conversation reads is an inbox kind (its
// GroupKey is the conversation's id, or it gathers several), and only what
// was handed over in bulk is about no conversation at all.
func TestConversationKinds(t *testing.T) {
	for _, k := range ConversationKinds {
		d, ok := Lookup(k)
		if !ok || d.Category != "inbox" {
			t.Errorf("%s: not an inbox kind", k)
		}
	}
	for _, d := range Defs() {
		_, gathers := gatheringKinds[d.Kind]
		if d.Category == "inbox" && !gathers && d.Kind != ConversationsHandedOver && !slices.Contains(ConversationKinds, d.Kind) {
			t.Errorf("%s: inbox kind not read with its conversation", d.Kind)
		}
	}
}

// Every kind has its words in all six languages, with the placeholders of
// the English ones, and a German locale reads German.
func TestEveryKindInSixLanguages(t *testing.T) {
	placeholder := regexp.MustCompile(`\{\w+\}`)
	names := func(s string) []string {
		p := placeholder.FindAllString(s, -1)
		slices.Sort(p)
		return p
	}
	params := map[string]string{"actor": "Ayşe", "summary": "order_update (tr)", "status": "approved"}
	for _, d := range Defs() {
		for _, lang := range Languages {
			w, got := d.words(lang + "-XX")
			if got != lang || w.Title == "" || w.Body == "" {
				t.Errorf("%s: no %s words", d.Kind, lang)
				continue
			}
			if (w.TitleMany == "") != (d.EN.TitleMany == "") {
				t.Errorf("%s: %s title for many", d.Kind, lang)
			}
			for _, p := range [][2]string{{w.Title, d.EN.Title}, {w.TitleMany, d.EN.TitleMany}, {w.Body, d.EN.Body}} {
				if !slices.Equal(names(p[0]), names(p[1])) {
					t.Errorf("%s: %s placeholders of %q, English %q", d.Kind, lang, p[0], p[1])
				}
			}
		}
		de, _ := d.Render("de-DE", params, 1)
		en, _ := d.Render("en", params, 1)
		if de == en {
			t.Errorf("%s: German title is the English one: %q", d.Kind, de)
		}
	}
	if !slices.Contains(Categories, "approvals") {
		t.Fatal("no approvals category")
	}
}

func TestImportFinishedInGerman(t *testing.T) {
	d, _ := Lookup(ImportFinished)
	title, body := d.Render("de", map[string]string{"file": "customers.csv", "created": "4", "updated": "0", "skipped": "2", "failed": "1"}, 1)
	if title != "Kontaktimport abgeschlossen: customers.csv" || body != "4 neu, 0 aktualisiert, 2 bereits vorhanden, 1 fehlerhaft" {
		t.Fatalf("%q %q", title, body)
	}
}

// A language nobody has words in, and a parameter without the reader's
// language, read English.
func TestRenderFallsBackToEnglish(t *testing.T) {
	d, _ := Lookup(CampaignFinished)
	ja, _ := d.Render("ja", map[string]string{"campaign": "Black Friday"}, 1)
	en, _ := d.Render("en", map[string]string{"campaign": "Black Friday"}, 1)
	if ja != en || ja == "" {
		t.Fatalf("ja %q, en %q", ja, en)
	}
	d, _ = Lookup(PaymentDue)
	if _, body := d.Render("de", map[string]string{"summary.tr": "Fatura", "summary.en": "Invoice"}, 1); body != "Invoice" {
		t.Fatalf("parameter fallback: %q", body)
	}
}

func TestLimitNamesInSixLanguages(t *testing.T) {
	for k, names := range limitNames {
		for _, lang := range Languages {
			if names[lang] == "" {
				t.Errorf("%s: no %s name", k, lang)
			}
		}
	}
	if len(testPushBody) != len(Languages) {
		t.Errorf("test push in %d languages", len(testPushBody))
	}
}

func TestIYSKindsSixLanguages(t *testing.T) {
	for _, k := range []Kind{IYSOptOut, IYSReportDue, IYSReportFailed, IYSConnectionFailed} {
		d, ok := Lookup(k)
		if !ok || d.Category != "compliance" {
			t.Fatalf("%s: %+v", k, d)
		}
		for _, lang := range []string{"de", "fr", "it", "es"} {
			if d.More[lang].Title == "" || d.More[lang].Body == "" {
				t.Errorf("%s: no %s words", k, lang)
			}
		}
		de, _ := d.Render("de-DE", map[string]string{"phone": "+905320000001", "contact": "Ayşe", "due": "x", "count": "2"}, 1)
		en, _ := d.Render("en", map[string]string{"phone": "+905320000001", "contact": "Ayşe", "due": "x", "count": "2"}, 1)
		if de == en || de == "" {
			t.Errorf("%s: German title %q", k, de)
		}
	}
}
