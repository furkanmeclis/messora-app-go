package iys

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// repoRoot is the repository root, seen from this package.
const repoRoot = "../../../../.."

// forbiddenPhrases would promise compliance or legal safety; the texts say
// what is checked and that the business stays responsible (docs/IYS.md).
var forbiddenPhrases = []string{
	// tr
	"uyumlu hale", "yasal olarak güvende", "i̇ys uyumlusunuz", "iys uyumlusunuz", "tamamen uyumlu", "uyumluluğu garanti",
	// en
	"you are compliant", "you're compliant", "fully compliant", "guarantees compliance", "guarantee compliance", "legally safe",
	// de
	"sind konform", "vollständig konform", "garantiert die einhaltung", "rechtlich sicher",
	// fr
	"vous êtes conforme", "entièrement conforme", "garantit la conformité", "juridiquement sûr",
	// it
	"siete conformi", "sei conforme", "completamente conforme", "garantisce la conformità", "legalmente sicuro",
	// es
	"usted cumple", "eres conforme", "totalmente conforme", "garantiza el cumplimiento", "legalmente seguro",
}

func TestNoCompliancePromise(t *testing.T) {
	var files []string
	for _, pattern := range []string{
		"extensions/iys/locales/*.json",
		"extensions/iys/docs/*/guide.md",
		"apps/web/src/i18n/messages/*/iys.ts",
		"apps/mobile/src/i18n/messages/*/iys.ts",
	} {
		m, err := filepath.Glob(filepath.Join(repoRoot, pattern))
		if err != nil {
			t.Fatal(err)
		}
		files = append(files, m...)
	}
	if len(files) < 12 {
		t.Fatalf("found %d İYS text files, want at least the six locales and six guides", len(files))
	}
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		text := strings.ToLower(string(b))
		for _, p := range forbiddenPhrases {
			if strings.Contains(text, p) {
				t.Errorf("%s promises compliance: %q", f, p)
			}
		}
	}
}
