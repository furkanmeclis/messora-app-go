package automation

import (
	"net/http"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// TryAutomation implements api.ServerInterface.
func (h *Handler) TryAutomation(w http.ResponseWriter, r *http.Request) {
	var req api.AutomationTryRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if req.ContactId != nil && req.Sample != nil {
		h.fail(w, r, apperr.Validation("sample", "Choose a contact or sample data, not both."))
		return
	}
	var trig any
	if req.Trigger != nil {
		trig = req.Trigger
	}
	typ := string(req.TriggerType)
	def, err := definition(typ, trig, req.Steps, nil)
	if err == nil {
		err = h.references(r.Context(), def.steps)
	}
	if err == nil {
		err = h.svc.checkExtensions(r.Context(), typ, def.trigger, def.steps, false)
	}
	if err == nil {
		err = h.svc.checkLibrary(r.Context(), def.steps)
	}
	if err != nil {
		h.fail(w, r, err)
		return
	}
	in := TryInput{AutomationID: req.AutomationId, TriggerType: typ, Def: def, ContactID: req.ContactId, Number: req.PhoneNumberId,
		Message: deref(req.Message), Reason: deref(req.Reason), Perform: deref(req.PerformStepId), By: principal.From(r.Context()).ID}
	if req.Reaction != nil {
		in.Reaction = string(*req.Reaction)
	}
	if req.Data != nil {
		in.Data = *req.Data
	}
	if req.Results != nil {
		in.Results = *req.Results
	}
	if x := req.Sample; x != nil {
		in.Sample = TrySample{Name: deref(x.Name), Phone: deref(x.Phone), Email: deref(x.Email),
			Vars: [5]string{deref(x.Var1), deref(x.Var2), deref(x.Var3), deref(x.Var4), deref(x.Var5)}}
		if x.Tags != nil {
			in.Sample.Tags = *x.Tags
		}
		if x.MarketingConsent != nil {
			in.Sample.MarketingConsent = string(*x.MarketingConsent)
		}
	}
	res, err := h.svc.Try(r.Context(), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if in.Perform != "" {
		// Only a step that really ran leaves a trace.
		if err := h.svc.tx(r.Context(), func(_ pgx.Tx, q *db.Queries) error {
			return audit.Record(r.Context(), q, audit.Entry{Action: "automation.try_step", EntityType: "automation", EntityID: in.AutomationID,
				Changes: map[string]any{"step_id": in.Perform}})
		}); err != nil {
			h.log.WarnContext(r.Context(), "record the tried step", "err", err)
		}
	}
	out := api.AutomationTry{Matched: res.Matched, Ended: api.AutomationTryEnded(res.Ended), Visited: res.Visited,
		Notices: make([]api.AutomationTryNotices, len(res.Notices)), Steps: make([]api.AutomationTryStep, len(res.Steps))}
	for i, n := range res.Notices {
		out.Notices[i] = api.AutomationTryNotices(n)
	}
	for i, st := range res.Steps {
		x := api.AutomationTryStep{StepId: st.StepID, Action: st.Action, Outcome: api.AutomationTryStepOutcome(st.Outcome), Detail: st.Detail,
			Uncertain: st.Uncertain, Performed: st.Performed, CanPerform: st.CanPerform, MessageText: nullIfEmpty(st.Text)}
		if len(st.Vars) > 0 {
			vars := st.Vars
			x.Vars = &vars
		}
		out.Steps[i] = x
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
