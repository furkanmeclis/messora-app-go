// Package builtin holds the built-in extensions: the modules sold as
// add-ons whose code is the main app's own (runtime: builtin in
// extensions/<key>/extension.yaml: Public API, Webhook, AI agents, MCP and
// its packs, the AI assistant). The main app publishes them itself, live,
// so a missing or failed extensions service never switches them off
// (docs/superpowers/specs/2026-12-13-modules-as-extensions-design.md §5.9).
//
// The image of the main app is built from apps/backend only, so the
// registry's folders are copied here by `make builtins` (the schema and
// every runtime: builtin folder) and embedded; TestBuiltinCopyIsCurrent
// fails when the copy is stale.
package builtin

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"slices"
	"sync"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
)

//go:embed all:registry
var files embed.FS

// FS is the embedded registry: schema/ and one folder per built-in.
func FS() fs.FS {
	sub, err := fs.Sub(files, "registry")
	if err != nil {
		panic(err) // the directory is embedded at build time
	}
	return sub
}

// Load reads and checks the embedded registry. It holds built-ins only,
// so a built-in can require only other built-ins; a folder of another
// runtime is an error (the copy is made by `make builtins`).
func Load() ([]registry.Extension, error) {
	exts, err := registry.Load(FS())
	if err != nil {
		return nil, fmt.Errorf("built-in extensions: %w", err)
	}
	for _, e := range exts {
		if e.Runtime != registry.RuntimeBuiltin {
			return nil, fmt.Errorf("built-in extensions: %s has runtime %q", e.Key, e.Runtime)
		}
	}
	return exts, nil
}

// PublishBuiltins stores every built-in version that is not stored yet as
// live (a new version of a built-in goes live at once), makes a stored
// draft of one live and leaves a version an admin disabled as it is. It is
// idempotent; `messora migrate` runs it with the owner pool after the
// migrations.
func PublishBuiltins(ctx context.Context, pool *pgxpool.Pool) ([]registry.Result, error) {
	exts, err := Load()
	if err != nil {
		return nil, err
	}
	return registry.PublishWith(ctx, pool, exts, registry.Options{State: registry.StateLive, Promote: true})
}

// platformFlags are the platform-wide switches (platformcfg.Flags) a
// built-in needs on to exist at all; the Market hides it while one is off.
var platformFlags = map[string][]string{
	"mcp":             {"mcp_server"},
	"mcp-contacts":    {"mcp_server"},
	"mcp-inbox":       {"mcp_server"},
	"mcp-messaging":   {"mcp_server"},
	"mcp-templates":   {"mcp_server"},
	"mcp-campaigns":   {"mcp_server"},
	"mcp-automations": {"mcp_server"},
	"mcp-webhooks":    {"mcp_server"},
	"mcp-library":     {"mcp_server"},
	"mcp-ai-profiles": {"mcp_server"},
	"mcp-departments": {"mcp_server"},
	"mcp-tickets":     {"mcp_server"},
	"ai-assistant":    {"mcp_server", "ai_assistant"},
}

// PlatformFlags are the platform switches the extension key needs on (none
// for most).
func PlatformFlags(key string) []string { return platformFlags[key] }

// keys are the embedded built-ins' keys (their folders), read once.
var keys = sync.OnceValue(func() []string {
	entries, err := fs.ReadDir(FS(), ".")
	if err != nil {
		panic(err) // the directory is embedded at build time
	}
	var out []string
	for _, e := range entries {
		if e.IsDir() && e.Name() != "schema" {
			out = append(out, e.Name())
		}
	}
	slices.Sort(out)
	return out
})

// Keys lists the built-in extensions' keys, sorted.
func Keys() []string { return slices.Clone(keys()) }

// Is reports whether key is a built-in extension (published by the main
// app; only the Market installs it, never the assistant).
func Is(key string) bool {
	_, ok := slices.BinarySearch(keys(), key)
	return ok
}
