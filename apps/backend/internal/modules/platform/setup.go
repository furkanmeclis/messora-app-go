package platform

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// SetAIReady sets Options.AIReady.
func (s *Service) SetAIReady(fn func(ctx context.Context) (bool, error)) { s.o.AIReady = fn }

// Setup lists what the installation still needs before "everything works"
// is true (docs/OPERATIONS.md "Missing setup"). It says what is missing and
// never shows a value.
func (s *Service) Setup(ctx context.Context) ([]api.PlatformSetupItem, error) {
	var ai, recipients, backup, company api.PlatformSetupItemKind
	g, gctx := errgroup.WithContext(ctx)
	g.Go(func() error {
		if s.o.AIReady == nil {
			return nil
		}
		ok, err := s.o.AIReady(tenant.System(gctx))
		if err == nil && !ok {
			ai = api.AiKey
		}
		return err
	})
	g.Go(func() error {
		set, err := alerts.Load(gctx, s.pool)
		if err == nil && len(set.Recipients) == 0 {
			recipients = api.AlertRecipients
		}
		return err
	})
	g.Go(func() error {
		level, err := s.q.GetBackupProbe(pctx(gctx))
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		backup = backupItem(level)
		return nil
	})
	g.Go(func() error {
		seller, _, err := billing.ReadSettings(gctx, s.q)
		if err == nil && !sellerComplete(seller) {
			company = api.CompanyDetails
		}
		return err
	})
	if err := g.Wait(); err != nil {
		return nil, err
	}
	out := []api.PlatformSetupItem{}
	for _, k := range []api.PlatformSetupItemKind{backup, recipients, ai, company} {
		if k != "" {
			out = append(out, api.PlatformSetupItem{Kind: k})
		}
	}
	return out, nil
}

// backupItem is what the backup probe's level means: the monitor skips the
// check where it finds no backup, and has no row before its first run.
func backupItem(level string) api.PlatformSetupItemKind {
	switch level {
	case "ok", "warn":
		return ""
	case "fail":
		return api.BackupOverdue
	}
	return api.BackupCheck
}

// sellerComplete reports whether the seller has what every document needs.
func sellerComplete(s api.BillingSeller) bool {
	return s.CompanyName != "" && s.TaxNumber != "" && s.Address != "" && s.Email != ""
}
