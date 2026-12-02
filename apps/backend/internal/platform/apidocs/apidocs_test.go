package apidocs_test

import (
	"context"
	"encoding/json"
	"maps"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apidocs"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
)

var opts = apidocs.Options{Version: "v9.9.9", APIKeyPerMinute: apiguard.APIKeyPerMinute}

func embedded(t *testing.T) []byte {
	t.Helper()
	raw, err := api.GetSpecJSON()
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func publicDoc(t *testing.T) apidocs.Doc { return document(t, apidocs.Main) }

func partnerDoc(t *testing.T) apidocs.Doc { return document(t, apidocs.Partner) }

func document(t *testing.T, doc apidocs.Document) apidocs.Doc {
	t.Helper()
	o := opts
	o.Document = doc
	b, err := apidocs.PublicJSON(embedded(t), o)
	if err != nil {
		t.Fatal(err)
	}
	var d apidocs.Doc
	if err := json.Unmarshal(b, &d); err != nil {
		t.Fatal(err)
	}
	return d
}

// The CI lint: every public operation is fully documented.
func TestPublicOperationsAreDocumented(t *testing.T) {
	full, err := apidocs.Load(embedded(t))
	if err != nil {
		t.Fatal(err)
	}
	if problems := apidocs.Lint(full); len(problems) > 0 {
		t.Fatalf("%d documentation problems (see apidocs.Lint):\n%s", len(problems), strings.Join(problems, "\n"))
	}
}

func TestLintReportsGaps(t *testing.T) {
	d, err := apidocs.Load([]byte(`
openapi: 3.1.0
info: { title: t, version: "1" }
paths:
  /things/{id}:
    post:
      security: [{ apiKey: [things.write] }]
      parameters: [{ name: id, in: path, required: true, schema: { type: string } }]
      requestBody:
        content: { application/json: { schema: { type: object } } }
      responses:
        "200":
          description: ok
          content: { application/json: { schema: { type: object } } }
  /internal:
    get:
      security: [{ panel: [] }]
      responses: { "204": { description: ok } }
`))
	if err != nil {
		t.Fatal(err)
	}
	got := strings.Join(apidocs.Lint(d), "\n")
	for _, want := range []string{
		"POST /things/{id}: missing operationId", "missing summary", "missing description", "missing tags",
		"request body application/json has no example", "success response has no example",
		"missing 401 response", "missing 403 response", "missing 404 response", "missing 422 response", "missing 429 response",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("lint output lacks %q:\n%s", want, got)
		}
	}
	if strings.Contains(got, "/internal") {
		t.Error("internal operations must not be linted")
	}
}

func TestPublicKeepsOnlyAPIKeyOperations(t *testing.T) {
	full, err := apidocs.Load(embedded(t))
	if err != nil {
		t.Fatal(err)
	}
	pub := publicDoc(t)
	partner := partnerDoc(t)

	var wantPublic, internal []string
	for _, o := range apidocs.Operations(full) {
		id := o.Method + " " + o.Path
		if apidocs.IsPublished(o.Op) {
			wantPublic = append(wantPublic, id)
		} else {
			internal = append(internal, id)
		}
	}
	// Every published operation is in the main document or the Partner
	// API's; only GET /api-keys/whoami is in both.
	var got []string
	inMain := map[string]bool{}
	for _, o := range apidocs.Operations(pub) {
		inMain[o.Method+" "+o.Path] = true
		if strings.HasPrefix(o.Path, "/partner/") {
			t.Errorf("main document lists %s %s", o.Method, o.Path)
		}
	}
	for _, o := range append(apidocs.Operations(pub), apidocs.Operations(partner)...) {
		id := o.Method + " " + o.Path
		if inMain[id] && slices.Contains(got, id) {
			if id != "get /api-keys/whoami" {
				t.Errorf("%s is in both documents", id)
			}
			continue
		}
		got = append(got, id)
		for _, req := range o.Op["security"].([]any) {
			for scheme := range req.(map[string]any) {
				if scheme != apidocs.SchemeAPIKey {
					t.Errorf("%s %s keeps scheme %s", o.Method, o.Path, scheme)
				}
			}
		}
		if _, ok := o.Op[apidocs.ScopesExtension]; !ok {
			t.Errorf("%s %s lacks %s", o.Method, o.Path, apidocs.ScopesExtension)
		}
		if desc, _ := o.Op["description"].(string); !strings.Contains(desc, "**Scope:**") || !strings.Contains(desc, "per minute") {
			t.Errorf("%s %s: description does not state scope and rate limit", o.Method, o.Path)
		}
	}
	slices.Sort(got)
	slices.Sort(wantPublic)
	if !slices.Equal(got, wantPublic) {
		t.Fatalf("public operations differ:\n got %v\nwant %v", got, wantPublic)
	}
	for _, o := range apidocs.Operations(full) {
		if apidocs.IsPlatformPath(o.Path) && apidocs.IsPublic(o.Op) {
			t.Errorf("platform operation %s %s accepts API keys", o.Method, o.Path)
		}
	}
	if len(wantPublic) < 40 || len(internal) < 40 {
		t.Fatalf("suspicious split: %d public, %d internal", len(wantPublic), len(internal))
	}
	// Known panel-only operations never leak.
	b, _ := json.Marshal(pub)
	pb, _ := json.Marshal(partner)
	b = append(b, pb...)
	for _, leak := range []string{`"/auth/login"`, `"/auth/signup"`, `"/users"`, `"/roles"`, `"/api-keys"`, `"panel":`, `"session":`, `"platform":`,
		`"/platform/`, "msp_", "X-Messora-BFF", "LoginRequest", "PlatformTenant", "SupportGrant", "x-messora-host"} {
		if strings.Contains(string(b), leak) {
			t.Errorf("public document contains %s", leak)
		}
	}
}

func TestPublicMetadata(t *testing.T) {
	pub := publicDoc(t)
	info := pub["info"].(map[string]any)
	if info["title"] != "Messora API" || info["version"] != "v9.9.9" {
		t.Fatalf("info = %v", info)
	}
	desc := info["description"].(string)
	for _, want := range []string{"Bearer msk_", "300 requests per minute", "RateLimit-Remaining", "Idempotency-Key", "next_cursor", "Messora-Signature", "VALIDATION_ERROR"} {
		if !strings.Contains(desc, want) {
			t.Errorf("info.description lacks %q", want)
		}
	}
	// Outside a Kurumsal workspace's own address the server is the shared
	// app host, where the API key names the workspace.
	if s := pub["servers"].([]any)[0].(map[string]any); s["url"] != "https://app.messora.tech/api/v1" || s["variables"] != nil {
		t.Fatalf("servers = %v", pub["servers"])
	}
	if !strings.Contains(desc, "curl https://app.messora.tech/api/v1/api-keys/whoami") || !strings.Contains(desc, "your API key tells Messora") {
		t.Errorf("generic introduction does not explain the shared address:\n%s", desc)
	}
	groups := pub["x-tagGroups"].([]any)
	grouped := map[string]bool{}
	for _, g := range groups {
		for _, tag := range g.(map[string]any)["tags"].([]any) {
			grouped[tag.(string)] = true
		}
	}
	for _, tag := range pub["tags"].([]any) {
		if !grouped[tag.(map[string]any)["name"].(string)] {
			t.Errorf("tag %v is in no group", tag)
		}
	}
	comps := pub["components"].(map[string]any)
	if ss := comps["securitySchemes"].(map[string]any); len(ss) != 1 || ss[apidocs.SchemeAPIKey] == nil {
		t.Fatalf("security schemes = %v", ss)
	}
	for _, h := range []string{"RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset", "RateLimit-Policy", "Retry-After"} {
		if comps["headers"].(map[string]any)[h] == nil {
			t.Errorf("header %s not documented", h)
		}
	}
}

// Every $ref resolves and nothing unreferenced is left behind.
func TestPublicComponentsArePruned(t *testing.T) {
	for _, doc := range []apidocs.Document{apidocs.Main, apidocs.Partner} {
		t.Run(doc.Title(), func(t *testing.T) { testPruned(t, document(t, doc)) })
	}
}

func testPruned(t *testing.T, pub apidocs.Doc) {
	b, _ := json.Marshal(pub)
	loader := openapi3.NewLoader()
	doc, err := loader.LoadFromData(b)
	if err != nil {
		t.Fatal(err)
	}
	if err := doc.Validate(context.Background()); err != nil {
		t.Fatalf("public document is invalid: %v", err)
	}
	text := string(b)
	for kind, raw := range pub["components"].(map[string]any) {
		if kind == "securitySchemes" {
			continue
		}
		for name := range raw.(map[string]any) {
			if !strings.Contains(text, `"#/components/`+kind+`/`+name+`"`) {
				t.Errorf("unreferenced component %s/%s kept", kind, name)
			}
		}
	}
	full, _ := apidocs.Load(embedded(t))
	if n, m := len(pub["components"].(map[string]any)["schemas"].(map[string]any)),
		len(full["components"].(map[string]any)["schemas"].(map[string]any)); n >= m {
		t.Fatalf("nothing pruned: %d of %d schemas", n, m)
	}
}

// The full spec, examples included, is valid (the guard refuses to start
// otherwise; kin-openapi checks examples against their schemas).
func TestFullSpecExamplesAreValid(t *testing.T) {
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	if err := spec.Validate(context.Background()); err != nil {
		t.Fatal(err)
	}
}

func TestInventoryIsUpToDate(t *testing.T) {
	full, err := apidocs.Load(embedded(t))
	if err != nil {
		t.Fatal(err)
	}
	pub, err := apidocs.Public(full, opts)
	if err != nil {
		t.Fatal(err)
	}
	po := opts
	po.Document = apidocs.Partner
	partner, err := apidocs.Public(full, po)
	if err != nil {
		t.Fatal(err)
	}
	want := apidocs.Inventory(pub, partner)
	got, err := os.ReadFile("../../../../../docs/API.md")
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != string(want) {
		t.Fatal("docs/API.md is stale: run make api-docs")
	}
	for _, op := range []string{"| POST | `/messages` |", "| POST | `/partner/messages` |"} {
		if !strings.Contains(string(want), op) {
			t.Fatalf("inventory lacks %s", op)
		}
	}
}

// An anonymous operation (the public service status) is published without
// any security requirement, with its own per-address budget, and linted for
// its 429 and budget instead of 401/403 and a scope.
func TestAnonymousOperations(t *testing.T) {
	op := publicDoc(t)["paths"].(map[string]any)["/status"].(map[string]any)["get"].(map[string]any)
	if sec, ok := op["security"].([]any); !ok || len(sec) != 0 {
		t.Fatalf("security = %v", op["security"])
	}
	if desc, _ := op["description"].(string); !strings.Contains(desc, "no authentication needed") || !strings.Contains(desc, "per client address") {
		t.Fatalf("description: %s", desc)
	}
	ok := op["responses"].(map[string]any)["200"].(map[string]any)["headers"].(map[string]any)
	if _, has := ok["RateLimit-Limit"]; has {
		t.Fatal("the per-key budget headers do not apply")
	}

	d, err := apidocs.Load([]byte(`
openapi: 3.1.0
info: { title: t, version: "1" }
paths:
  /open:
    get:
      operationId: open
      summary: s
      description: d
      tags: [t]
      security: []
      x-messora-public: true
      responses: { "204": { description: ok } }
`))
	if err != nil {
		t.Fatal(err)
	}
	got := strings.Join(apidocs.Lint(d), "\n")
	if !strings.Contains(got, "missing 429 response") || !strings.Contains(got, "without x-rate-limit") ||
		strings.Contains(got, "401") || strings.Contains(got, "scopes") {
		t.Fatalf("lint: %s", got)
	}
}

// An unlisted operation (the plan catalogue, read by the marketing site)
// stays public and linted but is left out of the published document; a tag
// and a tag group left without operations disappear with it.
func TestUnlistedOperations(t *testing.T) {
	full, err := apidocs.Load(embedded(t))
	if err != nil {
		t.Fatal(err)
	}
	plans := full["paths"].(map[string]any)["/plans"].(map[string]any)["get"].(map[string]any)
	if !apidocs.IsPublic(plans) || !apidocs.IsUnlisted(plans) || apidocs.IsPublished(plans) {
		t.Fatalf("GET /plans: public %v, unlisted %v", apidocs.IsPublic(plans), apidocs.IsUnlisted(plans))
	}
	pub := publicDoc(t)
	if _, ok := pub["paths"].(map[string]any)["/plans"]; ok {
		t.Fatal("GET /plans is published")
	}
	for _, tag := range pub["tags"].([]any) {
		if tag.(map[string]any)["name"] == "catalog" {
			t.Fatal("the catalog tag is published without operations")
		}
	}
	for _, g := range pub["x-tagGroups"].([]any) {
		if g.(map[string]any)["name"] == "Plans" {
			t.Fatal("the Plans group is published without operations")
		}
	}

	d, err := apidocs.Load([]byte(`
openapi: 3.1.0
info: { title: t, version: "1" }
tags: [{ name: listed }, { name: hidden }]
paths:
  /listed:
    get:
      operationId: listed
      summary: s
      description: d
      tags: [listed]
      security: [{ apiKey: [] }]
      responses: { "204": { description: ok } }
  /hidden:
    get:
      operationId: hidden
      summary: s
      description: d
      tags: [hidden]
      security: [{ apiKey: [] }]
      x-messora-unlisted: true
      responses: { "204": { description: ok } }
    post:
      operationId: hiddenToo
      summary: s
      description: d
      tags: [hidden]
      security: [{ panel: [] }]
      responses: { "204": { description: ok } }
`))
	if err != nil {
		t.Fatal(err)
	}
	out, err := apidocs.Public(d, opts)
	if err != nil {
		t.Fatal(err)
	}
	paths := out["paths"].(map[string]any)
	if _, ok := paths["/hidden"]; ok || paths["/listed"] == nil {
		t.Fatalf("paths: %v", slices.Collect(maps.Keys(paths)))
	}
	if tags := out["tags"].([]any); len(tags) != 1 || tags[0].(map[string]any)["name"] != "listed" {
		t.Fatalf("tags: %v", tags)
	}
	if inv := string(apidocs.Inventory(out)); strings.Contains(inv, "/hidden") {
		t.Fatalf("inventory lists the unlisted operation:\n%s", inv)
	}
	if lint := apidocs.Lint(d); !slices.ContainsFunc(lint, func(l string) bool { return strings.HasPrefix(l, "GET /hidden:") }) {
		t.Fatalf("lint skips the unlisted operation: %v", lint)
	}
}

// The Partner API's document: its own title, introduction and navigation
// (guides come from the reference), only the partner operations and the key
// check, and samples built from the schemas' examples.
func TestPartnerDocument(t *testing.T) {
	d := partnerDoc(t)
	info := d["info"].(map[string]any)
	if info["title"] != "Messora Partner API" {
		t.Fatalf("title %v", info["title"])
	}
	desc := info["description"].(string)
	for _, want := range []string{"notification providers", "partner.send", "PARTNER_DAILY_LIMIT", "Idempotency-Key",
		"curl https://app.messora.tech/api/v1/partner/customers", "https://app.messora.tech/docs/partner/guides/onboarding",
		"https://app.messora.tech/docs/api", "300 requests per minute"} {
		if !strings.Contains(desc, want) {
			t.Errorf("introduction lacks %q", want)
		}
	}
	var groups []string
	grouped := map[string]bool{}
	for _, g := range d["x-tagGroups"].([]any) {
		groups = append(groups, g.(map[string]any)["name"].(string))
		for _, tag := range g.(map[string]any)["tags"].([]any) {
			grouped[tag.(string)] = true
		}
	}
	if want := []string{"Customers & credits", "Sending", "Events", "Reporting", "Setup"}; !slices.Equal(groups, want) {
		t.Fatalf("groups %v", groups)
	}
	for _, tag := range d["tags"].([]any) {
		m := tag.(map[string]any)
		if !grouped[m["name"].(string)] || m["x-displayName"] == nil || m["description"] == nil {
			t.Errorf("tag %v: not grouped or without a display name and description", m)
		}
	}
	for _, o := range apidocs.Operations(d) {
		if !strings.HasPrefix(o.Path, "/partner/") && o.Path != "/api-keys/whoami" {
			t.Errorf("partner document lists %s %s", o.Method, o.Path)
		}
		if tags := o.Op["tags"].([]any); len(tags) != 1 || (!strings.HasPrefix(tags[0].(string), "partner-") && tags[0] != "api-keys") {
			t.Errorf("%s %s: tags %v", o.Method, o.Path, tags)
		}
	}
	if len(apidocs.Operations(d)) < 25 {
		t.Fatalf("%d operations", len(apidocs.Operations(d)))
	}
	// The send's sample request and response come from the schemas.
	send := d["paths"].(map[string]any)["/partner/messages"].(map[string]any)["post"].(map[string]any)
	body, _ := json.Marshal(send["requestBody"])
	resp, _ := json.Marshal(send["responses"].(map[string]any)["202"])
	if !strings.Contains(string(body), `"example":{"external_id":"acc-1042"`) ||
		!strings.Contains(string(resp), `"example":{"data":{"created_at":"2026-12-02T09:00:00Z","credits":{"amount":2,"state":"reserved","unlimited":false}`) ||
		!strings.Contains(string(resp), `"meta":{"request_id":`) {
		t.Fatalf("samples:\n%s\n%s", body, resp)
	}
	// The main introduction points to the Partner API's reference.
	main := publicDoc(t)["info"].(map[string]any)["description"].(string)
	if !strings.Contains(main, "(https://app.messora.tech/docs/partner)") || strings.Contains(main, "PARTNER_DAILY_LIMIT") {
		t.Errorf("main introduction:\n%s", main)
	}
}
