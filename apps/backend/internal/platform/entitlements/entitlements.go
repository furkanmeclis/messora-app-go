// Package entitlements answers what a tenant's plan allows: request
// budgets, monthly quotas, counts of things it may create and feature
// flags (docs/ENTITLEMENTS.md).
//
// Callers ask a Provider for the tenant's Plan and enforce it where the
// action happens: the API guard enforces the request budgets, the monthly
// API quota and the public_api flag; the webhook module the endpoint count,
// the delivery rate and the webhooks flag. The plans provider replaces the
// default one and reads the plan table; nothing else changes.
package entitlements

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Feature is a capability a plan switches on or off.
type Feature string

// Features. The keys are part of the API (FEATURE_NOT_IN_PLAN details).
const (
	// CustomSMTP lets a company send through its own SMTP server.
	CustomSMTP Feature = "custom_smtp"
	// BYOAIKeys lets a company use its own AI provider keys.
	BYOAIKeys Feature = "byo_ai_keys"
	// CustomDomain lets a company add its own domain.
	CustomDomain Feature = "custom_domain"
	// PublicAPI lets a company's API keys call the API.
	PublicAPI Feature = "public_api"
	// Webhooks lets a company register outgoing webhook endpoints.
	Webhooks Feature = "webhooks"
	// AIAgents lets a company run AI agents (AI replies and steps).
	AIAgents Feature = "ai_agents"
	// MCPServer lets the workspace's members connect AI clients (Claude,
	// ChatGPT, Cursor …) to the MCP endpoint (docs/MCP.md).
	MCPServer Feature = "mcp_server"
	// AIAssistant is the in-panel AI assistant (docs/ASSISTANT.md): it
	// works with the plan's MCP tool packs and Messora's AI keys.
	AIAssistant Feature = "ai_assistant"
	// Partner makes the workspace a notification provider: the Partner API
	// (/partner/*: sub-customers, their credits, the template tariff;
	// docs/PARTNERS.md). Providers are admitted by application only, so
	// the built-in plan leaves it off and rewards and codes never grant it.
	Partner Feature = "partner"
)

// MCP tool packs: each category of MCP tools needs its feature next to
// MCPServer (docs/MCP.md "Tool packs").
const (
	MCPContacts    Feature = "mcp_contacts"
	MCPInbox       Feature = "mcp_inbox"
	MCPMessaging   Feature = "mcp_messaging"
	MCPTemplates   Feature = "mcp_templates"
	MCPCampaigns   Feature = "mcp_campaigns"
	MCPAutomations Feature = "mcp_automations"
	MCPWebhooks    Feature = "mcp_webhooks" //nolint:gosec // a feature key, not a credential
	MCPLibrary     Feature = "mcp_library"
	MCPInsights    Feature = "mcp_insights"
	// MCPMarket is the Market: extensions read, free ones installed.
	MCPMarket Feature = "mcp_market"
	// MCPAIProfiles is the AI profiles and a conversation's AI mode; the
	// tools also need AIAgents.
	MCPAIProfiles Feature = "mcp_ai_profiles"
	// MCPSupport is the workspace's own support tickets with Messora.
	MCPSupport Feature = "mcp_support"
)

// MCPPacks lists the MCP tool pack features in the catalogue's order.
var MCPPacks = []Feature{MCPContacts, MCPInbox, MCPMessaging, MCPTemplates, MCPCampaigns, MCPAutomations, MCPWebhooks,
	MCPLibrary, MCPInsights, MCPMarket, MCPAIProfiles, MCPSupport}

// AllFeatures lists every feature in a stable order.
var AllFeatures = append(append([]Feature{CustomSMTP, BYOAIKeys, CustomDomain, PublicAPI, Webhooks, AIAgents, MCPServer, AIAssistant}, MCPPacks...),
	Partner)

// admissionOnly features are switched on by a platform admin's decision
// only (an approved application): never by the built-in plan, a reward or
// a code.
var admissionOnly = []Feature{Partner}

// AdmissionOnly reports whether f is switched on only by a platform admin's
// decision on an application (partner). The /me summary leaves such
// features out: the panel reads them from the plan overview, and the
// mobile app has no use for them.
func AdmissionOnly(f Feature) bool { return slices.Contains(admissionOnly, f) }

// Grantable reports whether f may be granted for a while (rewards, codes):
// a switchable feature that is not admitted by application.
func Grantable(f Feature) bool {
	return Known(f) && !slices.Contains(admissionOnly, f)
}

// Resource is something a plan counts.
type Resource string

// Counted resources. The keys are part of the API (PLAN_LIMIT_REACHED
// details).
const (
	WebhookEndpoints Resource = "webhook_endpoints"
	Contacts         Resource = "contacts"
	Users            Resource = "users"
	PhoneNumbers     Resource = "phone_numbers"
	AIAgentCount     Resource = "ai_agents"
	// AutomationFlows counts active automation flows.
	AutomationFlows Resource = "automation_flows"
	// Storage is the bytes of stored files.
	Storage Resource = "storage_bytes"
	// KnowledgeSources, KnowledgePages and KnowledgeText are the AI
	// knowledge base: its sources, the website pages it reads and the bytes
	// of text it keeps (docs/KNOWLEDGE.md).
	KnowledgeSources Resource = "knowledge_sources"
	KnowledgePages   Resource = "knowledge_pages"
	KnowledgeText    Resource = "knowledge_text_bytes"
)

// AllResources lists every counted resource in a stable order.
var AllResources = []Resource{Users, PhoneNumbers, AIAgentCount, AutomationFlows, Contacts, WebhookEndpoints, Storage,
	KnowledgeSources, KnowledgePages, KnowledgeText}

// Unlimited is the value of a count or quota that has no limit.
const Unlimited = 0

// Plan is what one tenant may do. Counts and quotas use Unlimited (0) for
// "no limit"; a resource the plan does not include at all is switched off
// by its feature flag, not by a zero.
type Plan struct {
	// Key names the plan ("default" for the built-in one).
	Key string `json:"key"`

	// API request budgets per minute (GCRA, burst = rate) of one panel
	// session and of one API key.
	SessionRequestsPerMinute int `json:"session_requests_per_minute"`
	APIKeyRequestsPerMinute  int `json:"api_key_requests_per_minute"`
	// APICallsPerMonth caps the calls of all API keys of the tenant per
	// calendar month (UTC). Panel sessions do not count.
	APICallsPerMonth int64 `json:"api_calls_per_month"`

	// WebhookEndpoints is how many endpoints may be registered.
	WebhookEndpoints int `json:"webhook_endpoints"`
	// WebhookDeliveriesPerMinute is the delivery attempts of all of the
	// tenant's endpoints together.
	WebhookDeliveriesPerMinute int `json:"webhook_deliveries_per_minute"`

	// Counts, enforced when the resource is created (by plans for all
	// but webhook endpoints).
	Contacts int64 `json:"contacts"`
	// ContactTier is the key of the plan's contact tier in effect (the
	// tier sets Contacts); "" when the plan has no tiers.
	ContactTier  string `json:"-"`
	Users        int    `json:"users"`
	PhoneNumbers int    `json:"phone_numbers"`
	AIAgents     int    `json:"ai_agents"`
	// AutomationFlows caps the automation flows that are active at once.
	AutomationFlows int `json:"automation_flows"`
	// AICreditsPerMonth is the AI credits included per calendar month
	// (UTC), used by AI calls with the platform's keys (internal/modules/
	// credits). Unlimited (0) meters the calls without ever pausing them.
	AICreditsPerMonth int64 `json:"ai_credits_per_month"`
	// StorageBytes caps media and file storage.
	StorageBytes int64 `json:"storage_bytes"`
	// KnowledgeSources, KnowledgePages and KnowledgeTextBytes cap the AI
	// knowledge base: sources, website pages and bytes of text.
	KnowledgeSources   int   `json:"knowledge_sources"`
	KnowledgePages     int   `json:"knowledge_pages"`
	KnowledgeTextBytes int64 `json:"knowledge_text_bytes"`
	// CampaignMessagesPerSecond caps the tenant's campaign send rate
	// (together with the fairness setting, the lower one wins).
	CampaignMessagesPerSecond int `json:"campaign_messages_per_second"`

	// Features maps every feature to whether the plan includes it; a
	// missing key means "not included".
	Features map[Feature]bool `json:"features"`

	// Extensions is the state of each installed extension (extensions.go).
	// nil means the plan has no extension system (Default, Static, a
	// tenant without a catalogue plan): features decide, as before.
	// Otherwise a moved feature (ExtensionOf) is on exactly when its
	// extension is active, whatever Features says.
	Extensions map[string]ExtState `json:"-"`
	// RidersBlocked are the features riding on mcp (insights, market,
	// support) that the company's override switches off; the others come
	// with an active mcp, whatever Features says.
	RidersBlocked map[Feature]bool `json:"-"`
	// Offers is the workspace's offer of every extension the matrix or a
	// live manifest knows (OfferIncluded, OfferPurchasable, OfferHidden,
	// OfferOwned); nil without the extension system. The Market reads it.
	Offers map[string]string `json:"-"`
}

// Has reports whether the plan includes f: for a moved feature on a plan
// with extensions, whether its extension is active.
//
// The features riding on mcp (insights, market, support) come with an
// active mcp; only the company's override false (RidersBlocked) turns one
// off.
func (p Plan) Has(f Feature) bool {
	if key, ok := p.movedTo(f); ok {
		return p.Extension(key) == ExtActive && !p.RidersBlocked[f]
	}
	return p.Features[f]
}

// movedTo returns the extension that decides f on this plan.
func (p Plan) movedTo(f Feature) (string, bool) {
	if p.Extensions == nil {
		return "", false
	}
	key, ok := ExtensionOf[f]
	return key, ok
}

// Count returns the limit of r (Unlimited when there is none).
func (p Plan) Count(r Resource) int64 {
	switch r {
	case WebhookEndpoints:
		return int64(p.WebhookEndpoints)
	case Contacts:
		return p.Contacts
	case Users:
		return int64(p.Users)
	case PhoneNumbers:
		return int64(p.PhoneNumbers)
	case AIAgentCount:
		return int64(p.AIAgents)
	case AutomationFlows:
		return int64(p.AutomationFlows)
	case Storage:
		return p.StorageBytes
	case KnowledgeSources:
		return int64(p.KnowledgeSources)
	case KnowledgePages:
		return int64(p.KnowledgePages)
	case KnowledgeText:
		return p.KnowledgeTextBytes
	}
	return Unlimited
}

// Default is the built-in plan used without the plan table: generous limits and
// every feature on, so no existing workspace loses anything. The request
// budgets are the documented defaults of the API (600 per session, 300 per
// key per minute).
func Default() Plan {
	return Plan{
		Key:                        "default",
		SessionRequestsPerMinute:   600,
		APIKeyRequestsPerMinute:    300,
		APICallsPerMonth:           Unlimited,
		WebhookEndpoints:           50,
		WebhookDeliveriesPerMinute: 1200,
		Contacts:                   Unlimited,
		Users:                      Unlimited,
		PhoneNumbers:               Unlimited,
		AIAgents:                   Unlimited,
		AutomationFlows:            Unlimited,
		AICreditsPerMonth:          Unlimited,
		StorageBytes:               Unlimited,
		KnowledgeSources:           Unlimited,
		KnowledgePages:             Unlimited,
		KnowledgeTextBytes:         Unlimited,
		CampaignMessagesPerSecond:  Unlimited,
		Features:                   defaultFeatures(),
	}
}

// defaultFeatures switches every feature on (the built-in plan), except
// the ones admitted by application.
func defaultFeatures() map[Feature]bool {
	m := make(map[Feature]bool, len(AllFeatures))
	for _, f := range AllFeatures {
		m[f] = !slices.Contains(admissionOnly, f)
	}
	return m
}

// Provider returns a tenant's plan. Implementations must be cheap (they are
// asked on every API request) and safe for concurrent use.
type Provider interface {
	Limits(ctx context.Context, tenantID uuid.UUID) (Plan, error)
}

// ProviderFunc adapts a function to Provider (tests, fakes).
type ProviderFunc func(ctx context.Context, tenantID uuid.UUID) (Plan, error)

// Limits implements Provider.
func (f ProviderFunc) Limits(ctx context.Context, id uuid.UUID) (Plan, error) { return f(ctx, id) }

// Static returns a provider that gives every tenant p.
func Static(p Plan) Provider {
	return ProviderFunc(func(context.Context, uuid.UUID) (Plan, error) { return p, nil })
}

// SettingKey is the platform_settings key whose JSON object overrides
// fields of Default for every tenant (missing fields keep the default).
const SettingKey = "default_plan"

// ttl is how long the platform setting is used before it is read again.
const ttl = 30 * time.Second

// SettingsProvider gives every tenant Default overlaid with the
// platform setting "default_plan". It is the provider without the plan table.
type SettingsProvider struct {
	pool *pgxpool.Pool
	now  func() time.Time

	mu      sync.Mutex
	plan    Plan
	expires time.Time
}

// NewSettingsProvider reads platform_settings through pool (readable
// without a tenant). A nil pool always answers Default.
func NewSettingsProvider(pool *pgxpool.Pool) *SettingsProvider {
	return &SettingsProvider{pool: pool, now: time.Now, plan: Default()}
}

// Limits implements Provider. A failed read keeps the last good value for
// another period (Default before the first success), so a database hiccup
// never tightens anyone's limits.
func (s *SettingsProvider) Limits(ctx context.Context, _ uuid.UUID) (Plan, error) {
	now := s.now()
	s.mu.Lock()
	if s.pool == nil || now.Before(s.expires) {
		p := s.plan
		s.mu.Unlock()
		return p, nil
	}
	s.mu.Unlock()
	p, err := s.read(ctx)
	s.mu.Lock()
	defer s.mu.Unlock()
	if err == nil {
		s.plan = p
	}
	s.expires = now.Add(ttl)
	return s.plan, nil
}

func (s *SettingsProvider) read(ctx context.Context) (Plan, error) {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
	defer cancel()
	var raw []byte
	err := s.pool.QueryRow(tenant.System(ctx), `SELECT value FROM platform_settings WHERE key = $1`, SettingKey).Scan(&raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return Default(), nil
	}
	if err != nil {
		return Plan{}, err
	}
	return Overlay(Default(), raw)
}

// Overlay returns base with the fields present in raw (a JSON object)
// replaced; feature keys in raw replace only those features.
func Overlay(base Plan, raw []byte) (Plan, error) {
	features := make(map[Feature]bool, len(base.Features))
	for k, v := range base.Features {
		features[k] = v
	}
	p := base
	p.Features = nil
	if err := json.Unmarshal(raw, &p); err != nil {
		return Plan{}, fmt.Errorf("entitlements: %s: %w", SettingKey, err)
	}
	for k, v := range p.Features {
		features[k] = v
	}
	p.Features = features
	if p.SessionRequestsPerMinute <= 0 {
		p.SessionRequestsPerMinute = base.SessionRequestsPerMinute
	}
	if p.APIKeyRequestsPerMinute <= 0 {
		p.APIKeyRequestsPerMinute = base.APIKeyRequestsPerMinute
	}
	return p, nil
}

// OwnHosts reports whether tenant id may serve hosts of its own: its
// sub-domain <slug>.<base> and its verified custom domains.
// That is the custom_domain feature, which only the Kurumsal
// (Enterprise) plan includes; every other plan and every trial works at
// the shared app host (app.<base>). A tenant that loses the feature keeps
// its domains, which stop answering until it gets the feature back. A nil
// provider allows every tenant; an unknown tenant has no hosts.
func OwnHosts(ctx context.Context, p Provider, id uuid.UUID) (bool, error) {
	if p == nil {
		return true, nil
	}
	plan, err := p.Limits(ctx, id)
	if errors.Is(err, ErrUnknownTenant) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return plan.Has(CustomDomain), nil
}

// For returns the plan of the context's tenant. Without a tenant (platform
// work) it answers Default: platform operations are not metered.
func For(ctx context.Context, p Provider) (Plan, error) {
	id, ok := tenant.FromCtx(ctx)
	if !ok || p == nil {
		return Default(), nil
	}
	return p.Limits(ctx, id)
}

// Error codes.
const (
	CodeFeatureNotInPlan = "FEATURE_NOT_IN_PLAN"
	// CodePartnerNotEnabled is the 403 of the Partner API for a workspace
	// whose plan does not include the partner feature.
	CodePartnerNotEnabled = "PARTNER_NOT_ENABLED"
	CodePlanLimitReached  = "PLAN_LIMIT_REACHED"
	CodeQuotaExceeded     = "QUOTA_EXCEEDED"
)

// ErrFeature is the 403 for a feature the plan does not include; the
// feature key is in the error details (field "feature").
func ErrFeature(f Feature) *apperr.Error {
	code, msg := CodeFeatureNotInPlan, "Your plan does not include this feature"
	if f == Partner {
		code, msg = CodePartnerNotEnabled, "The provider programme is not enabled for this workspace"
	}
	return &apperr.Error{Status: http.StatusForbidden, Code: code,
		Message: msg,
		Details: []apperr.Detail{{Field: "feature", Code: string(f), Message: "Not included in the workspace's plan"}}}
}

// ErrLimit is the 409 for a count the plan caps; the resource key and the
// limit are in the details (field "limit", code = resource).
func ErrLimit(r Resource, limit int64) *apperr.Error {
	return &apperr.Error{Status: http.StatusConflict, Code: CodePlanLimitReached,
		Message: fmt.Sprintf("Your plan allows at most %d %s", limit, humanResource(r)),
		Details: []apperr.Detail{{Field: "limit", Code: string(r), Message: strconv.FormatInt(limit, 10)}}}
}

// ErrLimitAt is ErrLimit with the current count as a second detail
// (field "current", code = resource).
func ErrLimitAt(r Resource, limit, current int64) *apperr.Error {
	e := ErrLimit(r, limit)
	e.Details = append(e.Details, apperr.Detail{Field: "current", Code: string(r), Message: strconv.FormatInt(current, 10)})
	return e
}

func humanResource(r Resource) string {
	switch r {
	case WebhookEndpoints:
		return "webhook endpoints"
	case PhoneNumbers:
		return "phone numbers"
	case AIAgentCount:
		return "AI agents"
	case AutomationFlows:
		return "active automation flows"
	case Storage:
		return "bytes of storage"
	case KnowledgeSources:
		return "sources of the AI knowledge base"
	case KnowledgePages:
		return "website pages in the AI knowledge base"
	case KnowledgeText:
		return "bytes of text in the AI knowledge base"
	}
	return string(r)
}

// Require returns ErrFeature when the plan lacks f, and ErrExtension
// (403 EXTENSION_NOT_ACTIVE) when f is a moved feature whose extension is
// not active.
func (p Plan) Require(f Feature) error {
	if key, ok := p.movedTo(f); ok {
		if st := p.Extension(key); st != ExtActive {
			return ErrExtension(key, st, f)
		}
		if p.RidersBlocked[f] {
			return ErrFeature(f)
		}
		return nil
	}
	if !p.Has(f) {
		return ErrFeature(f)
	}
	return nil
}

// Allow returns ErrLimit when current already reaches the plan's limit of r
// (creating one more would exceed it).
func (p Plan) Allow(r Resource, current int64) error {
	if l := p.Count(r); l != Unlimited && current >= l {
		return ErrLimitAt(r, l, current)
	}
	return nil
}

// AllowAdd returns ErrLimit when adding n to current would exceed the
// plan's limit of r (storage: bytes of an upload).
func (p Plan) AllowAdd(r Resource, current, n int64) error {
	if l := p.Count(r); l != Unlimited && current+n > l {
		return ErrLimitAt(r, l, current)
	}
	return nil
}

// AllowStorage is AllowAdd for n more bytes of storage over used; a
// refusal is a *Refusal of the calendar month (UTC) containing now, the
// period of the storage notifications (storage itself never resets).
func (p Plan) AllowStorage(used, n int64, now time.Time) error {
	if l := p.Count(Storage); l != Unlimited && used+n > l {
		t := now.UTC()
		month := time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)
		return &Refusal{Err: ErrLimitAt(Storage, l, used), Resource: Storage, Used: used, Limit: l, Period: month}
	}
	return nil
}

// Limited reports whether the plan caps r (counting is then needed).
func (p Plan) Limited(r Resource) bool { return p.Count(r) != Unlimited }

// FeatureList is the plan's included features in AllFeatures order.
func (p Plan) FeatureList() []Feature {
	out := make([]Feature, 0, len(AllFeatures))
	for _, f := range AllFeatures {
		if p.Has(f) {
			out = append(out, f)
		}
	}
	return out
}
