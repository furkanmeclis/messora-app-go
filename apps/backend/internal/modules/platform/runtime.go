package platform

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/fairness"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Runtime settings: everything the platform admin may change
// that used to be a constant or an environment variable without being a
// secret (alert rules live with monitoring). Reads are fresh (not the 30 s cache),
// writes are audited per section and invalidate this replica's caches at
// once.

// SetFairness installs the fairness cache to drop after a change.
func (s *Service) SetFairness(f interface{ Invalidate() }) { s.o.Fairness = f }

// SetOnboardings installs the channels module's onboarding runner.
func (s *Service) SetOnboardings(o Onboardings) { s.o.Onboardings = o }

func brandingToAPI(b platformcfg.Branding) api.PlatformBrandingSettings {
	return api.PlatformBrandingSettings{ProductName: b.ProductName, CompanyName: b.CompanyName, CompanyAddress: b.CompanyAddress,
		WebsiteUrl: b.WebsiteURL, SupportUrl: b.SupportURL, SupportEmail: b.SupportEmail, HelpUrl: b.HelpURL, StatusUrl: b.StatusURL}
}

func brandingFromAPI(b api.PlatformBrandingSettings) platformcfg.Branding {
	t := strings.TrimSpace
	return platformcfg.Branding{ProductName: t(b.ProductName), CompanyName: t(b.CompanyName), CompanyAddress: t(b.CompanyAddress),
		WebsiteURL: t(b.WebsiteUrl), SupportURL: t(b.SupportUrl), SupportEmail: t(b.SupportEmail), HelpURL: t(b.HelpUrl), StatusURL: t(b.StatusUrl)}
}

func legalToAPI(l platformcfg.Legal) api.PlatformLegalSettings {
	return api.PlatformLegalSettings{PrivacyUrl: l.PrivacyURL, TermsUrl: l.TermsURL, CookiesUrl: l.CookiesURL, DataRequestUrl: l.DataRequestURL,
		KvkkUrl: &l.KVKKURL}
}

func legalFromAPI(l api.PlatformLegalSettings) platformcfg.Legal {
	t := strings.TrimSpace
	return platformcfg.Legal{PrivacyURL: t(l.PrivacyUrl), TermsURL: t(l.TermsUrl), CookiesURL: t(l.CookiesUrl), DataRequestURL: t(l.DataRequestUrl),
		KVKKURL: t(deref(l.KvkkUrl))}
}

func (s *Service) readRuntime(ctx context.Context) (platformcfg.Settings, fairness.Settings, error) {
	rows, err := platformcfg.Read(pctx(ctx), s.pool)
	if err != nil {
		return platformcfg.Settings{}, fairness.Settings{}, err
	}
	fair := fairness.Defaults
	if raw, err := s.q.GetPlatformSetting(pctx(ctx), fairness.SettingKey); err == nil {
		_ = json.Unmarshal(raw, &fair)
		fair = fairness.Normalized(fair)
	} else if !isNoRows(err) {
		return platformcfg.Settings{}, fairness.Settings{}, err
	}
	return platformcfg.Decode(rows), fair, nil
}

// RuntimeSettings returns every section with the catalogues.
func (s *Service) RuntimeSettings(ctx context.Context) (api.PlatformRuntimeSettings, error) {
	v, fair, err := s.readRuntime(ctx)
	if err != nil {
		return api.PlatformRuntimeSettings{}, err
	}
	out := api.PlatformRuntimeSettings{
		Signup:   api.PlatformSignupSettings{TrialDays: v.Signup.TrialDays},
		Fairness: api.PlatformFairnessSettings{TenantShare: fair.TenantShare, TenantCampaignMps: fair.TenantCampaignMPS},
		Media:    api.PlatformMediaSettings{ImportMaxMb: v.Media.ImportMaxMB, LogoMaxKb: v.Media.LogoMaxKB, InboundMaxMb: v.Media.InboundMaxMB},
		Branding: brandingToAPI(v.Branding),
		Legal:    legalToAPI(v.Legal),
		Flags:    v.Flags,
	}
	for _, f := range platformcfg.Flags {
		out.Catalogue.Flags = append(out.Catalogue.Flags, struct {
			Key string `json:"key"`
		}{Key: f.Key})
	}
	return out, nil
}

// fieldErr turns a platformcfg validation failure into a 422.
func fieldErr(err error) error {
	var fe *platformcfg.FieldError
	if errors.As(err, &fe) {
		return apperr.Validation(fe.Field, fe.Message)
	}
	return err
}

// UpdateRuntimeSettings replaces the sections in req.
func (s *Service) UpdateRuntimeSettings(ctx context.Context, req api.UpdatePlatformRuntimeSettingsRequest) (api.PlatformRuntimeSettings, error) {
	type section struct {
		key   string
		value any
	}
	var put []section
	if v := req.Signup; v != nil {
		c := platformcfg.Signup{TrialDays: v.TrialDays}
		if err := c.Validate(); err != nil {
			return api.PlatformRuntimeSettings{}, fieldErr(err)
		}
		put = append(put, section{platformcfg.KeySignup, c})
	}
	if v := req.Fairness; v != nil {
		if v.TenantShare <= 0 || v.TenantShare > 1 {
			return api.PlatformRuntimeSettings{}, apperr.Validation("fairness.tenant_share", "Use a share above 0 and at most 1")
		}
		if v.TenantCampaignMps < 0 {
			return api.PlatformRuntimeSettings{}, apperr.Validation("fairness.tenant_campaign_mps", "Use 0 or more")
		}
		put = append(put, section{fairness.SettingKey, fairness.Settings{TenantShare: v.TenantShare, TenantCampaignMPS: v.TenantCampaignMps}})
	}
	if v := req.Media; v != nil {
		c := platformcfg.Media{ImportMaxMB: v.ImportMaxMb, LogoMaxKB: v.LogoMaxKb, InboundMaxMB: v.InboundMaxMb}
		if err := c.Validate(); err != nil {
			return api.PlatformRuntimeSettings{}, fieldErr(err)
		}
		put = append(put, section{platformcfg.KeyMedia, c})
	}
	if v := req.Branding; v != nil {
		c := brandingFromAPI(*v)
		if err := c.Validate(); err != nil {
			return api.PlatformRuntimeSettings{}, fieldErr(err)
		}
		put = append(put, section{platformcfg.KeyBranding, c})
	}
	if v := req.Legal; v != nil {
		c := legalFromAPI(*v)
		if err := c.Validate(); err != nil {
			return api.PlatformRuntimeSettings{}, fieldErr(err)
		}
		put = append(put, section{platformcfg.KeyLegal, c})
	}
	if v := req.Flags; v != nil {
		if err := platformcfg.ValidateFlags(*v); err != nil {
			return api.PlatformRuntimeSettings{}, fieldErr(err)
		}
		// Flags left out keep their value.
		cur, _, err := s.readRuntime(ctx)
		if err != nil {
			return api.PlatformRuntimeSettings{}, err
		}
		for k, on := range *v {
			cur.Flags[k] = on
		}
		put = append(put, section{platformcfg.KeyFlags, cur.Flags})
	}
	if len(put) == 0 {
		return api.PlatformRuntimeSettings{}, apperr.Validation("", "Nothing to change")
	}
	err := s.tx(ctx, func(q *db.Queries) error {
		for _, p := range put {
			b, err := json.Marshal(p.value)
			if err != nil {
				return err
			}
			if err := q.UpsertPlatformSetting(pctx(ctx), db.UpsertPlatformSettingParams{Key: p.key, Value: b}); err != nil {
				return err
			}
			if err := audit.Record(pctx(ctx), q, audit.Entry{Action: "platform.settings_update", EntityType: "platform_settings",
				Changes: map[string]any{"section": p.key, "value": json.RawMessage(b)}}); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return api.PlatformRuntimeSettings{}, err
	}
	s.o.Runtime.Invalidate()
	if s.o.Fairness != nil {
		s.o.Fairness.Invalidate()
	}
	return s.RuntimeSettings(ctx)
}

// EntitlementCatalogue lists every plan feature and limit.
func (s *Service) EntitlementCatalogue() api.PlatformEntitlementCatalogue {
	var out api.PlatformEntitlementCatalogue
	for _, f := range entitlements.FeatureCatalogue {
		st := api.Available
		if f.Planned {
			st = api.Planned
		}
		var ext *string
		if f.Extension != "" {
			ext = &f.Extension
		}
		out.Features = append(out.Features, struct {
			Extension *string                                        `json:"extension,omitempty"`
			Group     api.PlatformEntitlementCatalogueFeaturesGroup  `json:"group"`
			Key       string                                         `json:"key"`
			Status    api.PlatformEntitlementCatalogueFeaturesStatus `json:"status"`
		}{Extension: ext, Group: api.PlatformEntitlementCatalogueFeaturesGroup(f.Group), Key: string(f.Key), Status: st})
	}
	for _, l := range entitlements.LimitCatalogue {
		out.Limits = append(out.Limits, struct {
			Group api.PlatformEntitlementCatalogueLimitsGroup `json:"group"`
			Key   string                                      `json:"key"`
			Unit  api.PlatformEntitlementCatalogueLimitsUnit  `json:"unit"`
		}{Group: api.PlatformEntitlementCatalogueLimitsGroup(l.Group), Key: l.Key, Unit: api.PlatformEntitlementCatalogueLimitsUnit(l.Unit)})
	}
	return out
}
