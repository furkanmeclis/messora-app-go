package automation

import (
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// ListAutomationPresets implements api.ServerInterface. The ready
// automations are content packs of the Market now (extensions/automation-*,
// category automation-recipes); the list stays, always empty, for store
// app 1.0.1, which shows its empty state instead of failing.
func (h *Handler) ListAutomationPresets(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, r, http.StatusOK, []api.AutomationPreset{})
}
