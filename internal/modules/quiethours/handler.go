package quiethours

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves GET/PUT /settings/quiet-hours.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

// View is the quiet hours with the window in effect or next.
func (s *Service) View(ctx context.Context, st Settings) api.QuietHours {
	zone := s.zoneName(ctx)
	loc := Location(zone)
	days := make([]api.QuietHoursDay, 0, len(st.Days))
	for _, d := range st.Days {
		days = append(days, api.QuietHoursDay(d))
	}
	out := api.QuietHours{Enabled: st.Enabled, Start: st.Start, End: st.End, Days: days, TimeZone: loc.String()}
	now := s.now()
	if w, ok := st.Next(now, loc); ok {
		out.NextWindow = &api.QuietHoursWindow{Start: w.Start.UTC(), End: w.End.UTC()}
		out.Active = !now.Before(w.Start)
	}
	return out
}

// GetQuietHours implements api.ServerInterface.
func (h *Handler) GetQuietHours(w http.ResponseWriter, r *http.Request) {
	st, err := Load(r.Context(), h.svc.q)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, h.svc.View(r.Context(), st))
}

// UpdateQuietHours implements api.ServerInterface.
func (h *Handler) UpdateQuietHours(w http.ResponseWriter, r *http.Request) {
	var req api.QuietHoursSettings
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := Settings{Enabled: req.Enabled, Start: req.Start, End: req.End, Days: make([]string, 0, len(req.Days))}
	for _, d := range req.Days {
		in.Days = append(in.Days, string(d))
	}
	actor := principal.From(r.Context())
	var saved Settings
	err := database.InTx(r.Context(), h.svc.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		old, err := Load(r.Context(), q)
		if err != nil {
			return err
		}
		if saved, err = save(r.Context(), q, in, &actor.ID); err != nil {
			return err
		}
		return audit.Record(r.Context(), q, audit.Entry{Action: "settings.quiet_hours_update", EntityType: "settings",
			Changes: map[string]any{"before": old, "after": saved}})
	})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.svc.Invalidate(r.Context())
	httpx.JSON(w, r, http.StatusOK, h.svc.View(r.Context(), saved))
}
