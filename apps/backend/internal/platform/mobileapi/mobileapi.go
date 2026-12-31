// Package mobileapi derives the mobile app's OpenAPI document
// (apps/mobile/openapi.yaml) from the full spec (packages/openapi/openapi.yaml): only the
// operations marked "x-mobile: true" and what they reach (schemas,
// parameters, responses, request bodies, headers, security schemes and
// tags). The output is sorted and stable, so a change to an operation
// outside the subset produces no diff (docs/MOBILE.md).
//
// Lint keeps the marker honest: a mobile operation is one a member's
// mobile session can call (the session scheme alone, or the mobile
// sign-in scheme) or anyone (public), never billing, platform administration or an
// operation only API keys or the panel may call.
package mobileapi

import (
	"bytes"
	"fmt"
	"slices"
	"strings"

	"go.yaml.in/yaml/v4"
)

// Extension marks an operation of the mobile subset.
const Extension = "x-mobile"

// Security schemes a mobile operation may rely on alone.
const (
	SchemeSession = "session"
	SchemeMobile  = "mobile"
)

// Header starts the generated document.
const Header = "# Generated from packages/openapi/openapi.yaml by `make mobile-api` (apps/backend/internal/platform/mobileapi).\n" +
	"# Do not edit: mark operations with x-mobile: true in packages/openapi/openapi.yaml instead.\n"

var methods = []string{"get", "put", "post", "delete", "options", "head", "patch", "trace"}

// Doc is a decoded OpenAPI document.
type Doc = map[string]any

// Load decodes a YAML (or JSON) OpenAPI document.
func Load(raw []byte) (Doc, error) {
	var d Doc
	if err := yaml.Unmarshal(raw, &d); err != nil {
		return nil, fmt.Errorf("mobileapi: decode spec: %w", err)
	}
	if d == nil {
		return nil, fmt.Errorf("mobileapi: empty spec")
	}
	return d, nil
}

// Operation is one operation of the document.
type Operation struct {
	Path, Method string
	Op           map[string]any
}

// Operations lists the document's operations in path, then method order.
func Operations(d Doc) []Operation {
	paths := asMap(d["paths"])
	keys := sortedKeys(paths)
	var out []Operation
	for _, p := range keys {
		item := asMap(paths[p])
		for _, m := range methods {
			if op := asMap(item[m]); op != nil {
				out = append(out, Operation{Path: p, Method: m, Op: op})
			}
		}
	}
	return out
}

// Marked reports whether op is in the mobile subset.
func Marked(op map[string]any) bool {
	v, _ := op[Extension].(bool)
	return v
}

// Eligible returns why the operation cannot be part of the mobile subset,
// or "" when it can: billing (the billing tag or a /billing path) and
// platform administration (/platform/) never are (billing includes the
// plan pages), and it needs an
// alternative of its security requirement that a mobile client meets on
// its own (the session scheme, or the mobile sign-in scheme), or be
// public (security: []).
func Eligible(path string, op map[string]any) string {
	switch {
	case strings.HasPrefix(path, "/platform/"):
		return "platform administration is not part of the mobile app"
	case isBilling(path, op):
		return "billing is not part of the mobile app"
	}
	if sec, ok := op["security"]; ok && sec != nil && len(asList(sec)) == 0 {
		return "" // public: anyone may call it (the service status)
	}
	for _, req := range asList(op["security"]) {
		r := asMap(req)
		if len(r) != 1 {
			continue
		}
		if _, ok := r[SchemeSession]; ok {
			return ""
		}
		if _, ok := r[SchemeMobile]; ok {
			return ""
		}
	}
	return "no security alternative a mobile client meets alone (session or mobile)"
}

// isBilling reports billing operations: the billing tag, /billing and the
// plan pages (/plan: the plan, the catalogue, change requests; /plans: the
// public price list).
func isBilling(path string, op map[string]any) bool {
	for _, prefix := range []string{"/billing", "/plan", "/plans"} {
		if path == prefix || strings.HasPrefix(path, prefix+"/") {
			return true
		}
	}
	return slices.Contains(asStrings(op["tags"]), "billing")
}

// Lint returns one line per marked operation that may not be in the
// subset, and per use of the mobile scheme outside it.
func Lint(d Doc) []string {
	var out []string
	for _, o := range Operations(d) {
		name := strings.ToUpper(o.Method) + " " + o.Path
		if v, ok := o.Op[Extension]; ok && v != true {
			out = append(out, fmt.Sprintf("%s: %s must be true when present", name, Extension))
			continue
		}
		if usesScheme(o.Op, SchemeMobile) && (!Marked(o.Op) || !strings.HasPrefix(o.Path, "/mobile/")) {
			out = append(out, name+": the mobile scheme belongs to /mobile/ operations marked "+Extension)
		}
		if !Marked(o.Op) {
			continue
		}
		if why := Eligible(o.Path, o.Op); why != "" {
			out = append(out, name+": "+why)
		}
	}
	return out
}

func usesScheme(op map[string]any, scheme string) bool {
	for _, req := range asList(op["security"]) {
		if _, ok := asMap(req)[scheme]; ok {
			return true
		}
	}
	return false
}

// Generate builds the mobile document from the full spec. It fails when
// Lint finds a problem.
func Generate(raw []byte) ([]byte, error) {
	full, err := Load(raw)
	if err != nil {
		return nil, err
	}
	if problems := Lint(full); len(problems) > 0 {
		return nil, fmt.Errorf("mobileapi: %d problems:\n  %s", len(problems), strings.Join(problems, "\n  "))
	}
	dropProperties(full)
	sub, err := Subset(full)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	buf.WriteString(Header)
	enc := yaml.NewEncoder(&buf)
	enc.SetIndent(2)
	if err := enc.Encode(sub); err != nil {
		return nil, fmt.Errorf("mobileapi: encode: %w", err)
	}
	if err := enc.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// Subset returns the marked operations of full with what they reference.
func Subset(full Doc) (Doc, error) {
	paths := Doc{}
	schemes := map[string]bool{}
	tags := map[string]bool{}
	refs := newRefSet()
	srcPaths := asMap(full["paths"])
	for _, p := range sortedKeys(srcPaths) {
		item := asMap(srcPaths[p])
		kept := Doc{}
		for _, m := range methods {
			op := asMap(item[m])
			if op == nil || !Marked(op) {
				continue
			}
			kept[m] = op
			for _, req := range asList(op["security"]) {
				for s := range asMap(req) {
					schemes[s] = true
				}
			}
			for _, t := range asStrings(op["tags"]) {
				tags[t] = true
			}
		}
		if len(kept) == 0 {
			continue
		}
		// Path-level fields (parameters, summary) apply to every operation.
		for k, v := range item {
			if !slices.Contains(methods, k) {
				kept[k] = v
			}
		}
		paths[p] = kept
		refs.walk(kept)
	}
	comps := asMap(full["components"])
	if err := refs.close(comps); err != nil {
		return nil, err
	}

	out := Doc{"paths": paths}
	for _, k := range []string{"openapi", "info", "servers", "jsonSchemaDialect"} {
		if v, ok := full[k]; ok {
			out[k] = v
		}
	}
	if info := asMap(out["info"]); info != nil {
		cp := Doc{}
		for k, v := range info {
			cp[k] = v
		}
		cp["title"] = "Messora mobile API"
		cp["description"] = "The operations of the Messora API that the mobile app uses (x-mobile: true in packages/openapi/openapi.yaml), " +
			"with the components they reach. Generated by `make mobile-api`; see docs/MOBILE.md."
		out["info"] = cp
	}
	var keptTags []any
	for _, t := range asList(full["tags"]) {
		if name, _ := asMap(t)["name"].(string); tags[name] {
			keptTags = append(keptTags, t)
		}
	}
	if len(keptTags) > 0 {
		out["tags"] = keptTags
	}
	newComps := Doc{}
	for kind, names := range refs.byKind {
		src := asMap(comps[kind])
		dst := Doc{}
		for name := range names {
			dst[name] = src[name]
		}
		newComps[kind] = dst
	}
	if len(schemes) > 0 {
		src := asMap(comps["securitySchemes"])
		dst := Doc{}
		for s := range schemes {
			if v, ok := src[s]; ok {
				dst[s] = v
			}
		}
		newComps["securitySchemes"] = dst
	}
	if len(newComps) > 0 {
		out["components"] = newComps
	}
	return out, nil
}

// dropProperties removes the schema properties marked x-mobile: false: what
// the mobile app does not use (it ignores fields it does not know).
func dropProperties(v any) {
	switch t := v.(type) {
	case map[string]any:
		if props := asMap(t["properties"]); props != nil {
			for _, k := range sortedKeys(props) {
				if keep, ok := asMap(props[k])[Extension].(bool); ok && !keep {
					delete(props, k)
				}
			}
		}
		for _, k := range sortedKeys(t) {
			dropProperties(t[k])
		}
	case []any:
		for _, e := range t {
			dropProperties(e)
		}
	}
}

// refSet collects the components a document part references, transitively.
type refSet struct {
	byKind  map[string]map[string]bool
	pending [][2]string
}

func newRefSet() *refSet { return &refSet{byKind: map[string]map[string]bool{}} }

func (r *refSet) walk(v any) {
	switch t := v.(type) {
	case map[string]any:
		if ref, ok := t["$ref"].(string); ok {
			r.add(ref)
		}
		for _, k := range sortedKeys(t) {
			r.walk(t[k])
		}
	case []any:
		for _, e := range t {
			r.walk(e)
		}
	}
}

func (r *refSet) add(ref string) {
	rest, ok := strings.CutPrefix(ref, "#/components/")
	if !ok {
		return
	}
	kind, name, ok := strings.Cut(rest, "/")
	if !ok {
		return
	}
	name = strings.ReplaceAll(strings.ReplaceAll(name, "~1", "/"), "~0", "~")
	if r.byKind[kind] == nil {
		r.byKind[kind] = map[string]bool{}
	}
	if r.byKind[kind][name] {
		return
	}
	r.byKind[kind][name] = true
	r.pending = append(r.pending, [2]string{kind, name})
}

// close follows the references of every collected component.
func (r *refSet) close(comps Doc) error {
	for len(r.pending) > 0 {
		next := r.pending[0]
		r.pending = r.pending[1:]
		v, ok := asMap(comps[next[0]])[next[1]]
		if !ok {
			return fmt.Errorf("mobileapi: unresolved reference #/components/%s/%s", next[0], next[1])
		}
		r.walk(v)
	}
	return nil
}

func sortedKeys(m map[string]any) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	return keys
}

func asMap(v any) map[string]any {
	m, _ := v.(map[string]any)
	return m
}

func asList(v any) []any {
	l, _ := v.([]any)
	return l
}

func asStrings(v any) []string {
	var out []string
	for _, e := range asList(v) {
		if s, ok := e.(string); ok {
			out = append(out, s)
		}
	}
	return out
}
