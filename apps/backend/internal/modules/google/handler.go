package google

import (
	"log/slog"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Handler serves the Google operations of the platform admin panel.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func respond[T any](h *Handler, w http.ResponseWriter, r *http.Request, status int, v T, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, v)
}

func decode[T any](h *Handler, w http.ResponseWriter, r *http.Request) (T, bool) {
	var v T
	if err := httpx.Decode(r, &v); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return v, false
	}
	return v, true
}

func on(v *bool) bool { return v != nil && *v }

// GetPlatformGoogleSettings implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Settings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformGoogleSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformGoogleSettings(w http.ResponseWriter, r *http.Request) {
	if req, ok := decode[api.UpdatePlatformGoogleSettingsRequest](h, w, r); ok {
		v, err := h.svc.UpdateSettings(r.Context(), req)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// TestPlatformGoogle implements api.ServerInterface.
func (h *Handler) TestPlatformGoogle(w http.ResponseWriter, r *http.Request) {
	if req, ok := decode[api.PlatformGoogleTestRequest](h, w, r); ok {
		v, err := h.svc.Test(r.Context(), req.Service)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// GetPlatformGoogleAnalytics implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleAnalytics(w http.ResponseWriter, r *http.Request, p api.GetPlatformGoogleAnalyticsParams) {
	v, err := h.svc.Analytics(r.Context(), p.From, p.To, on(p.Refresh))
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformGoogleRealtime implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleRealtime(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Realtime(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformGoogleConversions implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleConversions(w http.ResponseWriter, r *http.Request, p api.GetPlatformGoogleConversionsParams) {
	v, err := h.svc.Conversions(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// ExportPlatformGoogleConversions implements api.ServerInterface.
func (h *Handler) ExportPlatformGoogleConversions(w http.ResponseWriter, r *http.Request, p api.ExportPlatformGoogleConversionsParams) {
	if err := h.svc.WriteConversionsCSV(r.Context(), w, p); err != nil {
		httpx.WriteError(w, r, err, h.log)
	}
}

// GetPlatformGoogleSearch implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleSearch(w http.ResponseWriter, r *http.Request, p api.GetPlatformGoogleSearchParams) {
	v, err := h.svc.Search(r.Context(), p.From, p.To, on(p.Refresh))
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformGoogleSearchQuery implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleSearchQuery(w http.ResponseWriter, r *http.Request, p api.GetPlatformGoogleSearchQueryParams) {
	v, err := h.svc.SearchDetail(r.Context(), api.Query, p.Query, p.From, p.To)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformGoogleSearchPage implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleSearchPage(w http.ResponseWriter, r *http.Request, p api.GetPlatformGoogleSearchPageParams) {
	v, err := h.svc.SearchDetail(r.Context(), api.Page, p.Url, p.From, p.To)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformGoogleSync implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleSync(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.SyncStatus(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// SyncPlatformGoogle implements api.ServerInterface.
func (h *Handler) SyncPlatformGoogle(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.RequestSync(r.Context())
	respond(h, w, r, http.StatusAccepted, v, err)
}

// ListPlatformGoogleSitemaps implements api.ServerInterface.
func (h *Handler) ListPlatformGoogleSitemaps(w http.ResponseWriter, r *http.Request, p api.ListPlatformGoogleSitemapsParams) {
	v, err := h.svc.Sitemaps(r.Context(), on(p.Refresh))
	respond(h, w, r, http.StatusOK, v, err)
}

// SubmitPlatformGoogleSitemap implements api.ServerInterface.
func (h *Handler) SubmitPlatformGoogleSitemap(w http.ResponseWriter, r *http.Request) {
	if req, ok := decode[api.SubmitPlatformGoogleSitemapRequest](h, w, r); ok {
		v, err := h.svc.SubmitSitemap(r.Context(), req.Url)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// GetPlatformGoogleIndex implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleIndex(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Index(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// RefreshPlatformGoogleIndex implements api.ServerInterface.
func (h *Handler) RefreshPlatformGoogleIndex(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.RefreshIndex(r.Context())
	respond(h, w, r, http.StatusAccepted, v, err)
}

// InspectPlatformGoogleUrl implements api.ServerInterface.
func (h *Handler) InspectPlatformGoogleUrl(w http.ResponseWriter, r *http.Request) { //nolint:revive // the generated interface's name
	if req, ok := decode[api.InspectPlatformGoogleUrlRequest](h, w, r); ok {
		v, err := h.svc.InspectPage(r.Context(), req.Url)
		respond(h, w, r, http.StatusOK, v, err)
	}
}

// GetPlatformGoogleTags implements api.ServerInterface.
func (h *Handler) GetPlatformGoogleTags(w http.ResponseWriter, r *http.Request, p api.GetPlatformGoogleTagsParams) {
	v, err := h.svc.Tags(r.Context(), deref(p.Workspace), on(p.Refresh))
	respond(h, w, r, http.StatusOK, v, err)
}

// CreatePlatformGoogleTag implements api.ServerInterface.
func (h *Handler) CreatePlatformGoogleTag(w http.ResponseWriter, r *http.Request) {
	if req, ok := decode[api.CreatePlatformGoogleTagRequest](h, w, r); ok {
		v, err := h.svc.CreateTag(r.Context(), req)
		respond(h, w, r, http.StatusCreated, v, err)
	}
}

// PublishPlatformGoogleTags implements api.ServerInterface.
func (h *Handler) PublishPlatformGoogleTags(w http.ResponseWriter, r *http.Request) {
	if req, ok := decode[api.PublishPlatformGoogleTagsRequest](h, w, r); ok {
		v, err := h.svc.Publish(r.Context(), req)
		respond(h, w, r, http.StatusOK, v, err)
	}
}
