package assistant

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/routines"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// summaryAge is how long a summary stays on the start of a chat.
const summaryAge = 24 * time.Hour

// StartItem is one kind of what is open for the member, with its newest one.
type StartItem struct {
	Kind   string
	Count  int64
	Name   string
	Tool   string
	Thread *uuid.UUID
	Link   string
}

// Start is what waits for the member now and their newest summary (nil: none).
// It marks nothing as seen: that is the greeting's (package memory).
func (s *Service) Start(ctx context.Context, p *principal.Principal) ([]StartItem, *routines.Run, error) {
	if err := member(p); err != nil {
		return nil, nil, err
	}
	rows, err := s.q.OpenItems(ctx, p.ID)
	if err != nil {
		return nil, nil, err
	}
	var run *routines.Run
	if s.o.Routines != nil {
		if run, err = s.o.Routines.LastSummary(ctx, p, s.o.Now().Add(-summaryAge)); err != nil {
			return nil, nil, err
		}
	}
	return startItems(rows), run, nil
}

// startItems counts the rows by kind; each shows its newest one.
func startItems(rows []db.OpenItemsRow) []StartItem {
	out := []StartItem{}
	for _, kind := range []string{"question", "approval", "file"} {
		x := StartItem{Kind: kind}
		for _, r := range rows {
			if r.Kind != kind {
				continue
			}
			if x.Count++; x.Count > 1 {
				continue
			}
			x.Name = r.Name
			if kind == "question" {
				x.Link = "/assistant?question=" + r.ID.String()
				continue
			}
			x.Thread, x.Link = &r.ThreadID, "/assistant?chat="+r.ThreadID.String()
			if kind == "approval" {
				x.Tool, x.Name = waitsFor(decodeParts(r.Parts), r.Name)
			}
		}
		if x.Count > 0 {
			out = append(out, x)
		}
	}
	return out
}

// waitsFor is the first call of a turn that waits for approval and what it is
// about: the record it names, or else the chat's title.
func waitsFor(parts []Part, title string) (tool, about string) {
	i := slices.IndexFunc(parts, func(p Part) bool { return p.Type == PartTool && p.State == StatePending })
	if i < 0 {
		return "", title
	}
	if about = subjectOf(parts[i]); about == "" {
		about = title
	}
	return parts[i].Name, about
}

// subjectOf is the one record a change is about: the name of what it creates,
// else the record it names. Empty for a change of several at once.
func subjectOf(p Part) string {
	var args map[string]any
	_ = json.Unmarshal(p.Args, &args)
	named := func(keys ...string) string {
		for _, k := range keys {
			if v, ok := args[k].(string); ok && strings.TrimSpace(v) != "" {
				return short(v)
			}
		}
		return ""
	}
	if strings.HasPrefix(p.Name, "create_") || len(p.Records) == 0 {
		if n := named("name", "title", "subject", "to"); n != "" {
			return n
		}
	}
	for _, key := range []string{"ids", "contact_ids"} {
		if l, ok := args[key].([]any); ok && len(l) != 1 {
			return ""
		}
	}
	if len(p.Records) > 0 {
		return short(p.Records[0].Name)
	}
	return ""
}

// short is a name for one line.
func short(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) > 80 {
		s = string([]rune(s)[:80]) + "…"
	}
	return s
}

// waiting are the chats whose last turn waits for the member.
func (s *Service) waiting(ctx context.Context, p *principal.Principal, threads []db.AssistantThread) (map[uuid.UUID]bool, error) {
	ids := make([]uuid.UUID, len(threads))
	for i, t := range threads {
		ids[i] = t.ID
	}
	rows, err := s.q.WaitingAssistantThreads(ctx, db.WaitingAssistantThreadsParams{UserID: p.ID, Ids: ids})
	out := make(map[uuid.UUID]bool, len(rows))
	for _, id := range rows {
		out[id] = true
	}
	return out, err
}

// GetAssistantStart implements api.ServerInterface.
func (h *Handler) GetAssistantStart(w http.ResponseWriter, r *http.Request) {
	items, run, err := h.svc.Start(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.AssistantStart{Items: make([]api.AssistantStartItem, len(items))}
	for i, x := range items {
		out.Items[i] = api.AssistantStartItem{Kind: x.Kind, Count: x.Count, Name: nonEmpty(x.Name), Tool: nonEmpty(x.Tool), ThreadId: x.Thread, Link: x.Link}
	}
	if run != nil {
		out.Summary = ptr(routines.RunToAPI(*run))
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
