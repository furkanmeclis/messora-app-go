package conversations

import (
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func (h *Handler) teamQuestionToAPI(v TeamQuestionView) api.TeamQuestion {
	tq := v.Question
	out := api.TeamQuestion{Id: tq.ID, ConversationId: tq.ConversationID, Status: api.TeamQuestionStatus(tq.Status), Reason: api.TeamQuestionReason(tq.Reason),
		Question: tq.Question, Suggestion: tq.Suggestion, SuggestionSources: []api.TeamQuestionSource{}, ContactName: v.ContactLabel, ProfileName: v.ProfileName,
		Messages: []api.TeamQuestionMessage{}, LastMessageId: v.LastInbound, KnowledgeQuestionId: tq.KnowledgeQuestionID, ClaimedBy: userRef(tq.ClaimedBy, &v.ClaimedByName), ClaimUntil: tq.ClaimUntil,
		ReleaseAt: tq.ReleaseAt, Extended: tq.Extended, AnsweredBy: userRef(tq.AnsweredBy, &v.AnsweredByName), ExpiresAt: tq.ExpiresAt,
		CreatedAt: tq.CreatedAt, ClosedAt: tq.ClosedAt, ServerTime: h.svc.now().UTC()}
	for _, x := range v.Sources {
		out.SuggestionSources = append(out.SuggestionSources, api.TeamQuestionSource{Id: x.ID, Title: x.Title, SourceName: x.SourceName, Url: x.Url})
	}
	for _, m := range v.Messages {
		text := messageText(m)
		if text == "" {
			continue
		}
		out.Messages = append(out.Messages, api.TeamQuestionMessage{Id: m.ID, FromCustomer: m.Direction == "inbound", Text: text, At: messageTime(m)})
	}
	return out
}

// ListTeamQuestions implements api.ServerInterface.
func (h *Handler) ListTeamQuestions(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.TeamQuestions(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.TeamQuestion, len(rows))
	for i, v := range rows {
		out[i] = h.teamQuestionToAPI(v)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func (h *Handler) writeTeamQuestion(w http.ResponseWriter, r *http.Request, id uuid.UUID, err error) {
	var v TeamQuestionView
	if err == nil {
		v, err = h.svc.TeamQuestion(r.Context(), principal.From(r.Context()), id)
	}
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, h.teamQuestionToAPI(v))
}

// GetTeamQuestion implements api.ServerInterface.
func (h *Handler) GetTeamQuestion(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	h.writeTeamQuestion(w, r, id, nil)
}

// ClaimTeamQuestion implements api.ServerInterface.
func (h *Handler) ClaimTeamQuestion(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	h.writeTeamQuestion(w, r, id, h.svc.ClaimTeamQuestion(r.Context(), principal.From(r.Context()), id))
}

// ExtendTeamQuestion implements api.ServerInterface.
func (h *Handler) ExtendTeamQuestion(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	h.writeTeamQuestion(w, r, id, h.svc.ExtendTeamQuestion(r.Context(), principal.From(r.Context()), id))
}

// ReleaseTeamQuestion implements api.ServerInterface.
func (h *Handler) ReleaseTeamQuestion(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	h.writeTeamQuestion(w, r, id, h.svc.ReleaseTeamQuestion(r.Context(), principal.From(r.Context()), id))
}

// AnswerTeamQuestion implements api.ServerInterface.
func (h *Handler) AnswerTeamQuestion(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	var req api.AnswerTeamQuestionRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeTeamQuestion(w, r, id, h.svc.AnswerTeamQuestion(r.Context(), principal.From(r.Context()), id, req.Text, req.SeenMessageId))
}

// TakeOverTeamQuestion implements api.ServerInterface.
func (h *Handler) TakeOverTeamQuestion(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	var req api.TakeOverTeamQuestionRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeTeamQuestion(w, r, id, h.svc.TakeOverTeamQuestion(r.Context(), principal.From(r.Context()), id, req.Research != nil && *req.Research))
}

func totalsToAPI(t db.TeamQuestionTotalsRow) api.TeamQuestionTotals {
	return api.TeamQuestionTotals{Asked: t.Asked, Answered: t.Answered, Expired: t.Expired, TakenOver: t.TakenOver, Saved: t.Saved, AnswerSeconds: t.AnswerSeconds}
}

// GetTeamQuestionSummary implements api.ServerInterface.
func (h *Handler) GetTeamQuestionSummary(w http.ResponseWriter, r *http.Request, p api.GetTeamQuestionSummaryParams) {
	days := 30
	if p.Days != nil {
		days = *p.Days
	}
	rep, err := h.svc.TeamQuestionSummary(r.Context(), principal.From(r.Context()), days)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.TeamQuestionSummary{Days: days, Mine: totalsToAPI(rep.Mine)}
	if rep.Team != nil {
		t := totalsToAPI(*rep.Team)
		out.Team = &t
	}
	out.Topics = make([]struct {
		Asked int64  `json:"asked"`
		Topic string `json:"topic"`
	}, len(rep.Topics))
	for i, x := range rep.Topics {
		out.Topics[i].Topic, out.Topics[i].Asked = x.Intent, x.Asked
	}
	out.Hours = make([]struct {
		Asked int64 `json:"asked"`
		Hour  int   `json:"hour"`
	}, len(rep.Hours))
	for i, x := range rep.Hours {
		out.Hours[i].Hour, out.Hours[i].Asked = int(x.Hour), x.Asked
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListSameQuestions implements api.ServerInterface.
func (h *Handler) ListSameQuestions(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	rows, err := h.svc.SameQuestions(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.SameQuestion, len(rows))
	for i, x := range rows {
		out[i] = api.SameQuestion{ConversationId: x.Conversation.ID, ContactName: x.ContactLabel, Words: x.Words, LastMessageId: x.LastInbound, AskedAt: x.AskedAt}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// AnswerSameQuestions implements api.ServerInterface.
func (h *Handler) AnswerSameQuestions(w http.ResponseWriter, r *http.Request, id api.TeamQuestionId) {
	var req api.AnswerSameQuestionsRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	to := make([]SameTarget, len(req.Conversations))
	for i, x := range req.Conversations {
		to[i] = SameTarget{Conversation: x.ConversationId, Seen: x.SeenMessageId}
	}
	rows, err := h.svc.AnswerSame(r.Context(), principal.From(r.Context()), id, req.Text, to)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.SameAnswerResult, len(rows))
	for i, x := range rows {
		out[i] = api.SameAnswerResult{ConversationId: x.Conversation, Sent: x.Sent, Reason: api.SameAnswerResultReason(x.Reason)}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
