package mcp

import (
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// A tool added to a pack needs a Level of its own: a connection approved
// before it does not get it. testdata/tools_level_1.txt lists the tools from
// before levels; it never grows.
func TestNewToolsNeedANewApproval(t *testing.T) {
	raw, err := os.ReadFile("testdata/tools_level_1.txt")
	if err != nil {
		t.Fatal(err)
	}
	first := strings.Fields(string(raw))
	for _, tool := range catalogue(t).Tools() {
		switch {
		case tool.Level > ToolsLevel:
			t.Errorf("%s: Level %d, but ToolsLevel is %d", tool.Name, tool.Level, ToolsLevel)
		case tool.Level <= 1 && !slices.Contains(first, tool.Name):
			t.Errorf("%s is new: give it Level %d or higher, and raise ToolsLevel when the last level is released", tool.Name, max(ToolsLevel, 2))
		}
	}
}

// The level a connection's member approved bounds its tools; the in-panel
// assistant, which asks the member each time, has no level.
func TestConnectionKeepsItsToolsLevel(t *testing.T) {
	tool, _ := catalogue(t).Tool("list_tags")
	added := *tool
	added.Level = 2
	plan := entitlements.Default()
	p := &principal.Principal{Kind: principal.KindUser, Permissions: []string{"contacts.read"}}
	sess := func(level int64) *callSession {
		return &callSession{p: p, plan: &plan, scopes: CategoryKeys(), level: level}
	}
	if !sess(1).allows(tool) || !sess(2).allows(tool) || !sess(0).allows(tool) {
		t.Error("a first-level tool is every connection's")
	}
	if sess(1).allows(&added) || sess(0).allows(&added) {
		t.Error("an earlier connection got a new tool by itself")
	}
	if !sess(2).allows(&added) {
		t.Error("a connection approved again does not get the new tool")
	}
	if !added.Usable(p, &plan) {
		t.Error("the assistant does not offer the new tool")
	}
}
