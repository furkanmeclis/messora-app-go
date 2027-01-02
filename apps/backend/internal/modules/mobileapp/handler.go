package mobileapp

import (
	"compress/gzip"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the module's operations.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func platformConfig(p PlatformVersions) api.MobileAppPlatformConfig {
	return api.MobileAppPlatformConfig{LatestVersion: p.Latest, MinimumVersion: p.Minimum, StoreUrl: p.StoreURL,
		MessageTr: p.MessageTR, MessageEn: p.MessageEN}
}

// GetMobileAppConfig implements api.ServerInterface (public: served by the
// application's public route, cacheable for five minutes).
func (h *Handler) GetMobileAppConfig(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Versions(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.MobileAppConfig{Ios: platformConfig(v.IOS), Android: platformConfig(v.Android)})
}

func str(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// CreateMobileErrorReports implements api.ServerInterface (public: served by
// the application's public route with its per-address limit).
func (h *Handler) CreateMobileErrorReports(w http.ResponseWriter, r *http.Request) {
	var in api.MobileErrorReportBatch
	// Lenient on purpose: an app newer than the server may send more fields.
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, MaxBodyBytes)).Decode(&in); err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			httpx.WriteError(w, r, &apperr.Error{Status: http.StatusRequestEntityTooLarge, Code: "PAYLOAD_TOO_LARGE",
				Message: "Send at most 256 KB of reports at a time."}, h.log)
			return
		}
		httpx.WriteError(w, r, apperr.Validation("", "Request body is not valid JSON for this operation"), h.log)
		return
	}
	if len(in.Reports) == 0 || len(in.Reports) > MaxBatch {
		httpx.WriteError(w, r, apperr.Validation("reports", "Send 1 to 20 reports."), h.log)
		return
	}
	reports := make([]Report, len(in.Reports))
	for i, x := range in.Reports {
		rep := Report{Platform: string(x.Platform), AppVersion: x.AppVersion, BuildNumber: str(x.BuildNumber), UpdateID: str(x.UpdateId),
			RuntimeVersion: str(x.RuntimeVersion), OSVersion: str(x.OsVersion), DeviceModel: str(x.DeviceModel), Locale: str(x.Locale),
			Kind: string(x.Kind), Name: x.Name, Message: str(x.Message), Stack: str(x.Stack), Screen: str(x.Screen),
			OccurredAt: x.OccurredAt, InstallID: x.InstallId}
		if x.Breadcrumbs != nil {
			rep.Breadcrumbs = *x.Breadcrumbs
		}
		if x.SignedIn != nil {
			rep.SignedIn = *x.SignedIn
		}
		reports[i] = rep
	}
	n := h.svc.Ingest(r.Context(), reports)
	httpx.JSON(w, r, http.StatusAccepted, api.MobileErrorReportReceipt{Accepted: n})
}

// GetMobileWidgetSummary implements api.ServerInterface.
func (h *Handler) GetMobileWidgetSummary(w http.ResponseWriter, r *http.Request) {
	s, err := h.svc.WidgetSummary(r.Context(), principal.From(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.MobileWidgetSummary{GeneratedAt: s.GeneratedAt}
	if s.Inbox != nil {
		in := &api.MobileWidgetInbox{Unread: s.Inbox.Unread, Unassigned: s.Inbox.Unassigned, AssignedToMe: s.Inbox.AssignedToMe,
			Conversations: make([]api.MobileWidgetConversation, len(s.Inbox.Conversations))}
		for i, c := range s.Inbox.Conversations {
			in.Conversations[i] = api.MobileWidgetConversation{Id: c.ID, ContactName: c.ContactName, Preview: c.Preview,
				LastMessageType: c.LastMessageType, Outbound: c.Outbound, LastMessageAt: c.LastMessageAt, Unread: c.Unread}
		}
		out.Inbox = in
	}
	if c := s.Campaign; c != nil {
		out.Campaign = &api.MobileWidgetCampaign{Id: c.ID, Name: c.Name, Status: api.MobileWidgetCampaignStatus(c.Status),
			Recipients: c.Recipients, Sent: c.Sent, Delivered: c.Delivered, Read: c.Read, Replied: c.Replied,
			StartedAt: c.StartedAt, FinishedAt: c.FinishedAt}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func versionsView(v Versions) api.PlatformMobileVersions {
	return api.PlatformMobileVersions{Ios: platformConfig(v.IOS), Android: platformConfig(v.Android), UpdatedAt: v.UpdatedAt}
}

// GetPlatformMobileVersions implements api.ServerInterface.
func (h *Handler) GetPlatformMobileVersions(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Versions(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, versionsView(v))
}

func platformInput(in api.PlatformMobilePlatformInput) PlatformVersions {
	return PlatformVersions{Latest: in.LatestVersion, Minimum: in.MinimumVersion, StoreURL: str(in.StoreUrl),
		MessageTR: str(in.MessageTr), MessageEN: str(in.MessageEn)}
}

// UpdatePlatformMobileVersions implements api.ServerInterface.
func (h *Handler) UpdatePlatformMobileVersions(w http.ResponseWriter, r *http.Request) {
	var in api.PlatformMobileVersionsInput
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.UpdateVersions(r.Context(), Versions{IOS: platformInput(in.Ios), Android: platformInput(in.Android)})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, versionsView(v))
}

// GetPlatformMobileVersionImpact implements api.ServerInterface.
func (h *Handler) GetPlatformMobileVersionImpact(w http.ResponseWriter, r *http.Request, p api.GetPlatformMobileVersionImpactParams) {
	imp, err := h.svc.VersionImpact(r.Context(), string(p.Platform), str(p.MinimumVersion))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.PlatformMobileVersionImpact{Platform: api.MobilePlatform(imp.Platform), MinimumVersion: imp.Minimum, Below: imp.Below,
		Unknown: imp.Unknown, Total: imp.Total, Versions: make([]api.PlatformMobileVersionCount, len(imp.Versions))}
	for i, c := range imp.Versions {
		out.Versions[i] = api.PlatformMobileVersionCount{Version: c.Version, Devices: c.Devices}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func platforms(p []string) []api.MobilePlatform {
	out := make([]api.MobilePlatform, len(p))
	for i, x := range p {
		out[i] = api.MobilePlatform(x)
	}
	return out
}

// optional is nil for an empty value.
func optional[T ~string](s string) *T {
	if s == "" {
		return nil
	}
	v := T(s)
	return &v
}

func issueView(i Issue) api.MobileErrorIssue {
	return api.MobileErrorIssue{Id: i.ID, Kind: api.MobileErrorKind(i.Kind), Name: i.Name, Message: i.Message, Culprit: i.Culprit,
		Platforms: platforms(i.Platforms), Status: api.ErrorGroupStatus(i.Status), ResolvedInVersion: i.ResolvedInVersion,
		ResolvedAt: i.ResolvedAt, Count: i.Count, Installs: i.Installs, FirstVersion: i.FirstVersion, LastVersion: i.LastVersion,
		FirstSeen: i.FirstSeen.UTC(), LastSeen: i.LastSeen.UTC(), Reason: optional[api.MobileErrorReason](Reason(i.Kind, i.Message))}
}

func detailView(d IssueDetail) api.MobileErrorIssueDetail {
	i := issueView(d.Issue)
	out := api.MobileErrorIssueDetail{Id: i.Id, Kind: i.Kind, Name: i.Name, Message: i.Message, Culprit: i.Culprit, Platforms: i.Platforms,
		Status: i.Status, ResolvedInVersion: i.ResolvedInVersion, ResolvedAt: i.ResolvedAt, Count: i.Count, Installs: i.Installs,
		FirstVersion: i.FirstVersion, LastVersion: i.LastVersion, FirstSeen: i.FirstSeen, LastSeen: i.LastSeen, Reason: i.Reason,
		Versions: make([]api.MobileErrorIssueVersion, len(d.Versions)), Events: make([]api.MobileErrorEvent, len(d.Events))}
	for k, v := range d.Versions {
		out.Versions[k] = api.MobileErrorIssueVersion{Platform: api.MobilePlatform(v.Platform), Version: v.Version, Count: v.Count,
			LastSeen: v.LastSeen.UTC()}
	}
	for k, e := range d.Events {
		crumbs := e.Breadcrumbs
		if crumbs == nil {
			crumbs = []string{}
		}
		out.Events[k] = api.MobileErrorEvent{Id: e.ID, ReceivedAt: e.ReceivedAt.UTC(), OccurredAt: e.OccurredAt.UTC(),
			Platform: api.MobilePlatform(e.Platform), AppVersion: e.AppVersion, BuildNumber: e.BuildNumber, UpdateId: e.UpdateID,
			RuntimeVersion: e.RuntimeVersion, OsVersion: e.OSVersion, DeviceModel: e.DeviceModel, Locale: e.Locale,
			Kind: api.MobileErrorKind(e.Kind), Name: e.Name, Message: e.Message, Stack: e.Stack, RawStack: e.RawStack,
			Symbolicated: e.Symbolicated, Screen: e.Screen, Breadcrumbs: crumbs, SignedIn: e.SignedIn,
			CrashedThread: optional[api.MobileErrorCrashedThread](e.CrashedThread)}
	}
	return out
}

// ListMobileErrorIssues implements api.ServerInterface.
func (h *Handler) ListMobileErrorIssues(w http.ResponseWriter, r *http.Request, p api.ListMobileErrorIssuesParams) {
	f := IssueFilter{Version: str(p.Version), Query: str(p.Q)}
	if p.Platform != nil {
		f.Platform = string(*p.Platform)
	}
	if p.Kind != nil {
		f.Kind = string(*p.Kind)
	}
	if p.Status != nil {
		f.Status = string(*p.Status)
	}
	if p.Limit != nil {
		f.Limit = *p.Limit
	}
	issues, err := h.svc.ListIssues(r.Context(), f)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.MobileErrorIssue, len(issues))
	for i, x := range issues {
		out[i] = issueView(x)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// issueEvents is how many reports the detail shows.
const issueEvents = 20

// GetMobileErrorIssue implements api.ServerInterface.
func (h *Handler) GetMobileErrorIssue(w http.ResponseWriter, r *http.Request, id api.MobileIssueId) {
	d, err := h.svc.GetIssue(r.Context(), id, issueEvents)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, detailView(d))
}

// UpdateMobileErrorIssue implements api.ServerInterface.
func (h *Handler) UpdateMobileErrorIssue(w http.ResponseWriter, r *http.Request, id api.MobileIssueId) {
	var in api.UpdateErrorGroupRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if _, err := h.svc.SetIssueStatus(r.Context(), id, string(in.Status)); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.GetMobileErrorIssue(w, r, id)
}

func tokenView(t UploadTokenInfo) api.MobileSourceMapToken {
	out := api.MobileSourceMapToken{Set: t.Set, CreatedAt: t.CreatedAt}
	if t.Hint != "" {
		h := t.Hint
		out.Hint = &h
	}
	return out
}

// ListMobileSourceMaps implements api.ServerInterface.
func (h *Handler) ListMobileSourceMaps(w http.ResponseWriter, r *http.Request, p api.ListMobileSourceMapsParams) {
	limit := 50
	if p.Limit != nil {
		limit = *p.Limit
	}
	maps, err := h.svc.ListSourceMaps(r.Context(), limit)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	tok, err := h.svc.UploadToken(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.MobileSourceMapList{Maps: make([]api.MobileSourceMap, len(maps)), Token: tokenView(tok)}
	for i, m := range maps {
		out.Maps[i] = sourceMapView(m)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func sourceMapView(m SourceMapInfo) api.MobileSourceMap {
	return api.MobileSourceMap{Id: m.ID, Platform: api.MobilePlatform(m.Platform), AppVersion: m.AppVersion, BuildNumber: m.BuildNumber,
		UpdateId: m.UpdateID, Size: m.Size, UploadedAt: m.UploadedAt.UTC()}
}

// RotateMobileSourceMapToken implements api.ServerInterface.
func (h *Handler) RotateMobileSourceMapToken(w http.ResponseWriter, r *http.Request) {
	token, info, err := h.svc.RotateUploadToken(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.MobileSourceMapNewToken{Token: token, Info: tokenView(info)})
}

// SourceMapsPath is where the build pipeline uploads source maps (outside
// the spec: authenticated by the upload token, not by a session).
const SourceMapsPath = "/api/v1/mobile/source-maps"

// UploadSourceMap serves PUT SourceMapsPath: the body is the map (gzip
// allowed with Content-Encoding: gzip), the query names its bundle
// (platform, app_version, build_number, update_id).
func (h *Handler) UploadSourceMap(w http.ResponseWriter, r *http.Request) {
	token, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	ok, err := h.svc.CheckUploadToken(r.Context(), strings.TrimSpace(token))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if !ok {
		httpx.WriteError(w, r, apperr.Unauthorized("UNAUTHORIZED", "Send the source map upload token as a bearer token."), h.log)
		return
	}
	q := r.URL.Query()
	k := SourceMapKey{Platform: strings.ToLower(q.Get("platform")), AppVersion: strings.TrimSpace(q.Get("app_version")),
		BuildNumber: strings.TrimSpace(q.Get("build_number")), UpdateID: strings.TrimSpace(q.Get("update_id"))}
	var body io.Reader = http.MaxBytesReader(w, r.Body, MaxSourceMapBytes)
	if strings.EqualFold(r.Header.Get("Content-Encoding"), "gzip") {
		gz, err := gzip.NewReader(body)
		if err != nil {
			httpx.WriteError(w, r, apperr.Validation("", "The body is not gzip."), h.log)
			return
		}
		defer func() { _ = gz.Close() }()
		body = gz
	}
	info, err := h.svc.UploadSourceMap(r.Context(), k, body)
	if err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			err = &apperr.Error{Status: http.StatusRequestEntityTooLarge, Code: "SOURCE_MAP_TOO_LARGE", Message: "The source map is larger than 64 MB."}
		}
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, sourceMapView(info))
}
