package mobileapi

import (
	"bytes"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

const spec = `openapi: 3.1.0
info: { title: Test, version: "1" }
tags:
  - name: contacts
  - name: billing
  - name: unused
paths:
  /contacts:
    get:
      operationId: listContacts
      x-mobile: true
      tags: [contacts]
      security: [{ session: [] }]
      responses:
        "200": { $ref: "#/components/responses/Contacts" }
    post:
      operationId: createContact
      tags: [contacts]
      security: [{ session: [] }]
      requestBody: { content: { application/json: { schema: { $ref: "#/components/schemas/Unused" } } } }
      responses: { "201": { description: ok } }
  /billing:
    get:
      operationId: getBilling
      tags: [billing]
      security: [{ session: [] }]
      responses: { "200": { description: ok } }
components:
  securitySchemes:
    session: { type: http, scheme: bearer }
    apiKey: { type: http, scheme: bearer }
  responses:
    Contacts:
      description: ok
      content: { application/json: { schema: { $ref: "#/components/schemas/ContactList" } } }
  schemas:
    ContactList: { type: array, items: { $ref: "#/components/schemas/Contact" } }
    Contact: { type: object, properties: { tag: { $ref: "#/components/schemas/Tag" }, panel_only: { $ref: "#/components/schemas/Unused", x-mobile: false } } }
    Tag: { type: string }
    Unused: { type: object }
`

func TestGenerateKeepsMarkedOperationsAndTheirComponents(t *testing.T) {
	out, err := Generate([]byte(spec))
	if err != nil {
		t.Fatal(err)
	}
	s := string(out)
	for _, want := range []string{"listContacts", "ContactList:", "Contact:", "Tag:", "Contacts:", "session:", "- name: contacts"} {
		if !strings.Contains(s, want) {
			t.Errorf("missing %q in\n%s", want, s)
		}
	}
	for _, not := range []string{"createContact", "getBilling", "Unused", "apiKey", "name: billing", "name: unused"} {
		if strings.Contains(s, not) {
			t.Errorf("unexpected %q", not)
		}
	}
	again, _ := Generate([]byte(spec))
	if !bytes.Equal(out, again) {
		t.Fatal("output is not stable")
	}
	// A change outside the subset changes nothing.
	changed := strings.Replace(spec, "Unused: { type: object }", "Unused: { type: object, description: changed }", 1)
	changed = strings.Replace(changed, "operationId: getBilling", "operationId: getBilling\n      summary: new", 1)
	other, err := Generate([]byte(changed))
	if err != nil || !bytes.Equal(out, other) {
		t.Fatalf("a change outside the subset changed it: %v", err)
	}
}

func TestLintRefusesBillingPlatformAndPanelOnly(t *testing.T) {
	for name, bad := range map[string]string{
		"billing":  strings.Replace(spec, "operationId: getBilling", "operationId: getBilling\n      x-mobile: true", 1),
		"platform": strings.Replace(spec, "  /billing:", "  /platform/x:", 1) + "",
		"panel":    strings.Replace(spec, "security: [{ session: [] }]\n      responses:\n        \"200\": { $ref", "security: [{ panel: [] }]\n      responses:\n        \"200\": { $ref", 1),
		"apiKey":   strings.Replace(spec, "security: [{ session: [] }]\n      responses:\n        \"200\": { $ref", "security: [{ apiKey: [] }]\n      responses:\n        \"200\": { $ref", 1),
	} {
		if name == "platform" {
			bad = strings.Replace(bad, "operationId: getBilling", "operationId: getBilling\n      x-mobile: true", 1)
			bad = strings.Replace(bad, "tags: [billing]", "tags: [contacts]", 1)
		}
		if _, err := Generate([]byte(bad)); err == nil {
			t.Errorf("%s: no error", name)
		}
	}
}

// The real spec: no billing operation is marked, and the committed subset
// is the generator's output (make mobile-api-check runs the same in CI).
func TestRealSpec(t *testing.T) {
	raw, err := api.GetSpecJSON()
	if err != nil {
		t.Fatal(err)
	}
	d, err := Load(raw)
	if err != nil {
		t.Fatal(err)
	}
	if p := Lint(d); len(p) > 0 {
		t.Fatalf("lint: %v", p)
	}
	marked := 0
	for _, o := range Operations(d) {
		if Marked(o.Op) {
			marked++
			if isBilling(o.Path, o.Op) || strings.HasPrefix(o.Path, "/platform/") {
				t.Errorf("%s %s is marked", o.Method, o.Path)
			}
		}
	}
	if marked < 100 {
		t.Fatalf("only %d mobile operations", marked)
	}
}

// A public operation (the service status the app checks a host with) may
// be marked; one without any security requirement list may not.
func TestEligiblePublic(t *testing.T) {
	if why := Eligible("/status", map[string]any{"security": []any{}}); why != "" {
		t.Errorf("public: %s", why)
	}
	if why := Eligible("/status", map[string]any{}); why == "" {
		t.Error("no security list: eligible")
	}
}
