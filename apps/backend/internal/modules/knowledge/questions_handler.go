package knowledge

import (
	"context"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// names are the AI profiles' names by id.
func (s *Service) names(ctx context.Context) (map[uuid.UUID]string, error) {
	rows, err := s.q.ListKnowledgeProfiles(ctx)
	out := make(map[uuid.UUID]string, len(rows))
	for _, r := range rows {
		out[r.ID] = r.Name
	}
	return out, err
}

func named(id *uuid.UUID, name *string) *api.NamedRef {
	if id == nil {
		return nil
	}
	return &api.NamedRef{Id: *id, Name: deref(name)}
}

func answerToAPI(a db.ListKnowledgeAnswersRow) api.QuestionAnswer {
	out := api.QuestionAnswer{Id: a.ID, Status: api.QuestionAnswerStatus(a.Status), Question: a.Question, Answer: a.Answer, Via: api.QuestionAnswerVia(a.Via),
		Asked: a.Asked, Used: a.Used, WrittenBy: named(a.WrittenBy, a.WriterName), WrittenAt: a.WrittenAt, DecidedBy: named(a.DecidedBy, a.DeciderName),
		DecidedAt: a.DecidedAt, Reason: a.Reason, DocumentId: a.DocumentID, Source: named(a.SourceID, a.SourceName)}
	if a.QuestionID != uuid.Nil {
		out.QuestionId = &a.QuestionID
	}
	return out
}

func lineToAPI(l Line, names map[uuid.UUID]string) api.UnansweredQuestion {
	out := api.UnansweredQuestion{Id: l.ID, Question: l.Question, Asked: l.Asked, LastAskedAt: l.LastAskedAt, ConversationId: l.ConversationID,
		Wordings: l.Wordings, Closed: l.ClosedAt != nil, Profiles: []api.NamedRef{}}
	for _, id := range l.ProfileIds {
		out.Profiles = append(out.Profiles, api.NamedRef{Id: id, Name: names[id]})
	}
	if l.Answer != nil {
		a := answerToAPI(*l.Answer)
		out.Answer = &a
	}
	return out
}

// named answers with what build makes of the profiles' names.
func (h *Handler) named(w http.ResponseWriter, r *http.Request, err error, build func(names map[uuid.UUID]string) any) {
	var names map[uuid.UUID]string
	if err == nil {
		names, err = h.svc.names(r.Context())
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, build(names))
}

func (h *Handler) detail(w http.ResponseWriter, r *http.Request, d Detail, err error) {
	h.named(w, r, err, func(names map[uuid.UUID]string) any {
		out := api.UnansweredQuestionDetail{Question: lineToAPI(d.Line, names), Wordings: make([]api.QuestionWording, len(d.All))}
		for i, x := range d.All {
			out.Wordings[i] = api.QuestionWording{Id: x.ID, Question: x.Question, Asked: x.Asked, LastAskedAt: x.LastAskedAt}
		}
		return out
	})
}

// ListUnansweredQuestions implements api.ServerInterface.
func (h *Handler) ListUnansweredQuestions(w http.ResponseWriter, r *http.Request, p api.ListUnansweredQuestionsParams) {
	if !h.gate(w, r) {
		return
	}
	f := QuestionFilter{Query: deref(p.Q), Profile: p.ProfileId}
	closed := false
	switch deref(p.Status) {
	case api.QuestionAll:
	case api.QuestionClosed:
		closed = true
		f.Closed = &closed
	case api.QuestionWaiting:
		f.Waiting = true
	default:
		f.Closed = &closed
	}
	rows, err := h.svc.Questions(r.Context(), f)
	h.named(w, r, err, func(names map[uuid.UUID]string) any {
		out := make([]api.UnansweredQuestion, len(rows))
		for i, l := range rows {
			out[i] = lineToAPI(l, names)
		}
		return out
	})
}

// GetUnansweredQuestion implements api.ServerInterface.
func (h *Handler) GetUnansweredQuestion(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	if h.gate(w, r) {
		d, err := h.svc.Question(r.Context(), id)
		h.detail(w, r, d, err)
	}
}

// ListQuestionSuggestions implements api.ServerInterface.
func (h *Handler) ListQuestionSuggestions(w http.ResponseWriter, r *http.Request) {
	if !h.gate(w, r) {
		return
	}
	pairs, err := h.svc.Suggestions(r.Context())
	h.named(w, r, err, func(names map[uuid.UUID]string) any {
		out := make([]api.QuestionSuggestion, len(pairs))
		for i, x := range pairs {
			out[i] = api.QuestionSuggestion{First: lineToAPI(x.First, names), Second: lineToAPI(x.Second, names), OnlyFirst: x.OnlyFirst, OnlySecond: x.OnlySecond}
		}
		return out
	})
}

// MergeUnansweredQuestions implements api.ServerInterface.
func (h *Handler) MergeUnansweredQuestions(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.OtherQuestionRequest
	if !h.input(w, r, &req) {
		return
	}
	d, moved, err := h.svc.Merge(r.Context(), id, req.QuestionId)
	h.named(w, r, err, func(names map[uuid.UUID]string) any {
		return api.MergedQuestion{Question: lineToAPI(d.Line, names), MovedWordingIds: moved}
	})
}

// SplitUnansweredQuestion implements api.ServerInterface.
func (h *Handler) SplitUnansweredQuestion(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.SplitQuestionRequest
	if !h.input(w, r, &req) {
		return
	}
	d, err := h.svc.Split(r.Context(), id, req.WordingIds)
	h.detail(w, r, d, err)
}

// KeepUnansweredQuestionsApart implements api.ServerInterface.
func (h *Handler) KeepUnansweredQuestionsApart(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.OtherQuestionRequest
	if h.input(w, r, &req) {
		h.respond(w, r, http.StatusNoContent, nil, h.svc.KeepApart(r.Context(), id, req.QuestionId))
	}
}

// CloseUnansweredQuestion implements api.ServerInterface.
func (h *Handler) CloseUnansweredQuestion(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	if h.gate(w, r) {
		h.respond(w, r, http.StatusNoContent, nil, h.svc.Close(r.Context(), id))
	}
}

// ReopenUnansweredQuestion implements api.ServerInterface.
func (h *Handler) ReopenUnansweredQuestion(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	if h.gate(w, r) {
		h.respond(w, r, http.StatusNoContent, nil, h.svc.Reopen(r.Context(), id))
	}
}

// AnswerUnansweredQuestion implements api.ServerInterface.
func (h *Handler) AnswerUnansweredQuestion(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.AnswerQuestionRequest
	if !h.input(w, r, &req) {
		return
	}
	d, err := h.svc.AnswerQuestion(r.Context(), id, AnswerInput{Source: req.SourceId, ListName: deref(req.ListName), Question: req.Question, Answer: req.Answer})
	h.respond(w, r, http.StatusCreated, documentToAPI(d), err)
}

// DismissUnansweredQuestion implements api.ServerInterface.
func (h *Handler) DismissUnansweredQuestion(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	if h.gate(w, r) {
		h.respond(w, r, http.StatusNoContent, nil, h.svc.DismissQuestion(r.Context(), id))
	}
}

// CheckQuestionAnswer implements api.ServerInterface.
func (h *Handler) CheckQuestionAnswer(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.CheckQuestionAnswerRequest
	if !h.input(w, r, &req) {
		return
	}
	c, err := h.svc.CheckAnswer(r.Context(), id, AnswerInput{Source: req.SourceId, ListName: deref(req.ListName), Question: req.Question, Answer: req.Answer})
	out := api.QuestionAnswerCheck{Question: c.Question, Answer: c.Answer, Warnings: make([]api.AnswerWarning, len(c.Warnings)), NeedsApproval: c.NeedsApproval,
		SourceId: c.ListID, ListName: c.ListName, UnusedBy: make([]api.NamedRef, len(c.Unused))}
	for i, x := range c.Warnings {
		out.Warnings[i] = api.AnswerWarning(x)
	}
	for i, p := range c.Unused {
		out.UnusedBy[i] = api.NamedRef{Id: p.ID, Name: p.Name}
	}
	h.respond(w, r, http.StatusOK, out, err)
}

func accepted(list *[]api.AnswerWarning) []string {
	var out []string
	for _, x := range deref(list) {
		out = append(out, string(x))
	}
	return out
}

// AddQuestionAnswer implements api.ServerInterface.
func (h *Handler) AddQuestionAnswer(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.AddQuestionAnswerRequest
	if !h.input(w, r, &req) {
		return
	}
	a, err := h.svc.Propose(r.Context(), id, AnswerInput{Source: req.SourceId, ListName: deref(req.ListName), Question: req.Question, Answer: req.Answer,
		Personal: req.Scope != api.AnswerGeneral, Accepted: accepted(req.AcceptedWarnings)})
	h.respond(w, r, http.StatusCreated, answerToAPI(a), err)
}

// ListQuestionAnswers implements api.ServerInterface.
func (h *Handler) ListQuestionAnswers(w http.ResponseWriter, r *http.Request, p api.ListQuestionAnswersParams) {
	if !h.gate(w, r) {
		return
	}
	rows, err := h.svc.Answers(r.Context(), string(deref(p.Status)))
	out := make([]api.QuestionAnswer, len(rows))
	for i, a := range rows {
		out[i] = answerToAPI(a)
	}
	h.respond(w, r, http.StatusOK, out, err)
}

// ApproveQuestionAnswer implements api.ServerInterface.
func (h *Handler) ApproveQuestionAnswer(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.ApproveQuestionAnswerRequest
	if !h.input(w, r, &req) {
		return
	}
	a, err := h.svc.Approve(r.Context(), id, AnswerInput{Source: req.SourceId, ListName: deref(req.ListName), Question: deref(req.Question), Answer: deref(req.Answer),
		Accepted: accepted(req.AcceptedWarnings)})
	h.respond(w, r, http.StatusOK, answerToAPI(a), err)
}

// RejectQuestionAnswer implements api.ServerInterface.
func (h *Handler) RejectQuestionAnswer(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.RejectQuestionAnswerRequest
	if !h.input(w, r, &req) {
		return
	}
	a, err := h.svc.Reject(r.Context(), id, deref(req.Reason))
	h.respond(w, r, http.StatusOK, answerToAPI(a), err)
}

// WithdrawQuestionAnswer implements api.ServerInterface.
func (h *Handler) WithdrawQuestionAnswer(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	if h.gate(w, r) {
		h.respond(w, r, http.StatusNoContent, nil, h.svc.Withdraw(r.Context(), id))
	}
}
