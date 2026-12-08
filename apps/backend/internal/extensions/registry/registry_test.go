package registry

import (
	"encoding/json"
	"io/fs"
	"os"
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
