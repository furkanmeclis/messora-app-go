package mcp

import (
	"encoding/json"
	"fmt"
	"maps"
	"net/http"
	"slices"
	"strings"

	"github.com/getkin/kin-openapi/openapi3"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Tool is a catalogue tool bound to its API operation.
type Tool struct {
	toolDef
	Method, Path string
	security     openapi3.SecurityRequirements
	// feature is the operation's own plan feature (x-messora-feature).
	feature     entitlements.Feature
	category    Category
	others      []Category // AlsoNeeds
	pathParams  []string
	queryParams []string
	// requiredQuery are query parameters the tool needs although the
	// operation does not (toolDef.Required).
	requiredQuery []string
	// commaParams are the query parameters whose list is one
	// comma-separated value (explode: false).
	commaParams []string
	bodyProps   []string
	idempotent  bool // the operation takes an Idempotency-Key
	description string
	schema      json.RawMessage
}

// ReadOnly reports a tool that only reads (GET). Every other one waits for
// the member's approval in the in-panel assistant.
func (t *Tool) ReadOnly() bool { return t.Method == http.MethodGet }

// ChangesNothing reports a tool that reads, or checks something without
// saving it (a segment preview, a campaign check): what the tool says about
// itself. Whether it needs approval is ReadOnly.
func (t *Tool) ChangesNothing() bool { return t.ReadOnly() || t.Dry }

// Schema is the tool's JSON Schema (draft 2020-12) input schema.
func (t *Tool) Schema() json.RawMessage { return t.schema }

// Description is what the model reads about the tool.
func (t *Tool) Description() string { return t.description }

// PathParams are the arguments that name the operation's target (ids).
func (t *Tool) PathParams() []string { return t.pathParams }

// Catalogue is every tool, built from the embedded OpenAPI spec.
type Catalogue struct {
	tools []*Tool
}

// Tools returns the catalogue's tools in order.
func (c *Catalogue) Tools() []*Tool { return c.tools }

// Tool returns the tool named name.
func (c *Catalogue) Tool(name string) (*Tool, bool) {
	for _, t := range c.tools {
		if t.Name == name {
			return t, true
		}
	}
	return nil, false
}

// idempotencyArg is the tool argument sent as the Idempotency-Key header.
const idempotencyArg = "idempotency_key"

// NewCatalogue binds the tool definitions to spec's operations. It fails
// on an unknown operation, parameter or property, so a spec change that
// breaks a tool fails at start-up (and in the tests).
func NewCatalogue(spec *openapi3.T) (*Catalogue, error) {
	return newCatalogue(spec, toolDefs, categoryOf)
}

// newCatalogue binds defs to spec's operations; catOf resolves a
// definition's category (a workspace pack or an admin group).
func newCatalogue(spec *openapi3.T, defs []toolDef, catOf func(string) (Category, bool)) (*Catalogue, error) {
	ops := map[string]struct {
		method, path string
		op           *openapi3.Operation
		item         *openapi3.PathItem
	}{}
	for path, item := range spec.Paths.Map() {
		for method, op := range item.Operations() {
			ops[strings.ToLower(op.OperationID)] = struct {
				method, path string
				op           *openapi3.Operation
				item         *openapi3.PathItem
			}{method, path, op, item}
		}
	}
	comps := map[string]any{}
	if spec.Components != nil {
		for name, ref := range spec.Components.Schemas {
			b, err := json.Marshal(ref)
			if err != nil {
				return nil, fmt.Errorf("mcp: schema %s: %w", name, err)
			}
			var v any
			if err := json.Unmarshal(b, &v); err != nil {
				return nil, err
			}
			comps[name] = v
		}
	}
	c := &Catalogue{}
	seen := map[string]bool{}
	for _, d := range defs {
		if seen[d.Name] {
			return nil, fmt.Errorf("mcp: tool %s declared twice", d.Name)
		}
		seen[d.Name] = true
		found, ok := ops[strings.ToLower(d.Op)]
		if !ok {
			return nil, fmt.Errorf("mcp: tool %s: no operation %s", d.Name, d.Op)
		}
		if StepUp(found.op) {
			return nil, fmt.Errorf("mcp: tool %s: %s needs a step-up code (x-messora-step-up)", d.Name, d.Op)
		}
		cat, ok := catOf(d.Category)
		if !ok {
			return nil, fmt.Errorf("mcp: tool %s: unknown category %s", d.Name, d.Category)
		}
		t, err := bind(d, cat, found.method, found.path, found.op, found.item, comps)
		if err != nil {
			return nil, fmt.Errorf("mcp: tool %s: %w", d.Name, err)
		}
		c.tools = append(c.tools, t)
	}
	return c, nil
}

// StepUpExtension ("x-messora-step-up: true") marks an operation that asks
// the platform admin for a fresh TOTP code (identity.ConfirmPlatformStepUp):
// never a tool, whatever its path.
const StepUpExtension = "x-messora-step-up"

// StepUp reports whether op carries StepUpExtension.
func StepUp(op *openapi3.Operation) bool {
	v, _ := op.Extensions[StepUpExtension].(bool)
	return v
}

func bind(d toolDef, cat Category, method, path string, op *openapi3.Operation, item *openapi3.PathItem, comps map[string]any) (*Tool, error) {
	t := &Tool{toolDef: d, Method: method, Path: path, category: cat}
	if op.Security != nil {
		t.security = *op.Security
	}
	if f, ok := op.Extensions["x-messora-feature"].(string); ok {
		t.feature = entitlements.Feature(f)
	}
	for _, k := range d.AlsoNeeds {
		other, ok := categoryOf(k)
		if !ok {
			return nil, fmt.Errorf("also needs the unknown pack %s", k)
		}
		t.others = append(t.others, other)
	}
	if d.Needs != "" && !entitlements.Known(d.Needs) {
		return nil, fmt.Errorf("needs the unknown feature %s", d.Needs)
	}
	if d.FreeOnly && (method != http.MethodPost || !slices.Contains(pathParamNames(item, op), "extensionKey")) {
		return nil, fmt.Errorf("free-only, but it is not a POST naming an extensionKey")
	}
	if mark, _ := op.Extensions["x-messora-read-only"].(string); d.Dry && mark != "allow" {
		return nil, fmt.Errorf("said to change nothing, but a read-only workspace may not call it")
	}
	props := map[string]any{}
	var required []string
	add := func(name string, schema any, req bool) error {
		if _, dup := props[name]; dup {
			return fmt.Errorf("argument %s is both a parameter and a body property", name)
		}
		props[name] = schema
		if req {
			required = append(required, name)
		}
		return nil
	}
	params := append(openapi3.Parameters{}, item.Parameters...)
	params = append(params, op.Parameters...)
	queryOK := map[string]bool{}
	for _, pr := range params {
		p := pr.Value
		if p == nil {
			continue
		}
		var s any = map[string]any{"type": "string"}
		if p.Schema != nil {
			s = inline(schemaJSON(p.Schema), comps, 0, nil)
		}
		s = describe(s, p.Description)
		if v, ok := d.Default[p.Name]; ok {
			m, _ := s.(map[string]any)
			m = maps.Clone(m)
			m["default"] = v
			s = m
		}
		switch p.In {
		case openapi3.ParameterInPath:
			t.pathParams = append(t.pathParams, p.Name)
			if err := add(p.Name, s, true); err != nil {
				return nil, err
			}
		case openapi3.ParameterInQuery:
			if d.Query != nil && !slices.Contains(d.Query, p.Name) {
				continue
			}
			queryOK[p.Name] = true
			t.queryParams = append(t.queryParams, p.Name)
			if p.Explode != nil && !*p.Explode {
				t.commaParams = append(t.commaParams, p.Name)
			}
			req := p.Required || slices.Contains(d.Required, p.Name)
			if req && !p.Required {
				t.requiredQuery = append(t.requiredQuery, p.Name)
			}
			if err := add(p.Name, s, req); err != nil {
				return nil, err
			}
		case openapi3.ParameterInHeader:
			if p.Name == "Idempotency-Key" {
				t.idempotent = true
			}
		}
	}
	for _, q := range d.Query {
		if !queryOK[q] {
			return nil, fmt.Errorf("unknown query parameter %s", q)
		}
	}
	for q := range d.Default {
		if !queryOK[q] {
			return nil, fmt.Errorf("default of the unknown query parameter %s", q)
		}
	}
	if rb := op.RequestBody; rb != nil && rb.Value != nil {
		mt := rb.Value.Content.Get("application/json")
		if mt == nil || mt.Schema == nil {
			return nil, fmt.Errorf("no JSON request body")
		}
		body := flattenObject(inline(schemaJSON(mt.Schema), comps, 0, nil))
		bprops, _ := body["properties"].(map[string]any)
		if bprops == nil {
			return nil, fmt.Errorf("the request body is not an object with properties")
		}
		breq := map[string]bool{}
		if rq, ok := body["required"].([]any); ok {
			for _, x := range rq {
				if s, ok := x.(string); ok {
					breq[s] = true
				}
			}
		}
		for _, r := range d.Required {
			breq[r] = true
		}
		names := slices.Sorted(maps.Keys(bprops))
		if d.Body != nil {
			for _, b := range d.Body {
				if _, ok := bprops[b]; !ok {
					return nil, fmt.Errorf("unknown body property %s", b)
				}
			}
			names = slices.Clone(d.Body)
		}
		for _, n := range names {
			s := bprops[n]
			if allowed, ok := d.Enum[n]; ok {
				m, _ := s.(map[string]any)
				m = maps.Clone(m)
				m["enum"] = allowed
				s = m
			}
			t.bodyProps = append(t.bodyProps, n)
			if err := add(n, s, breq[n]); err != nil {
				return nil, err
			}
		}
	}
	if t.idempotent {
		if err := add(idempotencyArg, map[string]any{"type": "string", "minLength": 8, "maxLength": 200,
			"description": "Optional. The same key retried within 24 hours returns the first result instead of doing it twice."}, false); err != nil {
			return nil, err
		}
	}
	t.description = d.Description
	if t.description == "" {
		t.description = strings.TrimSpace(op.Summary)
		if desc := strings.TrimSpace(op.Description); desc != "" {
			t.description = strings.TrimSuffix(t.description, ".") + ". " + desc
		}
	}
	schema := map[string]any{"type": "object", "properties": props, "additionalProperties": false}
	if len(required) > 0 {
		schema["required"] = required
	}
	b, err := json.Marshal(schema)
	if err != nil {
		return nil, err
	}
	t.schema = b
	return t, nil
}

// pathParamNames are the path parameters of an operation.
func pathParamNames(item *openapi3.PathItem, op *openapi3.Operation) []string {
	var out []string
	for _, pr := range append(append(openapi3.Parameters{}, item.Parameters...), op.Parameters...) {
		if pr.Value != nil && pr.Value.In == openapi3.ParameterInPath {
			out = append(out, pr.Value.Name)
		}
	}
	return out
}

// schemaJSON is a spec schema as a JSON value ($ref kept).
func schemaJSON(ref *openapi3.SchemaRef) any {
	b, err := json.Marshal(ref)
	if err != nil {
		return map[string]any{}
	}
	var v any
	_ = json.Unmarshal(b, &v)
	return v
}

// maxDepth bounds inlined schemas; deeper parts accept any value (the API
// still validates the whole request).
const maxDepth = 10

// inline resolves component references into a self-contained JSON Schema
// and drops what only documents (examples, x- extensions). A reference
// inside itself (recursion) becomes an open schema.
func inline(v any, comps map[string]any, depth int, stack []string) any {
	switch x := v.(type) {
	case map[string]any:
		if ref, ok := x["$ref"].(string); ok {
			name := strings.TrimPrefix(ref, "#/components/schemas/")
			target, ok := comps[name]
			if !ok || slices.Contains(stack, name) || depth > maxDepth {
				return map[string]any{}
			}
			out := inline(target, comps, depth+1, append(stack, name))
			if m, ok := out.(map[string]any); ok {
				if d, ok := x["description"].(string); ok && d != "" {
					m = maps.Clone(m)
					m["description"] = d
					return m
				}
			}
			return out
		}
		if depth > maxDepth {
			return map[string]any{}
		}
		out := make(map[string]any, len(x))
		for k, val := range x {
			switch {
			case k == "example" || k == "examples" || k == "readOnly" || k == "writeOnly" || k == "deprecated" || k == "xml" || k == "discriminator",
				strings.HasPrefix(k, "x-"):
				continue
			case k == "nullable":
				continue // handled below
			case k == "properties" || k == "patternProperties" || k == "$defs":
				m, _ := val.(map[string]any)
				pm := make(map[string]any, len(m))
				for pk, pv := range m {
					pm[pk] = inline(pv, comps, depth+1, stack)
				}
				out[k] = pm
			default:
				out[k] = inline(val, comps, depth+1, stack)
			}
		}
		if n, _ := x["nullable"].(bool); n {
			if t, ok := out["type"].(string); ok {
				out["type"] = []any{t, "null"}
			}
		}
		return out
	case []any:
		out := make([]any, len(x))
		for i, e := range x {
			out[i] = inline(e, comps, depth, stack)
		}
		return out
	}
	return v
}

// flattenObject merges the parts of an allOf object schema into one
// object (properties and required lists).
func flattenObject(v any) map[string]any {
	m, _ := v.(map[string]any)
	parts, ok := m["allOf"].([]any)
	if !ok {
		return m
	}
	props := map[string]any{}
	var req []any
	own := maps.Clone(m)
	delete(own, "allOf")
	for _, p := range append(slices.Clone(parts), own) {
		pm := flattenObject(p)
		if pm == nil {
			continue
		}
		if pp, ok := pm["properties"].(map[string]any); ok {
			maps.Copy(props, pp)
		}
		if r, ok := pm["required"].([]any); ok {
			req = append(req, r...)
		}
	}
	out := map[string]any{"type": "object", "properties": props}
	if len(req) > 0 {
		out["required"] = req
	}
	return out
}

func describe(s any, desc string) any {
	m, ok := s.(map[string]any)
	if !ok || desc == "" {
		return s
	}
	if _, has := m["description"]; has {
		return s
	}
	m = maps.Clone(m)
	m["description"] = desc
	return m
}

// Allowed reports whether p may use t on plan with the connection's
// scopes: the plan includes the MCP server, the tool's pack and the
// operation's own feature, the connection was granted the pack, plan and
// connection have every other pack the answer holds data of (AlsoNeeds), and
// the member's role satisfies one of the operation's session requirements
// (the permissions the panel would need). An AssistantOnly tool is never
// allowed.
func (t *Tool) Allowed(p *principal.Principal, plan *entitlements.Plan, scopes []string) bool {
	if t.AssistantOnly || (plan != nil && !plan.Has(entitlements.MCPServer)) {
		return false
	}
	for _, c := range t.others {
		if !slices.Contains(scopes, c.Key) || (plan != nil && !plan.Has(c.Feature)) {
			return false
		}
	}
	return slices.Contains(scopes, t.Category) && t.Usable(p, plan)
}

// Usable reports whether p may use t on plan without a connected app's
// scopes (the in-panel assistant, which checks entitlements.AIAssistant
// itself): the plan includes the tool's pack, the operation's own feature
// and the tool's (Needs), and the member's role satisfies one of the
// operation's session requirements.
func (t *Tool) Usable(p *principal.Principal, plan *entitlements.Plan) bool {
	if !t.inPlan(plan) {
		return false
	}
	for _, req := range t.security {
		perms, ok := req["session"]
		if ok && len(req) == 1 && p.Has(perms...) {
			return true
		}
	}
	return false
}

// inPlan reports whether plan includes the tool's pack, the operation's
// own feature and the tool's (Needs), whatever the role.
func (t *Tool) inPlan(plan *entitlements.Plan) bool {
	return plan == nil || plan.Has(t.category.Feature) && (t.feature == "" || plan.Has(t.feature)) && (t.Needs == "" || plan.Has(t.Needs))
}

// Permissions lists the permission alternatives of t (for the docs and
// the consent screen).
func (t *Tool) Permissions() [][]string {
	var out [][]string
	for _, req := range t.security {
		if perms, ok := req["session"]; ok && len(req) == 1 {
			out = append(out, slices.Clone(perms))
		}
	}
	return out
}
