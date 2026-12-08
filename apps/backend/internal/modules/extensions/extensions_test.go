package extensions

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
)

const repoRegistry = "../../../../../extensions"

func loadRepo(t *testing.T) []registry.Extension {
	t.Helper()
	exts, err := registry.LoadDir(repoRegistry)
	if err != nil {
		t.Fatal(err)
	}
	return exts
}

// Every content pack of the registry builds in every language and passes
// the editors' validation: what Install creates is what the panel saves.
func TestRegistryContentPacksInstall(t *testing.T) {
	packs := 0
	for _, e := range loadRepo(t) {
		if e.Kind != "content" {
			continue
		}
		packs++
		if err := CheckContent(e.Content); err != nil {
			t.Errorf("%s: %v", e.Key, err)
		}
	}
	if packs == 0 {
		t.Fatal("no content pack in the registry")
	}
}

func versionOf(t *testing.T, key string) version {
	t.Helper()
	for _, e := range loadRepo(t) {
		if e.Key != key {
			continue
		}
		locales, _ := json.Marshal(e.Locales)
		guides, _ := json.Marshal(e.Guides)
		v, err := decode(db.ExtensionVersion{Key: e.Key, Version: e.Version, Kind: e.Kind, Runtime: e.Runtime, Manifest: e.Manifest,
			Privacy: e.Privacy, PrivacyVersion: e.PrivacyVersion, Content: e.Content, Locales: locales, Guides: guides, Icon: e.Icon})
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	t.Fatalf("%s not in the registry", key)
	return version{}
}

func TestEcommerceStarterTexts(t *testing.T) {
	v := versionOf(t, "ecommerce-starter")
	if !v.free() {
		t.Error("the starter pack is free")
	}
	tr, en, de := v.privacyIn("tr"), v.privacyIn("en"), v.privacyIn("de")
	if tr.TextHash == en.TextHash || len(tr.TextHash) != 64 {
		t.Errorf("hashes %q %q", tr.TextHash, en.TextHash)
	}
	if v.privacyIn("tr").TextHash != tr.TextHash {
		t.Error("the declaration's hash is not stable")
	}
	if len(tr.NotDone) == 0 || strings.HasPrefix(tr.NotDone[0], "privacy.") || de.Role == "" {
		t.Errorf("declaration texts: %+v", tr)
	}
	items := v.items("tr")
	kinds := map[string]int{}
	for _, it := range items {
		kinds[string(it.Kind)]++
	}
	for _, k := range []string{kindTag, kindGroup, kindSegment, kindTemplateDraft, kindAutomation} {
		if kinds[k] == 0 {
			t.Errorf("no %s among the items", k)
		}
	}
	if v.guides["it"] == "" && v.guide("it") != v.guides["en"] {
		t.Error("a language without a guide must read the English one")
	}
}

// The starter pack opts into every preview; each builds in every language
// with the pack's tag names in place of "$tag:" references.
func TestEcommerceStarterPreviews(t *testing.T) {
	v := versionOf(t, "ecommerce-starter")
	for _, l := range registry.Languages {
		p, err := v.previews(l)
		if err != nil || p == nil {
			t.Fatalf("%s: %v %v", l, p, err)
		}
		if p.Automations == nil || len(*p.Automations) != len(v.content.Automations) ||
			p.Templates == nil || len(*p.Templates) != len(v.content.Templates) ||
			p.Tags == nil || len(*p.Tags) != len(v.content.Tags) ||
			p.Segments == nil || len(*p.Segments) != len(v.content.Segments) {
			t.Fatalf("%s: %+v", l, p)
		}
		raw, _ := json.Marshal(p)
		if strings.Contains(string(raw), registry.TagRef) {
			t.Errorf("%s: an unresolved tag reference: %s", l, raw)
		}
		for _, a := range *p.Automations {
			if len(a.Steps) == 0 || a.Steps[0].Type == "" || a.TriggerType == "" {
				t.Errorf("%s: automation %s: %+v", l, a.Key, a)
			}
		}
		for _, tpl := range *p.Templates {
			if len(tpl.Components) == 0 || string(tpl.Language) != l {
				t.Errorf("%s: template %s: %+v", l, tpl.Key, tpl)
			}
		}
	}
	tr, _ := v.previews("tr")
	if (*tr.Automations)[0].Steps[0].AdditionalProperties["tag"] != "Yeni müşteri" {
		t.Errorf("tag reference: %+v", (*tr.Automations)[0].Steps[0])
	}
}

// Without previews in the manifest (the default) the detail has none.
func TestPreviewsAreOptIn(t *testing.T) {
	v := versionOf(t, "ecommerce-starter")
	v.row.Manifest = json.RawMessage(`{"key":"ecommerce-starter"}`)
	if p, err := v.previews("en"); p != nil || err != nil {
		t.Fatalf("previews %+v %v, want none", p, err)
	}
	v.row.Manifest = json.RawMessage(`{"previews":["tags"]}`)
	p, err := v.previews("en")
	if err != nil || p.Tags == nil || p.Automations != nil || p.Templates != nil || p.Segments != nil {
		t.Fatalf("only tags: %+v %v", p, err)
	}
}

func TestComponents(t *testing.T) {
	v := versionOf(t, "ecommerce-starter")
	for _, tpl := range v.content.Templates {
		raw, err := Components(tpl, "tr")
		if err != nil {
			t.Fatal(err)
		}
		var comps []map[string]any
		if err := json.Unmarshal(raw, &comps); err != nil {
			t.Fatal(err)
		}
		var body map[string]any
		for _, c := range comps {
			if c["type"] == "BODY" {
				body = c
			}
		}
		if body == nil || !strings.Contains(body["text"].(string), "{{1}}") {
			t.Errorf("%s: %s", tpl.ID, raw)
		}
		if n, _ := registry.Variables(body["text"].(string)); n > 0 && body["example"] == nil {
			t.Errorf("%s: no examples", tpl.ID)
		}
	}
}

// An item's state: a draft that is gone but has a Meta template was
// submitted; gone without one, deleted; the current name wins.
func TestItemToAPIState(t *testing.T) {
	draft := db.ExtensionInstalledItem{Kind: kindTemplateDraft, ItemKey: "order_confirmation", Name: "order_confirmation", Created: true}
	meta := []db.MessageTemplate{{Name: "order_confirmation", Language: "tr", Status: "APPROVED"}}
	cases := []struct {
		name string
		it   db.ExtensionInstalledItem
		st   status
		want api.InstalledExtensionItemState
	}{
		{"present", draft, status{exists: true}, api.InstalledExtensionItemStatePresent},
		{"submitted", draft, status{meta: meta}, api.InstalledExtensionItemStateSubmitted},
		{"missing", draft, status{}, api.InstalledExtensionItemStateMissing},
		{"present with meta", draft, status{exists: true, meta: meta}, api.InstalledExtensionItemStatePresent},
	}
	for _, c := range cases {
		got := itemToAPI(c.it, c.st)
		if got.State != c.want || got.Exists != c.st.exists {
			t.Errorf("%s: %+v", c.name, got)
		}
		if got.MetaTemplates == nil || len(*got.MetaTemplates) != len(c.st.meta) {
			t.Errorf("%s: meta templates %+v", c.name, got.MetaTemplates)
		}
	}
	auto := db.ExtensionInstalledItem{Kind: kindAutomation, ItemKey: "welcome", Name: "Welcome"}
	got := itemToAPI(auto, status{exists: true, name: "Welcome (mine)", modified: true, active: true})
	if got.Name != "Welcome (mine)" || !got.Modified || !got.Active || got.MetaTemplates != nil {
		t.Errorf("automation: %+v", got)
	}
}

// Restore finds a pack's items by key in the installed version.
func TestContentLookups(t *testing.T) {
	v := versionOf(t, "ecommerce-starter")
	if tpl, ok := v.content.Template("order_confirmation"); !ok || tpl.Category == "" {
		t.Errorf("template: %+v %v", tpl, ok)
	}
	if a, ok := v.content.Automation("new_customer_welcome"); !ok || a.TriggerType == "" {
		t.Errorf("automation: %+v %v", a, ok)
	}
	if _, ok := v.content.Template("nope"); ok {
		t.Error("an unknown template was found")
	}
}
