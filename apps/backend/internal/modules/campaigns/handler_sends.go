package campaigns

import (
	"encoding/json"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// EstimateTemplateFee implements api.ServerInterface.
func (h *Handler) EstimateTemplateFee(w http.ResponseWriter, r *http.Request, p api.EstimateTemplateFeeParams) {
	f, err := h.svc.TemplateFee(r.Context(), FeeInput{PhoneNumberID: p.PhoneNumberId, Name: p.TemplateName, Language: p.TemplateLanguage,
		ContactID: p.ContactId, To: deref(p.To)})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.TemplateFee{Status: api.TemplateFeeStatus(f.Status), Category: api.TemplateFeeCategory(f.Category),
		Currency: nonEmptyStr(f.Currency), Amount: nonEmptyStr(f.Amount), Country: nonEmptyStr(f.Country), WindowOpen: f.WindowOpen,
		UnknownReason: (*api.TemplateFeeUnknownReason)(nonEmptyStr(f.Reason))})
}

// SendCampaignTest implements api.ServerInterface.
func (h *Handler) SendCampaignTest(w http.ResponseWriter, r *http.Request, _ api.SendCampaignTestParams) {
	var req api.CampaignTestRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in := TestInput{To: req.To, CampaignID: req.CampaignId, PhoneNumberID: req.PhoneNumberId, TemplateName: deref(req.TemplateName),
		Language: deref(req.TemplateLanguage), OfferID: req.OfferId, SampleContactID: req.SampleContactId,
		IncludeUnknownConsent: req.IncludeUnknownConsent != nil && *req.IncludeUnknownConsent}
	if req.TemplateParams != nil {
		raw, _ := json.Marshal(req.TemplateParams)
		in.Params = &Params{}
		if err := json.Unmarshal(raw, in.Params); err != nil {
			h.fail(w, r, apperr.Validation("template_params", "The template parameters are malformed."))
			return
		}
	}
	if req.Audience != nil {
		raw, _ := json.Marshal(req.Audience)
		in.Audience = &Audience{}
		if err := json.Unmarshal(raw, in.Audience); err != nil {
			h.fail(w, r, apperr.Validation("audience", "Invalid audience."))
			return
		}
	}
	t, err := h.svc.SendTest(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusAccepted, testToAPI(t))
}

// ListCampaignTests implements api.ServerInterface.
func (h *Handler) ListCampaignTests(w http.ResponseWriter, r *http.Request, p api.ListCampaignTestsParams) {
	rows, last, err := h.svc.Tests(r.Context(), principal.From(r.Context()), p.CampaignId)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.CampaignTestList{LastTo: nonEmptyStr(last), Tests: make([]api.CampaignTest, len(rows))}
	for i, t := range rows {
		out.Tests[i] = testToAPI(t)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func testToAPI(t db.ListCampaignTestsRow) api.CampaignTest {
	return api.CampaignTest{MessageId: t.MessageID, CampaignId: t.CampaignID, To: t.Phone, SampleName: nonEmptyStr(t.SampleName),
		Status: t.Status, ErrorCode: t.ErrorCode, ErrorTitle: t.ErrorTitle, CreatedAt: t.CreatedAt}
}
