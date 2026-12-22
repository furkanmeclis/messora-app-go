package billing

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Error codes of extension trials.
const (
	// CodeExtTrialUsed: the company had its trial of the extension (one
	// per company and extension, ever).
	CodeExtTrialUsed = "EXTENSION_TRIAL_USED"
	// CodeExtNoTrial: the platform admin gave the extension no trial.
	CodeExtNoTrial = "EXTENSION_NO_TRIAL"
)

// ExtensionTrial is a started extension trial.
type ExtensionTrial struct {
	Key            string
	StartsAt, Ends time.Time
}

// StartExtensionTrial starts the context company's trial of extension key
// (docs/BILLING.md "Extensions"): a right of source trial for the
// platform admin's trial days, once per company and extension ever. Only
// an extension the company's plan sells (purchasable, not free) with
// trial days, that it does not own and whose requirements it has, can be
// tried. When the right ends unbought the extension pauses.
func (s *Service) StartExtensionTrial(ctx context.Context, actor *principal.Principal, key string) (ExtensionTrial, error) {
	id := tenant.ID(ctx)
	var out ExtensionTrial
	err := s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		sub, err := s.ensure(ctx, q)
		if err != nil {
			return err
		}
		// The tenant's row lock serialises two trials started at once.
		t, err := q.GetTenantForUpdate(ctx, id)
		if err != nil {
			return err
		}
		e, err := s.extension(ctx, q, key, deref(t.PlanKey, ""))
		if err != nil {
			return err
		}
		if e.model == ModelFree || e.offer != entitlements.OfferPurchasable {
			return apperr.Conflict(CodeExtNotPurchasable, "Your plan does not sell this extension: it includes it, does not offer it, or it is free.")
		}
		days, err := q.GetExtensionTrialDays(ctx, key)
		if errors.Is(err, pgx.ErrNoRows) {
			days = 0
		} else if err != nil {
			return err
		}
		if days <= 0 {
			return apperr.Conflict(CodeExtNoTrial, "This extension has no free trial.")
		}
		used, err := q.TrialUsed(ctx, key)
		if err != nil {
			return err
		}
		if used {
			return apperr.Conflict(CodeExtTrialUsed, "This workspace has tried this extension already.")
		}
		now := s.now()
		if err := s.checkNotOwned(ctx, q, sub, key, now); err != nil {
			return err
		}
		missing, err := s.missingRequires(ctx, id, e, sub.PendingExtensions)
		if err != nil {
			return err
		}
		if len(missing) > 0 {
			return errExtRequires(missing)
		}
		end := now.AddDate(0, 0, int(days))
		if _, err := q.InsertRight(ctx, db.InsertRightParams{ExtensionKey: key, Source: "trial", StartsAt: now, EndsAt: &end,
			Discount: []byte(`{}`), Note: "trial", CreatedBy: actorID(actor)}); err != nil {
			return err
		}
		fx.invalidate = append(fx.invalidate, id)
		out = ExtensionTrial{Key: key, StartsAt: now, Ends: end}
		return s.auditChange(ctx, q, id, "billing.extension_trial", map[string]any{"extension": key, "days": days, "ends_at": end})
	})
	return out, err
}

// StartExtensionTrial is POST /extensions/{key}/trial.
func (h *Handler) StartExtensionTrial(w http.ResponseWriter, r *http.Request, key api.ExtensionKey) {
	t, err := h.svc.StartExtensionTrial(r.Context(), principal.From(r.Context()), key)
	respond(h, w, r, http.StatusOK, api.ExtensionTrial{Extension: t.Key, StartsAt: t.StartsAt, EndsAt: t.Ends}, err)
}

// ExtensionInstalled follows the context company's installations
// (extensions.Options.OnInstalled): removing an extension stops its bought
// subscription at the period's end; installing it again within the paid
// period resumes it, with no new proforma. A company without a bought
// subscription of key changes nothing.
func (s *Service) ExtensionInstalled(ctx context.Context, key string, installed bool) {
	err := s.SetExtensionCancel(ctx, key, !installed)
	if e, ok := apperr.As(err); ok && e.Code == CodeExtNotSubscribed {
		return
	}
	if err != nil {
		s.o.Logger.WarnContext(ctx, "billing: extension subscription not followed", "extension", key, "installed", installed, "err", err)
	}
}
