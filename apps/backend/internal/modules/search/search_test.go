package search

import (
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func TestFold(t *testing.T) {
	for in, want := range map[string]string{
		"Oğuz Işık":           "oguz isik",
		"ÇAĞRI ŞENÖZ Ümit":    "cagri senoz umit",
		"İstanbul ıspanak":    "istanbul ispanak",
		"Crème brûlée":        "creme brulee",
		"+90 555 123 45 67":   "+90 555 123 45 67",
		"already plain ascii": "already plain ascii",
	} {
		if got := Fold(in); got != want {
			t.Errorf("Fold(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestHighlight(t *testing.T) {
	cases := []struct {
		text, q string
		want    []Range
	}{
		{"Oğuz Kaya", "oguz", []Range{{0, 4}}},
		{"Oğuz Kaya", "OĞUZ kay", []Range{{0, 4}, {5, 3}}},
		{"Işık Ltd", "isik", []Range{{0, 4}}},
		{"no match", "zzz", nil},
		// UTF-16: the emoji takes two code units.
		{"😀 Oğuz", "oğuz", []Range{{3, 4}}},
		// Decomposed letters (o + combining diaeresis) count as one letter
		// with its mark.
		{"Gökay", "gok", []Range{{0, 4}}},
	}
	for _, c := range cases {
		if got := Highlight(c.text, c.q); !reflect.DeepEqual(got, c.want) {
			t.Errorf("Highlight(%q, %q) = %v, want %v", c.text, c.q, got, c.want)
		}
	}
}

func TestParseTagged(t *testing.T) {
	text, rs := parseTagged("Merhaba " + preTag + "Oğuz" + postTag + " 😀 " + preTag + "bey" + postTag)
	if text != "Merhaba Oğuz 😀 bey" || !reflect.DeepEqual(rs, []Range{{8, 4}, {16, 3}}) {
		t.Fatalf("%q %v", text, rs)
	}
	if text, rs := parseTagged("plain"); text != "plain" || rs != nil {
		t.Fatal(text, rs)
	}
}

func TestPhoneForms(t *testing.T) {
	if got := phoneForms("+905551234567"); !slices.Equal(got, []string{"905551234567", "5551234567", "05551234567"}) {
		t.Fatal(got)
	}
	if got := phoneForms("+4915112345678"); !slices.Equal(got, []string{"4915112345678"}) {
		t.Fatal(got)
	}
}

func TestRedactURL(t *testing.T) {
	if got := redactURL("https://user:pw@hooks.example.com/in/abc?token=secret#x"); got != "https://hooks.example.com/in/abc" {
		t.Fatal(got)
	}
}

func user(perms ...string) *principal.Principal {
	slices.Sort(perms)
	return &principal.Principal{Kind: principal.KindUser, ID: uuid.New(), Permissions: perms}
}

func TestAllowedAndVisibility(t *testing.T) {
	plan := entitlements.Plan{Features: map[entitlements.Feature]bool{entitlements.Webhooks: true}}
	agent := user("conversations.read", "contacts.read", "ai.read", "webhooks.manage")
	if !allowed(agent, plan, KindContacts) || !allowed(agent, plan, KindMessages) || allowed(agent, plan, KindCampaigns) {
		t.Fatal("permissions per kind")
	}
	if allowed(agent, plan, KindAIProfiles) || !allowed(agent, plan, KindWebhooks) {
		t.Fatal("plan features per kind")
	}
	f := visibility(agent, KindMessages)
	if len(f) != 1 || !strings.Contains(f[0], `"none"`) || !strings.Contains(f[0], agent.ID.String()) {
		t.Fatal(f)
	}
	if visibility(agent, KindContacts) != nil || visibility(user("conversations.read_all"), KindConversations) != nil {
		t.Fatal("only the inbox is limited, and not with read_all")
	}
}

func TestQuickActions(t *testing.T) {
	plan := entitlements.Plan{Features: map[entitlements.Feature]bool{}}
	p := user("campaigns.create", "contacts.import", "webhooks.manage")
	keys := func(as []QuickAction) []string {
		var out []string
		for _, a := range as {
			out = append(out, a.Key)
		}
		return out
	}
	if got := keys(quickActions(p, plan, "")); !slices.Equal(got, []string{"campaign.create", "contact.import", "webhook.create", "support.ticket_create"}) {
		t.Fatal(got)
	}
	if got := keys(quickActions(p, plan, "yeni kampanya")); !slices.Equal(got, []string{"campaign.create"}) {
		t.Fatal(got)
	}
	// Folded: "dosya yukle" finds the import.
	if got := keys(quickActions(p, plan, "dosya yukle")); !slices.Equal(got, []string{"contact.import"}) {
		t.Fatal(got)
	}
	got := quickActions(p, plan, "webhook")
	if len(got) != 1 || !got[0].Locked || got[0].Feature != "webhooks" {
		t.Fatalf("a feature outside the plan locks the action: %+v", got)
	}
	if len(quickActions(p, plan, "oğuz")) != 0 {
		t.Fatal("a name matches no action")
	}
	// Every member may open a support ticket; the rest needs its permission.
	if got := keys(quickActions(user(), plan, "")); !slices.Equal(got, []string{"support.ticket_create"}) {
		t.Fatal("a member without permissions gets the ticket action only:", got)
	}
	lead := user("contacts.update", "segments.manage", "extensions.manage", "templates.manage")
	want := []string{"template.create", "offer.create", "group.create", "segment.create", "market.open", "support.ticket_create"}
	if got := keys(quickActions(lead, plan, "")); !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for _, k := range []string{"group.create", "segment.create", "market.open"} {
		if slices.Contains(keys(quickActions(user("contacts.read"), plan, "")), k) {
			t.Fatalf("%s needs its permission", k)
		}
	}
	urls := map[string]string{}
	for _, a := range quickActions(lead, plan, "") {
		urls[a.Key] = a.URL
	}
	for k, u := range map[string]string{
		"offer.create": "/templates/offers/new", "group.create": "/contacts/groups?new=1",
		"segment.create": "/contacts/segments/new", "market.open": "/market", "support.ticket_create": "/support/new",
	} {
		if urls[k] != u {
			t.Fatalf("%s opens %q, want %q", k, urls[k], u)
		}
	}
	if got := keys(quickActions(lead, plan, "grup")); !slices.Equal(got, []string{"group.create"}) {
		t.Fatal("Turkish words find the group action:", got)
	}
	ro := user("campaigns.create")
	ro.Support = &principal.Support{ReadOnly: true}
	if len(quickActions(ro, plan, "")) != 0 {
		t.Fatal("a read-only support session gets no actions")
	}
}

func TestEverySchemaKindHasRulesAndLoader(t *testing.T) {
	for _, k := range AllKinds {
		if _, ok := rules[k]; !ok {
			t.Errorf("%s: no rule", k)
		}
		_, loader := loaders[k]
		_, settings := indexSettings[k]
		if live := slices.Contains(liveKinds, k); loader == live || settings == live {
			t.Errorf("%s: live %v, loader %v, index settings %v", k, live, loader, settings)
		}
		if slices.Contains(indexedKinds, k) == slices.Contains(liveKinds, k) {
			t.Errorf("%s: a kind is either indexed or matched live", k)
		}
	}
	for e, k := range entityKinds {
		if !slices.Contains(indexedKinds, k) {
			t.Errorf("entity %s → unknown kind %s", e, k)
		}
	}
}

// Every hit opens its record: a detail route, or the list page with the
// record's id (the page opens it, or shows "not found").
func TestHitURLs(t *testing.T) {
	const id = "0b6f8a52-4c1e-4f7a-9d1e-2a3b4c5d6e7f"
	doc := map[string]any{"conversation_id": "c1"}
	want := map[Kind]string{
		KindContacts:      "/contacts/" + id,
		KindConversations: "/inbox?status=all&c=" + id,
		KindMessages:      "/inbox?status=all&c=c1&m=" + id,
		KindCampaigns:     "/campaigns/" + id,
		KindTemplates:     "/templates?id=" + id,
		KindAutomations:   "/automations/" + id,
		KindOffers:        "/templates/offers?id=" + id,
		KindAIProfiles:    "/ai-profiles/" + id,
		KindWebhooks:      "/settings/webhooks?id=" + id,
		KindUsers:         "/settings/team?id=" + id,
		KindLibrary:       "/library?asset=" + id,
		KindGroups:        "/contacts/groups/" + id,
		KindSegments:      "/contacts/segments/" + id,
		KindTags:          "/contacts/tags/" + id,
		// The numbers have no page of their own.
		KindPhoneNumbers:   "/settings/phone-numbers",
		KindQuickReplies:   "/settings/quick-replies?id=" + id,
		KindSupportTickets: "/support/" + id,
	}
	// The live kinds carry their address: TestLiveKinds, and for help
	// articles TestHelpArticleLinks (the only hits outside the panel).
	for _, k := range indexedKinds {
		w, ok := want[k]
		if !ok {
			t.Errorf("%s: no expected URL", k)
			continue
		}
		if got := rules[k].url(doc, id); got != w {
			t.Errorf("%s: url = %q, want %q", k, got, w)
		}
	}
}

// What a reconcile run rewrites after a deploy has an index and a trigger.
func TestRolloutKindsAreIndexed(t *testing.T) {
	for _, k := range rolloutKinds {
		queued := false
		for _, kind := range entityKinds {
			queued = queued || kind == k
		}
		if _, ok := loaders[k]; !ok || !queued {
			t.Errorf("%s: loader %v, queued %v", k, ok, queued)
		}
	}
}

// Groups, segments, tags and numbers need what their lists need.
func TestContactKindsFollowTheirLists(t *testing.T) {
	plan := entitlements.Plan{}
	kinds := []Kind{KindGroups, KindSegments, KindTags, KindPhoneNumbers}
	key := func(scopes ...string) *principal.Principal {
		p := user(scopes...)
		p.Kind = principal.KindAPIKey
		return p
	}
	cases := []struct {
		name string
		p    *principal.Principal
		want []Kind
	}{
		{"nobody", user(), nil},
		{"contacts", user("contacts.read"), []Kind{KindGroups, KindTags}},
		{"segments", user("segments.read"), []Kind{KindSegments}},
		{"channels", user("channels.read"), []Kind{KindPhoneNumbers}},
		{"a member who may only use templates", user("messages.send", "templates.read"), nil},
		// GET /channels/phone-numbers takes these scopes of a key.
		{"key that sends", key("messages.send"), []Kind{KindPhoneNumbers}},
		{"key with templates", key("templates.read"), []Kind{KindPhoneNumbers}},
		{"key with contacts", key("contacts.read"), []Kind{KindGroups, KindTags}},
	}
	for _, c := range cases {
		var got []Kind
		for _, k := range kinds {
			if allowed(c.p, plan, k) {
				got = append(got, k)
			}
		}
		if !slices.Equal(got, c.want) {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
		}
	}
}

// App 1.0.1 has no names for the kinds added after it: the app gets them
// only when it asks for them.
func TestMobileAppGetsNewKindsOnlyWhenAsked(t *testing.T) {
	added := []Kind{KindGroups, KindSegments, KindTags, KindPhoneNumbers, KindPresets, KindExtensions, KindSupportTickets, KindHelp, KindQuickReplies}
	app := user()
	app.DeviceID = uuid.New()
	for _, k := range AllKinds {
		if got := slices.Contains(defaultKinds(app), k); got == slices.Contains(added, k) {
			t.Errorf("%s by default in the app: %v", k, got)
		}
	}
	if !slices.Equal(defaultKinds(user()), AllKinds) {
		t.Error("everybody else searches every kind")
	}
	app.Assistant = &principal.Assistant{}
	if !slices.Equal(defaultKinds(app), AllKinds) {
		t.Error("the assistant reads every kind in the app too")
	}
}

// A provider's workspace finds its partner pages; any other workspace never
// sees them, not even locked: the programme is admitted by application, not
// bought with a plan.
func TestPartnerQuickActions(t *testing.T) {
	keys := func(as []QuickAction) []string {
		var out []string
		for _, a := range as {
			out = append(out, a.Key)
		}
		return out
	}
	partner := entitlements.Plan{Features: map[entitlements.Feature]bool{entitlements.Partner: true}}
	plain := entitlements.Plan{Features: map[entitlements.Feature]bool{}}
	reader := user("partner.read")
	got := quickActions(reader, partner, "")
	if !slices.Equal(keys(got), []string{"partner.open", "partner.usage", "support.ticket_create"}) {
		t.Fatal(keys(got))
	}
	urls := map[string]string{}
	for _, a := range got {
		urls[a.Key] = a.URL
		if a.Locked {
			t.Errorf("%s is locked for a provider", a.Key)
		}
	}
	if urls["partner.open"] != "/partner/customers" || urls["partner.usage"] != "/partner/usage" {
		t.Fatal(urls)
	}
	for _, q := range []string{"müşterilerim", "musterilerim", "kredi bakiyesi", "kullanım raporu", "usage report", "partner"} {
		if len(quickActions(reader, partner, q)) == 0 {
			t.Errorf("%q finds no partner action", q)
		}
	}
	if got := keys(quickActions(reader, plain, "")); slices.Contains(got, "partner.open") || slices.Contains(got, "partner.usage") {
		t.Fatal("a workspace that is not a provider sees the partner actions:", got)
	}
	// "bildirim" looks for notifications, not for the customers page.
	if got := keys(quickActions(reader, partner, "bildirim")); slices.Contains(got, "partner.open") {
		t.Fatal("bildirim finds the customers page:", got)
	}
	if got := keys(quickActions(user("contacts.read"), partner, "partner")); len(got) != 0 {
		t.Fatal("the partner actions need partner.read:", got)
	}
}

func TestPhonePart(t *testing.T) {
	for q, want := range map[string]bool{"8905": true, "0532 411 28 78": true, "+90 (532)": true, "12": false, "order 8905": false, "ayse": false} {
		if got := phonePart(q); got != want {
			t.Errorf("%q: %v", q, got)
		}
	}
}
