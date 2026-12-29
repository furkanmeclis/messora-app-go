package campaigns

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

func labelRefs(in []Label) *[]api.CampaignLabelRef {
	out := make([]api.CampaignLabelRef, len(in))
	for i, l := range in {
		out[i] = api.CampaignLabelRef{Id: l.ID, Name: l.Name, Color: l.Color, Group: l.Group}
	}
	return &out
}

func labelAPI(l Label) api.CampaignLabel {
	return api.CampaignLabel{Id: l.ID, Name: l.Name, Color: l.Color, Group: l.Group, Campaigns: l.Campaigns}
}

func idList(p *[]openapi_types.UUID) []uuid.UUID {
	if p == nil {
		return nil
	}
	return *p
}

// campaignFilter is the label and text part of the list's filters.
type campaignFilter struct {
	labels          []uuid.UUID
	all, unlabelled bool
	query           *string
}

func campaignFilterOf(p api.ListCampaignsParams) campaignFilter {
	f := campaignFilter{labels: uniqueIDs(idList(p.LabelIds))}
	if p.LabelMatch != nil {
		f.all, f.unlabelled = *p.LabelMatch == api.ListCampaignsParamsLabelMatchAll, *p.LabelMatch == api.ListCampaignsParamsLabelMatchNone
	}
	if f.unlabelled {
		f.labels = []uuid.UUID{}
	}
	if p.Q != nil {
		if q := fold.Text(strings.TrimSpace(*p.Q)); q != "" {
			q = "%" + strings.NewReplacer(`\`, `\\`, "%", `\%`, "_", `\_`).Replace(q) + "%"
			f.query = &q
		}
	}
	return f
}

func (h *Handler) writeLabel(w http.ResponseWriter, r *http.Request, status int, l Label, err error) {
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, status, labelAPI(l))
}

// ListCampaignLabels implements api.ServerInterface.
func (h *Handler) ListCampaignLabels(w http.ResponseWriter, r *http.Request) {
	ls, err := h.svc.Labels(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.CampaignLabel, len(ls))
	for i, l := range ls {
		out[i] = labelAPI(l)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateCampaignLabel implements api.ServerInterface.
func (h *Handler) CreateCampaignLabel(w http.ResponseWriter, r *http.Request) {
	var req api.CreateCampaignLabelRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	l, err := h.svc.CreateLabel(r.Context(), LabelInput{Name: &req.Name, Color: req.Color, Group: req.Group}, actor(r))
	h.writeLabel(w, r, http.StatusCreated, l, err)
}

// UpdateCampaignLabel implements api.ServerInterface.
func (h *Handler) UpdateCampaignLabel(w http.ResponseWriter, r *http.Request, id api.CampaignLabelId) {
	var req api.UpdateCampaignLabelRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	l, err := h.svc.UpdateLabel(r.Context(), id, LabelInput{Name: req.Name, Color: req.Color, Group: req.Group})
	h.writeLabel(w, r, http.StatusOK, l, err)
}

// DeleteCampaignLabel implements api.ServerInterface.
func (h *Handler) DeleteCampaignLabel(w http.ResponseWriter, r *http.Request, id api.CampaignLabelId) {
	if err := h.svc.DeleteLabel(r.Context(), id); err != nil {
		h.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// MergeCampaignLabel implements api.ServerInterface.
func (h *Handler) MergeCampaignLabel(w http.ResponseWriter, r *http.Request, id api.CampaignLabelId) {
	var req api.MergeCampaignLabelRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	l, err := h.svc.MergeLabel(r.Context(), id, req.IntoLabelId)
	h.writeLabel(w, r, http.StatusOK, l, err)
}

// AssignCampaignLabels implements api.ServerInterface.
func (h *Handler) AssignCampaignLabels(w http.ResponseWriter, r *http.Request) {
	var req api.AssignCampaignLabelsRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	n, err := h.svc.AssignLabels(r.Context(), req.CampaignIds, idList(req.Add), idList(req.Remove))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, map[string]int64{"changed": n})
}

// SetCampaignLabels implements api.ServerInterface.
func (h *Handler) SetCampaignLabels(w http.ResponseWriter, r *http.Request, id api.CampaignId) {
	var req api.SetCampaignLabelsRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if err := h.svc.SetLabels(r.Context(), id, req.LabelIds); err != nil {
		h.fail(w, r, err)
		return
	}
	c, err := h.svc.q.GetCampaign(r.Context(), id)
	h.write(w, r, http.StatusOK, c, err)
}

// CompareCampaigns implements api.ServerInterface.
func (h *Handler) CompareCampaigns(w http.ResponseWriter, r *http.Request, p api.CompareCampaignsParams) {
	sel := CompareSelection{CampaignIDs: idList(p.CampaignIds), LabelIDs: idList(p.LabelIds), Within: idList(p.Within), From: p.From, To: p.To}
	if p.WindowHours != nil {
		sel.WindowHours = int(*p.WindowHours)
	}
	zone := time.UTC
	if p.Tz != nil {
		var err error
		if zone, err = h.svc.CompareZone(r.Context(), *p.Tz, nil); err != nil {
			h.fail(w, r, err)
			return
		}
	}
	c, err := h.svc.Compare(r.Context(), sel, zone)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeConverted(w, r, http.StatusOK, c, func(v any) (any, error) { return convert[api.CampaignComparison](v) })
}

func comparisonExportAPI(e db.CampaignComparisonExport) api.CampaignComparisonExport {
	return api.CampaignComparisonExport{Id: e.ID, Format: api.CampaignComparisonExportFormat(e.Format), Status: api.CampaignComparisonExportStatus(e.Status),
		Filename: e.Filename, SizeBytes: e.SizeBytes, Error: e.Error, CreatedAt: e.CreatedAt, FinishedAt: e.FinishedAt, ExpiresAt: e.ExpiresAt}
}

// ListCampaignComparisonExports implements api.ServerInterface.
func (h *Handler) ListCampaignComparisonExports(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.ComparisonExports(r.Context(), actor(r))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.CampaignComparisonExport, len(rows))
	for i, e := range rows {
		out[i] = comparisonExportAPI(e)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateCampaignComparisonExport implements api.ServerInterface.
func (h *Handler) CreateCampaignComparisonExport(w http.ResponseWriter, r *http.Request) {
	var req api.CampaignComparisonExportRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in := ComparisonExportInput{Format: string(req.Format), Selection: CompareSelection{CampaignIDs: idList(req.CampaignIds),
		LabelIDs: idList(req.LabelIds), Within: idList(req.Within), From: req.From, To: req.To}}
	if req.WindowHours != nil {
		in.Selection.WindowHours = int(*req.WindowHours)
	}
	if req.Locale != nil {
		in.Locale = string(*req.Locale)
	}
	if req.Timezone != nil {
		in.Timezone = *req.Timezone
	}
	e, err := h.svc.RequestComparisonExport(r.Context(), in, actor(r))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusAccepted, comparisonExportAPI(e))
}

// DownloadCampaignComparisonExport implements api.ServerInterface.
func (h *Handler) DownloadCampaignComparisonExport(w http.ResponseWriter, r *http.Request, id openapi_types.UUID) {
	key, e, err := h.svc.OpenComparisonExport(r.Context(), id, actor(r))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	name := "export." + e.Format
	if e.Filename != nil {
		name = *e.Filename
	}
	err = storage.Serve(w, r, h.svc.ExportObjects(), key, storage.ServeOptions{ContentType: ContentType(e.Format),
		ContentDisposition: storage.DispositionHeader("attachment", name), CacheControl: "private, no-store"})
	if errors.Is(err, storage.ErrNotFound) {
		err = apperr.Conflict("EXPORT_NOT_READY", "The export file is gone.")
	}
	if err != nil {
		h.fail(w, r, err)
	}
}
