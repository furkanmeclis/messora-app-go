package knowledge

import (
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Handler serves the knowledge base's endpoints. Each answers 403
// EXTENSION_NOT_ACTIVE unless the extension is active.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) gate(w http.ResponseWriter, r *http.Request) bool {
	if err := h.svc.ensureActive(r.Context()); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return false
	}
	return true
}

// input checks the extension and decodes the body.
func (h *Handler) input(w http.ResponseWriter, r *http.Request, v any) bool {
	if !h.gate(w, r) {
		return false
	}
	if err := httpx.Decode(r, v); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return false
	}
	return true
}

func (h *Handler) respond(w http.ResponseWriter, r *http.Request, status int, v any, err error) {
	switch {
	case err != nil:
		httpx.WriteError(w, r, err, h.log)
	case status == http.StatusNoContent:
		httpx.NoContent(w)
	default:
		httpx.JSON(w, r, status, v)
	}
}

// source answers with the source as it is now.
func (h *Handler) source(w http.ResponseWriter, r *http.Request, status int, id uuid.UUID, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	row, err := h.svc.Get(r.Context(), id)
	h.respond(w, r, status, sourceToAPI(row), err)
}

func sourceToAPI(r db.ListKnowledgeSourcesRow) api.KnowledgeSource {
	s := r.KnowledgeSource
	out := api.KnowledgeSource{Id: s.ID, Kind: api.KnowledgeKind(s.Kind), Name: s.Name, Status: api.KnowledgeStatus(s.Status), Problem: s.Problem,
		Url: s.Url, Scope: (*api.KnowledgeScope)(s.Scope), RefreshEvery: api.KnowledgeRefresh(s.RefreshEvery), NextReadAt: s.NextReadAt,
		FileName: s.FileName, MimeType: s.MimeType, SizeBytes: s.SizeBytes, TextBytes: r.TextBytes, Documents: r.DocumentCount,
		DocumentsReady: r.ReadyCount, DocumentsWithProblems: r.ProblemCount, DocumentsPending: r.PendingCount, LastReadAt: s.LastReadAt,
		CreatedAt: s.CreatedAt, UpdatedAt: s.UpdatedAt}
	if s.PageLimit != nil {
		n := int(*s.PageLimit)
		out.PageLimit = &n
	}
	return out
}

func documentToAPI(d db.KnowledgeDocument) api.KnowledgeDocument {
	return api.KnowledgeDocument{Id: d.ID, SourceId: d.SourceID, Url: d.Url, Title: d.Title, Text: d.Content, TextBytes: deref(d.TextBytes),
		Status: api.KnowledgeDocumentStatus(d.Status), Pending: d.PendingRun != nil, Problem: d.Problem, ReadAt: d.ReadAt, UpdatedAt: d.UpdatedAt}
}

// GetKnowledgeUsage implements api.ServerInterface.
func (h *Handler) GetKnowledgeUsage(w http.ResponseWriter, r *http.Request) {
	if !h.gate(w, r) {
		return
	}
	u, p, err := h.svc.Usage(r.Context())
	item := func(used int64, res entitlements.Resource) api.KnowledgeUsageItem {
		return api.KnowledgeUsageItem{Used: used, Limit: p.Count(res)}
	}
	h.respond(w, r, http.StatusOK, api.KnowledgeUsage{Sources: item(u.Sources, entitlements.KnowledgeSources),
		Pages: item(u.Pages, entitlements.KnowledgePages), TextBytes: item(u.TextBytes, entitlements.KnowledgeText)}, err)
}

// ListKnowledgeSources implements api.ServerInterface.
func (h *Handler) ListKnowledgeSources(w http.ResponseWriter, r *http.Request) {
	if !h.gate(w, r) {
		return
	}
	rows, err := h.svc.List(r.Context())
	out := make([]api.KnowledgeSource, len(rows))
	for i, s := range rows {
		out[i] = sourceToAPI(s)
	}
	h.respond(w, r, http.StatusOK, out, err)
}

// CreateKnowledgeSource implements api.ServerInterface.
func (h *Handler) CreateKnowledgeSource(w http.ResponseWriter, r *http.Request) {
	var req api.CreateKnowledgeSourceRequest
	if !h.input(w, r, &req) {
		return
	}
	src, err := h.svc.Create(r.Context(), CreateInput{Kind: string(req.Kind), Name: deref(req.Name), URL: deref(req.Url), Scope: string(deref(req.Scope)),
		PageLimit: deref(req.PageLimit), RefreshEvery: string(deref(req.RefreshEvery))})
	h.source(w, r, http.StatusCreated, src.ID, err)
}

// PreviewKnowledgeWebsite implements api.ServerInterface.
func (h *Handler) PreviewKnowledgeWebsite(w http.ResponseWriter, r *http.Request) {
	var req api.PreviewKnowledgeWebsiteRequest
	if !h.input(w, r, &req) {
		return
	}
	p, err := h.svc.Preview(r.Context(), CreateInput{URL: req.Url, Scope: string(deref(req.Scope)), PageLimit: deref(req.PageLimit)})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := api.KnowledgePreview{Title: p.First.Title, Excerpt: start(p.First.Body, 500), FoundBy: api.KnowledgePreviewFoundBy(p.FoundBy), Found: p.Total,
		WillRead: p.WillRead, Pages: append([]string{}, p.Pages...), Problem: ptr(problemOf(p.FirstProblem))}
	if len(p.Pages) > 0 {
		out.Url = p.Pages[0]
	} else {
		out.Url = req.Url
	}
	h.respond(w, r, http.StatusOK, out, nil)
}

func start(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return strings.TrimSpace(string(r[:n])) + "…"
	}
	return s
}

// UploadKnowledgeFile implements api.ServerInterface.
func (h *Handler) UploadKnowledgeFile(w http.ResponseWriter, r *http.Request, p api.UploadKnowledgeFileParams) {
	if !h.gate(w, r) {
		return
	}
	src, err := h.svc.Upload(r.Context(), p.Filename, deref(p.Name), r.Body)
	h.source(w, r, http.StatusCreated, src.ID, err)
}

// GetKnowledgeSource implements api.ServerInterface.
func (h *Handler) GetKnowledgeSource(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId) {
	if h.gate(w, r) {
		h.source(w, r, http.StatusOK, id, nil)
	}
}

// UpdateKnowledgeSource implements api.ServerInterface.
func (h *Handler) UpdateKnowledgeSource(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId) {
	var req api.UpdateKnowledgeSourceRequest
	if !h.input(w, r, &req) {
		return
	}
	err := h.svc.Update(r.Context(), id, UpdateInput{Name: req.Name, RefreshEvery: (*string)(req.RefreshEvery), PageLimit: req.PageLimit})
	h.source(w, r, http.StatusOK, id, err)
}

// DeleteKnowledgeSource implements api.ServerInterface.
func (h *Handler) DeleteKnowledgeSource(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId) {
	if h.gate(w, r) {
		h.respond(w, r, http.StatusNoContent, nil, h.svc.Delete(r.Context(), id))
	}
}

// RefreshKnowledgeSource implements api.ServerInterface.
func (h *Handler) RefreshKnowledgeSource(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId) {
	if h.gate(w, r) {
		h.source(w, r, http.StatusAccepted, id, h.svc.Refresh(r.Context(), id))
	}
}

// ListKnowledgeDocuments implements api.ServerInterface.
func (h *Handler) ListKnowledgeDocuments(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId, params api.ListKnowledgeDocumentsParams) {
	if !h.gate(w, r) {
		return
	}
	if _, err := h.svc.Get(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	limit := 50
	if params.Limit != nil {
		limit = min(max(*params.Limit, 1), 100)
	}
	q := db.ListKnowledgeDocumentsParams{SourceID: id, Q: likeText(deref(params.Q)), Problems: deref(params.Problems), Lim: int32(limit) + 1} //nolint:gosec // G115: at most 100
	if params.Cursor != nil {
		pos, last, _ := strings.Cut(*params.Cursor, ".")
		n, err := strconv.ParseInt(pos, 10, 64)
		uid, err2 := uuid.Parse(last)
		if err != nil || err2 != nil {
			httpx.WriteError(w, r, apperr.Validation("cursor", "Invalid cursor"), h.log)
			return
		}
		q.AfterPosition, q.AfterID = &n, &uid
	}
	rows, err := h.svc.q.ListKnowledgeDocuments(r.Context(), q)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	next := ""
	if len(rows) > limit {
		rows = rows[:limit]
		next = strconv.FormatInt(rows[limit-1].Position, 10) + "." + rows[limit-1].ID.String()
	}
	out := make([]api.KnowledgeDocument, len(rows))
	for i, d := range rows {
		out[i] = api.KnowledgeDocument{Id: d.ID, SourceId: d.SourceID, Url: d.Url, Title: d.Title, Text: d.Excerpt,
			ExcerptOnly: int64(len(d.Title)+len(d.Excerpt)) < deref(d.TextBytes), TextBytes: deref(d.TextBytes),
			Status: api.KnowledgeDocumentStatus(d.Status), Pending: d.Pending, Problem: d.Problem, ReadAt: d.ReadAt, UpdatedAt: d.UpdatedAt}
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// likeText escapes the wildcards of ILIKE.
func likeText(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(strings.TrimSpace(s))
}

// GetKnowledgeDocument implements api.ServerInterface.
func (h *Handler) GetKnowledgeDocument(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId, doc api.KnowledgeDocumentId) {
	if !h.gate(w, r) {
		return
	}
	d, err := h.svc.q.GetKnowledgeDocument(r.Context(), doc)
	if err == nil && d.SourceID != id {
		err = apperr.NotFound("Document not found")
	}
	h.respond(w, r, http.StatusOK, documentToAPI(d), notFound(err, "Document"))
}

// CreateKnowledgeEntry implements api.ServerInterface.
func (h *Handler) CreateKnowledgeEntry(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId) {
	var req api.KnowledgeEntryInput
	if !h.input(w, r, &req) {
		return
	}
	d, err := h.svc.AddEntry(r.Context(), id, req.Question, req.Answer)
	h.respond(w, r, http.StatusCreated, documentToAPI(d), err)
}

// UpdateKnowledgeEntry implements api.ServerInterface.
func (h *Handler) UpdateKnowledgeEntry(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId, doc api.KnowledgeDocumentId) {
	var req api.KnowledgeEntryInput
	if !h.input(w, r, &req) {
		return
	}
	d, err := h.svc.UpdateEntry(r.Context(), id, doc, req.Question, req.Answer)
	h.respond(w, r, http.StatusOK, documentToAPI(d), err)
}

// DeleteKnowledgeEntry implements api.ServerInterface.
func (h *Handler) DeleteKnowledgeEntry(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId, doc api.KnowledgeDocumentId) {
	if h.gate(w, r) {
		h.respond(w, r, http.StatusNoContent, nil, h.svc.DeleteEntry(r.Context(), id, doc))
	}
}

// ImportKnowledgeEntries implements api.ServerInterface.
func (h *Handler) ImportKnowledgeEntries(w http.ResponseWriter, r *http.Request, id api.KnowledgeSourceId) {
	if !h.gate(w, r) {
		return
	}
	res, err := h.svc.Import(r.Context(), id, r.Body)
	out := api.KnowledgeImport{Added: res.Added, Updated: res.Updated, Unchanged: res.Unchanged, Skipped: res.Skipped}
	out.Errors = make([]struct {
		Code api.KnowledgeImportErrorsCode `json:"code"`
		Row  int                           `json:"row"`
	}, len(res.Errors))
	for i, e := range res.Errors {
		out.Errors[i].Row, out.Errors[i].Code = e.Row, api.KnowledgeImportErrorsCode(e.Code)
	}
	h.respond(w, r, http.StatusOK, out, err)
}

// ListKnowledgeProfiles implements api.ServerInterface.
func (h *Handler) ListKnowledgeProfiles(w http.ResponseWriter, r *http.Request) {
	if !h.gate(w, r) {
		return
	}
	rows, err := h.svc.Profiles(r.Context())
	out := make([]api.KnowledgeProfile, len(rows))
	for i, p := range rows {
		out[i] = api.KnowledgeProfile{Id: p.ID, Name: p.Name, Active: p.Active, Enabled: p.Enabled, AllSources: p.Sources == nil, SourceIds: p.Sources}
		if p.Sources == nil {
			out[i].SourceIds = []uuid.UUID{}
		}
	}
	h.respond(w, r, http.StatusOK, out, err)
}

// UpdateKnowledgeProfile implements api.ServerInterface.
func (h *Handler) UpdateKnowledgeProfile(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	var req api.UpdateKnowledgeProfileRequest
	if !h.input(w, r, &req) {
		return
	}
	var sources []uuid.UUID
	if !req.AllSources {
		sources = append([]uuid.UUID{}, deref(req.SourceIds)...)
	}
	h.respond(w, r, http.StatusNoContent, nil, h.svc.SetProfile(r.Context(), id, req.Enabled, sources))
}

// AskKnowledge implements api.ServerInterface.
func (h *Handler) AskKnowledge(w http.ResponseWriter, r *http.Request) {
	var req api.AskKnowledgeRequest
	if !h.input(w, r, &req) {
		return
	}
	a, err := h.svc.Ask(r.Context(), req.ProfileId, req.Question)
	if err != nil {
		httpx.WriteError(w, r, ai.APIError(err), h.log)
		return
	}
	out := api.KnowledgeAnswer{Searched: len(a.Lookups) > 0, Credits: ai.CreditsToAPI(a.Credits), Passages: make([]api.KnowledgePassage, len(a.Hits))}
	if a.Reply != nil {
		out.Reply, out.Escalate, out.Confidence = a.Reply.Reply, a.Reply.Escalate, a.Reply.Confidence
	}
	for i, p := range a.Hits {
		out.Passages[i] = api.KnowledgePassage{SourceId: p.SourceID, SourceName: p.SourceName, SourceKind: p.SourceKind, DocumentId: p.DocumentID,
			Title: p.Title, Url: p.Url, Heading: p.Heading, Text: p.Content, Used: a.Used[p.ID]}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListUnansweredQuestions implements api.ServerInterface.
func (h *Handler) ListUnansweredQuestions(w http.ResponseWriter, r *http.Request) {
	if !h.gate(w, r) {
		return
	}
	rows, err := h.svc.Questions(r.Context())
	out := make([]api.UnansweredQuestion, len(rows))
	for i, q := range rows {
		out[i] = api.UnansweredQuestion{Id: q.ID, Question: q.Question, Asked: q.Asked, LastAskedAt: q.LastAskedAt, ConversationId: q.ConversationID}
	}
	h.respond(w, r, http.StatusOK, out, err)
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
