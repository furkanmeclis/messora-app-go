package automation

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

// Store app 1.0.1 may still install a preset from a cached list: the
// former endpoint answers 409 PRESETS_MOVED in the caller's language.
func TestInstallAutomationPresetMoved(t *testing.T) {
	cases := map[string]string{
		"":               "Market",
		"en-US":          "Ready automations",
		"tr-TR,tr;q=0.9": "Hazır otomasyonlar",
		"de":             "Fertige Automationen",
		"fr-FR":          "Automatisations prêtes",
		"it":             "Automazioni pronte",
		"es-ES":          "Automatizaciones listas",
		"ja":             "Ready automations",
	}
	for lang, want := range cases {
		r := httptest.NewRequest(http.MethodPost, "/api/v1/automations/presets/welcome/install?lang=tr", strings.NewReader(`{"name":"x"}`))
		if lang != "" {
			r.Header.Set("Accept-Language", lang)
		}
		w := httptest.NewRecorder()
		(&Handler{}).InstallAutomationPreset(w, r, "welcome", api.InstallAutomationPresetParams{})
		if w.Code != http.StatusConflict {
			t.Fatalf("%q: status %d", lang, w.Code)
		}
		var body struct {
			Error struct{ Code, Message string } `json:"error"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if body.Error.Code != "PRESETS_MOVED" || !strings.Contains(body.Error.Message, want) {
			t.Fatalf("%q: %+v", lang, body.Error)
		}
	}
}
