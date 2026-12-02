package apidocs

import "strings"

// metaExample is the response envelope's meta in samples (the Meta schema
// itself carries no example: the mobile subset shares it).
var metaExample = map[string]any{"request_id": "019a8c2e-4f1b-7fff-9c3d-5e7a1000ffff"}

// addExamples gives each JSON request body and success response of op that
// has no example of its own one built from its schema's examples, e.g. a
// response envelope {"data": <the schema's example>, "meta": {…}}. The
// reference shows media examples as the request and response samples;
// without one it would invent placeholder values from the types.
func addExamples(d Doc, op map[string]any) {
	media := func(content any) {
		for mt, raw := range asMap(content) {
			m := asMap(raw)
			if !isJSON(mt) || m == nil || m["example"] != nil || len(asMap(m["examples"])) > 0 {
				continue
			}
			if ex, ok := sample(d, m["schema"], 0); ok {
				m["example"] = ex
			}
		}
	}
	if body := asMap(op["requestBody"]); body != nil && body["$ref"] == nil {
		media(body["content"])
	}
	for code, raw := range asMap(op["responses"]) {
		if r := asMap(raw); r != nil && r["$ref"] == nil && strings.HasPrefix(code, "2") {
			media(r["content"])
		}
	}
}

// sample builds a value for schema from the examples it and its parts
// carry. An object needs a value for each required property (optional ones
// without an example are left out); ok is false when one is missing.
func sample(d Doc, schema any, depth int) (any, bool) {
	if depth > 12 {
		return nil, false
	}
	if ref, _ := asMap(schema)["$ref"].(string); ref == "#/components/schemas/Meta" {
		return metaExample, true
	}
	s := resolve(d, schema)
	if s == nil {
		return nil, false
	}
	if ex, ok := s["example"]; ok {
		return ex, true
	}
	if list := asList(s["examples"]); len(list) > 0 {
		return list[0], true
	}
	if props := asMap(s["properties"]); props != nil {
		required := map[string]bool{}
		for _, r := range asStrings(s["required"]) {
			required[r] = true
		}
		out := map[string]any{}
		for name, p := range props {
			v, ok := sample(d, p, depth+1)
			if ok {
				out[name] = v
			} else if required[name] {
				return nil, false
			}
		}
		if len(out) == 0 {
			return nil, false
		}
		return out, true
	}
	if items, ok := s["items"]; ok {
		if v, ok := sample(d, items, depth+1); ok {
			return []any{v}, true
		}
		return nil, false
	}
	for _, k := range []string{"oneOf", "anyOf"} {
		for _, x := range asList(s[k]) {
			if v, ok := sample(d, x, depth+1); ok {
				return v, true
			}
		}
	}
	if list := asList(s["allOf"]); len(list) == 1 {
		return sample(d, list[0], depth+1)
	}
	if enum := asList(s["enum"]); len(enum) > 0 {
		return enum[0], true
	}
	return nil, false
}
