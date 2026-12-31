package colleagues

import (
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the questions between two members.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func toAPI(v Question) api.ColleagueQuestion {
	q := v.Row
	out := api.ColleagueQuestion{Id: q.ID, Mine: v.Mine, Asker: api.ColleagueRef{Id: q.AskerID, Name: v.AskerName},
		Colleague: api.ColleagueRef{Id: q.ColleagueID, Name: v.ColleagueName}, Question: q.Question, Status: api.ColleagueQuestionStatus(q.Status),
		Answer: q.Answer, CustomerHidden: v.CustomerHidden, Reminded: q.RemindedAt != nil, ExpiresAt: q.ExpiresAt, CreatedAt: q.CreatedAt,
		ClosedAt: q.ClosedAt, Seen: q.SeenAt != nil}
	if v.Mine {
		out.ThreadId = &q.ThreadID
	}
	if q.SuggestedID != nil {
		out.Suggested = &api.ColleagueRef{Id: *q.SuggestedID, Name: v.SuggestedName}
	}
	if q.ConversationID != nil {
		out.Customer = &api.ColleagueQuestionCustomer{ConversationId: *q.ConversationID, Name: v.CustomerName}
		if v.Mine {
			out.Colleague.SeesCustomer = &v.ColleagueSees
			if out.Suggested != nil {
				out.Suggested.SeesCustomer = &v.SuggestedSees
			}
		}
	}
	return out
}

func (h *Handler) write(w http.ResponseWriter, r *http.Request, status int, v Question, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, toAPI(v))
}

// after answers with the question as it is now.
func (h *Handler) after(w http.ResponseWriter, r *http.Request, id uuid.UUID, err error) {
	var v Question
	if err == nil {
		v, err = h.svc.Get(r.Context(), principal.From(r.Context()), id)
	}
	h.write(w, r, http.StatusOK, v, err)
}

// ListColleagues implements api.ServerInterface.
func (h *Handler) ListColleagues(w http.ResponseWriter, r *http.Request, p api.ListColleaguesParams) {
	text := ""
	if p.Q != nil {
		text = *p.Q
	}
	rows, err := h.svc.List(r.Context(), principal.From(r.Context()), text, p.ConversationId)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.Colleague, len(rows))
	for i, c := range rows {
		out[i] = api.Colleague{Id: c.ID, Name: c.Name, Role: c.Role, RoleName: c.RoleName, Departments: c.Departments,
			Status: api.MemberStatusValue(c.Status), TakesQuestions: c.TakesQuestions, SeesCustomer: c.SeesCustomer}
		if c.Status == string(api.MemberBreak) || c.Status == string(api.MemberBusy) {
			out[i].BackAt = c.BackAt
		}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListColleagueQuestions implements api.ServerInterface.
func (h *Handler) ListColleagueQuestions(w http.ResponseWriter, r *http.Request, p api.ListColleagueQuestionsParams) {
	rows, err := h.svc.Questions(r.Context(), principal.From(r.Context()), p.ThreadId)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.ColleagueQuestion, len(rows))
	for i, v := range rows {
		out[i] = toAPI(v)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// AskColleague implements api.ServerInterface.
func (h *Handler) AskColleague(w http.ResponseWriter, r *http.Request) {
	var req api.AskColleagueRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	p := principal.From(r.Context())
	a := Ask{Colleague: req.ColleagueId, Conversation: req.ConversationId, Question: req.Question}
	switch {
	case p != nil && p.Assistant != nil:
		a.Thread = p.Assistant.ThreadID // the chat Ora is asked in
	case req.ThreadId != nil:
		a.Thread = *req.ThreadId
	default:
		httpx.WriteError(w, r, apperr.Validation("thread_id", "Name the chat the answer comes to."), h.log)
		return
	}
	v, err := h.svc.Ask(r.Context(), p, a)
	h.write(w, r, http.StatusCreated, v, err)
}

// GetColleagueQuestion implements api.ServerInterface.
func (h *Handler) GetColleagueQuestion(w http.ResponseWriter, r *http.Request, id api.ColleagueQuestionId) {
	h.after(w, r, id, nil)
}

// AnswerColleagueQuestion implements api.ServerInterface.
func (h *Handler) AnswerColleagueQuestion(w http.ResponseWriter, r *http.Request, id api.ColleagueQuestionId) {
	var req api.AnswerColleagueQuestionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.after(w, r, id, h.svc.Answer(r.Context(), principal.From(r.Context()), id, req.Text))
}

// DeclineColleagueQuestion implements api.ServerInterface.
func (h *Handler) DeclineColleagueQuestion(w http.ResponseWriter, r *http.Request, id api.ColleagueQuestionId) {
	var req api.DeclineColleagueQuestionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.after(w, r, id, h.svc.DoNotKnow(r.Context(), principal.From(r.Context()), id, req.SuggestedId))
}

// WithdrawColleagueQuestion implements api.ServerInterface.
func (h *Handler) WithdrawColleagueQuestion(w http.ResponseWriter, r *http.Request, id api.ColleagueQuestionId) {
	h.after(w, r, id, h.svc.Withdraw(r.Context(), principal.From(r.Context()), id))
}

// ForwardColleagueQuestion implements api.ServerInterface.
func (h *Handler) ForwardColleagueQuestion(w http.ResponseWriter, r *http.Request, id api.ColleagueQuestionId) {
	v, err := h.svc.Forward(r.Context(), principal.From(r.Context()), id)
	h.write(w, r, http.StatusCreated, v, err)
}

// SeeColleagueQuestions implements api.ServerInterface.
func (h *Handler) SeeColleagueQuestions(w http.ResponseWriter, r *http.Request) {
	var req api.SeeColleagueQuestionsRequest
	err := httpx.Decode(r, &req)
	if err == nil {
		err = h.svc.SeeThread(r.Context(), principal.From(r.Context()), req.ThreadId)
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

func (h *Handler) settings(w http.ResponseWriter, r *http.Request, err error) {
	var on bool
	if err == nil {
		on, err = h.svc.Takes(r.Context(), principal.From(r.Context()))
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.ColleagueQuestionSettings{TakesQuestions: on})
}

// GetColleagueQuestionSettings implements api.ServerInterface.
func (h *Handler) GetColleagueQuestionSettings(w http.ResponseWriter, r *http.Request) {
	h.settings(w, r, nil)
}

// SetColleagueQuestionSettings implements api.ServerInterface.
func (h *Handler) SetColleagueQuestionSettings(w http.ResponseWriter, r *http.Request) {
	var req api.ColleagueQuestionSettings
	err := httpx.Decode(r, &req)
	if err == nil {
		err = h.svc.SetTakes(r.Context(), principal.From(r.Context()), req.TakesQuestions)
	}
	h.settings(w, r, err)
}
