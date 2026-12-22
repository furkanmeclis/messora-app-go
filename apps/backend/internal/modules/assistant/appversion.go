package assistant

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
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

// clientAppVersion is the version of the mobile app a request comes from,
// and whether it comes from the app at all. The X-App-Version header comes
// first; the app's assistant stream did not send it before 1.0.2, so a
// mobile session without it falls back to the version its device last
// reported (identity keeps mobile_devices.app_version current). The panel
// is not mobile.
func clientAppVersion(ctx context.Context, q *db.Queries, p *principal.Principal) (string, bool, error) {
	v := principal.Meta(ctx).AppVersion
	if p == nil || !p.Mobile() {
		return v, v != "", nil
	}
	if v != "" {
		return v, true, nil
	}
	dev, err := q.GetMobileDevice(ctx, p.DeviceID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", true, nil
	}
	if err != nil {
		return "", true, err
	}
	return dev.AppVersion, true, nil
}

// approvalNeedsUpdate refuses the approval of a FreeOnly call (installing
// an extension accepts its privacy declaration) from a mobile app too old to
// show the declaration; an app whose version is unknown counts as old. The
// panel is never refused.
func approvalNeedsUpdate(version string, mobile bool, tool *mcp.Tool, part *Part) error {
	if tool == nil || !tool.FreeOnly || !mobile {
		return nil
	}
	if version != "" && !mobileapp.Below(version, extensionCardVersion) {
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

// cardMatchesCall reports whether the privacy declaration shown on the
// card (part.Extension) has the version the call accepts (privacy_version).
func cardMatchesCall(part *Part) bool {
	var card struct {
		Privacy *struct {
			Version int64 `json:"version"`
		} `json:"privacy"`
	}
	var call struct {
		PrivacyVersion *int64 `json:"privacy_version"`
	}
	if json.Unmarshal(part.Extension, &card) != nil || json.Unmarshal(part.Args, &call) != nil ||
		card.Privacy == nil || call.PrivacyVersion == nil {
		return false
	}
	return card.Privacy.Version == *call.PrivacyVersion
}
