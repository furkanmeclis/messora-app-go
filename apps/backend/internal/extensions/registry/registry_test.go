package registry

import (
	"encoding/json"
	"io/fs"
	"os"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
)

// RepoDir is the repository's registry, seen from this package.
const repoDir = "../../../../../extensions"

// Every folder of the repository's registry passes the checks: a bad
// manifest, a missing locale key or a broken content pack fails CI here.
func TestRepositoryRegistryIsValid(t *testing.T) {
	exts, err := LoadDir(repoDir)
	if err != nil {
		t.Fatal(err)
	}
	keys := map[string]Extension{}
	for _, e := range exts {
		keys[e.Key] = e
		if len(e.Hash) != 64 {
			t.Errorf("%s: hash %q", e.Key, e.Hash)
		}
	}
	pack, ok := keys["ecommerce-starter"]
	if !ok {
		t.Fatalf("ecommerce-starter missing: %v", keys)
	}
	if pack.Kind != "content" || pack.Runtime != "none" || pack.Icon == "" || pack.Guides["tr"] == "" || pack.Guides["en"] == "" {
		t.Errorf("ecommerce-starter: %+v", pack)
	}
	c, err := ParseContent(pack.Content)
	if err != nil || len(c.Tags) == 0 || len(c.Templates) == 0 || len(c.Automations) == 0 {
		t.Fatalf("content %v: %+v", err, c)
	}
	for _, lang := range Languages {
		if pack.Text(lang, "name") == "name" {
			t.Errorf("%s: no name", lang)
		}
	}
	if _, ok := keys["twenty"]; !ok {
		t.Error("the Twenty design folder is not checked")
	}
	// Built-ins (code in the main app) speak all six languages, texts and
	// guide, and require only other built-ins: the main app's embedded
	// copy holds nothing else.
	for _, e := range exts {
		if e.Runtime != RuntimeBuiltin {
			continue
		}
		for _, lang := range Languages {
			if len(e.Locales[lang]) != len(e.Locales[Fallback]) {
				t.Errorf("%s: locales/%s.json has %d texts, en.json %d", e.Key, lang, len(e.Locales[lang]), len(e.Locales[Fallback]))
			}
			if e.Guides[lang] == "" {
				t.Errorf("%s: no docs/%s/guide.md", e.Key, lang)
			}
		}
		for _, r := range e.Requires {
			if keys[r].Runtime != RuntimeBuiltin {
				t.Errorf("%s: requires %s, which is not a built-in", e.Key, r)
			}
		}
	}
	// Bundled packs are embedded with the built-ins: they require only
	// built-ins or other bundled packs.
	for _, e := range exts {
		if !e.Bundled {
			continue
		}
		for _, r := range e.Requires {
			if keys[r].Runtime != RuntimeBuiltin && !keys[r].Bundled {
				t.Errorf("%s: requires %s, which is neither a built-in nor bundled", e.Key, r)
			}
		}
	}
}

// The ready automations of the former library (11 presets) and the later ones are bundled
// content packs of category automation-recipes: one disabled automation
// each, free, six languages, texts and guide; the ones with an AI step
// require ai-agents and nothing else does.
func TestPresetPacksLoad(t *testing.T) {
	exts, err := LoadDir(repoDir)
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]bool{"automation-welcome": false, "automation-follow-up": false, "automation-campaign-follow-up": false,
		"automation-collect-info": true, "automation-handoff": false, "automation-ai-reply": true, "automation-positive": false,
		"automation-negative": false, "automation-silent": false, "automation-unsubscribe": false, "automation-window-reminder": false,
		"automation-outside-hours": false}
	got := map[string]Extension{}
	for _, e := range exts {
		if slices.Contains(e.Categories, "automation-recipes") {
			got[e.Key] = e
		}
	}
	if len(got) != len(want) {
		t.Fatalf("automation-recipes packs %d, want %d", len(got), len(want))
	}
	for key, ai := range want {
		e, ok := got[key]
		if !ok {
			t.Errorf("%s missing", key)
			continue
		}
		if e.Kind != "content" || e.Runtime != RuntimeNone || !e.Bundled || e.Version == "" || e.Icon == "" {
			t.Errorf("%s: kind %q runtime %q bundled %v version %q", key, e.Kind, e.Runtime, e.Bundled, e.Version)
		}
		if wantReq := map[bool][]string{true: {"ai-agents"}}[ai]; !slices.Equal(e.Requires, wantReq) || e.Package != "" {
			t.Errorf("%s: requires %v package %q, want %v", key, e.Requires, e.Package, wantReq)
		}
		var m struct {
			Pricing []struct {
				Model string `json:"model"`
			} `json:"pricing"`
		}
		if err := json.Unmarshal(e.Manifest, &m); err != nil || len(m.Pricing) != 1 || m.Pricing[0].Model != "free" {
			t.Errorf("%s: pricing %+v %v (free: every plan includes it)", key, m.Pricing, err)
		}
		c, err := ParseContent(e.Content)
		if err != nil || len(c.Automations) != 1 || len(c.Templates)+len(c.Segments)+len(c.Groups) != 0 {
			t.Fatalf("%s: content %v %+v", key, err, c)
		}
		for _, lang := range Languages {
			if len(e.Locales[lang]) != len(e.Locales[Fallback]) || e.Guides[lang] == "" {
				t.Errorf("%s: %s has %d texts (en %d) and guide %v", key, lang, len(e.Locales[lang]), len(e.Locales[Fallback]), e.Guides[lang] != "")
			}
			a := c.Automations[0]
			if a.Name[lang] == "" || a.Description[lang] == "" {
				t.Errorf("%s: automation text missing in %s", key, lang)
			}
			for _, s := range a.Setup {
				if s.Label[lang] == "" {
					t.Errorf("%s: setup label missing in %s", key, lang)
				}
			}
			for _, tg := range c.Tags {
				if tg.Name[lang] == "" {
					t.Errorf("%s: tag %s missing in %s", key, tg.ID, lang)
				}
			}
		}
	}
}

// copyRegistry returns the repository's registry as a map file system.
func copyRegistry(t *testing.T) fstest.MapFS {
	t.Helper()
	out := fstest.MapFS{}
	root := os.DirFS(repoDir)
	err := fs.WalkDir(root, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		if !strings.HasPrefix(p, "schema/") && !strings.HasPrefix(p, "ecommerce-starter/") {
			return nil
		}
		raw, err := fs.ReadFile(root, p)
		if err != nil {
			return err
		}
		out[p] = &fstest.MapFile{Data: raw}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return out
}

func TestRegistryRefusesBrokenFolders(t *testing.T) {
	const dir = "ecommerce-starter/"
	edit := func(name, from, to string) func(fstest.MapFS) {
		return func(m fstest.MapFS) {
			m[name] = &fstest.MapFile{Data: []byte(strings.Replace(string(m[name].Data), from, to, 1))}
		}
	}
	cases := map[string]struct {
		change func(fstest.MapFS)
		want   string
	}{
		"key differs from folder": {edit(dir+"extension.yaml", "key: ecommerce-starter", "key: ecommerce-other"), "not the folder name"},
		"bad version":             {edit(dir+"extension.yaml", "version: 1.1.0", "version: one"), "extension.yaml"},
		"missing locale key":      {edit(dir+"locales/tr.json", `"privacy.not.send"`, `"privacy.not.sent"`), "privacy.not.send"},
		"unknown locale key":      {edit(dir+"locales/de.json", `"privacy.not.send"`, `"privacy.not.sent"`), "not in en.json"},
		"no turkish guide":        {func(m fstest.MapFS) { delete(m, dir+"docs/tr/guide.md") }, "docs/tr/guide.md"},
		"unknown tag reference":   {edit(dir+"content.yaml", `"$tag:vip"]`, `"$tag:gold"]`), `unknown tag "gold"`},
		"missing example":         {edit(dir+"content.yaml", `[Ayşe, "100245", "1.249,90 TL"]`, `[Ayşe, "100245"]`), "2 examples for 3 variables"},
		"long button":             {edit(dir+"content.yaml", "{ tr: Bir sorun var, en: Something is wrong }", "{ tr: Bir sorun var, en: Something is wrong with my order }"), "longer than 25"},
		"script in the icon":      {edit(dir+"assets/icon.svg", "<rect", `<script>alert(1)</script><rect`), "scripts"},
		"content pack with code":  {edit(dir+"extension.yaml", "runtime: none", "runtime: service"), "extension.yaml"},
		"unknown preview":         {edit(dir+"extension.yaml", "previews: [automations,", "previews: [contacts, automations,"), "extension.yaml"},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			m := copyRegistry(t)
			tc.change(m)
			_, err := Load(m)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error %v, want %q", err, tc.want)
			}
		})
	}
	if _, err := Load(copyRegistry(t)); err != nil {
		t.Fatalf("the unchanged copy: %v", err)
	}
}

func TestPreviews(t *testing.T) {
	content := json.RawMessage(`{"tags":[{"id":"vip","name":{"tr":"VIP","en":"VIP"},"color":"violet"}]}`)
	if err := checkPreviews([]string{PreviewTags}, content); err != nil {
		t.Errorf("tags with tags: %v", err)
	}
	if err := checkPreviews([]string{PreviewTags, PreviewAutomations}, content); err == nil || !strings.Contains(err.Error(), `"automations"`) {
		t.Errorf("automations without automations: %v", err)
	}
	if got := Previews(json.RawMessage(`{"key":"x"}`)); len(got) != 0 {
		t.Errorf("default %v, want none", got)
	}
	if got := Previews(json.RawMessage(`{"previews":["templates"]}`)); len(got) != 1 || got[0] != PreviewTemplates {
		t.Errorf("previews %v", got)
	}
}

func TestHashFollowsEveryFile(t *testing.T) {
	m := copyRegistry(t)
	sub := func() fs.FS { s, _ := fs.Sub(m, "ecommerce-starter"); return s }
	a, err := Hash(sub())
	if err != nil {
		t.Fatal(err)
	}
	b, _ := Hash(sub())
	if a != b {
		t.Fatal("the hash is not stable")
	}
	m["ecommerce-starter/CHANGELOG.md"].Data = append(m["ecommerce-starter/CHANGELOG.md"].Data, '\n')
	if c, _ := Hash(sub()); c == a {
		t.Fatal("a changed file kept the hash")
	}
}

func TestLocalize(t *testing.T) {
	raw := json.RawMessage(`{"text":{"tr":"Merhaba","en":"Hello"},"tag":"$tag:vip","keywords":{"tr":["iade"],"en":["return"]},"en":"plain"}`)
	tags := map[string]string{"vip": "VIP"}
	for lang, want := range map[string]string{
		"tr": `{"en":"plain","keywords":["iade"],"tag":"VIP","text":"Merhaba"}`,
		"de": `{"en":"plain","keywords":["return"],"tag":"VIP","text":"Hello"}`,
	} {
		got, err := Localize(raw, lang, tags)
		if err != nil || string(got) != want {
			t.Errorf("%s: %s %v", lang, got, err)
		}
	}
	if _, err := Localize(json.RawMessage(`["$tag:nope"]`), "en", tags); err == nil {
		t.Error("unknown tag accepted")
	}
}

func TestVariables(t *testing.T) {
	for text, want := range map[string]int{"Hi": 0, "Hi {{1}}, order {{2}} ok": 2, "{{2}} {{1}} x": 2} {
		if n, ok := Variables(text); n != want || !ok {
			t.Errorf("%q: %d %v", text, n, ok)
		}
	}
	if _, ok := Variables("a {{1}} b {{3}} c"); ok {
		t.Error("a gap was accepted")
	}
}

// addAddon writes a minimal add-on folder under key into m: the manifest
// (runtime builtin unless extra says otherwise), an empty data
// declaration, tr/en texts and guides. extra is appended to extension.yaml;
// texts are added to both locales.
func addAddon(m fstest.MapFS, key, extra string, texts ...string) {
	manifest := "key: " + key + "\nversion: 1.0.0\nkind: addon\npublisher: messora\ncategories: [addon]\n" +
		"name: name\nsummary: summary\ndescription: description\npermissions: []\n"
	if !strings.Contains(extra, "runtime:") {
		manifest += "runtime: builtin\n"
	}
	manifest += extra
	m[key+"/extension.yaml"] = &fstest.MapFile{Data: []byte(manifest)}
	m[key+"/privacy.yaml"] = &fstest.MapFile{Data: []byte("version: 1\nrole: privacy.role\nflows: []\nstored_by_messora: []\n" +
		"not_done: []\nresponsibility: privacy.responsibility\nsubprocessor: false\n")}
	locale := `{"name":"N","summary":"S","description":"D","privacy.role":"R","privacy.responsibility":"Q"`
	for _, k := range texts {
		locale += `,"` + k + `":"T"`
	}
	locale += "}"
	for _, lang := range Required {
		m[key+"/locales/"+lang+".json"] = &fstest.MapFile{Data: []byte(locale)}
		m[key+"/docs/"+lang+"/guide.md"] = &fstest.MapFile{Data: []byte("# Guide\n")}
	}
}

func findExt(exts []Extension, key string) (Extension, bool) {
	for _, e := range exts {
		if e.Key == key {
			return e, true
		}
	}
	return Extension{}, false
}

// A sub-extension names its main one in requires; a key the registry does
// not have fails the load, naming both keys.
func TestManifestRequiresUnknownKey(t *testing.T) {
	m := copyRegistry(t)
	addAddon(m, "mcp-contacts", "requires: [mcp]\npackage: mcp\n")
	_, err := Load(m)
	if err == nil || !strings.Contains(err.Error(), "mcp-contacts") || !strings.Contains(err.Error(), `"mcp"`) {
		t.Fatalf("error %v, want one naming mcp-contacts and \"mcp\"", err)
	}

	addAddon(m, "mcp", "")
	exts, err := Load(m)
	if err != nil {
		t.Fatalf("with mcp present: %v", err)
	}
	sub, _ := findExt(exts, "mcp-contacts")
	if !slices.Equal(sub.Requires, []string{"mcp"}) || sub.Package != "mcp" {
		t.Errorf("mcp-contacts: requires %v package %q", sub.Requires, sub.Package)
	}
	if main, _ := findExt(exts, "mcp"); len(main.Requires) != 0 || main.Package != "" {
		t.Errorf("mcp: requires %v package %q", main.Requires, main.Package)
	}
}

// requires may not name the extension itself or close a cycle, and
// package, when set, is the first required key.
func TestManifestRequiresCycle(t *testing.T) {
	cases := map[string]struct {
		folders map[string]string
		want    string
	}{
		"itself":          {map[string]string{"solo": "requires: [solo]\n"}, "itself"},
		"two-step cycle":  {map[string]string{"aa": "requires: [bb]\n", "bb": "requires: [aa]\n"}, "cycle"},
		"three-step loop": {map[string]string{"aa": "requires: [bb]\n", "bb": "requires: [cc]\n", "cc": "requires: [aa]\n"}, "cycle"},
		"package not first": {map[string]string{"main": "", "other": "", "sub": "requires: [other, main]\npackage: main\n"},
			"package"},
		"package without requires": {map[string]string{"main": "", "sub": "package: main\n"}, "package"},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			m := copyRegistry(t)
			for key, extra := range tc.folders {
				addAddon(m, key, extra)
			}
			_, err := Load(m)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error %v, want %q", err, tc.want)
			}
		})
	}
	m := copyRegistry(t)
	addAddon(m, "main", "")
	addAddon(m, "other", "")
	addAddon(m, "sub", "requires: [main, other]\npackage: main\n")
	if _, err := Load(m); err != nil {
		t.Fatalf("a chain without a cycle: %v", err)
	}
}

// runtime: builtin (code in the main app) is accepted for add-ons only;
// an unknown runtime is refused by the schema.
func TestManifestBuiltinRuntime(t *testing.T) {
	m := copyRegistry(t)
	addAddon(m, "public-api", "")
	exts, err := Load(m)
	if err != nil {
		t.Fatal(err)
	}
	if e, ok := findExt(exts, "public-api"); !ok || e.Runtime != "builtin" || e.Kind != "addon" {
		t.Fatalf("public-api: %+v", e)
	}

	m = copyRegistry(t)
	addAddon(m, "public-api", "runtime: other\n")
	if _, err := Load(m); err == nil || !strings.Contains(err.Error(), "extension.yaml") || !strings.Contains(err.Error(), "/runtime") {
		t.Fatalf("runtime other: %v", err)
	}

	m = copyRegistry(t)
	addAddon(m, "public-api", "")
	m["public-api/extension.yaml"].Data = []byte(strings.Replace(string(m["public-api/extension.yaml"].Data), "kind: addon", "kind: service", 1))
	if _, err := Load(m); err == nil || !strings.Contains(err.Error(), "builtin") {
		t.Fatalf("builtin service: %v", err)
	}
}

// Connection fields are always sensitive; a setting is sensitive only when
// it says so.
func TestSensitiveRules(t *testing.T) {
	m := copyRegistry(t)
	addAddon(m, "crm-sync", `runtime: none
connection:
  auth: api_key
  fields:
    - { key: url, type: url, label: conn.url }
    - { key: token, type: secret, label: conn.token }
settings:
  - { key: plain, type: text, label: set.plain }
  - { key: hook_secret, type: text, label: set.secret, sensitive: true }
  - { key: shown, type: toggle, label: set.shown, sensitive: false }
`, "conn.url", "conn.token", "set.plain", "set.secret", "set.shown")
	exts, err := Load(m)
	if err != nil {
		t.Fatal(err)
	}
	e, _ := findExt(exts, "crm-sync")
	fields, err := ConfigFields(e.Manifest)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]ConfigField{}
	for _, f := range fields {
		got[f.Key] = f
	}
	want := map[string]struct{ connection, sensitive bool }{
		"url": {true, true}, "token": {true, true},
		"plain": {false, false}, "hook_secret": {false, true}, "shown": {false, false},
	}
	if len(got) != len(want) {
		t.Fatalf("fields %+v", fields)
	}
	for k, w := range want {
		if f := got[k]; f.Connection != w.connection || f.Sensitive != w.sensitive {
			t.Errorf("%s: %+v, want connection %v sensitive %v", k, f, w.connection, w.sensitive)
		}
	}
	if got["token"].Type != "secret" {
		t.Errorf("token type %q", got["token"].Type)
	}
}

// Every folder's privacy declaration speaks all six languages: each text
// it names (role, purposes, destinations, what is stored and why, what is
// never done, responsibility) is in every locales/*.json, not empty. The
// built-ins that send data to an AI provider declare it as Messora's
// sub-processor (spec §3.4).
func TestPrivacyComplete(t *testing.T) {
	exts, err := LoadDir(repoDir)
	if err != nil {
		t.Fatal(err)
	}
	if len(exts) < 25 {
		t.Fatalf("%d folders", len(exts))
	}
	for _, e := range exts {
		var p privacy
		if err := json.Unmarshal(e.Privacy, &p); err != nil {
			t.Fatalf("%s: %v", e.Key, err)
		}
		keys := p.localeKeys()
		if len(p.Flows) == 0 && len(p.Stored) == 0 || len(p.NotDone) == 0 || p.Role == "" || p.Responsibility == "" {
			t.Errorf("%s: an incomplete declaration: %+v", e.Key, p)
		}
		for _, lang := range Languages {
			for _, k := range keys {
				if strings.TrimSpace(e.Locales[lang][k]) == "" {
					t.Errorf("%s: locales/%s.json lacks the privacy text %q", e.Key, lang, k)
				}
			}
		}
	}
	for _, key := range []string{"ai-agents", "ai-assistant"} {
		e, ok := findExt(exts, key)
		if !ok {
			t.Fatalf("no %s", key)
		}
		var p privacy
		_ = json.Unmarshal(e.Privacy, &p)
		if !p.Subprocessor || e.Runtime != RuntimeBuiltin {
			t.Errorf("%s: subprocessor %v, runtime %s", key, p.Subprocessor, e.Runtime)
		}
	}
}
