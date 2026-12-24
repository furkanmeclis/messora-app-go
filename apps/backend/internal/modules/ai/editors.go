package ai

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Who may change the AI settings: the owner, and the members the owner
// chose. Everybody with ai.read may read them. Until the owner chooses
// somebody, only the owner may change them.

const ownerRole = "owner"

var (
	errNotEditor = apperr.Forbidden("AI_SETTINGS_NOT_EDITOR", "Only the owner and the people the owner chose may change the AI settings.")
	errOwnerOnly = apperr.Forbidden("AI_SETTINGS_OWNER_ONLY", "Only the owner chooses who may change the AI settings.")
)

// EditableBy reports whether p may change the settings.
func (s Settings) EditableBy(p *principal.Principal) bool {
	return p != nil && (p.RoleKey == ownerRole || slices.Contains(s.EditorIDs, p.ID))
}

// Editor is a member who can open the AI settings.
type Editor struct {
	db.ListAISettingsReadersRow
	Owner, Editor bool
}

// Editors lists the members who can open the AI settings and which of them
// may change them.
func (s *Service) Editors(ctx context.Context) ([]Editor, error) {
	st, err := s.Settings(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListAISettingsReaders(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]Editor, len(rows))
	for i, r := range rows {
		owner := r.RoleKey == ownerRole
		out[i] = Editor{ListAISettingsReadersRow: r, Owner: owner, Editor: owner || slices.Contains(st.EditorIDs, r.ID)}
	}
	return out, nil
}

// SetEditors replaces the members besides the owner who may change the
// settings. People who left or lost ai.read drop out with the next change.
func (s *Service) SetEditors(ctx context.Context, ids []uuid.UUID, actor *uuid.UUID) error {
	readers, err := s.q.ListAISettingsReaders(ctx)
	if err != nil {
		return err
	}
	chosen := []uuid.UUID{}
	for _, id := range ids {
		i := slices.IndexFunc(readers, func(r db.ListAISettingsReadersRow) bool { return r.ID == id })
		if i < 0 {
			return &FieldError{"user_ids", "Choose active members who can open the AI settings."}
		}
		if readers[i].RoleKey != ownerRole && !slices.Contains(chosen, id) {
			chosen = append(chosen, id)
		}
	}
	return s.tx(ctx, func(q *db.Queries) error {
		st, err := settingsOf(ctx, q)
		if err != nil {
			return err
		}
		old := st.EditorIDs
		if old == nil {
			old = []uuid.UUID{}
		}
		st.EditorIDs = chosen
		raw, _ := json.Marshal(st)
		if err := q.UpsertSetting(ctx, db.UpsertSettingParams{Key: settingsKey, Value: raw, UpdatedBy: actor}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "ai.settings.editors", EntityType: "ai_settings", Changes: map[string]any{"editor_ids": []any{old, chosen}}})
	})
}

func (h *Handler) respondEditors(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.Editors(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.AISettingsEditor, len(rows))
	for i, e := range rows {
		out[i] = api.AISettingsEditor{UserId: e.ID, Name: e.Name, Email: e.Email, RoleKey: e.RoleKey, Owner: e.Owner, Editor: e.Editor}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListAISettingsEditors implements api.ServerInterface.
func (h *Handler) ListAISettingsEditors(w http.ResponseWriter, r *http.Request) {
	h.respondEditors(w, r)
}

// UpdateAISettingsEditors implements api.ServerInterface.
func (h *Handler) UpdateAISettingsEditors(w http.ResponseWriter, r *http.Request) {
	if p := principal.From(r.Context()); p == nil || p.RoleKey != ownerRole {
		h.fail(w, r, errOwnerOnly)
		return
	}
	var req api.UpdateAISettingsEditorsRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if err := h.svc.SetEditors(r.Context(), req.UserIds, actorID(r)); err != nil {
		h.fail(w, r, err)
		return
	}
	h.respondEditors(w, r)
}
