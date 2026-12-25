package extensions

import (
	"context"
	"fmt"
	"sync"

	"github.com/jackc/pgx/v5"
)

// StateFunc runs inside the transaction that installs (active true) or
// uninstalls (active false) an extension in the workspace. A module whose
// extension keeps data uses it to stop or restart its background work. It
// deletes nothing, with one exception its declaration states: the AI
// knowledge base (docs/KNOWLEDGE.md). An error rolls the change back.
type StateFunc = func(ctx context.Context, tx pgx.Tx, active bool) error

type stateHooks struct {
	mu sync.RWMutex
	by map[string][]StateFunc
}

// OnStateChange registers fn for extension key's installs and uninstalls
// (at startup; hooks run in registration order).
func (s *Service) OnStateChange(key string, fn StateFunc) {
	s.hooks.mu.Lock()
	defer s.hooks.mu.Unlock()
	if s.hooks.by == nil {
		s.hooks.by = map[string][]StateFunc{}
	}
	s.hooks.by[key] = append(s.hooks.by[key], fn)
}

// stateChanged runs key's hooks in tx.
func (s *Service) stateChanged(ctx context.Context, tx pgx.Tx, key string, active bool) error {
	s.hooks.mu.RLock()
	fns := s.hooks.by[key]
	s.hooks.mu.RUnlock()
	for _, fn := range fns {
		if err := fn(ctx, tx, active); err != nil {
			return fmt.Errorf("extensions: %s state hook: %w", key, err)
		}
	}
	return nil
}
