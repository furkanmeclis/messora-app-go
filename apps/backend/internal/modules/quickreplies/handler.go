package quickreplies

import (
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the quick reply endpoints.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func toAPI(q db.QuickReply) api.QuickReply {
	return api.QuickReply{Id: q.ID, Shortcut: q.Shortcut, Title: q.Title, Body: q.Body, MediaAssetId: q.MediaAssetID,
		CreatedBy: q.CreatedBy, CreatedAt: q.CreatedAt, UpdatedAt: q.UpdatedAt}
}

func (h *Handler) write(w http.ResponseWriter, r *http.Request, status int, q db.QuickReply, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, toAPI(q))
}

// ListQuickReplies implements api.ServerInterface.
func (h *Handler) ListQuickReplies(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.List(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.QuickReply, len(rows))
	for i, q := range rows {
		out[i] = toAPI(q)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateQuickReply implements api.ServerInterface.
func (h *Handler) CreateQuickReply(w http.ResponseWriter, r *http.Request) {
	var req api.QuickReplyInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	f := Fields{Shortcut: req.Shortcut, Body: req.Body, MediaAssetID: req.MediaAssetId}
	if req.Title != nil {
		f.Title = *req.Title
	}
	var actor *uuid.UUID
	if p := principal.From(r.Context()); p != nil && p.Kind == principal.KindUser {
		actor = &p.ID
	}
	q, err := h.svc.Create(r.Context(), f, actor)
	h.write(w, r, http.StatusCreated, q, err)
}

// GetQuickReply implements api.ServerInterface.
func (h *Handler) GetQuickReply(w http.ResponseWriter, r *http.Request, id api.QuickReplyId) {
	q, err := h.svc.Get(r.Context(), id)
	h.write(w, r, http.StatusOK, q, err)
}

// UpdateQuickReply implements api.ServerInterface.
func (h *Handler) UpdateQuickReply(w http.ResponseWriter, r *http.Request, id api.QuickReplyId) {
	var req api.QuickReplyUpdate
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	p := Patch{Shortcut: req.Shortcut, Title: req.Title, Body: req.Body}
	if req.MediaAssetId != nil {
		if *req.MediaAssetId == "" {
			p.ClearMedia = true
		} else {
			aid, err := uuid.Parse(*req.MediaAssetId)
			if err != nil {
				httpx.WriteError(w, r, apperr.Validation("media_asset_id", "media_asset_id is a library file id."), h.log)
				return
			}
			p.MediaAssetID = &aid
		}
	}
	q, err := h.svc.Update(r.Context(), id, p)
	h.write(w, r, http.StatusOK, q, err)
}

// DeleteQuickReply implements api.ServerInterface.
func (h *Handler) DeleteQuickReply(w http.ResponseWriter, r *http.Request, id api.QuickReplyId) {
	if err := h.svc.Delete(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
