package entitlements

import (
	"maps"
	"os"
	"regexp"
	"strings"
	"testing"
)

// The panel keeps its own copy of ExtensionOf (EXTENSION_OF in
// apps/web/src/lib/feature-gates.ts: which locks point to the Market).
// It must name the same features and extensions.
func TestWebExtensionOfMatches(t *testing.T) {
	src, err := os.ReadFile("../../../../web/src/lib/feature-gates.ts")
	if err != nil {
		t.Fatal(err)
	}
	body := string(src)
	start := strings.Index(body, "export const EXTENSION_OF")
	if start < 0 {
		t.Fatal("EXTENSION_OF not found in feature-gates.ts")
	}
	end := strings.Index(body[start:], "\n};")
	if end < 0 {
		t.Fatal("EXTENSION_OF has no end")
	}
	web := map[string]string{}
	for _, m := range regexp.MustCompile(`(?m)^\s+([a-z_]+): '([a-z0-9-]+)',`).FindAllStringSubmatch(body[start:start+end], -1) {
		web[m[1]] = m[2]
	}
	want := map[string]string{}
	for f, ext := range ExtensionOf {
		want[string(f)] = ext
	}
	if !maps.Equal(web, want) {
		t.Fatalf("web EXTENSION_OF %v\nGo ExtensionOf %v", web, want)
	}
}
