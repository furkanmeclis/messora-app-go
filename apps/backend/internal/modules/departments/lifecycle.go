package departments

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// StateFunc runs inside the transaction that changes an extension's state
// (install, pause, resume, uninstall, entitlement lost or regained);
// active is the extension's new state. It never deletes data (D19).
type StateFunc func(ctx context.Context, tx pgx.Tx, active bool) error

// ExtensionHooks is the extension core's state-change hook. The core on
// main has none yet: nothing calls Register until it does, and the
// package reads the state on each request instead (Gate).
type ExtensionHooks interface {
	OnStateChange(key string, fn StateFunc)
}

// Register hooks fn to the state changes of every extension of the
// package. A nil ext registers nothing.
func Register(ext ExtensionHooks, fn StateFunc) {
	if ext == nil || fn == nil {
		return
	}
	for _, key := range packageKeys {
		ext.OnStateChange(key, fn)
	}
}

// packageKeys are the extensions of the Departmanlar package.
var packageKeys = []string{KeyDepartments, KeyTickets, KeyNotes, KeySLA, KeyMCPDepartments, KeyMCPTickets}
