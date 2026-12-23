package iys

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
)

// enforcementTTL is how long a company's requirement is cached.
const enforcementTTL = 30 * time.Second

// Enforcement answers whether the platform's İYS requirement applies to a
// company: the global switch is on and the company is not exempt.
type Enforcement struct {
	switchOn func(ctx context.Context) bool
	exempt   func(ctx context.Context, tenantID uuid.UUID) (bool, error)
	now      func() time.Time

	mu    sync.Mutex
	cache map[uuid.UUID]cachedRequirement
}

type cachedRequirement struct {
	required bool
	expires  time.Time
}

// NewEnforcement reads the switch and the exemptions through the given
// functions.
func NewEnforcement(switchOn func(ctx context.Context) bool, exempt func(ctx context.Context, tenantID uuid.UUID) (bool, error)) *Enforcement {
	return &Enforcement{switchOn: switchOn, exempt: exempt, now: time.Now, cache: map[uuid.UUID]cachedRequirement{}}
}

// Required reports whether the requirement applies to the company.
func (e *Enforcement) Required(ctx context.Context, tenantID uuid.UUID) (bool, error) {
	now := e.now()
	e.mu.Lock()
	if c, ok := e.cache[tenantID]; ok && now.Before(c.expires) {
		e.mu.Unlock()
		return c.required, nil
	}
	e.mu.Unlock()
	required := e.switchOn(ctx)
	if required {
		ex, err := e.exempt(ctx, tenantID)
		if err != nil {
			return false, err
		}
		required = !ex
	}
	e.mu.Lock()
	e.cache[tenantID] = cachedRequirement{required: required, expires: now.Add(enforcementTTL)}
	e.mu.Unlock()
	return required, nil
}

// Invalidate drops the cached answer of one company (after an exemption
// change on this replica).
func (e *Enforcement) Invalidate(tenantID uuid.UUID) {
	e.mu.Lock()
	delete(e.cache, tenantID)
	e.mu.Unlock()
}

// InvalidateAll drops every cached answer (after the switch changed).
func (e *Enforcement) InvalidateAll() {
	e.mu.Lock()
	e.cache = map[uuid.UUID]cachedRequirement{}
	e.mu.Unlock()
}
