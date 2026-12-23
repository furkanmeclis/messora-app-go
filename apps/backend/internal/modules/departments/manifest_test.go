package departments

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"testing"
)

var sixLanguages = []string{"tr", "en", "de", "es", "fr", "it"}

// localeKey matches the locale keys of extension.yaml and privacy.yaml:
// the values of the text fields (name, summary, description, label,
// purpose, location, role, responsibility) and the not_done list.
var (
	textField = regexp.MustCompile(`(?m)\b(?:name|summary|description|label|purpose|location|role|responsibility):\s*([a-z0-9_.]+)\s*(?:[,}]|$)`)
	notDone   = regexp.MustCompile(`not_done:\s*\[([^\]]*)\]`)
	listItem  = regexp.MustCompile(`[a-z0-9_.]+`)
)

// packageKeys are the extensions of the Departmanlar package.
var packageKeys = []string{KeyDepartments, KeyTickets, KeyNotes, KeySLA, KeyMCPDepartments, KeyMCPTickets}

// Every text of the six manifests exists in all six languages, and each
// has a guide in all six.
func TestManifestsDeclareSixLocales(t *testing.T) {
	root := filepath.Join("..", "..", "..", "..", "..", "extensions")
	for _, dir := range packageKeys {
		var keys []string
		for _, file := range []string{"extension.yaml", "privacy.yaml"} {
			raw, err := os.ReadFile(filepath.Join(root, dir, file))
			if err != nil {
				t.Fatalf("%s/%s: %v", dir, file, err)
			}
			for _, m := range textField.FindAllStringSubmatch(string(raw), -1) {
				keys = append(keys, m[1])
			}
			for _, m := range notDone.FindAllStringSubmatch(string(raw), -1) {
				keys = append(keys, listItem.FindAllString(m[1], -1)...)
			}
		}
		if len(keys) < 5 {
			t.Fatalf("%s: only %v", dir, keys)
		}
		for _, lang := range sixLanguages {
			raw, err := os.ReadFile(filepath.Join(root, dir, "locales", lang+".json"))
			if err != nil {
				t.Errorf("%s: %v", dir, err)
				continue
			}
			var texts map[string]string
			if err := json.Unmarshal(raw, &texts); err != nil {
				t.Fatalf("%s/%s: %v", dir, lang, err)
			}
			for _, k := range keys {
				if texts[k] == "" {
					t.Errorf("%s/locales/%s.json lacks %s", dir, lang, k)
				}
			}
			if _, err := os.Stat(filepath.Join(root, dir, "docs", lang, "guide.md")); err != nil {
				t.Errorf("%s: no %s guide", dir, lang)
			}
		}
	}
}
