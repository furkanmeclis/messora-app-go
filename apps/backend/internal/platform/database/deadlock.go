package database

import (
	"context"
	"errors"
	"log/slog"
	"math/rand/v2"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

// deadlockTries bounds how often RetryDeadlock runs a transaction.
const deadlockTries = 5

// RetryDeadlock runs a transaction, again after a short random wait when
// PostgreSQL ended it to resolve a deadlock: left to the queue, the retry
// would come many seconds later. run must do nothing but its transaction,
// which is undone by then: in particular no request to anybody else.
func RetryDeadlock(ctx context.Context, log *slog.Logger, what string, run func() error) error {
	for try := 1; ; try++ {
		err := run()
		if !IsDeadlock(err) || try == deadlockTries {
			return err
		}
		log.WarnContext(ctx, "database deadlock; trying again", "in", what, "try", try)
		wait := time.Duration(try) * 10 * time.Millisecond
		select {
		case <-ctx.Done():
			return err
		case <-time.After(wait + rand.N(wait)): //nolint:gosec // only spreads the tries
		}
	}
}

// IsDeadlock reports whether PostgreSQL ended the transaction to resolve a
// deadlock.
func IsDeadlock(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "40P01"
}
