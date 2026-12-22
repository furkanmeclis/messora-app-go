package mcp

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// The MCP endpoint's refusal names EXTENSION_NOT_ACTIVE and the state when
// the mcp extension is not active, and FEATURE_NOT_IN_PLAN for a plan
// without the extension system.
func TestMCPDenialNamesTheExtension(t *testing.T) {
	ext := entitlements.Default()
	ext.Extensions = map[string]entitlements.ExtState{}
	if d := denial(ext.Require(entitlements.MCPServer)); !strings.Contains(d, entitlements.CodeExtensionNotActive) || !strings.Contains(d, "not_installed") {
		t.Fatalf("extension: %s", d)
	}
	old := entitlements.Default()
	old.Features[entitlements.MCPServer] = false
	if d := denial(old.Require(entitlements.MCPServer)); !strings.Contains(d, entitlements.CodeFeatureNotInPlan) {
		t.Fatalf("feature: %s", d)
	}
}
