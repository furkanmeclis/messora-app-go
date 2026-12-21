package platform

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	openapi_types "github.com/oapi-codegen/runtime/types"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// A company as the platform's team needs to see it to help: its activity,
// WhatsApp numbers, people and integrations. Counts and states only: no
// message, no customer of the company. What belongs to the company is read in
// its own scope (row-level security), the rest with the platform role.

const failureDays = 7

// hostOf is the host of an address; a path or query may carry a secret.
func hostOf(address string) string {
	u, err := url.Parse(address)
	if err != nil {
		return ""
	}
	return u.Host
}

// Insight describes how a company uses Messora.
func (s *Service) Insight(ctx context.Context, id uuid.UUID) (api.PlatformTenantInsight, error) {
	p := pctx(ctx)
	if _, err := s.q.GetTenant(p, id); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return api.PlatformTenantInsight{}, apperr.NotFound("Tenant not found.")
		}
		return api.PlatformTenantInsight{}, err
	}
	since := s.today().AddDate(0, 0, 1-overviewDays)
	var (
		days     []db.TenantActivityRow
		people   []db.TenantPeopleRow
		mcp      db.TenantMCPConnectionsRow
		from     *db.TenantAttribution
		accounts []db.InsightAccountsRow
		numbers  []db.InsightNumbersRow
		failures []db.InsightFailuresRow
		counts   db.InsightCountsRow
		hooks    []db.InsightWebhooksRow
		lastDay  time.Time
	)
	g, gctx := errgroup.WithContext(ctx)
	g.SetLimit(3)
	platform, own := pctx(gctx), tenant.WithID(gctx, id)
	g.Go(func() (err error) {
		days, err = s.q.TenantActivity(platform, db.TenantActivityParams{TenantID: id, Since: pgDate(since.AddDate(0, 0, -overviewDays))})
		return
	})
	g.Go(func() error {
		d, err := s.q.TenantLastMessageDay(platform, id)
		lastDay = d.Time
		return err
	})
	g.Go(func() (err error) { people, err = s.q.TenantPeople(platform, id); return })
	g.Go(func() (err error) { mcp, err = s.q.TenantMCPConnections(platform, id); return })
	g.Go(func() error {
		a, err := s.q.TenantAttributionOf(platform, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		from = &a
		return err
	})
	g.Go(func() (err error) { accounts, err = s.q.InsightAccounts(own); return })
	g.Go(func() (err error) { numbers, err = s.q.InsightNumbers(own); return })
	g.Go(func() (err error) {
		failures, err = s.q.InsightFailures(own, firstID(startOf(s.today().AddDate(0, 0, 1-failureDays))))
		return
	})
	g.Go(func() (err error) { counts, err = s.q.InsightCounts(own); return })
	g.Go(func() (err error) { hooks, err = s.q.InsightWebhooks(own); return })
	if err := g.Wait(); err != nil {
		return api.PlatformTenantInsight{}, err
	}

	out := api.PlatformTenantInsight{Days: overviewDays, Series: make([]api.PlatformActivityDay, overviewDays),
		Failures: []struct {
			Code     string `json:"code"`
			Messages int64  `json:"messages"`
			Title    string `json:"title"`
		}{}, Accounts: []api.PlatformTenantAccount{}, People: []api.PlatformTenantPerson{}, Webhooks: []api.PlatformTenantWebhook{}, OwnAiKeys: counts.OwnAiKeys}
	if lastDay.Year() > 1 {
		out.LastMessageOn = &openapi_types.Date{Time: lastDay}
	}
	for i := range out.Series {
		out.Series[i].Date = openapi_types.Date{Time: since.AddDate(0, 0, i)}
	}
	for _, d := range days {
		i := int(d.Day.Time.Sub(since).Hours() / 24)
		switch {
		case i >= overviewDays:
		case i < 0:
			out.Messages.Previous += d.Inbound + d.Outbound
			out.FailedMessages.Previous += d.Failed
		default:
			out.Messages.Value += d.Inbound + d.Outbound
			out.FailedMessages.Value += d.Failed
			out.Series[i].Inbound, out.Series[i].Outbound, out.Series[i].Failed = d.Inbound, d.Outbound, d.Failed
		}
	}
	tiers := map[uuid.UUID][]string{}
	for _, n := range numbers {
		tiers[n.AccountID] = append(tiers[n.AccountID], n.MessagingLimit)
	}
	for _, a := range accounts {
		v := api.PlatformTenantAccount{Id: a.ID, Name: a.Name, WabaId: a.WabaID, Status: api.PlatformTenantAccountStatus(a.Status),
			ConnectionMethod: api.PlatformTenantAccountConnectionMethod(a.ConnectionMethod), LastError: a.LastError, TokenWarning: a.TokenWarning,
			TokenExpiresAt: a.TokenExpiresAt, LastSyncedAt: a.LastSyncedAt, Numbers: []api.PlatformTenantNumber{}}
		for _, n := range numbers {
			if n.AccountID == a.ID {
				v.Numbers = append(v.Numbers, api.PlatformTenantNumber{Id: n.ID, Number: n.DisplayPhoneNumber, VerifiedName: n.VerifiedName, Quality: n.QualityRating,
					MessagingLimit: n.MessagingLimit, CampaignLimit: channels.CampaignLimit(n.MessagingLimit, tiers[n.AccountID]), MetaStatus: n.MetaStatus, Default: n.IsDefault, NotificationOnly: n.NotificationOnly, CheckedAt: n.SignalsCheckedAt})
			}
		}
		out.Accounts = append(out.Accounts, v)
	}
	for _, f := range failures {
		out.Failures = append(out.Failures, struct {
			Code     string `json:"code"`
			Messages int64  `json:"messages"`
			Title    string `json:"title"`
		}{f.Code, f.Messages, f.Title})
	}
	for _, m := range people {
		status := m.Status
		if m.UserStatus != "active" {
			status = "disabled"
		}
		out.People = append(out.People, api.PlatformTenantPerson{Id: m.ID, Name: m.Name, Email: m.Email, RoleKey: m.RoleKey, RoleName: m.RoleName,
			Status: api.PlatformTenantPersonStatus(status), TwoFactor: m.TwoFactor, LastLoginAt: m.LastLoginAt, LastSeenAt: known(m.LastSeenAt), CreatedAt: m.CreatedAt})
	}
	for _, h := range hooks {
		out.Webhooks = append(out.Webhooks, api.PlatformTenantWebhook{Id: h.ID, Host: hostOf(h.Url), Active: h.Active, DisabledReason: h.DisabledReason,
			FailingSince: h.FailingSince, LastSuccessAt: h.LastSuccessAt, LastFailureAt: h.LastFailureAt})
	}
	c := &out.Counts
	c.OpenConversations, c.Campaigns, c.RunningCampaigns, c.Automations = counts.OpenConversations, counts.Campaigns, counts.RunningCampaigns, counts.Automations
	c.AiRequests, c.AiFailures = counts.AiRequests, counts.AiFailures
	out.ApiKeys.Active, out.ApiKeys.LastUsedAt = counts.ApiKeys, known(counts.ApiLastUsedAt)
	out.McpConnections.Active, out.McpConnections.LastUsedAt = mcp.Connections, known(mcp.LastUsedAt)
	if from != nil && deref(from.FtSource) != "" {
		out.Acquisition = &struct {
			Campaign string `json:"campaign"`
			Medium   string `json:"medium"`
			Source   string `json:"source"`
		}{deref(from.FtCampaign), deref(from.FtMedium), deref(from.FtSource)}
	}
	return out, nil
}
