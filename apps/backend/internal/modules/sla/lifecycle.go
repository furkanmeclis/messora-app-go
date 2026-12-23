package sla

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// ExtensionHooks is the extension core's install and uninstall hook.
type ExtensionHooks interface {
	OnStateChange(key string, fn func(ctx context.Context, tx pgx.Tx, active bool) error)
}

// RegisterLifecycle hooks the SLA extension's lifecycle (departments spec
// D20): uninstalling pauses every running clock, so the time it is off is
// never counted and nothing is deleted; installing it again stops the
// response clocks it paused (replies meanwhile were not seen) and resumes
// the resolution clocks of tickets still being worked on.
func (s *Service) RegisterLifecycle(ext ExtensionHooks) {
	if ext == nil {
		return
	}
	ext.OnStateChange(KeySLA, s.onState)
}

func (s *Service) onState(ctx context.Context, tx pgx.Tx, active bool) error {
	q := db.New(tx)
	at := s.now()
	if !active {
		for {
			running, err := q.RunningSLAClocks(ctx)
			if err != nil || len(running) == 0 {
				return err
			}
			for _, k := range running {
				if k.RunningSince == nil {
					k.State = Paused
					if _, err := save(ctx, q, k); err != nil {
						return err
					}
					continue
				}
				if err := s.pause(ctx, q, k, at); err != nil {
					return err
				}
			}
		}
	}
	paused, err := q.PausedSLAClocks(ctx)
	if err != nil {
		return err
	}
	for _, k := range paused {
		if isResponse(k) {
			if err := finish(ctx, q, k, Stopped, at); err != nil {
				return err
			}
			continue
		}
		t, err := q.GetTicket(ctx, k.SubjectID)
		if err != nil {
			continue // the ticket is gone: the clock stays paused
		}
		if t.Status != "waiting_customer" && t.Status != "resolved" && t.Status != "closed" {
			if err := s.resume(ctx, q, k, at); err != nil {
				return err
			}
		}
	}
	return nil
}
