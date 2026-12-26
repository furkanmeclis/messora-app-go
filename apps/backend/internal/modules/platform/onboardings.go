package platform

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Tech Provider onboarding tracking: the platform reads every
// company's Embedded Signup onboardings (migration 00043 gives the platform
// role SELECT); a retry or an abandonment runs as the company itself, the
// same code path as its own panel, and is audited on both sides.

// Onboardings is what the platform needs from the channels module.
type Onboardings interface {
	TechProviderEnabled(ctx context.Context) bool
	RetryOnboarding(ctx context.Context, id uuid.UUID, in channels.RetryInput, actor *uuid.UUID) (channels.Onboarding, error)
	CancelOnboarding(ctx context.Context, id uuid.UUID) (channels.Onboarding, error)
	CancelLosesData(ctx context.Context, id uuid.UUID) (bool, error)
}

var onboardingSteps = []string{channels.StepExchange, channels.StepClaim, channels.StepSubscribe, channels.StepRegister, channels.StepFinish}

// coexistenceSteps are those of a number that stays in the WhatsApp
// Business app.
var coexistenceSteps = []string{channels.StepExchange, channels.StepClaim, channels.StepSubscribe, channels.StepSyncContacts, channels.StepSyncHistory, channels.StepFinish}

func onboardingView(o db.MetaOnboarding, t api.TenantRef, detail bool) api.PlatformOnboarding {
	v := api.PlatformOnboarding{Id: o.ID, Tenant: t, WabaId: o.WabaID, PhoneNumberId: o.PhoneNumberID, BusinessId: o.BusinessID,
		Name: o.Name, Status: api.OnboardingStatus(o.Status), Step: api.OnboardingStep(o.Step), Attempts: o.Attempts,
		ErrorCode: o.ErrorCode, ErrorMessage: o.ErrorMessage, AccountId: o.AccountID, PinGenerated: o.PinGenerated,
		CanRetry:  o.Status == channels.OnboardingFailed && (o.Step != channels.StepExchange || o.PlatformManaged),
		CreatedAt: o.CreatedAt, UpdatedAt: o.UpdatedAt, CompletedAt: o.CompletedAt}
	if !detail {
		return v
	}
	steps := onboardingSteps
	if o.Coexistence {
		steps = coexistenceSteps
	}
	cur := len(steps)
	for i, s := range steps {
		if s == o.Step {
			cur = i
		}
	}
	type item = struct {
		State api.PlatformOnboardingTimelineState `json:"state"`
		Step  api.OnboardingStep                  `json:"step"`
	}
	tl := make([]item, len(steps))
	for i, s := range steps {
		st := api.PlatformOnboardingTimelineStatePending
		switch {
		case i < cur:
			st = api.PlatformOnboardingTimelineStateDone
		case i == cur && o.Status == channels.OnboardingFailed:
			st = api.PlatformOnboardingTimelineStateFailed
		case i == cur && o.Status == channels.OnboardingRunning:
			st = api.PlatformOnboardingTimelineStateRunning
		case o.Status == channels.OnboardingCancelled:
			st = api.PlatformOnboardingTimelineStateSkipped
		}
		tl[i] = item{Step: api.OnboardingStep(s), State: st}
	}
	v.Timeline = &tl
	return v
}

const onboardingCols = `o.id, o.tenant_id, o.waba_id, o.phone_number_id, o.business_id, o.name, o.status, o.step, o.pin_generated, o.account_id,
	o.attempts, o.error_code, o.error_message, o.created_at, o.updated_at, o.completed_at, o.coexistence, o.platform_managed, t.slug, t.name`

func scanOnboarding(r pgx.Row) (db.MetaOnboarding, api.TenantRef, error) {
	var o db.MetaOnboarding
	var t api.TenantRef
	err := r.Scan(&o.ID, &o.TenantID, &o.WabaID, &o.PhoneNumberID, &o.BusinessID, &o.Name, &o.Status, &o.Step, &o.PinGenerated,
		&o.AccountID, &o.Attempts, &o.ErrorCode, &o.ErrorMessage, &o.CreatedAt, &o.UpdatedAt, &o.CompletedAt, &o.Coexistence, &o.PlatformManaged, &t.Slug, &t.Name)
	t.Id = o.TenantID
	return o, t, err
}

// OnboardingPage lists onboardings of every company, newest first.
func (s *Service) OnboardingPage(ctx context.Context, p api.ListPlatformOnboardingsParams) (Page[api.PlatformOnboarding], error) {
	page := 1
	if p.Page != nil {
		page = *p.Page
	}
	lim, offset, _, _, err := paging(&page, p.Limit, nil)
	if err != nil {
		return Page[api.PlatformOnboarding]{}, err
	}
	w := &where{}
	if p.Status != nil {
		w.add("o.status = $?", string(*p.Status))
	}
	if p.TenantId != nil {
		w.add("o.tenant_id = $?", *p.TenantId)
	}
	if q := trimmed(p.Q); q != "" {
		w.like("(t.name ILIKE $? OR t.slug ILIKE $? OR o.waba_id ILIKE $? OR o.phone_number_id ILIKE $? OR o.name ILIKE $?)", q)
	}
	w.dateRange("o.created_at", p.From, p.To)
	from := "meta_onboardings o JOIN tenants t ON t.id = o.tenant_id"
	return runPage(ctx, s, from, w, "o.created_at DESC, o.id DESC", lim, offset, nil, true, onboardingCols,
		func(r pgx.Rows) (api.PlatformOnboarding, uuid.UUID, error) {
			o, t, err := scanOnboarding(r)
			return onboardingView(o, t, false), o.ID, err
		}, "o.id")
}

func (s *Service) onboarding(ctx context.Context, id uuid.UUID) (db.MetaOnboarding, api.TenantRef, error) {
	row := s.pool.QueryRow(pctx(ctx), "SELECT "+onboardingCols+" FROM meta_onboardings o JOIN tenants t ON t.id = o.tenant_id WHERE o.id = $1", id)
	o, t, err := scanOnboarding(row)
	if isNoRows(err) {
		return o, t, apperr.NotFound("Onboarding not found")
	}
	return o, t, err
}

// Onboarding returns one onboarding with its step timeline.
func (s *Service) Onboarding(ctx context.Context, id uuid.UUID) (api.PlatformOnboarding, error) {
	o, t, err := s.onboarding(ctx, id)
	if err != nil {
		return api.PlatformOnboarding{}, err
	}
	return s.onboardingDetail(ctx, o, t)
}

// onboardingDetail is one onboarding with its timeline and whether
// abandoning it loses data, asked as its company like the abandonment.
func (s *Service) onboardingDetail(ctx context.Context, o db.MetaOnboarding, t api.TenantRef) (api.PlatformOnboarding, error) {
	v := onboardingView(o, t, true)
	loses := false
	if s.o.Onboardings != nil {
		var err error
		if loses, err = s.o.Onboardings.CancelLosesData(asTenant(ctx, o.TenantID), o.ID); err != nil {
			return v, err
		}
	}
	v.CancelLosesData = &loses
	return v, nil
}

// OnboardingStats counts onboardings by status.
func (s *Service) OnboardingStats(ctx context.Context) (api.PlatformOnboardingStats, error) {
	var out api.PlatformOnboardingStats
	err := s.pool.QueryRow(pctx(ctx), `SELECT count(*) FILTER (WHERE status = 'running'), count(*) FILTER (WHERE status = 'failed'),
		count(*) FILTER (WHERE status = 'completed'), count(*) FILTER (WHERE status = 'cancelled') FROM meta_onboardings`).
		Scan(&out.Running, &out.Failed, &out.Completed, &out.Cancelled)
	if err != nil {
		return out, err
	}
	if s.o.Onboardings != nil {
		out.Enabled = s.o.Onboardings.TechProviderEnabled(ctx)
	}
	return out, nil
}

// asTenant is ctx acting for one company (its own row-level security).
func asTenant(ctx context.Context, id uuid.UUID) context.Context { return tenant.Enter(ctx, id) }

func (s *Service) auditOnboarding(ctx context.Context, action string, o db.MetaOnboarding, extra map[string]any) error {
	ch := map[string]any{"waba_id": o.WabaID, "step": o.Step, "status": o.Status}
	for k, v := range extra {
		ch[k] = v
	}
	return s.tx(ctx, func(q *db.Queries) error {
		return audit.Record(pctx(ctx), q, audit.Entry{Action: action, EntityType: "meta_onboarding", EntityID: &o.ID, Tenant: &o.TenantID, Changes: ch})
	})
}

// RetryOnboarding runs a failed onboarding again as its company.
func (s *Service) RetryOnboarding(ctx context.Context, id uuid.UUID) (api.PlatformOnboarding, error) {
	if s.o.Onboardings == nil {
		return api.PlatformOnboarding{}, apperr.NotFound("Onboarding not found")
	}
	o, t, err := s.onboarding(ctx, id)
	if err != nil {
		return api.PlatformOnboarding{}, err
	}
	switch {
	case o.Status == channels.OnboardingRunning:
		return api.PlatformOnboarding{}, apperr.Conflict("ONBOARDING_RUNNING", "This onboarding is running; wait for it to finish.")
	case o.Status != channels.OnboardingFailed:
		return api.PlatformOnboarding{}, apperr.Conflict("ONBOARDING_FINISHED", "This onboarding has finished.")
	case o.Step == channels.StepExchange && !o.PlatformManaged:
		return api.PlatformOnboarding{}, apperr.Conflict("ONBOARDING_CODE_REQUIRED",
			"The code exchange failed: the company must connect with Meta again from its panel.")
	}
	res, err := s.o.Onboardings.RetryOnboarding(asTenant(ctx, o.TenantID), id, channels.RetryInput{}, nil)
	if err != nil {
		return api.PlatformOnboarding{}, err
	}
	if err := s.auditOnboarding(ctx, "tech_provider.onboarding_retry", o, map[string]any{"result": res.Row.Status}); err != nil {
		return api.PlatformOnboarding{}, err
	}
	return s.onboardingDetail(ctx, res.Row, t)
}

// AbandonOnboarding cancels an unfinished onboarding as its company.
func (s *Service) AbandonOnboarding(ctx context.Context, id uuid.UUID, reason string) (api.PlatformOnboarding, error) {
	if s.o.Onboardings == nil {
		return api.PlatformOnboarding{}, apperr.NotFound("Onboarding not found")
	}
	o, t, err := s.onboarding(ctx, id)
	if err != nil {
		return api.PlatformOnboarding{}, err
	}
	if o.Status != channels.OnboardingRunning && o.Status != channels.OnboardingFailed {
		return api.PlatformOnboarding{}, apperr.Conflict("ONBOARDING_FINISHED", "This onboarding has finished.")
	}
	res, err := s.o.Onboardings.CancelOnboarding(asTenant(ctx, o.TenantID), id)
	if err != nil {
		return api.PlatformOnboarding{}, err
	}
	if err := s.auditOnboarding(ctx, "tech_provider.onboarding_abandon", o, map[string]any{"reason": strings.TrimSpace(reason)}); err != nil {
		return api.PlatformOnboarding{}, err
	}
	return s.onboardingDetail(ctx, res.Row, t)
}
