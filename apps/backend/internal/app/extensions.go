package app

import (
	"context"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/platform/health"
	"github.com/furkanmeclis/messora-app-go/internal/platform/metrics"
)

// DefaultRegistryDir is where the messora-extensions image keeps the
// registry (deployments/extensions/Dockerfile).
const DefaultRegistryDir = "/usr/share/messora/extensions"

// ValidateRegistry checks every folder of the registry in dir and prints
// one line per extension (the image build and `make extensions-check`).
func ValidateRegistry(dir string) error {
	exts, err := registry.LoadDir(dir)
	if err != nil {
		return err
	}
	for _, e := range exts {
		fmt.Printf("ok  %s %s (%s, %s) %s\n", e.Key, e.Version, e.Kind, e.Runtime, e.Hash[:12])
	}
	return nil
}

// RunExtensions is messora-extensions (docs/EXTENSIONS.md): it validates
// the registry (EXTENSIONS_REGISTRY_DIR), stores every version that is not
// stored yet (EXTENSIONS_INITIAL_STATE, draft by default) and then serves
// /healthz and /readyz on INTERNAL_ADDR until stopped. An invalid registry
// stops it; a published version whose folder changed is logged and left
// as it is.
func RunExtensions(ctx context.Context) error {
	cfg, log, err := bootstrap(config.RoleExtensions)
	if err != nil {
		return reportFatal(log, err)
	}
	dir := os.Getenv("EXTENSIONS_REGISTRY_DIR")
	if dir == "" {
		dir = DefaultRegistryDir
	}
	state := os.Getenv("EXTENSIONS_INITIAL_STATE")
	if state == "" {
		state = registry.StateDraft
	}
	exts, err := registry.LoadDir(dir)
	if err != nil {
		return reportFatal(log, fmt.Errorf("extensions registry %s: %w", dir, err))
	}
	pool, err := openAppPool(ctx, cfg, config.RoleExtensions, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer pool.Close()

	results, err := registry.Publish(ctx, pool, exts, state)
	for _, r := range results {
		log.Info("extension", "key", r.Key, "version", r.Version, "outcome", string(r.Outcome), "reason", r.Reason)
	}
	switch {
	case errors.Is(err, registry.ErrConflict):
		log.Error("extensions: a published version's folder changed; raise its version", "err", err)
	case err != nil:
		return reportFatal(log, err)
	}

	reg := metrics.NewRegistry(Version, string(config.RoleExtensions))
	ready := health.NewChecker(2*time.Second).Add("postgres", health.Postgres(pool))
	if err := serve(ctx, internalServer(cfg.InternalAddr, reg, ready), cfg.ShutdownTimeout, log, "internal"); err != nil {
		return reportFatal(log, err)
	}
	flushTracing()
	return nil
}
