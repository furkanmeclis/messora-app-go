package ai

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The platform's own AI keys and AI credits.
//
// Messora holds one key per provider kind (platform_ai_providers, managed
// in the platform admin panel). A company uses the platform's default one by
// default; every such call is paid with its AI credits
// (internal/modules/credits), and the company sees it only as "Messora AI"
// (systemai.go). A company whose plan includes byo_ai_keys (enterprise) may
// add its own keys (ai_providers) and choose among their models: calls with
// them consume no credits. On other plans the company's stored own keys are
// kept but never used.

// Meter meters the AI calls made with the platform's keys (credits.Service).
type Meter interface {
	// Available reports whether the context's tenant has credits left.
	Available(ctx context.Context) (bool, error)
	// Charge converts a call's USD cost ("" = no price) into millicredits.
	Charge(ctx context.Context, cost string, ok bool) int64
	// Consume books millicredits inside tx.
	Consume(ctx context.Context, tx pgx.Tx, amount int64) error
}

// SetPlans installs the plan provider (features ai_agents, byo_ai_keys).
func (s *Service) SetPlans(p entitlements.Provider) { s.plans = p }

// SetMeter installs the credit meter. Without one, calls with the
// platform's keys are not metered.
func (s *Service) SetMeter(m Meter) { s.meter = m }

// Key sources of a call (ai_usage.key_source).
const (
	KeySourceTenant   = "tenant"
	KeySourcePlatform = "platform"
)

func platformKeyAD(id uuid.UUID) string { return "platform_ai_provider.key:" + id.String() }

// PlatformSettingKey holds the default provider and model of the platform's
// keys (every call without a usable own key of the company uses them).
const PlatformSettingKey = "ai_platform"

// PlatformSettings is the platform's AI default.
type PlatformSettings struct {
	DefaultProviderID *uuid.UUID `json:"default_provider_id"`
	DefaultModel      string     `json:"default_model"`
	// AssistantProviderID and AssistantModel are the in-panel assistant's
	// key and model (docs/ASSISTANT.md); unset = the default above.
	AssistantProviderID *uuid.UUID `json:"assistant_provider_id,omitempty"`
	AssistantModel      string     `json:"assistant_model,omitempty"`
}

// PlatformDefaults reads the platform's AI default.
func (s *Service) PlatformDefaults(ctx context.Context) (PlatformSettings, error) {
	var out PlatformSettings
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), PlatformSettingKey)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	_ = json.Unmarshal(raw, &out)
	return out, nil
}

// DeepSeek is used only with a company's own key: the published list of
// sub-processors says so. Messora's keys therefore never belong to it, under
// its own kind or as an OpenAI-compatible endpoint.
const (
	platformDeepSeekKey     = "Messora's own keys cannot be DeepSeek keys; only a company can connect its own."
	platformDeepSeekDefault = "A DeepSeek key cannot serve Messora AI; choose another key."
)

// platformRefused reports whether a platform key of kind with the endpoint
// override base may not exist or be used.
func platformRefused(kind Kind, base *string) bool {
	if kind == KindDeepSeek {
		return true
	}
	if base == nil {
		return false
	}
	u, err := url.Parse(strings.TrimSpace(*base))
	if err != nil {
		return false
	}
	host := strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
	return host == "deepseek.com" || strings.HasSuffix(host, ".deepseek.com")
}

// CheckPlatformChoice refuses to make the platform key id (nil = none) the
// key of Messora AI or of the assistant when it may not serve companies; an
// unknown key is left to SavePlatformDefaults.
func (s *Service) CheckPlatformChoice(ctx context.Context, q db.Querier, field string, id *uuid.UUID) error {
	if id == nil {
		return nil
	}
	p, err := q.GetPlatformAIProvider(ctx, *id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if platformRefused(Kind(p.Kind), p.BaseUrl) {
		return &FieldError{field, platformDeepSeekDefault}
	}
	return nil
}

// SavePlatformDefaults stores the platform's AI default with q (a platform
// transaction).
func (s *Service) SavePlatformDefaults(ctx context.Context, q db.Querier, st PlatformSettings) error {
	st.DefaultModel = strings.TrimSpace(st.DefaultModel)
	if len(st.DefaultModel) > 200 {
		return &FieldError{"default_model", "Model id is too long."}
	}
	if st.DefaultProviderID != nil {
		if _, err := q.GetPlatformAIProvider(ctx, *st.DefaultProviderID); errors.Is(err, pgx.ErrNoRows) {
			return &FieldError{"default_provider_id", "Unknown provider."}
		} else if err != nil {
			return err
		}
		if st.DefaultModel == "" {
			return &FieldError{"default_model", "Choose the default model of the provider."}
		}
	} else if st.DefaultModel != "" {
		return &FieldError{"default_provider_id", "Choose the provider of the default model."}
	}
	st.AssistantModel = strings.TrimSpace(st.AssistantModel)
	if len(st.AssistantModel) > 200 {
		return &FieldError{"assistant.model", "Model id is too long."}
	}
	if st.AssistantProviderID != nil {
		if _, err := q.GetPlatformAIProvider(ctx, *st.AssistantProviderID); errors.Is(err, pgx.ErrNoRows) {
			return &FieldError{"assistant.provider_id", "Unknown provider."}
		} else if err != nil {
			return err
		}
		if st.AssistantModel == "" {
			return &FieldError{"assistant.model", "Choose the assistant's model."}
		}
	} else if st.AssistantModel != "" {
		return &FieldError{"assistant.provider_id", "Choose the provider of the assistant's model."}
	}
	raw, _ := json.Marshal(st)
	return q.UpsertPlatformSetting(ctx, db.UpsertPlatformSettingParams{Key: PlatformSettingKey, Value: raw})
}

// ── Platform keys (platform admin panel; tenant.Platform contexts) ─────────

// ListPlatformProviders returns Messora's keys (sealed).
func (s *Service) ListPlatformProviders(ctx context.Context) ([]db.PlatformAiProvider, error) {
	return s.q.ListPlatformAIProviders(ctx)
}

// PlatformModelCounts counts the catalogue entries of each platform key.
func (s *Service) PlatformModelCounts(ctx context.Context) (map[uuid.UUID]int64, error) {
	rows, err := s.q.ListPlatformAIModels(ctx, true)
	if err != nil {
		return nil, err
	}
	out := map[uuid.UUID]int64{}
	for _, r := range rows {
		out[r.ProviderID]++
	}
	return out, nil
}

// GetPlatformProvider returns one of Messora's keys.
func (s *Service) GetPlatformProvider(ctx context.Context, id uuid.UUID) (db.PlatformAiProvider, error) {
	p, err := s.q.GetPlatformAIProvider(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return p, ErrNotFound
	}
	return p, err
}

// ErrProviderExists is returned for a second key of the same kind.
var ErrProviderExists = errors.New("ai: the platform already has a key for this provider")

// CreatePlatformProvider stores Messora's key for a kind and checks it.
func (s *Service) CreatePlatformProvider(ctx context.Context, in ProviderInput) (db.PlatformAiProvider, error) {
	if err := s.validKind(in.Kind); err != nil {
		return db.PlatformAiProvider{}, err
	}
	if platformRefused(in.Kind, nil) {
		return db.PlatformAiProvider{}, &FieldError{"kind", platformDeepSeekKey}
	}
	name, err := validName(deref(in.Name))
	if err != nil {
		return db.PlatformAiProvider{}, err
	}
	key := deref(in.APIKey)
	if err := validKey(key); err != nil {
		return db.PlatformAiProvider{}, err
	}
	var base *string
	if in.BaseURL != nil {
		b, err := ValidateBaseURL(in.Kind, *in.BaseURL)
		if err != nil {
			return db.PlatformAiProvider{}, &FieldError{"base_url", err.Error()}
		}
		if platformRefused(in.Kind, &b) {
			return db.PlatformAiProvider{}, &FieldError{"base_url", platformDeepSeekKey}
		}
		if b != "" {
			base = &b
		}
	}
	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	}
	id := uuid.Must(uuid.NewV7())
	sealed, err := s.sealer.Seal([]byte(key), platformKeyAD(id))
	if err != nil {
		return db.PlatformAiProvider{}, err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		_, err := q.InsertPlatformAIProvider(ctx, db.InsertPlatformAIProviderParams{ID: id, Kind: string(in.Kind), Name: name,
			ApiKeyEnc: sealed, KeyLast4: Last4(key), BaseUrl: base, Enabled: enabled})
		if isUnique(err) {
			return ErrProviderExists
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.ai_provider_create", EntityType: "platform_ai_provider", EntityID: &id,
			Changes: map[string]any{"kind": in.Kind, "name": name, "base_url": base, "enabled": enabled}})
	})
	if err != nil {
		return db.PlatformAiProvider{}, err
	}
	return s.TestPlatformProvider(ctx, id)
}

// UpdatePlatformProvider renames, rotates, re-points or switches a key. A
// key that may not be a platform key (stored before that rule) can only be
// renamed, switched off or pointed elsewhere.
func (s *Service) UpdatePlatformProvider(ctx context.Context, id uuid.UUID, in ProviderInput) (db.PlatformAiProvider, error) {
	cur, err := s.GetPlatformProvider(ctx, id)
	if err != nil {
		return cur, err
	}
	params := db.UpdatePlatformAIProviderParams{ID: id, Enabled: in.Enabled}
	changes := map[string]any{}
	base := cur.BaseUrl
	if in.BaseURL != nil {
		base = in.BaseURL
	}
	if platformRefused(Kind(cur.Kind), base) {
		switch {
		case in.APIKey != nil:
			return cur, &FieldError{"api_key", platformDeepSeekKey}
		case in.BaseURL != nil:
			return cur, &FieldError{"base_url", platformDeepSeekKey}
		case in.Enabled != nil && *in.Enabled:
			return cur, &FieldError{"enabled", platformDeepSeekKey}
		}
	}
	if in.Name != nil {
		n, err := validName(*in.Name)
		if err != nil {
			return cur, err
		}
		params.Name = &n
		changes["name"] = []any{cur.Name, n}
	}
	if in.APIKey != nil {
		if err := validKey(*in.APIKey); err != nil {
			return cur, err
		}
		sealed, err := s.sealer.Seal([]byte(*in.APIKey), platformKeyAD(id))
		if err != nil {
			return cur, err
		}
		params.ApiKeyEnc = sealed
		params.KeyLast4 = ptr(Last4(*in.APIKey))
		changes["api_key_rotated"] = true
	}
	if in.BaseURL != nil {
		b, err := ValidateBaseURL(Kind(cur.Kind), *in.BaseURL)
		if err != nil {
			return cur, &FieldError{"base_url", err.Error()}
		}
		params.SetBaseUrl = true
		if b != "" {
			params.BaseUrl = &b
		}
		changes["base_url"] = []any{cur.BaseUrl, params.BaseUrl}
	}
	if in.Enabled != nil {
		changes["enabled"] = []any{cur.Enabled, *in.Enabled}
	}
	var p db.PlatformAiProvider
	err = s.tx(ctx, func(q *db.Queries) error {
		if p, err = q.UpdatePlatformAIProvider(ctx, params); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.ai_provider_update", EntityType: "platform_ai_provider", EntityID: &id, Changes: changes})
	})
	if err != nil {
		return p, err
	}
	if in.APIKey != nil || in.BaseURL != nil {
		return s.TestPlatformProvider(ctx, id)
	}
	return p, nil
}

// DeletePlatformProvider removes Messora's key for a kind (and its models).
// When it is the platform's default, companies without own keys get
// AI_NOT_CONFIGURED until a default is chosen again.
func (s *Service) DeletePlatformProvider(ctx context.Context, id uuid.UUID) error {
	cur, err := s.GetPlatformProvider(ctx, id)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		if _, err := q.DeletePlatformAIProvider(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.ai_provider_delete", EntityType: "platform_ai_provider", EntityID: &id,
			Changes: map[string]any{"kind": cur.Kind, "name": cur.Name}})
	})
}

func (s *Service) platformConfig(p db.PlatformAiProvider) (ProviderConfig, error) {
	key, err := s.sealer.Open(p.ApiKeyEnc, platformKeyAD(p.ID))
	if err != nil {
		return ProviderConfig{}, fmt.Errorf("ai: open the key of platform provider %s: %w", p.ID, err)
	}
	cfg := ProviderConfig{Kind: Kind(p.Kind), APIKey: string(key), HTTP: s.opts.HTTP, BaseURL: s.opts.BaseURLs[Kind(p.Kind)]}
	if p.BaseUrl != nil {
		cfg.BaseURL = *p.BaseUrl
	}
	if cfg.Kind == KindFake {
		s.mu.RLock()
		cfg.Fake = s.fake
		s.mu.RUnlock()
	}
	return cfg, nil
}

// TestPlatformProvider checks a key and refreshes its model list; the
// outcome is the provider's status (a failed check is not an error).
func (s *Service) TestPlatformProvider(ctx context.Context, id uuid.UUID) (db.PlatformAiProvider, error) {
	p, err := s.GetPlatformProvider(ctx, id)
	if err != nil {
		return p, err
	}
	if Kind(p.Kind) == KindFake && !s.opts.AllowFake {
		return s.q.SetPlatformAIProviderStatus(ctx, db.SetPlatformAIProviderStatusParams{ID: id, Status: string(StatusError),
			StatusDetail: "The fake provider is not available here (AI_FAKE_PROVIDER)."})
	}
	cfg, err := s.platformConfig(p)
	if err != nil {
		return p, err
	}
	cctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	status, detail := CheckKey(cctx, cfg)
	p, err = s.q.SetPlatformAIProviderStatus(ctx, db.SetPlatformAIProviderStatusParams{ID: id, Status: string(status),
		StatusDetail: scrub(shorten(detail), cfg.APIKey)})
	if err != nil || status != StatusOK {
		return p, err
	}
	mctx, mcancel := context.WithTimeout(ctx, 60*time.Second)
	defer mcancel()
	models, lerr := ListModels(mctx, cfg)
	if lerr != nil {
		s.log.WarnContext(ctx, "platform ai model sync failed", "provider_id", id, "error_kind", KindOf(lerr))
		return p, nil
	}
	keep := make([]string, 0, len(models))
	err = s.tx(ctx, func(q *db.Queries) error {
		for _, m := range models {
			if m.ID == "" || len(m.ID) > 200 || slices.Contains(keep, m.ID) {
				continue
			}
			caps, _ := json.Marshal(m.Capabilities)
			name := m.DisplayName
			if name == "" {
				name = m.ID
			}
			if err := q.UpsertPlatformAIModel(ctx, db.UpsertPlatformAIModelParams{ProviderID: id, ModelID: m.ID, DisplayName: name,
				ContextWindow: m.ContextWindow, MaxOutput: m.MaxOutput, Capabilities: caps, Lifecycle: m.Lifecycle}); err != nil {
				return err
			}
			keep = append(keep, m.ID)
		}
		if _, err := q.DeleteStalePlatformAIModels(ctx, db.DeleteStalePlatformAIModelsParams{ProviderID: id, Keep: keep}); err != nil {
			return err
		}
		return q.MarkPlatformAIModelsSynced(ctx, id)
	})
	if err != nil {
		return p, err
	}
	return s.GetPlatformProvider(ctx, id)
}

// PlatformModels lists the models of Messora's enabled keys with today's
// prices (the platform admin panel; companies never see them).
func (s *Service) PlatformModels(ctx context.Context) ([]ModelView, error) {
	rows, err := s.q.ListPlatformAIModels(ctx, false)
	if err != nil {
		return nil, err
	}
	out := make([]ModelView, len(rows))
	for i, m := range rows {
		out[i] = ModelView{KeySource: KeySourcePlatform, Model: db.ListAIModelsRow{ProviderID: m.ProviderID, ModelID: m.ModelID,
			DisplayName: m.DisplayName, ContextWindow: m.ContextWindow, MaxOutput: m.MaxOutput, Capabilities: m.Capabilities,
			Lifecycle: m.Lifecycle, SyncedAt: m.SyncedAt, ProviderKind: m.ProviderKind, ProviderName: m.ProviderName}}
		_ = json.Unmarshal(m.Capabilities, &out[i].Capabilities)
	}
	return out, s.attachPrices(ctx, out)
}

// ── Resolution of a call ───────────────────────────────────────────────────

// route is the key a call uses: the company's own (tenant) or Messora's
// (platform).
type route struct {
	tenant   *db.AiProvider
	platform *db.PlatformAiProvider
	model    string
}

// plan returns the context tenant's plan (Default without a provider).
func (s *Service) plan(ctx context.Context) (entitlements.Plan, error) {
	if s.plans == nil {
		return entitlements.Default(), nil
	}
	return entitlements.For(ctx, s.plans)
}

// AgentsRefusal is the refusal of AI work when the workspace's AI agents
// extension is not active (ExtensionInactive reports it), nil otherwise.
// A plan without the extension system answers nil: Generate refuses it as
// before.
func (s *Service) AgentsRefusal(ctx context.Context) error {
	plan, err := s.plan(ctx)
	if err != nil {
		return err
	}
	if err := plan.Require(entitlements.AIAgents); err != nil {
		if e := NotInPlan("AI is not included in the workspace's plan", err); ExtensionInactive(e) {
			return e
		}
	}
	return nil
}

// OwnKeysAllowed reports whether the context's company may use its own AI
// keys (byo_ai_keys).
func (s *Service) OwnKeysAllowed(ctx context.Context) bool {
	p, err := s.plan(ctx)
	return err == nil && p.Has(entitlements.BYOAIKeys)
}

// errCreditsExhausted is a call with the platform's keys without credits.
var errCreditsExhausted = &Error{Kind: KindCreditsExhausted, Message: "the workspace's AI credits are used up"}

// systemKey is the platform's key id with model, when usable. Its errors are
// shown to companies and name neither.
func (s *Service) systemKey(ctx context.Context, id *uuid.UUID, model string) (route, error) {
	unavailable := &Error{Kind: KindNotConfigured, Message: systemMessage(KindNotConfigured)}
	if id == nil {
		return route{}, unavailable
	}
	p, err := s.q.GetPlatformAIProvider(ctx, *id)
	if errors.Is(err, pgx.ErrNoRows) {
		return route{}, unavailable
	}
	if err != nil {
		return route{}, err
	}
	rt := route{platform: &p, model: model}
	// Also a key stored or chosen before platformRefused existed.
	if !p.Enabled || model == "" || platformRefused(Kind(p.Kind), p.BaseUrl) || (Kind(p.Kind) == KindFake && !s.opts.AllowFake) {
		return rt, unavailable
	}
	return rt, nil
}

// platformRoute is a call with the platform's key id and model, paid with
// the company's AI credits.
func (s *Service) platformRoute(ctx context.Context, id *uuid.UUID, model string) (route, error) {
	rt, err := s.systemKey(ctx, id, model)
	if err != nil {
		return rt, err
	}
	if s.meter != nil {
		ok, err := s.meter.Available(ctx)
		if err != nil {
			return rt, err
		}
		if !ok {
			return rt, errCreditsExhausted
		}
	}
	return rt, nil
}

// resolve picks the key and model of a call. The chosen connection is the
// first of the call's, the profile's and the company default that is one of
// the company's own; anything else stored or named (a key of the platform,
// a connection that no longer exists) counts as not chosen. The company's
// own key and the model chosen for it are used when the plan includes
// byo_ai_keys and the connection is enabled. In every other case the call
// goes to the platform's default provider and model and is paid with
// credits: a company without a usable own key does not choose models.
func (s *Service) resolve(ctx context.Context, c Call) (route, error) {
	st, err := s.Settings(ctx)
	if err != nil {
		return route{}, err
	}
	if !st.Enabled {
		return route{}, &Error{Kind: KindDisabled, Message: "AI is turned off for the company"}
	}
	plan, err := s.plan(ctx)
	if err != nil {
		return route{}, err
	}
	if err := plan.Require(entitlements.AIAgents); err != nil {
		return route{}, NotInPlan("AI is not included in the workspace's plan", err)
	}
	if plan.Has(entitlements.BYOAIKeys) {
		own, model, err := s.chosenOwn(ctx, c, st)
		if err != nil {
			return route{}, err
		}
		if own != nil && s.ownUsable(*own) {
			rt := route{tenant: own, model: model}
			if model == "" {
				return rt, &Error{Kind: KindNotConfigured, Provider: Kind(own.Kind), Message: "no model is chosen for the AI provider"}
			}
			return rt, nil
		}
	}
	def, err := s.PlatformDefaults(ctx)
	if err != nil {
		return route{}, err
	}
	return s.platformRoute(ctx, def.DefaultProviderID, def.DefaultModel)
}

// ownUsable reports whether a company connection may serve calls. A key the
// provider rejects still counts: the company sees the error instead of
// spending credits unnoticed.
func (s *Service) ownUsable(p db.AiProvider) bool {
	return p.Enabled && (Kind(p.Kind) != KindFake || s.opts.AllowFake)
}

// chosenOwn is the company connection a call is meant for and its model
// (nil = none is chosen).
func (s *Service) chosenOwn(ctx context.Context, c Call, st Settings) (*db.AiProvider, string, error) {
	model := ""
	if own, err := s.ownConnection(ctx, s.q, c.ProviderID); err != nil {
		return nil, "", err
	} else if own != nil {
		return own, s.modelOf(own.ID, c.Model, st), nil
	}
	if c.ProfileID != nil {
		pr, err := s.q.GetAIProfile(ctx, *c.ProfileID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, "", err
		}
		if err == nil {
			pid, m, err := s.profileChoice(ctx, s.q, pr, st)
			if err != nil {
				return nil, "", err
			}
			own, err := s.ownConnection(ctx, s.q, pid)
			if err != nil {
				return nil, "", err
			}
			if own != nil {
				if c.ProviderID == nil && c.Model != "" {
					m = &c.Model
				}
				return own, s.modelOf(own.ID, deref(m), st), nil
			}
		}
	}
	own, err := s.ownConnection(ctx, s.q, st.DefaultProviderID)
	if err != nil || own == nil {
		return nil, "", err
	}
	if c.ProviderID == nil {
		model = c.Model
	}
	return own, s.modelOf(own.ID, model, st), nil
}

// modelOf is model, else the company's default model when id is the default
// connection.
func (s *Service) modelOf(id uuid.UUID, model string, st Settings) string {
	if model == "" && st.DefaultProviderID != nil && *st.DefaultProviderID == id {
		return st.DefaultModel
	}
	return model
}

// ownConnection returns the company's connection id (nil when id is nil or
// is none of its connections).
func (s *Service) ownConnection(ctx context.Context, q db.Querier, id *uuid.UUID) (*db.AiProvider, error) {
	if id == nil {
		return nil, nil
	}
	p, err := q.GetAIProvider(ctx, *id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// profileChoice is the connection and model a stored profile really chooses:
// one of the company's connections, or nil (the company default). A key of
// the platform chosen before only own connections could be is dropped with
// its model; a model without a connection counts for the company's default
// connection when that one lists it.
func (s *Service) profileChoice(ctx context.Context, q db.Querier, pr db.AiProfile, st Settings) (*uuid.UUID, *string, error) {
	if pr.ProviderID != nil {
		return pr.ProviderID, pr.Model, nil
	}
	if pr.Model == nil || pr.PlatformProviderID != nil || st.DefaultProviderID == nil {
		return nil, nil, nil
	}
	_, err := q.GetAIModel(ctx, db.GetAIModelParams{ProviderID: *st.DefaultProviderID, ModelID: *pr.Model})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	return st.DefaultProviderID, pr.Model, nil
}

// routeConfig opens the route's key.
func (s *Service) routeConfig(rt route) (ProviderConfig, error) {
	if rt.tenant != nil {
		return s.config(*rt.tenant)
	}
	if rt.platform != nil {
		return s.platformConfig(*rt.platform)
	}
	return ProviderConfig{}, &Error{Kind: KindNotConfigured, Message: "no AI provider"}
}

// attachPrices fills each view's price valid now.
func (s *Service) attachPrices(ctx context.Context, out []ModelView) error {
	prices, err := s.q.ListAIPrices(ctx)
	if err != nil {
		return err
	}
	domain := make([]Price, 0, len(prices))
	byID := map[uuid.UUID]db.GetAIPriceRow{}
	for _, p := range prices {
		r := db.GetAIPriceRow(p)
		domain = append(domain, priceFromRow(r))
		byID[r.ID] = r
	}
	now := s.opts.Now()
	for i := range out {
		m := out[i].Model
		if p, ok := SelectPrice(domain, Kind(m.ProviderKind), m.ModelID, now); ok {
			r := byID[p.ID]
			out[i].Price = &r
		}
	}
	return nil
}
