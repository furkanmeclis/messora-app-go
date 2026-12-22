package referrals

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/billing"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/rewards"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// E-mails to the inviting company's owners (best effort, after the
// commit): a company joined with the code, a reward was granted.

func (s *Service) notify(ctx context.Context, referrer uuid.UUID, build func(c templates.Common, link func(string) string) templates.Data) {
	if s.o.Identity == nil {
		return
	}
	ctx = tenant.WithID(context.WithoutCancel(ctx), referrer)
	s.o.Identity.NotifyBilling(ctx, identity.BillingNotice{Kind: templates.ReferralUpdate,
		Build: func(c templates.Common, link func(path string) string, _ *time.Location) templates.Data {
			return build(c, link)
		}})
}

func (s *Service) mailJoined(ctx context.Context, referrer uuid.UUID, company string, holdDays int) {
	s.notify(ctx, referrer, func(c templates.Common, link func(string) string) templates.Data {
		return templates.ReferralUpdateData{Common: c, Stage: templates.ReferralJoined, Company: company, HoldDays: holdDays, PanelURL: link(PanelPath)}
	})
}

func (s *Service) mailRewarded(ctx context.Context, referrer uuid.UUID, tier int, r rewards.Reward, g rewards.Granted) {
	d := templates.ReferralUpdateData{Stage: templates.ReferralRewarded, Referrals: tier, RewardKind: r.Kind, Credits: r.Credits,
		Days: r.Days, Months: r.Months, Feature: string(r.Feature)}
	if r.Kind == rewards.Extension {
		d.Feature = r.Extension
		if s.o.Billing != nil {
			if names := s.o.Billing.ExtensionNames(ctx, referrer, r.Extension); names != nil {
				d.FeatureNames = names
			}
		}
		switch r.Benefit {
		case rewards.BenefitPercent:
			d.Off = billing.FormatRateBP(r.Value) + "%"
		case rewards.BenefitAmount:
			d.Off = "$" + billing.FormatKurus(r.Value)
		}
	}
	for _, t := range []*time.Time{g.CreditsExpireAt, g.FeatureExpiresAt, g.PeriodEndsAt, g.TrialEndsAt} {
		if t != nil {
			d.Until = *t
		}
	}
	s.notify(ctx, referrer, func(c templates.Common, link func(string) string) templates.Data {
		out := d
		out.Common, out.PanelURL = c, link(PanelPath)
		return out
	})
}
