package builtin

import (
	"encoding/json"
	"flag"
	"io/fs"
	"maps"
	"os"
	"slices"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
)

var update = flag.Bool("update", false, "add the built-ins' new versions to versions.json")

// repoDir is the repository's registry, seen from this package.
const repoDir = "../../../../../extensions"

// The embedded copy is the repository's: the schema, every runtime:
// builtin folder and every bundled content pack, file for file. A change to extensions/ without
// `make builtins` fails here.
func TestBuiltinCopyIsCurrent(t *testing.T) {
	repo, err := registry.LoadDir(repoDir)
	if err != nil {
		t.Fatal(err)
	}
	var want []string
	for _, e := range repo {
		if e.Runtime == registry.RuntimeBuiltin || e.Bundled {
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
		t.Fatalf("embedded folders %v, the repository's built-ins and bundled packs %v: run make builtins", got, want)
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
	"departments": nil, "departments-tickets": {"departments"}, "departments-notes": {"departments"},
	"departments-sla": {"departments"}, "mcp-departments": {"mcp", "departments"}, "mcp-tickets": {"mcp", "departments-tickets"},
	"iys": nil,
}

// freeBuiltins are the built-ins offered free on every plan: the
// Departmanlar package (they are still never installed by the assistant)
// and İYS (a compliance aid every company may install, docs/IYS.md).
var freeBuiltins = []string{"departments", "departments-tickets", "departments-notes", "departments-sla",
	"mcp-departments", "mcp-tickets", "iys"}

// The built-ins are the moved plan features: add-ons of Messora, never
// free (the assistant never installs a built-in), sub-extensions in the
// MCP package; the Departmanlar package, free on every plan, its
// sub-extensions in the departments package (its MCP packs in MCP's); and
// İYS, free.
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
			wantPkg = req[0]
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
		if free := slices.Contains(freeBuiltins, key); paid == free {
			t.Errorf("%s: pricing %+v; only %v are free built-ins", key, m.Pricing, freeBuiltins)
		}
		var p struct {
			NotDone      []string `json:"not_done"`
			Subprocessor bool     `json:"subprocessor"`
		}
		if err := json.Unmarshal(e.Privacy, &p); err != nil {
			t.Fatal(err)
		}
		if ai := key == "ai-agents" || key == "ai-assistant" || key == "departments"; p.Subprocessor != ai {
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

// Built-ins and bundled packs speak all six languages: every text and the
// guide (preflight F-19); the registry itself requires only Turkish and
// English.
func TestBuiltinsSixLanguages(t *testing.T) {
	exts, err := All()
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
		"ai-assistant": {"mcp_server", "ai_assistant"}, "woocommerce": nil, "iys": nil,
	} {
		if got := PlatformFlags(key); !slices.Equal(got, want) {
			t.Errorf("%s: %v, want %v", key, got, want)
		}
	}
}

// versionsFile pins the content hash of every built-in and bundled pack
// version ever published ("key@version": hash). Stored versions are immutable, so a
// folder that changes keeps failing here until its version is raised; a
// new version is added with
// `go test ./internal/extensions/builtin -run TestBuiltinVersionsArePinned -update`.
const versionsFile = "versions.json"

func TestBuiltinVersionsArePinned(t *testing.T) {
	exts, err := All()
	if err != nil {
		t.Fatal(err)
	}
	pinned := map[string]string{}
	raw, err := os.ReadFile(versionsFile)
	if err != nil && !os.IsNotExist(err) {
		t.Fatal(err)
	}
	if err == nil {
		if err := json.Unmarshal(raw, &pinned); err != nil {
			t.Fatalf("%s: %v", versionsFile, err)
		}
	}
	added := false
	for _, e := range exts {
		id := e.Key + "@" + e.Version
		switch hash, ok := pinned[id]; {
		case ok && hash != e.Hash:
			t.Errorf("%s changed after it was pinned: raise its version (and add a CHANGELOG entry)", id)
		case !ok && *update:
			pinned[id], added = e.Hash, true
		case !ok:
			t.Errorf("%s is not pinned in %s: run this test with -update", id, versionsFile)
		}
	}
	if added {
		out, err := json.MarshalIndent(pinned, "", "  ")
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(versionsFile, append(out, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

// Is answers for exactly the embedded built-ins, not the bundled packs
// (the assistant refuses to install built-ins, preflight F-07).
func TestIs(t *testing.T) {
	exts, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range exts {
		if !Is(e.Key) {
			t.Errorf("%s is a built-in", e.Key)
		}
	}
	for _, k := range []string{"schema", "woocommerce", "ecommerce-starter", "twenty", "", "mcp-", "automation-welcome"} {
		if Is(k) {
			t.Errorf("%q is not a built-in", k)
		}
	}
	if got := Keys(); len(got) != len(exts) || !slices.IsSorted(got) {
		t.Fatalf("Keys = %v", got)
	}
}
