package memory

import (
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves a member's own memory and greeting.
type Handler struct{ svc *Service }

// NewHandler returns the handler.
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.svc.o.Logger)
}

func toAPI(m db.AssistantMemory) api.AssistantMemory {
	out := api.AssistantMemory{Id: m.ID, Text: m.Text, UpdatedAt: m.UpdatedAt, CreatedAt: &m.CreatedAt}
	if m.Source != nil {
		from := api.AssistantMemorySource(*m.Source)
		out.Source = &from
	}
	return out
}

func (h *Handler) personal(w http.ResponseWriter, r *http.Request, x Personal, err error) {
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.AssistantPersonal{Memory: x.Memory, Greeting: x.Greeting, Memories: make([]api.AssistantMemory, len(x.Memories))}
	for i, m := range x.Memories {
		out.Memories[i] = toAPI(m)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetAssistantPersonal implements api.ServerInterface.
func (h *Handler) GetAssistantPersonal(w http.ResponseWriter, r *http.Request) {
	x, err := h.svc.Get(r.Context(), principal.From(r.Context()))
	h.personal(w, r, x, err)
}

// SetAssistantPersonal implements api.ServerInterface.
func (h *Handler) SetAssistantPersonal(w http.ResponseWriter, r *http.Request) {
	var req api.AssistantPersonalInput
	var x Personal
	err := httpx.Decode(r, &req)
	if err == nil {
		x, err = h.svc.Set(r.Context(), principal.From(r.Context()), req.Memory, req.Greeting)
	}
	h.personal(w, r, x, err)
}

func (h *Handler) one(w http.ResponseWriter, r *http.Request, status int, do func(text string) (db.AssistantMemory, error)) {
	var req api.AssistantMemoryInput
	err := httpx.Decode(r, &req)
	var m db.AssistantMemory
	if err == nil {
		m, err = do(req.Text)
	}
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, status, toAPI(m))
}

// CreateAssistantMemory implements api.ServerInterface.
func (h *Handler) CreateAssistantMemory(w http.ResponseWriter, r *http.Request) {
	h.one(w, r, http.StatusCreated, func(text string) (db.AssistantMemory, error) {
		return h.svc.Add(r.Context(), principal.From(r.Context()), text)
	})
}

// UpdateAssistantMemory implements api.ServerInterface.
func (h *Handler) UpdateAssistantMemory(w http.ResponseWriter, r *http.Request, id api.AssistantMemoryId) {
	h.one(w, r, http.StatusOK, func(text string) (db.AssistantMemory, error) {
		return h.svc.Update(r.Context(), principal.From(r.Context()), id, text)
	})
}

func (h *Handler) gone(w http.ResponseWriter, r *http.Request, err error) {
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}

// DeleteAssistantMemory implements api.ServerInterface.
func (h *Handler) DeleteAssistantMemory(w http.ResponseWriter, r *http.Request, id api.AssistantMemoryId) {
	h.gone(w, r, h.svc.Delete(r.Context(), principal.From(r.Context()), id))
}

// DeleteAssistantMemories implements api.ServerInterface.
func (h *Handler) DeleteAssistantMemories(w http.ResponseWriter, r *http.Request) {
	h.gone(w, r, h.svc.Clear(r.Context(), principal.From(r.Context())))
}

// known is a text, nil when there is none.
func known(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// GreetAssistantMember implements api.ServerInterface.
func (h *Handler) GreetAssistantMember(w http.ResponseWriter, r *http.Request) {
	items, err := h.svc.Greet(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.AssistantGreeting{Items: make([]api.AssistantGreetingItem, len(items))}
	for i, x := range items {
		out.Items[i] = api.AssistantGreetingItem{Kind: x.Kind, Count: x.Count, ThreadId: x.Thread, Link: x.Link,
			Person: known(x.Person), Text: known(x.Text), Tool: known(x.Tool), People: x.People}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
