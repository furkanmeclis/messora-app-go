package extensions

import (
	"context"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// kindContent is a content pack's kind.
const kindContent = "content"

// assistantSkips reports whether the in-panel assistant must not see an
// extension of kind that requires requires: a content pack an extension
// it requires is not installed and active for (owner's answer O-1,
// 2026-12-22). The assistant then neither suggests nor installs it; the
// Market lists it for members as before. A plan without the extension
// system skips nothing.
func assistantSkips(plan entitlements.Plan, kind string, requires []string) bool {
	return kind == kindContent && len(plan.InactiveRequires(requires)) > 0
}

// forAssistant reports whether ctx is a tool call of the in-panel
// assistant.
func forAssistant(ctx context.Context) bool {
	p := principal.From(ctx)
	return p != nil && p.Assistant != nil
}

// hidesFromAssistant is assistantSkips for the workspace w. When its plan
// could not be read, a content pack that requires anything is left out:
// the assistant may not suggest what may not work.
func (w workspace) hidesFromAssistant(kind string, requires []string) bool {
	if kind != kindContent || len(requires) == 0 {
		return false
	}
	return w.fallback || assistantSkips(w.plan, kind, requires)
}
