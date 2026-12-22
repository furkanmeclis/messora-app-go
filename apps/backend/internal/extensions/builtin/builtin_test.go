package builtin

import (
	"encoding/json"
	"io/fs"
	"maps"
	"os"
	"slices"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
)

// repoDir is the repository's registry, seen from this package.
const repoDir = "../../../../../extensions"

// The embedded copy is the repository's: the schema and every runtime:
// builtin folder, file for file. A change to extensions/ without
// `make builtins` fails here.
func TestBuiltinCopyIsCurrent(t *testing.T) {
	repo, err := registry.LoadDir(repoDir)
	if err != nil {
		t.Fatal(err)
	}
	var want []string
	for _, e := range repo {
		if e.Runtime == registry.RuntimeBuiltin {
			want = append(want, e.Key)
		}
	}
	entries, err := fs.ReadDir(FS(), ".")
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, e := range entries {
		if e.IsDir() && e.Name() != "schema" {
			got = append(got, e.Name())
		}
	}
	slices.Sort(want)
	if !slices.Equal(got, want) {
		t.Fatalf("embedded folders %v, the repository's built-ins %v: run make builtins", got, want)
	}
	for _, dir := range append([]string{"schema"}, want...) {
		sub, err := fs.Sub(FS(), dir)
		if err != nil {
			t.Fatal(err)
		}
		embedded, err := registry.Hash(sub)
		if err != nil {
			t.Fatalf("%s: %v", dir, err)
		}
		source, err := registry.Hash(os.DirFS(repoDir + "/" + dir))
		if err != nil {
			t.Fatalf("%s: %v", dir, err)
		}
		if embedded != source {
			t.Errorf("%s: the embedded copy differs from extensions/%s: run make builtins", dir, dir)
		}
	}
}

// wantRequires are the built-ins (preflight F-06) and what each requires.
var wantRequires = map[string][]string{
	"public-api": nil, "webhooks": nil, "ai-agents": nil, "mcp": nil,
	"ai-assistant": {"mcp"}, "mcp-contacts": {"mcp"}, "mcp-inbox": {"mcp"}, "mcp-messaging": {"mcp"},
	"mcp-templates": {"mcp"}, "mcp-campaigns": {"mcp"}, "mcp-automations": {"mcp"}, "mcp-webhooks": {"mcp"},
	"mcp-library": {"mcp"}, "mcp-ai-profiles": {"mcp"},
}

// The built-ins are the moved plan features: add-ons of Messora, never
// free (the assistant installs free extensions only), sub-extensions in
// the MCP package.
func TestBuiltinManifests(t *testing.T) {
	exts, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]registry.Extension{}
	for _, e := range exts {
		got[e.Key] = e
	}
	if !slices.Equal(slices.Sorted(maps.Keys(got)), slices.Sorted(maps.Keys(wantRequires))) {
		t.Fatalf("built-ins %v", slices.Sorted(maps.Keys(got)))
	}
	for key, req := range wantRequires {
		e := got[key]
		if e.Kind != "addon" || e.Runtime != registry.RuntimeBuiltin || e.Version == "" {
			t.Errorf("%s: kind %q runtime %q version %q", key, e.Kind, e.Runtime, e.Version)
		}
		if !slices.Equal(e.Requires, req) {
			t.Errorf("%s: requires %v, want %v", key, e.Requires, req)
		}
		wantPkg := ""
		if len(req) > 0 {
			wantPkg = "mcp"
		}
		if e.Package != wantPkg {
			t.Errorf("%s: package %q, want %q", key, e.Package, wantPkg)
		}
		var m struct {
			Publisher string `json:"publisher"`
			Pricing   []struct {
				Model string `json:"model"`
			} `json:"pricing"`
		}
		if err := json.Unmarshal(e.Manifest, &m); err != nil {
			t.Fatal(err)
		}
		if m.Publisher != "messora" {
			t.Errorf("%s: publisher %q", key, m.Publisher)
		}
		paid := false
		for _, p := range m.Pricing {
			paid = paid || p.Model != "free"
		}
		if !paid {
			t.Errorf("%s: free (pricing %+v); a built-in is never free", key, m.Pricing)
		}
		var p struct {
			NotDone      []string `json:"not_done"`
			Subprocessor bool     `json:"subprocessor"`
		}
		if err := json.Unmarshal(e.Privacy, &p); err != nil {
			t.Fatal(err)
		}
		if ai := key == "ai-agents" || key == "ai-assistant"; p.Subprocessor != ai {
			t.Errorf("%s: subprocessor %v", key, p.Subprocessor)
		}
		for _, k := range []string{"privacy.not.train", "privacy.not.sell"} {
			if !slices.Contains(p.NotDone, k) {
				t.Errorf("%s: not_done lacks %s", key, k)
			}
		}
		if e.Icon == "" {
			t.Errorf("%s: no icon", key)
		}
	}
}

// Built-ins speak all six languages: every text and the guide (preflight
// F-19); the registry itself requires only Turkish and English.
func TestBuiltinsSixLanguages(t *testing.T) {
	exts, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range exts {
		en := e.Locales[registry.Fallback]
		for _, lang := range registry.Languages {
			texts, ok := e.Locales[lang]
			if !ok {
				t.Errorf("%s: no locales/%s.json", e.Key, lang)
				continue
			}
			for k := range en {
				if _, ok := texts[k]; !ok {
					t.Errorf("%s: locales/%s.json lacks %q", e.Key, lang, k)
				}
			}
			if e.Guides[lang] == "" {
				t.Errorf("%s: no docs/%s/guide.md", e.Key, lang)
			}
		}
	}
}

// The MCP package and the assistant exist only while their platform
// switches are on (preflight F-18).
func TestPlatformFlags(t *testing.T) {
	for key, want := range map[string][]string{
		"public-api": nil, "webhooks": nil, "ai-agents": nil,
		"mcp": {"mcp_server"}, "mcp-contacts": {"mcp_server"}, "mcp-ai-profiles": {"mcp_server"},
		"ai-assistant": {"mcp_server", "ai_assistant"}, "woocommerce": nil,
	} {
		if got := PlatformFlags(key); !slices.Equal(got, want) {
			t.Errorf("%s: %v, want %v", key, got, want)
		}
	}
}
