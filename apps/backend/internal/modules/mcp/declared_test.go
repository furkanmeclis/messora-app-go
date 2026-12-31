package mcp

import (
	"encoding/json"
	"maps"
	"net/http"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
)

// schemaDataFile says, per response schema of the API, what data it holds
// ("-": nothing by itself), in the words of the privacy declarations.
const schemaDataFile = "testdata/schema_data.txt"

func schemaData(t *testing.T) map[string]string {
	t.Helper()
	raw, err := os.ReadFile(schemaDataFile)
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]string{}
	for line := range strings.Lines(string(raw)) {
		if f := strings.Fields(line); len(f) == 2 && !strings.HasPrefix(line, "#") {
			out[f[0]] = f[1]
		}
	}
	return out
}

// declaredData is what the privacy declarations of the MCP extensions say
// goes to a connected app, per extension.
func declaredData(t *testing.T) map[string][]string {
	t.Helper()
	exts, err := builtin.Load()
	if err != nil {
		t.Fatal(err)
	}
	out := map[string][]string{}
	for _, e := range exts {
		if e.Key != "mcp" && !strings.HasPrefix(e.Key, "mcp-") {
			continue
		}
		var p struct {
			Flows []struct {
				Direction string   `json:"direction"`
				Data      []string `json:"data"`
			} `json:"flows"`
		}
		if err := json.Unmarshal(e.Privacy, &p); err != nil {
			t.Fatalf("%s: %v", e.Key, err)
		}
		for _, f := range p.Flows {
			if f.Direction == "messora_to_third_party" {
				out[e.Key] = append(out[e.Key], f.Data...)
			}
		}
	}
	return out
}

// declaringExtension is the extension whose declaration covers a pack: its
// own MCP extension, or MCP itself for the packs that come with it (the
// knowledge base's and İYS's own declarations are about their module).
func declaringExtension(c Category) string {
	if ext := c.extension(); strings.HasPrefix(ext, "mcp-") {
		return ext
	}
	return "mcp"
}

var (
	phoneField = regexp.MustCompile(`^(phone|phone_e164|contact_phone)$`)
	emailField = regexp.MustCompile(`^e?mail$`)
)

// dataOf is the data a tool's answer holds, read from the response schemas
// (component name → what it holds), and the schemas nobody has classified.
func dataOf(spec *openapi3.T, tool *Tool, known map[string]string) (data map[string]string, unknown []string) {
	data = map[string]string{}
	seen := map[string]bool{}
	var walk func(ref *openapi3.SchemaRef)
	walk = func(ref *openapi3.SchemaRef) {
		if ref == nil || ref.Value == nil {
			return
		}
		if name := strings.TrimPrefix(ref.Ref, "#/components/schemas/"); ref.Ref != "" {
			if seen[name] {
				return
			}
			seen[name] = true
			if len(ref.Value.Properties) > 0 || len(ref.Value.AllOf) > 0 {
				switch d, ok := known[name]; {
				case !ok:
					unknown = append(unknown, name)
				case d != "-":
					data[d] = name
				}
			}
		}
		for name, p := range ref.Value.Properties {
			if slices.Contains(tool.Hide, name) {
				continue
			}
			if phoneField.MatchString(name) {
				data["contact.phone"] = ref.Ref + "." + name
			}
			if emailField.MatchString(name) && strings.HasSuffix(ref.Ref, "/Contact") {
				data["contact.email"] = ref.Ref + "." + name
			}
			walk(p)
		}
		walk(ref.Value.Items)
		walk(ref.Value.AdditionalProperties.Schema)
		for _, parts := range []openapi3.SchemaRefs{ref.Value.AllOf, ref.Value.OneOf, ref.Value.AnyOf} {
			for _, p := range parts {
				walk(p)
			}
		}
	}
	op := spec.Paths.Find(tool.Path).GetOperation(tool.Method)
	for status, r := range op.Responses.Map() {
		if !strings.HasPrefix(status, "2") || r.Value == nil {
			continue
		}
		if mt := r.Value.Content.Get("application/json"); mt != nil {
			walk(mt.Schema)
		}
	}
	return data, unknown
}

// undeclared are the data a connected app gets through tool that no
// declaration the company accepted for it names.
func undeclared(spec *openapi3.T, tool *Tool, known map[string]string, declared map[string][]string) []string {
	allowed := slices.Clone(declared[declaringExtension(tool.category)])
	for _, o := range tool.others {
		allowed = append(allowed, declared[declaringExtension(o)]...)
	}
	data, unknown := dataOf(spec, tool, known)
	var out []string
	for _, d := range slices.Sorted(maps.Keys(data)) {
		if !slices.Contains(allowed, d) {
			out = append(out, d+" ("+data[d]+")")
		}
	}
	for _, n := range unknown {
		out = append(out, "the unclassified schema "+n+": say in "+schemaDataFile+" what data it holds")
	}
	return out
}

// A tool a connected app may call opens only data that the privacy
// declaration of its extension names. A tool, or a new field with a new
// schema in an old answer, that opens anything else fails here: declare it
// (extensions/<key>/privacy.yaml, six languages, a new version), hide it, or
// make the tool AssistantOnly.
func TestConnectedAppsGetOnlyDeclaredData(t *testing.T) {
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	known, declared := schemaData(t), declaredData(t)
	for _, tool := range catalogue(t).Tools() {
		if tool.AssistantOnly {
			continue
		}
		for _, d := range undeclared(spec, tool, known, declared) {
			t.Errorf("%s opens %s, which the declaration of %s does not name", tool.Name, d, declaringExtension(tool.category))
		}
	}
}

// The check finds what it is for: a tool that would open the audit log, and
// one whose answer nobody classified.
func TestUndeclaredDataIsFound(t *testing.T) {
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	c := catalogue(t)
	known, declared := schemaData(t), declaredData(t)
	members, _ := c.Tool("list_members")
	if got := undeclared(spec, members, known, declared); len(got) != 0 {
		t.Fatalf("list_members: %v", got)
	}
	delete(known, "User")
	if got := strings.Join(undeclared(spec, members, known, declared), " "); !strings.Contains(got, "unclassified schema User") {
		t.Errorf("an unknown schema passes: %s", got)
	}
	orders, _ := c.Tool("list_conversation_orders")
	without := maps.Clone(declared)
	without["mcp"] = slices.DeleteFunc(slices.Clone(declared["mcp"]), func(d string) bool { return d == "store.orders" })
	if got := strings.Join(undeclared(spec, orders, known, without), " "); !strings.Contains(got, "store.orders") {
		t.Errorf("orders pass without being declared: %s", got)
	}
}

// The audit log is the in-panel assistant's to read, never a connected
// app's, whatever its tool is called, and no declaration offers it.
func TestAuditLogNeverLeavesForConnectedApps(t *testing.T) {
	found := 0
	for _, tool := range catalogue(t).Tools() {
		if tool.Path == "/audit-logs" || tool.Path == "/support-access" {
			found++
			if !tool.AssistantOnly || tool.Method != http.MethodGet {
				t.Errorf("%s gives the audit log to connected apps", tool.Name)
			}
		}
	}
	if found != 2 {
		t.Errorf("the assistant reads %d of the two audit pages", found)
	}
	for ext, data := range declaredData(t) {
		if slices.ContainsFunc(data, func(d string) bool { return strings.HasPrefix(d, "audit.") }) {
			t.Errorf("%s declares the audit log", ext)
		}
	}
}
