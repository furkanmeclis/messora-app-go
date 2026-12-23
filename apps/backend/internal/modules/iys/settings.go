package iys

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"

	// The integrators (one line each, docs/IYS.md §3).
	_ "github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider/direct"
	_ "github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider/iletimerkezi"
	_ "github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider/netgsm"
)

// Associated data of the sealed values.
const (
	adCredentials  = "iys.credentials" //nolint:gosec // associated data label, not a credential
	adSoleTraderID = "iys.sole_trader_id"
	adWebhookToken = "iys.webhook_token" //nolint:gosec // associated data label, not a credential
)

// NetgsmWebhookPath is NetGSM's consent-change address on the hooks host;
// the last segment is the company's token.
const NetgsmWebhookPath = "/webhooks/iys/netgsm/"

var (
	codeRe   = regexp.MustCompile(`^[0-9]{1,12}$`)
	mersisRe = regexp.MustCompile(`^[0-9]{16}$`)
)

// validTCKN checks a Turkish identity number's two check digits.
func validTCKN(v string) bool {
	if len(v) != 11 || v[0] == '0' {
		return false
	}
	d := make([]int, 11)
	for i := range v {
		if v[i] < '0' || v[i] > '9' {
			return false
		}
		d[i] = int(v[i] - '0')
	}
	odd := d[0] + d[2] + d[4] + d[6] + d[8]
	even := d[1] + d[3] + d[5] + d[7]
	if ((odd*7-even)%10+10)%10 != d[9] {
		return false
	}
	sum := 0
	for _, x := range d[:10] {
		sum += x
	}
	return sum%10 == d[10]
}

// hintOf is the last four characters of the provider's first hintable
// field, or "".
func hintOf(p provider.Provider, c provider.Credentials) string {
	for _, f := range p.Fields() {
		if f.Hint && !f.Secret {
			if v := c[f.Key]; len(v) >= 4 {
				return v[len(v)-4:]
			}
		}
	}
	for _, f := range p.Fields() {
		if f.Hint {
			if v := c[f.Key]; len(v) >= 8 {
				return v[len(v)-4:]
			}
		}
	}
	return ""
}

func providersView() []api.IysProvider {
	var out []api.IysProvider
	for _, p := range provider.All() {
		v := api.IysProvider{Key: api.IysProviderKey(p.Key()), Name: p.Name()}
		for _, f := range p.Fields() {
			opt := f.Optional
			v.Fields = append(v.Fields, api.IysProviderField{Key: f.Key, Label: "iys.field." + f.Key, Secret: f.Secret, Optional: &opt})
		}
		out = append(out, v)
	}
	return out
}

func strOr(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// viewOf is the API view of a settings row; it never carries a secret.
func viewOf(row db.IysSetting, webhookURL string) api.IysSettings {
	if row.SenderKind == "" {
		row.SenderKind, row.RecipientType, row.ReportMode = "company", "BIREYSEL", "approval"
	}
	v := api.IysSettings{
		Configured:     configuredOf(row),
		SenderKind:     api.IysSettingsSenderKind(row.SenderKind),
		RecipientType:  api.IysSettingsRecipientType(row.RecipientType),
		ReportMode:     api.IysSettingsReportMode(row.ReportMode),
		NotifyUserIds:  row.NotifyUserIds,
		VerifiedAt:     row.VerifiedAt,
		IysCode:        row.IysCode,
		BrandCode:      row.BrandCode,
		TradeName:      row.TradeName,
		Mersis:         row.Mersis,
		SoleTraderName: row.SoleTraderName,
		Providers:      providersView(),
	}
	if v.NotifyUserIds == nil {
		v.NotifyUserIds = []uuid.UUID{}
	}
	if row.Provider != "" {
		p := api.IysSettingsProvider(row.Provider)
		v.Provider = &p
	}
	set := len(row.SoleTraderIDEnc) > 0
	v.SoleTraderIdSet = &set
	v.Credentials.Set = len(row.CredentialsEnc) > 0
	if v.Credentials.Set && row.CredentialsHint != nil && *row.CredentialsHint != "" {
		h := *row.CredentialsHint
		v.Credentials.Hint = &h
	}
	if webhookURL != "" {
		v.WebhookUrl = &webhookURL
	}
	return v
}

// merged is a settings change, checked.
type merged struct {
	params       db.UpsertIysSettingsParams
	changes      map[string]any
	creds        provider.Credentials // nil: unchanged
	clearCreds   bool
	soleTraderID string // "": unchanged
}

func trimmed(p *string) *string {
	if p == nil {
		return nil
	}
	v := strings.TrimSpace(*p)
	return &v
}

func nilIfEmpty(p *string) *string {
	if p == nil || *p == "" {
		return nil
	}
	return p
}

// merge applies in over cur (exists: a row is stored); fields left out
// keep their value. changes lists non-secret old/new values and
// "credentials": "replaced"|"cleared".
func merge(cur db.IysSetting, exists bool, in api.IysSettingsInput) (merged, error) {
	p, ok := provider.Lookup(string(in.Provider))
	if !ok {
		return merged{}, apperr.Validation("provider", "Choose İleti Merkezi, NetGSM or direct İYS access")
	}
	if !exists {
		cur = db.IysSetting{SenderKind: "company", RecipientType: "BIREYSEL", ReportMode: "approval"}
	}
	m := merged{changes: map[string]any{}}
	next := db.UpsertIysSettingsParams{Provider: p.Key(), IysCode: cur.IysCode, BrandCode: cur.BrandCode, SenderKind: cur.SenderKind,
		TradeName: cur.TradeName, Mersis: cur.Mersis, SoleTraderName: cur.SoleTraderName, RecipientType: cur.RecipientType,
		ReportMode: cur.ReportMode, NotifyUserIds: cur.NotifyUserIds}
	if next.NotifyUserIds == nil {
		next.NotifyUserIds = []uuid.UUID{}
	}
	if in.IysCode != nil {
		next.IysCode = nilIfEmpty(trimmed(in.IysCode))
	}
	if in.BrandCode != nil {
		next.BrandCode = nilIfEmpty(trimmed(in.BrandCode))
	}
	if in.SenderKind != nil {
		next.SenderKind = string(*in.SenderKind)
	}
	if in.TradeName != nil {
		next.TradeName = nilIfEmpty(trimmed(in.TradeName))
	}
	if in.Mersis != nil {
		next.Mersis = nilIfEmpty(trimmed(in.Mersis))
	}
	if in.SoleTraderName != nil {
		next.SoleTraderName = nilIfEmpty(trimmed(in.SoleTraderName))
	}
	if in.RecipientType != nil {
		next.RecipientType = string(*in.RecipientType)
	}
	if in.ReportMode != nil {
		next.ReportMode = string(*in.ReportMode)
	}
	if in.NotifyUserIds != nil {
		next.NotifyUserIds = *in.NotifyUserIds
	}
	switch {
	case next.IysCode != nil && !codeRe.MatchString(*next.IysCode):
		return m, apperr.Validation("iys_code", "Use the İYS code's digits")
	case next.BrandCode != nil && !codeRe.MatchString(*next.BrandCode):
		return m, apperr.Validation("brand_code", "Use the brand code's digits")
	case next.Mersis != nil && !mersisRe.MatchString(*next.Mersis):
		return m, apperr.Validation("mersis", "A MERSİS number has 16 digits")
	case next.TradeName != nil && len([]rune(*next.TradeName)) > 200:
		return m, apperr.Validation("trade_name", "Use at most 200 characters")
	case next.SoleTraderName != nil && len([]rune(*next.SoleTraderName)) > 120:
		return m, apperr.Validation("sole_trader_name", "Use at most 120 characters")
	case len(next.NotifyUserIds) > 20:
		return m, apperr.Validation("notify_user_ids", "Choose at most 20 people")
	}
	switch next.SenderKind {
	case "company":
		if next.TradeName == nil {
			return m, apperr.Validation("trade_name", "Enter the company's trade name")
		}
	case "sole_trader":
		if next.SoleTraderName == nil {
			return m, apperr.Validation("sole_trader_name", "Enter the sole trader's name")
		}
		if in.SoleTraderId != nil {
			id := strings.TrimSpace(*in.SoleTraderId)
			if !validTCKN(id) {
				return m, apperr.Validation("sole_trader_id", "Enter a valid 11-digit identity number")
			}
			m.soleTraderID = id
		} else if len(cur.SoleTraderIDEnc) == 0 {
			return m, apperr.Validation("sole_trader_id", "Enter the sole trader's identity number")
		}
	}
	if in.Credentials != nil {
		c := provider.Credentials{}
		for _, f := range p.Fields() {
			v := strings.TrimSpace((*in.Credentials)[f.Key])
			if v == "" && !f.Optional {
				return m, apperr.Validation("credentials."+f.Key, "Required")
			}
			if v != "" {
				c[f.Key] = v
			}
		}
		for k := range *in.Credentials {
			if !fieldOf(p, k) {
				return m, apperr.Validation("credentials."+k, "Not a field of this provider")
			}
		}
		m.creds = c
		m.changes["credentials"] = "replaced"
	} else if in.ClearCredentials != nil && *in.ClearCredentials {
		m.clearCreds = true
		m.changes["credentials"] = "cleared"
	}
	diff := func(name string, old, new any) {
		if jsonOf(old) != jsonOf(new) {
			m.changes[name] = []any{old, new}
		}
	}
	diff("provider", cur.Provider, next.Provider)
	diff("iys_code", cur.IysCode, next.IysCode)
	diff("brand_code", cur.BrandCode, next.BrandCode)
	diff("sender_kind", cur.SenderKind, next.SenderKind)
	diff("trade_name", cur.TradeName, next.TradeName)
	diff("mersis", cur.Mersis, next.Mersis)
	diff("sole_trader_name", cur.SoleTraderName, next.SoleTraderName)
	diff("recipient_type", cur.RecipientType, next.RecipientType)
	diff("report_mode", cur.ReportMode, next.ReportMode)
	diff("notify_user_ids", cur.NotifyUserIds, next.NotifyUserIds)
	if m.soleTraderID != "" {
		m.changes["sole_trader_id"] = "replaced"
	}
	// What decides who İYS is asked as needs a new connection test.
	next.ResetVerified = exists && (cur.Provider != next.Provider || jsonOf(cur.IysCode) != jsonOf(next.IysCode) ||
		jsonOf(cur.BrandCode) != jsonOf(next.BrandCode))
	m.params = next
	return m, nil
}

func fieldOf(p provider.Provider, key string) bool {
	for _, f := range p.Fields() {
		if f.Key == key {
			return true
		}
	}
	return false
}

func jsonOf(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

// load reads the settings row (exists false without one).
func load(ctx context.Context, q *db.Queries) (db.IysSetting, bool, error) {
	row, err := q.GetIysSettings(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.IysSetting{}, false, nil
	}
	return row, err == nil, err
}

// credentials opens the stored credentials.
func (s *Service) credentials(row db.IysSetting) (provider.Credentials, error) {
	if len(row.CredentialsEnc) == 0 {
		return nil, nil
	}
	raw, err := s.o.Sealer.Open(row.CredentialsEnc, adCredentials)
	if err != nil {
		return nil, err
	}
	var c provider.Credentials
	return c, json.Unmarshal(raw, &c)
}

// webhookURL is the NetGSM consent-change address of the row ("" for
// other providers or without a token).
func (s *Service) webhookURL(row db.IysSetting) string {
	if row.Provider != "netgsm" || len(row.WebhookTokenEnc) == 0 || s.o.WebhookBaseURL == "" {
		return ""
	}
	tok, err := s.o.Sealer.Open(row.WebhookTokenEnc, adWebhookToken)
	if err != nil {
		return ""
	}
	return strings.TrimRight(s.o.WebhookBaseURL, "/") + NetgsmWebhookPath + string(tok)
}

// Settings is the company's settings view.
func (s *Service) Settings(ctx context.Context) (api.IysSettings, error) {
	if err := s.ensureActive(ctx); err != nil {
		return api.IysSettings{}, err
	}
	row, _, err := load(ctx, s.q)
	if err != nil {
		return api.IysSettings{}, err
	}
	return viewOf(row, s.webhookURL(row)), nil
}

// UpdateSettings applies a change, audited without secrets.
func (s *Service) UpdateSettings(ctx context.Context, in api.IysSettingsInput) (api.IysSettings, error) {
	if err := s.ensureActive(ctx); err != nil {
		return api.IysSettings{}, err
	}
	var out db.IysSetting
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		cur, exists, err := load(ctx, q)
		if err != nil {
			return err
		}
		m, err := merge(cur, exists, in)
		if err != nil {
			return err
		}
		if len(m.params.NotifyUserIds) > 0 {
			n, err := q.CountActiveMembersIn(ctx, m.params.NotifyUserIds)
			if err != nil {
				return err
			}
			if int(n) != len(uniq(m.params.NotifyUserIds)) {
				return apperr.Validation("notify_user_ids", "Choose active members of the workspace")
			}
		}
		m.params.UpdatedBy = actorOf(ctx)
		if out, err = q.UpsertIysSettings(ctx, m.params); err != nil {
			return err
		}
		if m.soleTraderID != "" {
			enc, err := s.o.Sealer.Seal([]byte(m.soleTraderID), adSoleTraderID)
			if err != nil {
				return err
			}
			if err := q.SetIysSoleTraderID(ctx, enc); err != nil {
				return err
			}
		}
		switch {
		case m.creds != nil:
			b, _ := json.Marshal(m.creds)
			enc, err := s.o.Sealer.Seal(b, adCredentials)
			if err != nil {
				return err
			}
			p, _ := provider.Lookup(m.params.Provider)
			if err := q.SetIysCredentials(ctx, db.SetIysCredentialsParams{CredentialsEnc: enc, CredentialsHint: nilIfEmpty(ptrOf(hintOf(p, m.creds)))}); err != nil {
				return err
			}
		case m.clearCreds:
			if err := q.ClearIysCredentials(ctx); err != nil {
				return err
			}
		}
		if m.params.Provider == "netgsm" && len(out.WebhookTokenEnc) == 0 {
			enc, err := s.o.Sealer.Seal([]byte(newWebhookToken(tenant.ID(ctx))), adWebhookToken)
			if err != nil {
				return err
			}
			if err := q.SetIysWebhookToken(ctx, enc); err != nil {
				return err
			}
		}
		if len(m.changes) > 0 {
			if err := audit.Record(ctx, q, audit.Entry{Action: "iys.settings_update", EntityType: "iys_settings", Changes: m.changes}); err != nil {
				return err
			}
		}
		out, _, err = load(ctx, q)
		return err
	})
	if err != nil {
		return api.IysSettings{}, err
	}
	return viewOf(out, s.webhookURL(out)), nil
}

func ptrOf(s string) *string { return &s }

func uniq[T comparable](xs []T) []T {
	seen := map[T]bool{}
	var out []T
	for _, x := range xs {
		if !seen[x] {
			seen[x] = true
			out = append(out, x)
		}
	}
	return out
}

// newWebhookToken names its tenant (<tenant>.<random>) so the hooks host
// finds the company's row under row-level security.
func newWebhookToken(tenantID uuid.UUID) string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return tenantID.String() + "." + base64.RawURLEncoding.EncodeToString(b)
}

// config is the provider call configuration of the stored settings.
func (s *Service) config(row db.IysSetting) (provider.Provider, provider.Config, error) {
	p, ok := provider.Lookup(row.Provider)
	if !ok {
		return nil, provider.Config{}, errNotConfigured
	}
	creds, err := s.credentials(row)
	if err != nil {
		return nil, provider.Config{}, err
	}
	if creds == nil {
		return nil, provider.Config{}, errNotConfigured
	}
	return p, provider.Config{HTTP: s.o.HTTP, BaseURL: s.o.BaseURLs[row.Provider], Creds: creds,
		ID: provider.Identity{IYSCode: strOr(row.IysCode), BrandCode: strOr(row.BrandCode)}}, nil
}

var errNotConfigured = apperr.Conflict("IYS_NOT_CONFIGURED", "Choose your İYS integrator and enter its credentials first.")

// errorCode is the connection test's code of a provider error.
func errorCode(err error) string {
	var rl *provider.RateLimitedError
	switch {
	case errors.Is(err, provider.ErrAuth):
		return "auth"
	case errors.As(err, &rl):
		return "rate_limited"
	case errors.Is(err, provider.ErrInvalid):
		return "invalid"
	}
	return "unavailable"
}

// TestConnection calls the integrator with the stored credentials; success
// marks the settings verified. Audited with the outcome.
func (s *Service) TestConnection(ctx context.Context) (api.IysConnectionTest, error) {
	if err := s.ensureActive(ctx); err != nil {
		return api.IysConnectionTest{}, err
	}
	row, exists, err := load(ctx, s.q)
	if err != nil {
		return api.IysConnectionTest{}, err
	}
	var out api.IysConnectionTest
	p, cfg, err := s.config(row)
	switch {
	case !exists || errors.Is(err, errNotConfigured):
		code := api.IysConnectionTestErrorCode("not_configured")
		msg := errNotConfigured.Message
		out.ErrorCode, out.Message = &code, &msg
	case err != nil:
		return out, err
	default:
		if terr := p.Test(ctx, cfg); terr != nil {
			code := api.IysConnectionTestErrorCode(errorCode(terr))
			msg := testMessage(string(code))
			out.ErrorCode, out.Message = &code, &msg
		} else {
			out.Ok = true
		}
	}
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if exists {
			var at *time.Time
			if out.Ok {
				now := s.o.Now()
				at = &now
			}
			if err := q.MarkIysVerified(ctx, at); err != nil {
				return err
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "iys.connection_test", EntityType: "iys_settings", Changes: map[string]any{"ok": out.Ok}})
	})
	return out, err
}

func testMessage(code string) string {
	switch code {
	case "auth":
		return "The integrator refused the credentials, API access is off, or the İYS brand is not active."
	case "rate_limited":
		return "The integrator asked to slow down; try again in a minute."
	case "invalid":
		return "The integrator refused the request; check the İYS and brand codes."
	}
	return "The integrator could not be reached; try again later."
}

// Status is the workspace's İYS state for any member.
func (s *Service) Status(ctx context.Context) (api.IysStatus, error) {
	id := tenant.ID(ctx)
	var out api.IysStatus
	req, err := s.enf.Required(ctx, id)
	if err != nil {
		return out, err
	}
	ex, err := s.q.IsIysExempt(ctx, id)
	if err != nil {
		return out, err
	}
	st, err := s.extensionState(ctx, id)
	if err != nil {
		return out, err
	}
	row, _, err := load(ctx, s.q)
	if err != nil {
		return out, err
	}
	out.Required, out.Exempt = req, ex
	out.Extension.State = string(st)
	out.Extension.Configured = active(st) && configuredOf(row)
	if st == entitlements.ExtNotInstalled {
		has, err := s.q.HasTurkishContacts(ctx)
		if err != nil {
			return out, err
		}
		out.Suggested = has
	}
	return out, nil
}
