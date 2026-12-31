package mcp

import (
	"slices"
	"sort"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

// mcpExcludedTags are OpenAPI tags with tenant operations that have no MCP
// tool, each with the reason. A new module's tag fails
// TestEveryTenantTagHasAPackOrAReason until it gets a pack (see docs/MCP.md,
// "Adding a module") or an entry here.
var mcpExcludedTags = map[string]string{
	"stores":            "customers' orders stay in the panel and the public API; giving them to connected AI apps is a decision of its own",
	"api-keys":          "API keys are credentials; never a tool.",
	"assistant":         "The in-panel assistant's own threads and approvals.",
	"audit":             "Audit log and security reads stay with the owner in the panel.",
	"iys":               "İYS credentials, reporting approvals and enforcement are a person's decision.",
	"knowledge":         "What the company's AI answers from is chosen by a person in the panel.",
	"auth":              "Sign-in, sessions and two-factor: security, never a tool.",
	"clickfix":          "Which numbers another company's platform may use, and who answers on them, is a person's decision.",
	"billing":           "Plan, payments and checkout stay with people.",
	"mcp":               "Managing connected apps and their consent is a person's decision.",
	"mobile":            "Mobile app sign-in, devices and widgets; app-only endpoints.",
	"partner-credits":   "Partner API; credit grants and adjustments are never a tool (partner ruling).",
	"partner-customers": "Partner API; only the usage report is a tool (partner ruling).",
	"partner-messages":  "Partner API; only the usage report is a tool (partner ruling).",
	"partner-numbers":   "Partner API; only the usage report is a tool (partner ruling).",
	"partner-opt-outs":  "Partner API; only the usage report is a tool (partner ruling).",
	"partner-settings":  "Partner API; only the usage report is a tool (partner ruling).",
	"partner-templates": "Partner API; only the usage report is a tool (partner ruling).",
	"partner-webhooks":  "Partner API; only the usage report is a tool (partner ruling).",
	"realtime":          "Live update tokens for the panel; not data.",
	"roles":             "Roles and permissions are never a tool.",
	"users":             "Members and invitations are never a tool.",
}

// tenantTags returns, per first tag, the operation ids of the tenant
// operations: a member's session can call them and they are not platform
// admin operations.
func tenantTags(t *testing.T) map[string][]string {
	t.Helper()
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	out := map[string][]string{}
	for path, item := range spec.Paths.Map() {
		if path == "/platform" || strings.HasPrefix(path, "/platform/") {
			continue
		}
		for _, op := range item.Operations() {
			if len(op.Tags) == 0 || op.OperationID == "" {
				continue
			}
			tool := &Tool{}
			if op.Security != nil {
				tool.security = *op.Security
			}
			if len(tool.Permissions()) == 0 {
				continue // public, panel-only or key-only
			}
			out[op.Tags[0]] = append(out[op.Tags[0]], op.OperationID)
		}
	}
	return out
}

// Every tag with tenant operations has at least one tool, or an entry in
// mcpExcludedTags saying why not.
func TestEveryTenantTagHasAPackOrAReason(t *testing.T) {
	covered := map[string]bool{}
	for _, tool := range catalogue(t).Tools() {
		covered[strings.ToLower(tool.Op)] = true
	}
	tags := tenantTags(t)
	var missing []string
	for tag, ops := range tags {
		if _, ok := mcpExcludedTags[tag]; ok {
			continue
		}
		if !slices.ContainsFunc(ops, func(o string) bool { return covered[strings.ToLower(o)] }) {
			missing = append(missing, tag)
		}
	}
	sort.Strings(missing)
	if len(missing) > 0 {
		t.Errorf("tags with tenant operations and no MCP tool: %v\nadd a tool to a pack, or the tag to mcpExcludedTags with a reason", missing)
	}
}

// Exclusions are honest: each has a reason, names a tag that still has
// tenant operations, and has no tool (then it is not excluded).
func TestMCPExcludedTagsAreReal(t *testing.T) {
	covered := map[string]bool{}
	for _, tool := range catalogue(t).Tools() {
		covered[strings.ToLower(tool.Op)] = true
	}
	tags := tenantTags(t)
	for tag, reason := range mcpExcludedTags {
		if len(strings.TrimSpace(reason)) < 10 {
			t.Errorf("%s: give a reason", tag)
		}
		ops, ok := tags[tag]
		if !ok {
			t.Errorf("%s: no tenant operations with this tag any more; remove the entry", tag)
			continue
		}
		if slices.ContainsFunc(ops, func(o string) bool { return covered[strings.ToLower(o)] }) {
			t.Errorf("%s: has a tool now; remove the entry", tag)
		}
	}
}
