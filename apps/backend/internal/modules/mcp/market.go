package mcp

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/builtin"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Preparation is what a call needs before it runs, or before the in-panel
// assistant asks the member to approve it.
type Preparation struct {
	// Refusal is the call's answer when it must not run at all (it did
	// not: Status 0).
	Refusal *Outcome
	// Extension is the extension a call installs (key, name, version and
	// the privacy declaration in the call's language): the approval card
	// shows it, and approving accepts it.
	Extension json.RawMessage
	// People is how many people the call reaches, nil for a tool that does
	// not count them (people.go).
	People *People
	// Cost is what Meta is estimated to charge, nil for a tool that starts
	// no campaign.
	Cost *Cost
}

// extensionTool reads an extension as the member (GET /extensions/{key}).
var extensionTool = &Tool{Method: "GET", Path: "/extensions/{extensionKey}", pathParams: []string{"extensionKey"},
	queryParams: []string{"lang"}}

// CodeRequiresInactive refuses installing a content pack while an
// extension it requires is not installed and active in the workspace
// (owner's answer O-1, 2026-12-22). Its details name the extensions
// (missing), their states (state: key → state) and the first one's Market
// page (market_url).
const CodeRequiresInactive = "REQUIRES_INACTIVE"

// Prepare checks a call before it runs. A FreeOnly tool reads the
// extension as the member: a built-in one (Public API, MCP and its packs,
// the assistant) is refused with MARKET_ONLY, a paid one with
// PAID_EXTENSION and any other kind than a content pack with MARKET_ONLY,
// all with the Market's link (tools install free content only; preflight
// F-07, owner's answer O-1). A content pack an extension it requires is
// not active for is refused with REQUIRES_INACTIVE. A ready one comes back
// with its privacy declaration. Tools that reach many people come back with
// their number.
func (s *Service) Prepare(ctx context.Context, t *Tool, args map[string]any) Preparation {
	if !t.FreeOnly {
		return Preparation{People: s.peopleOf(ctx, t, args), Cost: s.costOf(ctx, t, args)}
	}
	key, _ := args["extensionKey"].(string)
	query := map[string]any{"extensionKey": key}
	if l, ok := args["lang"]; ok {
		query["lang"] = l
	}
	out := s.Invoke(ctx, extensionTool, query)
	if out.IsError {
		out.Status = 0
		return Preparation{Refusal: &out}
	}
	var ext extensionInfo
	if raw, ok := out.Structured["data"].(json.RawMessage); !ok || json.Unmarshal(raw, &ext) != nil || ext.Key == "" {
		r := errorOutcome(0, "EXTENSION_UNREADABLE", "The extension could not be read: try again", nil)
		return Preparation{Refusal: &r}
	}
	if builtin.Is(ext.Key) {
		link := s.panelLink(ctx, "/market/"+url.PathEscape(ext.Key))
		r := errorOutcome(0, "MARKET_ONLY", ext.Name+" is a built-in extension: only a member installs it, in the Market: "+link,
			map[string]any{"market_url": link})
		return Preparation{Refusal: &r}
	}
	if !ext.Free {
		link := s.panelLink(ctx, "/market/"+url.PathEscape(ext.Key))
		r := errorOutcome(0, "PAID_EXTENSION", ext.Name+" is a paid extension: tools install free extensions only. "+
			"A member installs it in the Market: "+link, map[string]any{"market_url": link})
		return Preparation{Refusal: &r}
	}
	if ext.Kind != kindContent {
		link := s.panelLink(ctx, "/market/"+url.PathEscape(ext.Key))
		r := errorOutcome(0, "MARKET_ONLY", ext.Name+" is not a content pack: only a member installs it, in the Market: "+link,
			map[string]any{"market_url": link})
		return Preparation{Refusal: &r}
	}
	if r := s.requiresInactive(ctx, ext.Name, ext.Offer.Requires); r != nil {
		return Preparation{Refusal: r}
	}
	notice, _ := json.Marshal(map[string]any{"key": ext.Key, "name": ext.Name, "version": ext.Version, "privacy": ext.Privacy,
		"market_url": s.panelLink(ctx, "/market/"+url.PathEscape(ext.Key))})
	return Preparation{Extension: notice}
}

// kindContent is a content pack's kind: the only one tools install.
const kindContent = "content"

// extensionInfo is what Prepare and unreadyPack read of an extension
// (GET /extensions/{key}).
type extensionInfo struct {
	Key     string          `json:"key"`
	Name    string          `json:"name"`
	Version string          `json:"version"`
	Kind    string          `json:"kind"`
	Free    bool            `json:"free"`
	Privacy json.RawMessage `json:"privacy"`
	Offer   struct {
		Requires []string `json:"requires"`
	} `json:"offer"`
}

// getExtensionTool is the tool that reads one extension.
const getExtensionTool = "get_extension"

// unreadyPack is get_extension's answer for the in-panel assistant when
// data is a content pack an extension it requires is not active for:
// REQUIRES_INACTIVE, as the assistant's listing and search leave it out
// (owner's answer O-1). nil otherwise.
func (s *Service) unreadyPack(ctx context.Context, t *Tool, data json.RawMessage) *Outcome {
	if t.Name != getExtensionTool {
		return nil
	}
	if p := principal.From(ctx); p == nil || p.Assistant == nil {
		return nil
	}
	var ext extensionInfo
	if json.Unmarshal(data, &ext) != nil || ext.Kind != kindContent {
		return nil
	}
	return s.requiresInactive(ctx, ext.Name, ext.Offer.Requires)
}

// withoutIcons is the Market's answer without the extensions' icons: an
// SVG's source says nothing to a model, and the in-panel assistant's
// results are short enough that the icons cut the end off the list.
func withoutIcons(data json.RawMessage) json.RawMessage {
	const icon = "icon_svg"
	var list []map[string]json.RawMessage
	if json.Unmarshal(data, &list) == nil {
		for _, x := range list {
			delete(x, icon)
		}
		out, _ := json.Marshal(list)
		return out
	}
	var one map[string]json.RawMessage
	if json.Unmarshal(data, &one) != nil {
		return data
	}
	if _, ok := one[icon]; !ok {
		return data
	}
	delete(one, icon)
	out, _ := json.Marshal(one)
	return out
}

// requiresInactive refuses a content pack while an extension it requires
// is not active in the workspace: the assistant installs only packs that
// work at once. A plan that cannot be read refuses too.
func (s *Service) requiresInactive(ctx context.Context, name string, requires []string) *Outcome {
	if len(requires) == 0 {
		return nil
	}
	plan, err := entitlements.For(ctx, s.o.Plans)
	if err != nil {
		r := errorOutcome(0, "EXTENSION_UNREADABLE", "The workspace's extensions could not be read: try again", nil)
		return &r
	}
	inactive := plan.InactiveRequires(requires)
	if len(inactive) == 0 {
		return nil
	}
	missing, states := make([]string, 0, len(inactive)), make(map[string]string, len(inactive))
	for _, r := range inactive {
		missing = append(missing, r.Key)
		states[r.Key] = string(r.State)
	}
	link := s.panelLink(ctx, "/market/"+url.PathEscape(missing[0]))
	r := errorOutcome(0, CodeRequiresInactive, name+" needs "+strings.Join(missing, ", ")+" installed and active first: "+
		"a member sets it up in the Market: "+link, map[string]any{"missing": missing, "state": states, "market_url": link})
	return &r
}

// panelLink is path in the panel at the request's host; at the shared app
// host it names the workspace. Without a host (tests) it is the path.
func (s *Service) panelLink(ctx context.Context, path string) string {
	host := tenant.RequestHostOf(ctx)
	if host == "" {
		return path
	}
	origin := s.o.Hosts.URL(host)
	if strings.HasPrefix(origin, "://") {
		return path
	}
	if tenant.HostKindOf(ctx) == tenant.HostShared {
		path += "?workspace=" + tenant.ID(ctx).String()
	}
	return origin + path
}
