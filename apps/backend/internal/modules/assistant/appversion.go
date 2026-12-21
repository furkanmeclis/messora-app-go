package assistant

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mobileapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// extensionCardVersion is the first mobile app version whose approval card
// shows an extension's privacy declaration (AssistantPart.extension). The
// store app 1.0.1 was built before the field existed and shows only the
// tool's name, so the next native version is the first that can approve an
// install. The app sends its native version (X-App-Version), which an
// over-the-air update does not change: a 1.0.1 build with newer JavaScript
// is still refused, which is safe.
const extensionCardVersion = "1.0.2"

// approvalNeedsUpdate refuses the approval of a FreeOnly call (installing
// an extension accepts its privacy declaration) from a mobile app too old to
// show the declaration. The panel sends no app version and is never refused.
func approvalNeedsUpdate(ctx context.Context, tool *mcp.Tool, part *Part) error {
	if tool == nil || !tool.FreeOnly {
		return nil
	}
	v := principal.Meta(ctx).AppVersion
	if v == "" || !mobileapp.Below(v, extensionCardVersion) {
		return nil
	}
	var ext struct {
		MarketURL string `json:"market_url"`
	}
	_ = json.Unmarshal(part.Extension, &ext)
	msg := "Update the app to read this extension's privacy declaration before installing it, or install it in the Market"
	if ext.MarketURL != "" {
		msg += ": " + ext.MarketURL
	}
	return &apperr.Error{Status: http.StatusConflict, Code: "UPDATE_REQUIRED", Message: msg,
		Details: []apperr.Detail{{Field: "market_url", Code: "market_url", Message: ext.MarketURL}}}
}
