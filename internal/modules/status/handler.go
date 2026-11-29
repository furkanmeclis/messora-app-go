package status

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Cache lifetimes of the public documents.
const (
	CurrentCacheControl = "public, max-age=30, stale-while-revalidate=30"
	HistoryCacheControl = "public, max-age=60, stale-while-revalidate=60"
)

// Handler serves the public status and the platform admin's incidents.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

// GetPublicStatus implements api.ServerInterface. The operation is
// anonymous (x-messora-public): internal/app serves it outside the guarded
// API on any host, with CORS and the per-address limit, without a tenant.
func (h *Handler) GetPublicStatus(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Current(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	writeCached(w, r, v, CurrentCacheControl, h)
}

// GetPublicStatusHistory implements api.ServerInterface (public, like
// GetPublicStatus).
func (h *Handler) GetPublicStatusHistory(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.History(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	writeCached(w, r, v, HistoryCacheControl, h)
}

// writeCached writes v with an ETag of its body; If-None-Match gets 304.
func writeCached(w http.ResponseWriter, r *http.Request, v any, cacheControl string, h *Handler) {
	body, err := json.Marshal(v)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	body = append(body, '\n')
	sum := sha256.Sum256(body)
	etag := `"` + hex.EncodeToString(sum[:12]) + `"`
	hd := w.Header()
	hd.Set("Content-Type", "application/json; charset=utf-8")
	hd.Set("Cache-Control", cacheControl)
	hd.Set("ETag", etag)
	if inm := r.Header.Get("If-None-Match"); inm != "" {
		for _, t := range strings.Split(inm, ",") {
			if t = strings.TrimPrefix(strings.TrimSpace(t), "W/"); t == "*" || t == etag {
				w.WriteHeader(http.StatusNotModified)
				return
			}
		}
	}
	hd.Set("Content-Length", strconv.Itoa(len(body)))
	w.WriteHeader(http.StatusOK)
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
}

// ListStatusIncidents implements api.ServerInterface.
func (h *Handler) ListStatusIncidents(w http.ResponseWriter, r *http.Request, p api.ListStatusIncidentsParams) {
	limit := 50
	if p.Limit != nil {
		limit = *p.Limit
	}
	out, err := h.svc.ListIncidents(r.Context(), p.Open != nil && *p.Open, limit)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateStatusIncident implements api.ServerInterface.
func (h *Handler) CreateStatusIncident(w http.ResponseWriter, r *http.Request) {
	var in api.CreateStatusIncidentRequest
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	v, err := h.svc.CreateIncident(r.Context(), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, v)
}

// UpdateStatusIncident implements api.ServerInterface.
func (h *Handler) UpdateStatusIncident(w http.ResponseWriter, r *http.Request, id api.IncidentId) {
	var in api.UpdateStatusIncidentRequest
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	v, err := h.svc.UpdateIncident(r.Context(), id, in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, v)
}

// AddStatusIncidentUpdate implements api.ServerInterface.
func (h *Handler) AddStatusIncidentUpdate(w http.ResponseWriter, r *http.Request, id api.IncidentId) {
	var in api.StatusIncidentUpdateInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	v, err := h.svc.AddUpdate(r.Context(), id, in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, v)
}

// DeleteStatusIncident implements api.ServerInterface.
func (h *Handler) DeleteStatusIncident(w http.ResponseWriter, r *http.Request, id api.IncidentId) {
	if err := h.svc.DeleteIncident(r.Context(), id); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}
