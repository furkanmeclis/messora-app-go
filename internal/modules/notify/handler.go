package notify

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the notification API (api.ServerInterface subset).
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

// Sync is the re-sync source of the user channel (realtime.Syncer).
func (h *Handler) Sync() realtime.NotificationsSince {
	return func(ctx context.Context, p *principal.Principal, since time.Time, limit int) ([]realtime.Event, error) {
		return h.svc.NotificationsSince(ctx, p.ID, since, limit)
	}
}

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

// ListNotifications implements api.ServerInterface.
func (h *Handler) ListNotifications(w http.ResponseWriter, r *http.Request, params api.ListNotificationsParams) {
	limit := 30
	if params.Limit != nil {
		limit = *params.Limit
	}
	unread := params.Unread != nil && *params.Unread
	out, err := h.svc.List(r.Context(), principal.From(r.Context()), params.Before, unread, limit)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

type readResult struct {
	Updated     int64 `json:"updated"`
	UnreadCount int64 `json:"unread_count"`
}

// MarkAllNotificationsRead implements api.ServerInterface.
func (h *Handler) MarkAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	n, unread, err := h.svc.MarkRead(r.Context(), principal.From(r.Context()), nil)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, readResult{n, unread})
}

// MarkNotificationRead implements api.ServerInterface.
func (h *Handler) MarkNotificationRead(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	n, unread, err := h.svc.MarkRead(r.Context(), principal.From(r.Context()), &id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, readResult{n, unread})
}

// GetNotificationPreferences implements api.ServerInterface.
func (h *Handler) GetNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.Preferences(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdateNotificationPreferences implements api.ServerInterface.
func (h *Handler) UpdateNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	var in api.NotificationPreferencesInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	out, err := h.svc.UpdatePreferences(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetNotificationDefaults implements api.ServerInterface.
func (h *Handler) GetNotificationDefaults(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.Defaults(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdateNotificationDefaults implements api.ServerInterface.
func (h *Handler) UpdateNotificationDefaults(w http.ResponseWriter, r *http.Request) {
	var in api.NotificationDefaultsInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	out, err := h.svc.UpdateDefaults(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListPushSubscriptions implements api.ServerInterface.
func (h *Handler) ListPushSubscriptions(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.PushDevices(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreatePushSubscription implements api.ServerInterface.
func (h *Handler) CreatePushSubscription(w http.ResponseWriter, r *http.Request) {
	var in api.PushSubscriptionInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	out, err := h.svc.AddPushDevice(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, out)
}

// DeletePushSubscription implements api.ServerInterface.
func (h *Handler) DeletePushSubscription(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	if err := h.svc.RemovePushDevice(r.Context(), principal.From(r.Context()), id); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}

type pushTestResult struct {
	Sent   int `json:"sent"`
	Failed int `json:"failed"`
}

// TestPushSubscriptions implements api.ServerInterface.
func (h *Handler) TestPushSubscriptions(w http.ResponseWriter, r *http.Request) {
	p := principal.From(r.Context())
	locale := h.svc.localeOf(r.Context(), p)
	sent, failed, err := h.svc.TestPush(r.Context(), p, locale)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, pushTestResult{sent, failed})
}

// GetPlatformWebPush implements api.ServerInterface.
func (h *Handler) GetPlatformWebPush(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.PlatformWebPush(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdatePlatformWebPush implements api.ServerInterface.
func (h *Handler) UpdatePlatformWebPush(w http.ResponseWriter, r *http.Request) {
	var in api.PlatformWebPushInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	out, err := h.svc.UpdatePlatformWebPush(r.Context(), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetPlatformMobilePush implements api.ServerInterface.
func (h *Handler) GetPlatformMobilePush(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.PlatformMobilePush(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdatePlatformMobilePush implements api.ServerInterface.
func (h *Handler) UpdatePlatformMobilePush(w http.ResponseWriter, r *http.Request) {
	var in api.PlatformMobilePushInput
	if err := httpx.Decode(r, &in); err != nil {
		h.fail(w, r, err)
		return
	}
	out, err := h.svc.UpdatePlatformMobilePush(r.Context(), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
