package database

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestRetryDeadlock(t *testing.T) {
	deadlock := fmt.Errorf("messages: %w", &pgconn.PgError{Code: "40P01"})
	other := errors.New("other")
	for name, c := range map[string]struct {
		errs []error // of each try; the last one again and again
		want error
		runs int
	}{
		"success":            {[]error{nil}, nil, 1},
		"another error":      {[]error{other}, other, 1},
		"a deadlock":         {[]error{deadlock, deadlock, nil}, nil, 3},
		"then another error": {[]error{deadlock, other}, other, 2},
		"only deadlocks":     {[]error{deadlock}, deadlock, deadlockTries},
	} {
		t.Run(name, func(t *testing.T) {
			runs := 0
			err := RetryDeadlock(context.Background(), slog.New(slog.DiscardHandler), "test", func() error {
				runs++
				return c.errs[min(runs, len(c.errs))-1]
			})
			if !errors.Is(err, c.want) || runs != c.runs {
				t.Fatalf("%v after %d runs, want %v after %d", err, runs, c.want, c.runs)
			}
		})
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	runs := 0
	if err := RetryDeadlock(ctx, slog.New(slog.DiscardHandler), "test", func() error { runs++; return deadlock }); !IsDeadlock(err) || runs != 1 {
		t.Fatalf("%v after %d runs with a cancelled context", err, runs)
	}
}
