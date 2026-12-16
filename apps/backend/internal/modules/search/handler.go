package search

import (
	"log/slog"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/ratelimit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// PerMinute bounds one session or key on GET /search (on top of the API
// budget): typing sends a request per pause, the panel debounces.
const PerMinute = 240

// Handler serves GET /search.
type Handler struct {
	svc *Service
	lim *ratelimit.Limiter
	log *slog.Logger
}

// NewHandler returns the handler; lim may be nil (no search budget).
func NewHandler(svc *Service, lim *ratelimit.Limiter, log *slog.Logger) *Handler {
	return &Handler{svc: svc, lim: lim, log: log}
}

func ranges(rs []Range) []api.SearchRange {
	out := make([]api.SearchRange, len(rs))
	for i, r := range rs {
		out[i] = api.SearchRange{Start: r.Start, Length: r.Length}
	}
	return out
}

// Search implements api.ServerInterface.
func (h *Handler) Search(w http.ResponseWriter, r *http.Request, params api.SearchParams) {
	ctx := r.Context()
	p := principal.From(ctx)
	if p == nil {
		httpx.WriteError(w, r, apperr.Unauthorized("UNAUTHORIZED", "Sign in first"), h.log)
		return
	}
	if h.lim != nil {
		res, err := h.lim.Allow(ctx, tenant.RedisKey(ctx, "rl:search:"+p.Key()), ratelimit.PerMinute(PerMinute))
		if err == nil && !res.Allowed {
			httpx.WriteError(w, r, apperr.RateLimited("RATE_LIMITED", "Too many searches; wait a moment", res.RetryAfter), h.log)
			return
		}
	}
	q, limit := "", 5
	if params.Q != nil {
		q = *params.Q
	}
	if params.Limit != nil {
		limit = *params.Limit
	}
	var kinds []Kind
	if params.Types != nil {
		for _, t := range *params.Types {
			kinds = append(kinds, Kind(t))
		}
	}
	res, err := h.svc.Search(ctx, p, q, kinds, limit)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.SearchResults{Query: res.Query, Engine: api.SearchResultsEngine(res.Engine), Groups: []api.SearchGroup{}, QuickActions: []api.SearchQuickAction{}}
	for _, g := range res.Groups {
		ag := api.SearchGroup{Type: api.SearchType(g.Kind), Total: g.Total, Hits: make([]api.SearchHit, 0, len(g.Hits))}
		for _, hit := range g.Hits {
			ah := api.SearchHit{Id: hit.ID, Type: api.SearchType(hit.Kind), Title: hit.Title, Url: hit.URL,
				Highlights: api.SearchHighlights{Title: ranges(hit.TitleRanges), Subtitle: ranges(hit.SubtitleRanges)},
				ContactId:  hit.ContactID, ConversationId: hit.ConversationID, At: hit.At}
			if hit.Subtitle != "" {
				ah.Subtitle = &hit.Subtitle
			}
			if hit.Status != "" {
				ah.Status = &hit.Status
			}
			ag.Hits = append(ag.Hits, ah)
		}
		out.Groups = append(out.Groups, ag)
	}
	for _, a := range res.QuickActions {
		qa := api.SearchQuickAction{Key: a.Key, Title: a.Title, Url: a.URL, Locked: a.Locked}
		if a.Feature != "" {
			qa.Feature = &a.Feature
		}
		out.QuickActions = append(out.QuickActions, qa)
	}
	if len(res.NotGranted) > 0 {
		left := make([]api.SearchType, 0, len(res.NotGranted))
		for _, k := range res.NotGranted {
			left = append(left, api.SearchType(k))
		}
		out.NotGranted = &left
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
