package app

import (
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"text/tabwriter"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/config"
	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// WaitingCleanupUsage documents `messora waiting-cleanup`.
const WaitingCleanupUsage = `usage: messora waiting-cleanup [--tenant <id or slug>] [--undo] [--execute]

Takes conversations off the waiting list in which the customer wrote nothing
but automatic replies since they wait (docs/AUTO_REPLIES.md "Older automatic
replies"), of one workspace or of every workspace that is not deleted. One
that has a real, undecided or unchecked message, is assigned to somebody or
was handed over to the team stays. No message is deleted, no conversation is
closed and nothing is sent to customers.

Without --execute nothing changes: it prints how many conversations would
leave the list and why the others stay. Running it again is safe.

--undo lets the conversations earlier runs took off the list wait again,
since when they did; those that changed meanwhile stay as they are.
`

type waitingCleanup struct {
	Tenant        string
	Undo, Execute bool
}

// RunWaitingCleanup runs `messora waiting-cleanup`.
func RunWaitingCleanup(ctx context.Context, args []string) error {
	var o waitingCleanup
	fs := flag.NewFlagSet("waiting-cleanup", flag.ContinueOnError)
	fs.Usage = func() { _, _ = fmt.Fprint(os.Stderr, WaitingCleanupUsage) }
	fs.StringVar(&o.Tenant, "tenant", "", "")
	fs.BoolVar(&o.Undo, "undo", false, "")
	fs.BoolVar(&o.Execute, "execute", false, "")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() > 0 {
		fs.Usage()
		return fmt.Errorf("unknown argument %q", fs.Arg(0))
	}
	cfg, log, err := bootstrapTo(config.RoleWorker, os.Stderr)
	if err != nil {
		return reportFatal(log, err)
	}
	pool, err := openAppPool(ctx, cfg, config.RoleWorker, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer pool.Close()
	rdb, err := openRedis(ctx, cfg, log)
	if err != nil {
		return reportFatal(log, err)
	}
	defer rdb.Close()
	svc, err := newServices(cfg, pool, rdb, log)
	if err != nil {
		return reportFatal(log, err)
	}
	ids, err := reindexTargets(ctx, pool, o.Tenant)
	if err == nil {
		err = cleanUpWaiting(ctx, svc.inbox, ids, o, os.Stdout)
	}
	if err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "messora waiting-cleanup:", err)
	}
	return err
}

// cleanUpWaiting runs the command for some workspaces and prints a line for
// each that has something to say. One that fails does not stop the others.
func cleanUpWaiting(ctx context.Context, inbox *conversations.Service, ids []uuid.UUID, o waitingCleanup, out io.Writer) error {
	w := tabwriter.NewWriter(out, 0, 0, 2, ' ', 0)
	var total int64
	var failed int
	line := func(id uuid.UUID, err error, n int64, columns ...any) {
		total += n
		if err != nil {
			failed++
			_, _ = fmt.Fprintf(w, "%s\tfailed after %d: %v\n", id, n, err)
			return
		}
		_, _ = fmt.Fprintf(w, "%s\t%d", id, n)
		for _, c := range columns {
			_, _ = fmt.Fprintf(w, "\t%v", c)
		}
		_, _ = fmt.Fprintln(w)
	}
	switch {
	case o.Undo:
		_, _ = fmt.Fprintln(w, "WORKSPACE\tWAIT AGAIN")
	case o.Execute:
		_, _ = fmt.Fprintln(w, "WORKSPACE\tOFF THE LIST")
	default:
		_, _ = fmt.Fprintln(w, "WORKSPACE\tOFF THE LIST\tSTAY: REAL MESSAGE\tASSIGNED\tHANDED OVER\tREPLY NEEDED")
	}
	for _, id := range ids {
		ctx := tenant.WithID(ctx, id)
		var n int64
		var err error
		switch {
		case o.Undo && o.Execute:
			n, err = inbox.UndoCleanUpWaits(ctx)
		case o.Undo:
			n, err = inbox.CountCleanupUndo(ctx)
		case o.Execute:
			n, err = inbox.CleanUpWaits(ctx)
		default:
			c, err := inbox.CountWaitCleanup(ctx)
			if err != nil || len(c) > 0 {
				line(id, err, c[conversations.CleanupAutomatic], c[conversations.CleanupReal], c[conversations.CleanupAssigned],
					c[conversations.CleanupHandedOver], c[conversations.CleanupReplyNeeded])
			}
			continue
		}
		if err != nil || n > 0 {
			line(id, err, n)
		}
	}
	_, _ = fmt.Fprintf(w, "total\t%d\n", total)
	if err := w.Flush(); err != nil {
		return err
	}
	if !o.Execute {
		_, _ = fmt.Fprintln(out, "\nNothing was changed. Run it again with --execute to do it.")
	}
	if failed > 0 {
		return fmt.Errorf("%d of %d workspaces failed", failed, len(ids))
	}
	return nil
}
