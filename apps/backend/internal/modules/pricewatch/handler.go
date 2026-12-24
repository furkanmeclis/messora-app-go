package pricewatch

import (
	"context"
	"log/slog"
	"net/http"
	"slices"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the price checks of the platform admin panel.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) overview(w http.ResponseWriter, r *http.Request, err error) {
	var v api.PriceChecks
	if err == nil {
		v, err = h.svc.Overview(r.Context())
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, v)
}

// GetPlatformPriceChecks implements api.ServerInterface.
func (h *Handler) GetPlatformPriceChecks(w http.ResponseWriter, r *http.Request) {
	h.overview(w, r, nil)
}

// RunPlatformPriceChecks implements api.ServerInterface.
func (h *Handler) RunPlatformPriceChecks(w http.ResponseWriter, r *http.Request) {
	var req api.RunPriceChecksRequest
	err := httpx.Decode(r, &req)
	for _, s := range req.Sources {
		if err != nil {
			break
		}
		// The known source, never the request's own text: it is logged.
		i := slices.Index(Sources, Source(s))
		if i < 0 {
			err = apperr.Validation("sources", "Choose meta, openai, anthropic or gemini.")
			break
		}
		err = h.svc.Check(r.Context(), Sources[i])
	}
	h.overview(w, r, err)
}

// ApplyPlatformPriceChanges implements api.ServerInterface.
func (h *Handler) ApplyPlatformPriceChanges(w http.ResponseWriter, r *http.Request) {
	var req api.ApplyPriceChangesRequest
	err := httpx.Decode(r, &req)
	if err == nil {
		in := make([]Choice, len(req.Changes))
		for i, c := range req.Changes {
			in[i] = Choice{Kind: ai.Kind(c.ProviderKind), Model: c.Model, Digest: c.Digest, Held: c.ConfirmHeld != nil && *c.ConfirmHeld}
		}
		var actor *openapi_types.UUID
		if p := principal.From(r.Context()); p != nil {
			actor = &p.ID
		}
		err = h.svc.Apply(r.Context(), in, actor)
	}
	h.overview(w, r, err)
}

// Overview is what the admin panel shows.
func (s *Service) Overview(ctx context.Context) (api.PriceChecks, error) {
	out := api.PriceChecks{Scheduled: s.o.Scheduled, Providers: []api.PriceCheckProvider{}}
	st, err := s.load(ctx, s.o.Queries)
	if err != nil {
		return out, err
	}
	status := func(src Source) api.PriceCheckStatus {
		c := st[src]
		return api.PriceCheckStatus{Url: s.url(src), LastCheckedAt: c.LastCheckedAt, LastReadAt: c.LastReadAt, Error: c.Error, FailingSince: c.FailingAt}
	}
	cards, err := s.cards(ctx, st[Meta])
	if err != nil {
		return out, err
	}
	out.Meta = api.PriceCheckMeta{Status: status(Meta), Cards: []api.PriceCheckCard{}}
	for _, c := range cards {
		out.Meta.Cards = append(out.Meta.Cards, api.PriceCheckCard{EffectiveFrom: openapi_types.Date{Time: c.EffectiveFrom}, Upcoming: c.Upcoming, Imported: c.Imported})
	}
	dates, err := s.o.Queries.MetaRateDates(pctx(ctx))
	if err != nil {
		return out, err
	}
	for _, d := range dates {
		out.Meta.LastUpdatedAt = later(out.Meta.LastUpdatedAt, d.ImportedAt)
	}
	in, err := s.inputs(ctx)
	if err != nil {
		return out, err
	}
	for _, src := range Sources {
		if src == Meta {
			continue
		}
		changes, unchecked := s.compare(src, st[src], in)
		p := api.PriceCheckProvider{ProviderKind: api.AIProviderKind(src), Status: status(src), ModelsRead: len(st[src].Models),
			Changes: []api.PriceCheckChange{}, Unchecked: append([]string{}, unchecked...)}
		for _, r := range in.prices {
			if r.ProviderKind == string(src) {
				p.LastUpdatedAt = later(p.LastUpdatedAt, r.UpdatedAt)
			}
		}
		for _, c := range changes {
			v := api.PriceCheckChange{Model: c.Model, Change: api.PriceCheckChangeChange(c.Change), Next: figuresToAPI(c.Next), Digest: c.Digest,
				Held: []api.PriceCheckChangeHeld{}}
			if c.Current != nil {
				f := figuresToAPI(*c.Current)
				v.Current = &f
			}
			for _, h := range c.Held {
				v.Held = append(v.Held, api.PriceCheckChangeHeld(h))
			}
			p.Changes = append(p.Changes, v)
		}
		out.Providers = append(out.Providers, p)
	}
	return out, nil
}

func later(a *time.Time, b time.Time) *time.Time {
	if a != nil && a.After(b) {
		return a
	}
	return &b
}

func trimP(v *string) *string {
	if v == nil {
		return nil
	}
	t := trim(*v)
	return &t
}

func figuresToAPI(p ai.PriceInput) api.PriceCheckFigures {
	out := api.PriceCheckFigures{Currency: p.Currency, Input: trim(p.Input), Output: trim(p.Output), CachedInput: trimP(p.CachedInput),
		CacheWrite5m: trimP(p.CacheWrite5m), CacheWrite1h: trimP(p.CacheWrite1h), Thresholds: []api.AIPriceThreshold{}}
	for _, t := range p.Rules.Thresholds {
		out.Thresholds = append(out.Thresholds, api.AIPriceThreshold{InputTokensOver: t.InputTokensOver, Input: trimP(t.Input), Output: trimP(t.Output),
			CachedInput: trimP(t.CachedInput), CacheWrite5m: trimP(t.CacheWrite5m), CacheWrite1h: trimP(t.CacheWrite1h)})
	}
	return out
}
