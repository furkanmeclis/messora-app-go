package alerts

import (
	"log/slog"
	"net/http"
	"slices"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// Handler serves the platform admin panel's alerts page.
type Handler struct {
	svc      *Service
	defaults func() Monitor
	log      *slog.Logger
}

// NewHandler returns the handler; defaults are the monitor's own targets
// (the installation's addresses) shown for empty fields.
func NewHandler(svc *Service, defaults func() Monitor, log *slog.Logger) *Handler {
	return &Handler{svc: svc, defaults: defaults, log: log}
}

// GetAlertSettings implements api.ServerInterface.
func (h *Handler) GetAlertSettings(w http.ResponseWriter, r *http.Request) {
	s, err := h.svc.Settings(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, h.view(r, s))
}

// UpdateAlertSettings implements api.ServerInterface.
func (h *Handler) UpdateAlertSettings(w http.ResponseWriter, r *http.Request) {
	var in api.AlertSettings
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	s, err := h.svc.SaveSettings(r.Context(), FromAPI(in))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, h.view(r, s))
}

// SendTestAlert implements api.ServerInterface.
func (h *Handler) SendTestAlert(w http.ResponseWriter, r *http.Request) {
	var in api.TestAlertRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	to := ""
	if in.To != nil {
		to = string(*in.To)
	}
	ev, err := h.svc.Test(r.Context(), to)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, EventToAPI(ev))
}

// ListAlertEvents implements api.ServerInterface.
func (h *Handler) ListAlertEvents(w http.ResponseWriter, r *http.Request, p api.ListAlertEventsParams) {
	limit := 50
	if p.Limit != nil {
		limit = *p.Limit
	}
	evs, err := h.svc.Events(r.Context(), limit)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.AlertEvent, len(evs))
	for i, e := range evs {
		out[i] = EventToAPI(e)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func (h *Handler) view(r *http.Request, s Settings) api.AlertSettingsView {
	a := ToAPI(s)
	d := Monitor{}
	if h.defaults != nil {
		d = h.defaults()
	}
	return api.AlertSettingsView{Recipients: a.Recipients, CooldownMinutes: a.CooldownMinutes, QuietHours: a.QuietHours,
		Rules: a.Rules, Monitor: a.Monitor, Defaults: targets(d), SenderConfigured: h.svc.SenderConfigured(r.Context())}
}

func str(s string) *string { return &s }
func num(n int) *int       { return &n }

func targets(m Monitor) api.MonitorTargets {
	hosts := append([]string{}, m.CertHosts...)
	return api.MonitorTargets{AppUrl: str(m.AppURL), AdminUrl: str(m.AdminURL), ApiUrl: str(m.APIURL), HooksUrl: str(m.HooksURL),
		WebsiteUrl: str(m.WebsiteURL), CertHosts: &hosts}
}

// ToAPI is the API view of s.
func ToAPI(s Settings) api.AlertSettings {
	out := api.AlertSettings{CooldownMinutes: s.CooldownMinutes, Recipients: make([]openapi_types.Email, len(s.Recipients))}
	for i, r := range s.Recipients {
		out.Recipients[i] = openapi_types.Email(r)
	}
	out.QuietHours.Enabled, out.QuietHours.Start, out.QuietHours.End, out.QuietHours.Timezone =
		s.QuietHours.Enabled, s.QuietHours.Start, s.QuietHours.End, s.QuietHours.Timezone
	for _, k := range Kinds {
		r := s.Rule(k)
		out.Rules = append(out.Rules, api.AlertRule{Event: api.AlertEventKind(k), Enabled: r.Enabled, Severity: api.AlertSeverity(r.Severity)})
	}
	m := s.Monitor
	t := targets(m)
	out.Monitor = api.MonitorSettings{AppUrl: t.AppUrl, AdminUrl: t.AdminUrl, ApiUrl: t.ApiUrl, HooksUrl: t.HooksUrl,
		WebsiteUrl: t.WebsiteUrl, CertHosts: t.CertHosts, FailureThreshold: num(m.FailureThreshold),
		RecoveryThreshold: num(m.RecoveryThreshold), QueueBacklog: num(m.QueueBacklog), FailedJobsSpike: num(m.FailedJobsSpike),
		CertWarnDays: num(m.CertWarnDays), BackupStaleHours: num(m.BackupStaleHours), DiskFreePercent: num(m.DiskFreePercent)}
	return out
}

// FromAPI converts the admin's input; rules not listed keep their default.
func FromAPI(in api.AlertSettings) Settings {
	s := Settings{CooldownMinutes: in.CooldownMinutes, Recipients: make([]string, len(in.Recipients)), Rules: map[Kind]Rule{},
		QuietHours: QuietHours{Enabled: in.QuietHours.Enabled, Start: in.QuietHours.Start, End: in.QuietHours.End,
			Timezone: in.QuietHours.Timezone}}
	for i, r := range in.Recipients {
		s.Recipients[i] = string(r)
	}
	for _, r := range in.Rules {
		s.Rules[Kind(r.Event)] = Rule{Enabled: r.Enabled, Severity: Severity(r.Severity)}
	}
	m := in.Monitor
	val := func(p *string) string {
		if p == nil {
			return ""
		}
		return *p
	}
	n := func(p *int) int {
		if p == nil {
			return 0
		}
		return *p
	}
	s.Monitor = Monitor{AppURL: val(m.AppUrl), AdminURL: val(m.AdminUrl), APIURL: val(m.ApiUrl), HooksURL: val(m.HooksUrl),
		WebsiteURL: val(m.WebsiteUrl), FailureThreshold: n(m.FailureThreshold), RecoveryThreshold: n(m.RecoveryThreshold),
		QueueBacklog: n(m.QueueBacklog), FailedJobsSpike: n(m.FailedJobsSpike), CertWarnDays: n(m.CertWarnDays),
		BackupStaleHours: n(m.BackupStaleHours), DiskFreePercent: n(m.DiskFreePercent)}
	if m.CertHosts != nil {
		s.Monitor.CertHosts = slices.Clone(*m.CertHosts)
	}
	return s
}

// EventToAPI is the API view of e.
func EventToAPI(e Event) api.AlertEvent {
	d := e.Detail
	if d == nil {
		d = map[string]string{}
	}
	return api.AlertEvent{Id: e.ID, Kind: string(e.Kind), Severity: api.AlertSeverity(e.Severity), Title: e.Title, Recovered: e.Recovered,
		Outcome: api.AlertEventOutcome(e.Outcome), Recipients: e.Recipients, Detail: d, CreatedAt: e.CreatedAt}
}
