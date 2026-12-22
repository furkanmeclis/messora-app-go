package automation

import (
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ListAutomationPresets implements api.ServerInterface. The ready
// automations are content packs of the Market now (extensions/automation-*,
// category automation-recipes); the list stays, always empty, for store
// app 1.0.1, which shows its empty state instead of failing.
func (h *Handler) ListAutomationPresets(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, r, http.StatusOK, []api.AutomationPreset{})
}

// presetsMoved is the message of PRESETS_MOVED per language; the names
// follow the Market's own wording (its title and the category).
var presetsMoved = map[string]string{
	"en": "Ready automations have moved to the Market. Install them from Market › Ready automations.",
	"tr": "Hazır otomasyonlar Market'e taşındı. Market › Hazır otomasyonlar bölümünden kurabilirsiniz.",
	"de": "Fertige Automationen sind jetzt im Markt. Installieren Sie sie unter Markt › Fertige Automationen.",
	"fr": "Les automatisations prêtes sont désormais dans le Marché. Installez-les depuis Marché › Automatisations prêtes.",
	"it": "Le automazioni pronte sono ora nel Market. Installale da Market › Automazioni pronte.",
	"es": "Las automatizaciones listas ahora están en el Mercado. Instálalas desde Mercado › Automatizaciones listas.",
}

// InstallAutomationPreset implements api.ServerInterface. The former
// install of a ready-made automation is gone (the presets are Market
// content packs); store app 1.0.1 may still call it from a cached list,
// so it answers 409 PRESETS_MOVED (store app 1.0.1 shows the server text only for 409 and 422) with a message the user can act on.
func (h *Handler) InstallAutomationPreset(w http.ResponseWriter, r *http.Request, _ string, _ api.InstallAutomationPresetParams) {
	msg := presetsMoved[templates.SupportLocale(r.Header.Get("Accept-Language"))]
	if msg == "" {
		msg = presetsMoved["en"]
	}
	h.fail(w, r, &apperr.Error{Status: http.StatusConflict, Code: "PRESETS_MOVED", Message: msg})
}
