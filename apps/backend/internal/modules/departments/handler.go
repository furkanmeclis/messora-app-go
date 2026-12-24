package departments

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the departments endpoints.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

// ToAPI is the API form of a department.
func ToAPI(d Department) api.Department {
	out := api.Department{Id: d.ID, Name: d.Name, Code: d.Code, Description: d.Description, IsDefault: d.IsDefault,
		AssignmentMode: api.DepartmentAssignmentMode(d.AssignmentMode), ReopenRule: api.DepartmentReopenRule(d.ReopenRule),
		ReopenDays: int(d.ReopenDays), AiProfileId: d.AiProfileID, Status: api.DepartmentStatus(d.Status),
		MemberCount: int(d.MemberCount), CreatedAt: d.CreatedAt, UpdatedAt: d.UpdatedAt}
	if d.MemberCap != nil {
		v := int(*d.MemberCap)
		out.MemberCap = &v
	}
	if len(d.BusinessHours) > 0 {
		var hours map[string]any
		if json.Unmarshal(d.BusinessHours, &hours) == nil {
			out.BusinessHours = &hours
		}
	}
	if d.MyRole != "" {
		r := api.DepartmentRole(d.MyRole)
		out.MyRole = &r
	}
	if d.Members != nil {
		members := make([]api.DepartmentMember, len(d.Members))
		for i, m := range d.Members {
			members[i].Role = api.DepartmentRole(m.Role)
			members[i].User.Id = m.UserID
			members[i].User.Name = m.Name
		}
		out.Members = &members
	}
	return out
}

func settingsToAPI(s Settings) api.DepartmentSettings {
	out := api.DepartmentSettings{TransferVisibility: api.DepartmentTransferVisibility(s.TransferVisibility),
		AiThreshold: float32(s.AIThreshold), SetupCompletedAt: s.SetupCompletedAt, Mode: s.Mode, DefaultDepartmentId: s.DefaultDepartmentID}
	if s.AIReplyChoice != nil {
		c := api.DepartmentSettingsAiReplyChoice(*s.AIReplyChoice)
		out.AiReplyChoice = &c
	}
	return out
}

func (h *Handler) write(w http.ResponseWriter, r *http.Request, status int, d Department, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, ToAPI(d))
}

func int32Ptr(v *int) *int32 {
	if v == nil {
		return nil
	}
	n := int32(*v) //nolint:gosec // G115: the schema bounds it
	return &n
}

// ListDepartments implements api.ServerInterface.
func (h *Handler) ListDepartments(w http.ResponseWriter, r *http.Request, params api.ListDepartmentsParams) {
	rows, err := h.svc.List(r.Context(), principal.From(r.Context()), params.IncludeArchived != nil && *params.IncludeArchived)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.Department, len(rows))
	for i, d := range rows {
		out[i] = ToAPI(d)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateDepartment implements api.ServerInterface.
func (h *Handler) CreateDepartment(w http.ResponseWriter, r *http.Request) {
	var req api.DepartmentInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := Input{Name: &req.Name, Code: &req.Code, Description: req.Description, MemberCap: int32Ptr(req.MemberCap),
		ReopenDays: int32Ptr(req.ReopenDays), AIProfileID: req.AiProfileId}
	if req.AssignmentMode != nil {
		v := string(*req.AssignmentMode)
		in.AssignmentMode = &v
	}
	if req.ReopenRule != nil {
		v := string(*req.ReopenRule)
		in.ReopenRule = &v
	}
	if req.BusinessHours != nil {
		in.BusinessHours = *req.BusinessHours
	}
	d, err := h.svc.Create(r.Context(), principal.From(r.Context()), in)
	h.write(w, r, http.StatusCreated, d, err)
}

// GetDepartment implements api.ServerInterface.
func (h *Handler) GetDepartment(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	d, err := h.svc.Get(r.Context(), principal.From(r.Context()), id)
	h.write(w, r, http.StatusOK, d, err)
}

// UpdateDepartment implements api.ServerInterface.
func (h *Handler) UpdateDepartment(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	var req api.DepartmentUpdate
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := Input{Name: req.Name, Code: req.Code, Description: req.Description, MemberCap: int32Ptr(req.MemberCap),
		ClearMemberCap: req.ClearMemberCap != nil && *req.ClearMemberCap, ReopenDays: int32Ptr(req.ReopenDays),
		AIProfileID: req.AiProfileId, ClearAIProfile: req.ClearAiProfile != nil && *req.ClearAiProfile,
		ClearBusinessHours: req.ClearBusinessHours != nil && *req.ClearBusinessHours}
	if req.AssignmentMode != nil {
		v := string(*req.AssignmentMode)
		in.AssignmentMode = &v
	}
	if req.ReopenRule != nil {
		v := string(*req.ReopenRule)
		in.ReopenRule = &v
	}
	if req.Status != nil {
		v := string(*req.Status)
		in.Status = &v
	}
	if req.BusinessHours != nil {
		in.BusinessHours = *req.BusinessHours
	}
	d, err := h.svc.Update(r.Context(), principal.From(r.Context()), id, in)
	h.write(w, r, http.StatusOK, d, err)
}

// SetDepartmentMembers implements api.ServerInterface.
func (h *Handler) SetDepartmentMembers(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	var req api.DepartmentMembersInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	members := make([]Member, len(req.Members))
	for i, m := range req.Members {
		members[i] = Member{UserID: m.UserId, Role: string(m.Role)}
	}
	d, err := h.svc.SetMembers(r.Context(), principal.From(r.Context()), id, members)
	h.write(w, r, http.StatusOK, d, err)
}

// ListDepartmentMemberCandidates implements api.ServerInterface.
func (h *Handler) ListDepartmentMemberCandidates(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	rows, err := h.svc.MemberCandidates(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.DepartmentMemberCandidate, len(rows))
	for i, m := range rows {
		out[i] = api.DepartmentMemberCandidate{UserId: m.UserID, Name: m.Name}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// SetDefaultDepartment implements api.ServerInterface.
func (h *Handler) SetDefaultDepartment(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	d, err := h.svc.SetDefault(r.Context(), principal.From(r.Context()), id)
	h.write(w, r, http.StatusOK, d, err)
}

// GetDepartmentSettings implements api.ServerInterface.
func (h *Handler) GetDepartmentSettings(w http.ResponseWriter, r *http.Request) {
	s, err := h.svc.Settings(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, settingsToAPI(s))
}

// UpdateDepartmentSettings implements api.ServerInterface.
func (h *Handler) UpdateDepartmentSettings(w http.ResponseWriter, r *http.Request) {
	var req api.DepartmentSettingsUpdate
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := SettingsInput{SetupCompleted: req.SetupCompleted}
	if req.TransferVisibility != nil {
		v := string(*req.TransferVisibility)
		in.TransferVisibility = &v
	}
	if req.AiThreshold != nil {
		v := float64(*req.AiThreshold)
		in.AIThreshold = &v
	}
	if req.AiReplyChoice != nil {
		v := string(*req.AiReplyChoice)
		in.AIReplyChoice = &v
	}
	s, err := h.svc.UpdateSettings(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, settingsToAPI(s))
}

func routingToAPI(rt Routing) api.DepartmentRouting {
	var out api.DepartmentRouting
	out.AiThreshold = float32(rt.AIThreshold)
	for _, m := range rt.Methods {
		out.Methods = append(out.Methods, struct {
			Enabled bool                        `json:"enabled"`
			Method  api.DepartmentRoutingMethod `json:"method"`
		}{Enabled: m.Enabled, Method: api.DepartmentRoutingMethod(m.Method)})
	}
	out.NumberRules = make([]struct {
		DepartmentId  openapi_types.UUID `json:"department_id"`
		PhoneNumberId openapi_types.UUID `json:"phone_number_id"`
	}, len(rt.NumberRules))
	for i, r := range rt.NumberRules {
		out.NumberRules[i].DepartmentId, out.NumberRules[i].PhoneNumberId = r.DepartmentID, r.PhoneNumberID
	}
	out.TagRules = make([]struct {
		DepartmentId openapi_types.UUID `json:"department_id"`
		TagId        openapi_types.UUID `json:"tag_id"`
	}, len(rt.TagRules))
	for i, r := range rt.TagRules {
		out.TagRules[i].DepartmentId, out.TagRules[i].TagId = r.DepartmentID, r.TagID
	}
	return out
}

// GetDepartmentRouting implements api.ServerInterface.
func (h *Handler) GetDepartmentRouting(w http.ResponseWriter, r *http.Request) {
	rt, err := h.svc.Routing(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, routingToAPI(rt))
}

// UpdateDepartmentRouting implements api.ServerInterface.
func (h *Handler) UpdateDepartmentRouting(w http.ResponseWriter, r *http.Request) {
	var req api.DepartmentRoutingInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := RoutingInput{}
	for _, m := range req.Methods {
		in.Methods = append(in.Methods, MethodState{Method: string(m.Method), Enabled: m.Enabled})
	}
	for _, n := range req.NumberRules {
		in.NumberRules = append(in.NumberRules, NumberRule{PhoneNumberID: n.PhoneNumberId, DepartmentID: n.DepartmentId})
	}
	for _, t := range req.TagRules {
		in.TagRules = append(in.TagRules, TagRule{TagID: t.TagId, DepartmentID: t.DepartmentId})
	}
	if req.AiThreshold != nil {
		v := float64(*req.AiThreshold)
		in.AIThreshold = &v
	}
	rt, err := h.svc.UpdateRouting(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, routingToAPI(rt))
}

// GetDepartmentSetup implements api.ServerInterface.
func (h *Handler) GetDepartmentSetup(w http.ResponseWriter, r *http.Request) {
	st, err := h.svc.Setup(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.DepartmentSetup{CompletedAt: st.CompletedAt}
	out.Backfill.Pending, out.Backfill.Placed = int(st.Pending), int(st.Placed)
	httpx.JSON(w, r, http.StatusOK, out)
}

// CompleteDepartmentSetup implements api.ServerInterface.
func (h *Handler) CompleteDepartmentSetup(w http.ResponseWriter, r *http.Request) {
	var req api.DepartmentSetupInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	res, err := h.svc.CompleteSetup(r.Context(), principal.From(r.Context()),
		SetupInput{DefaultDepartmentID: req.DefaultDepartmentId, AIReply: string(req.AiReply)})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.DepartmentSetupResult{Placed: res.Placed}
	out.ByReason.Number, out.ByReason.Tag, out.ByReason.Default = res.ByReason[MethodNumber], res.ByReason[MethodTag], res.ByReason[ReasonDefault]
	httpx.JSON(w, r, http.StatusOK, out)
}

func classifierToAPI(c ClassifierSettings) api.DepartmentClassifier {
	out := api.DepartmentClassifier{Url: c.URL, Mode: api.DepartmentClassifierMode(c.Mode), TimeoutMs: int(c.TimeoutMs), WaitSeconds: int(c.WaitSeconds),
		SendPhone: c.SendPhone, ContactFields: c.ContactFields, SecretSet: c.SecretSet, BreakerOpenUntil: c.BreakerOpenUntil}
	if c.SecretPreview != "" {
		v := c.SecretPreview
		out.SecretPreview = &v
	}
	return out
}

// GetDepartmentClassifier implements api.ServerInterface.
func (h *Handler) GetDepartmentClassifier(w http.ResponseWriter, r *http.Request) {
	c, err := h.svc.Classifier(r.Context(), principal.From(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, classifierToAPI(c))
}

// UpdateDepartmentClassifier implements api.ServerInterface.
func (h *Handler) UpdateDepartmentClassifier(w http.ResponseWriter, r *http.Request) {
	var req api.DepartmentClassifierInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := ClassifierInput{URL: req.Url, Mode: string(req.Mode), SendPhone: req.SendPhone, ContactFields: req.ContactFields}
	if req.TimeoutMs != nil {
		v := int64(*req.TimeoutMs)
		in.TimeoutMs = &v
	}
	if req.WaitSeconds != nil {
		v := int64(*req.WaitSeconds)
		in.WaitSeconds = &v
	}
	c, err := h.svc.UpdateClassifier(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, classifierToAPI(c))
}

// RotateDepartmentClassifierSecret implements api.ServerInterface.
func (h *Handler) RotateDepartmentClassifierSecret(w http.ResponseWriter, r *http.Request) {
	secret, c, err := h.svc.RotateClassifierSecret(r.Context(), principal.From(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	var out api.DepartmentClassifierSecretResponse
	out.Data.Secret, out.Data.Classifier = secret, classifierToAPI(c)
	httpx.JSON(w, r, http.StatusOK, out.Data)
}

// ListDepartmentClassifierCalls implements api.ServerInterface.
func (h *Handler) ListDepartmentClassifierCalls(w http.ResponseWriter, r *http.Request, p api.ListDepartmentClassifierCallsParams) {
	limit := 50
	if p.Limit != nil {
		limit = *p.Limit
	}
	rows, err := h.svc.ClassifierCalls(r.Context(), principal.From(r.Context()), p.Before, limit)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.DepartmentClassifierCall, len(rows))
	for i, c := range rows {
		out[i] = api.DepartmentClassifierCall{Id: c.ID, ConversationId: c.ConversationID, Mode: api.DepartmentClassifierCallMode(c.Mode), Test: c.Test,
			LatencyMs: int(c.LatencyMs), Outcome: api.DepartmentClassifierCallOutcome(c.Outcome), DepartmentId: c.DepartmentID, CreatedAt: c.CreatedAt}
		if c.HttpStatus != nil {
			v := int(*c.HttpStatus)
			out[i].HttpStatus = &v
		}
	}
	next := ""
	if len(rows) == limit {
		next = rows[len(rows)-1].ID.String()
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// TestDepartmentClassifier implements api.ServerInterface.
func (h *Handler) TestDepartmentClassifier(w http.ResponseWriter, r *http.Request) {
	var req api.DepartmentClassifierTestInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	res, err := h.svc.TestClassifier(r.Context(), principal.From(r.Context()), req.Text, req.PhoneNumberId)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.DepartmentClassifierTestResult{Outcome: api.DepartmentClassifierTestResultOutcome(res.Outcome), LatencyMs: int(res.LatencyMs),
		HttpStatus: res.HTTPStatus, RequestBody: res.RequestBody, RequestSignature: res.Signature, ResponseBody: res.ResponseBody}
	if res.Answer != nil {
		a := api.ClassifierAnswer{Department: res.Answer.Department}
		if res.Answer.Assignee != "" {
			a.Assignee = &res.Answer.Assignee
		}
		if res.Answer.Note != "" {
			a.Note = &res.Answer.Note
		}
		out.Answer = &a
	}
	if res.Department != nil {
		out.Department = &api.DepartmentRef{Id: res.Department.ID, Code: res.Department.Code, Name: res.Department.Name}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func deptRef(id *uuid.UUID, code, name *string) *api.DepartmentRef {
	if id == nil {
		return nil
	}
	ref := api.DepartmentRef{Id: *id}
	if code != nil {
		ref.Code = *code
	}
	if name != nil {
		ref.Name = *name
	}
	return &ref
}

// TransferToAPI is a history row as the API shows it.
func TransferToAPI(t db.ListConversationTransfersNamedRow) api.ConversationTransfer {
	return api.ConversationTransfer{Id: t.ID, Kind: api.ConversationTransferKind(t.Kind), FromDepartment: deptRef(t.FromDepartmentID, t.FromCode, t.FromName),
		ToDepartment: deptRef(t.ToDepartmentID, t.ToCode, t.ToName), Reason: t.Reason, ActorType: api.ConversationTransferActorType(t.ActorType),
		ActorId: t.ActorID, ActorName: t.ActorName, Note: t.Note, Result: api.ConversationTransferResult(t.Result), ErrorCode: t.ErrorCode,
		CreatedAt: t.CreatedAt}
}

// ListConversationTransfers implements api.ServerInterface.
func (h *Handler) ListConversationTransfers(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	rows, err := h.svc.Transfers(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.ConversationTransfer, len(rows))
	for i, t := range rows {
		out[i] = TransferToAPI(t)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func memberStatusToAPI(m db.MemberStatus) api.MemberStatus {
	return api.MemberStatus{UserId: m.UserID, Status: api.MemberStatusValue(m.Status), BackAt: m.BackAt, Auto: m.Auto, UpdatedAt: m.UpdatedAt}
}

// GetMyStatus implements api.ServerInterface.
func (h *Handler) GetMyStatus(w http.ResponseWriter, r *http.Request) {
	st, err := h.svc.MyStatus(r.Context(), principal.From(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, memberStatusToAPI(st))
}

// SetMyStatus implements api.ServerInterface.
func (h *Handler) SetMyStatus(w http.ResponseWriter, r *http.Request) {
	var req api.MemberStatusInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	st, err := h.svc.SetMyStatus(r.Context(), principal.From(r.Context()), string(req.Status), req.BackAt)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, memberStatusToAPI(st))
}

// ListDepartmentPresence implements api.ServerInterface.
func (h *Handler) ListDepartmentPresence(w http.ResponseWriter, r *http.Request, id api.DepartmentId) {
	rows, err := h.svc.DepartmentPresence(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.DepartmentPresence, len(rows))
	for i, m := range rows {
		out[i] = api.DepartmentPresence{UserId: m.UserID, Name: m.Name, Role: api.DepartmentPresenceRole(m.Role), Status: api.MemberStatusValue(m.Status),
			BackAt: m.BackAt, OpenCount: int(m.OpenCount)}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetPresenceReport implements api.ServerInterface.
func (h *Handler) GetPresenceReport(w http.ResponseWriter, r *http.Request, p api.GetPresenceReportParams) {
	rows, err := h.svc.PresenceReport(r.Context(), principal.From(r.Context()), p.From, p.To)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.PresenceReportRow, len(rows))
	for i, m := range rows {
		out[i] = api.PresenceReportRow{UserId: m.UserID, Name: m.Name, Status: api.MemberStatusValue(m.Status), Seconds: m.Seconds}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func templateRefs(rows []db.ListTemplateDepartmentsRow) []api.DepartmentRef {
	out := make([]api.DepartmentRef, len(rows))
	for i, d := range rows {
		out[i] = api.DepartmentRef{Id: d.ID, Code: d.Code, Name: d.Name}
	}
	return out
}

// TemplateList is the channels template list in Departments mode: each
// template's departments, and only the conversation's department's
// templates when asked for one.
func (s *Service) TemplateList(ctx context.Context, p *principal.Principal, conversationID *uuid.UUID, list []api.Template) ([]api.Template, error) {
	ids := make([]uuid.UUID, len(list))
	for i, t := range list {
		ids[i] = t.Id
	}
	v, err := s.TemplatesFor(ctx, p, conversationID, ids)
	if err != nil || v.Departments == nil {
		return list, err
	}
	out := list[:0]
	for _, t := range list {
		if v.Keep != nil && !v.Keep[t.Id] {
			continue
		}
		refs := templateRefs(v.Departments[t.Id])
		t.Departments = &refs
		out = append(out, t)
	}
	return out, nil
}

// SetTemplateDepartments implements api.ServerInterface.
func (h *Handler) SetTemplateDepartments(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	var req api.TemplateDepartmentsInput
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	rows, err := h.svc.SetTemplateDepartments(r.Context(), principal.From(r.Context()), id, req.DepartmentIds)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, templateRefs(rows))
}
