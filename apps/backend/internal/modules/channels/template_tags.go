package channels

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Template tags are the workspace's own and never go to Meta. A tag is on a
// template's name (per account), not on one language version: the versions
// are one template to the people who sort them, and a sync that removes a
// version and brings it back has nothing to lose.

// MaxTemplateTags caps the template tags of one workspace.
const MaxTemplateTags = 200

// templateKey is what a tag is on.
type templateKey struct {
	account uuid.UUID
	name    string
}

// templateTags are the tags of every template, or of t.
func (s *Service) templateTags(ctx context.Context, t *db.MessageTemplate) (map[templateKey][]api.TemplateTagRef, error) {
	var p db.TemplateTagLinksParams
	if t != nil {
		p.AccountID, p.TemplateName = &t.AccountID, &t.Name
	}
	rows, err := s.q.TemplateTagLinks(ctx, p)
	if err != nil {
		return nil, err
	}
	out := map[templateKey][]api.TemplateTagRef{}
	for _, r := range rows {
		k := templateKey{r.AccountID, r.TemplateName}
		out[k] = append(out[k], api.TemplateTagRef{Id: r.ID, Name: r.Name, Color: r.Color})
	}
	return out, nil
}

func tagName(name string) (string, error) {
	name = strings.Join(strings.Fields(name), " ")
	if name == "" {
		return "", apperr.Validation("name", "Give the tag a name.")
	}
	return name, nil
}

func (s *Service) createTemplateTag(ctx context.Context, name, color string) (db.TemplateTag, error) {
	name, err := tagName(name)
	if err != nil {
		return db.TemplateTag{}, err
	}
	var out db.TemplateTag
	err = s.tx(ctx, func(q *db.Queries) error {
		switch out, err = q.FindTemplateTagByName(ctx, name); {
		case err == nil:
			return nil
		case !errors.Is(err, pgx.ErrNoRows):
			return err
		}
		n, err := q.CountTemplateTags(ctx)
		if err != nil {
			return err
		}
		if n >= MaxTemplateTags {
			return apperr.Conflict("TOO_MANY_TAGS", "Delete some template tags first (at most 200).")
		}
		if out, err = q.InsertTemplateTag(ctx, db.InsertTemplateTagParams{Name: name, Color: color, CreatedBy: memberID(ctx)}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template_tag.create", EntityType: "template_tag", EntityID: &out.ID,
			Changes: map[string]any{"name": out.Name, "color": out.Color}})
	})
	return out, err
}

func (s *Service) updateTemplateTag(ctx context.Context, id uuid.UUID, name, color *string) (db.TemplateTag, error) {
	var out db.TemplateTag
	exists := apperr.Conflict("TEMPLATE_TAG_EXISTS", "Another template tag has this name.")
	err := s.tx(ctx, func(q *db.Queries) error {
		if name != nil {
			n, err := tagName(*name)
			if err != nil {
				return err
			}
			name = &n
			other, err := q.FindTemplateTagByName(ctx, n)
			if err == nil && other.ID != id {
				return exists
			}
			if err != nil && !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
		}
		var err error
		out, err = q.UpdateTemplateTag(ctx, db.UpdateTemplateTagParams{ID: id, Name: name, Color: color})
		switch {
		case errors.Is(err, pgx.ErrNoRows):
			return apperr.NotFound("Tag not found.")
		case isUnique(err):
			return exists
		case err != nil:
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template_tag.update", EntityType: "template_tag", EntityID: &out.ID,
			Changes: map[string]any{"name": out.Name, "color": out.Color}})
	})
	return out, err
}

func (s *Service) deleteTemplateTag(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(q *db.Queries) error {
		t, err := q.DeleteTemplateTag(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Tag not found.")
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template_tag.delete", EntityType: "template_tag", EntityID: &t.ID,
			Changes: map[string]any{"name": t.Name}})
	})
}

func (s *Service) setTemplateTags(ctx context.Context, id uuid.UUID, tags []uuid.UUID) error {
	if tags == nil {
		tags = []uuid.UUID{}
	}
	distinct := map[uuid.UUID]bool{}
	for _, t := range tags {
		distinct[t] = true
	}
	return s.tx(ctx, func(q *db.Queries) error {
		t, err := q.GetTemplate(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Template not found.")
		}
		if err != nil {
			return err
		}
		n, err := q.CountTemplateTagsAmong(ctx, tags)
		if err != nil {
			return err
		}
		if int(n) != len(distinct) {
			return apperr.Validation("tag_ids", "Unknown tag.")
		}
		if err := q.RemoveTemplateTagLinks(ctx, db.RemoveTemplateTagLinksParams{AccountID: t.AccountID, TemplateName: t.Name, Keep: tags}); err != nil {
			return err
		}
		if err := q.AddTemplateTagLinks(ctx, db.AddTemplateTagLinksParams{AccountID: t.AccountID, TemplateName: t.Name, TagIds: tags}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "template.tags", EntityType: "message_template", EntityID: &id,
			Changes: map[string]any{"name": t.Name, "tag_ids": tags}})
	})
}

func (s *Service) listTemplateTags(ctx context.Context) ([]api.TemplateTag, error) {
	rows, err := s.q.ListTemplateTags(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.TemplateTag, len(rows))
	for i, r := range rows {
		out[i] = api.TemplateTag{Id: r.TemplateTag.ID, Name: r.TemplateTag.Name, Color: r.TemplateTag.Color, TemplateCount: r.TemplateCount}
	}
	return out, nil
}

// templateTag answers with one tag and its count.
func (h *Handler) templateTag(w http.ResponseWriter, r *http.Request, status int, id uuid.UUID) {
	list, err := h.svc.listTemplateTags(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	for _, t := range list {
		if t.Id == id {
			httpx.JSON(w, r, status, t)
			return
		}
	}
	httpx.WriteError(w, r, apperr.NotFound("Tag not found."), h.log)
}

// ListTemplateTags implements api.ServerInterface.
func (h *Handler) ListTemplateTags(w http.ResponseWriter, r *http.Request) {
	list, err := h.svc.listTemplateTags(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, list)
}

// CreateTemplateTag implements api.ServerInterface.
func (h *Handler) CreateTemplateTag(w http.ResponseWriter, r *http.Request) {
	var req api.CreateTemplateTagRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	color := deref(req.Color)
	if color == "" {
		color = "gray"
	}
	t, err := h.svc.createTemplateTag(r.Context(), req.Name, color)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.templateTag(w, r, http.StatusCreated, t.ID)
}

// UpdateTemplateTag implements api.ServerInterface.
func (h *Handler) UpdateTemplateTag(w http.ResponseWriter, r *http.Request, id api.TemplateTagId) {
	var req api.UpdateTemplateTagRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	t, err := h.svc.updateTemplateTag(r.Context(), id, req.Name, req.Color)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.templateTag(w, r, http.StatusOK, t.ID)
}

// DeleteTemplateTag implements api.ServerInterface.
func (h *Handler) DeleteTemplateTag(w http.ResponseWriter, r *http.Request, id api.TemplateTagId) {
	if err := h.svc.deleteTemplateTag(r.Context(), id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// SetTemplateTags implements api.ServerInterface.
func (h *Handler) SetTemplateTags(w http.ResponseWriter, r *http.Request, id api.TemplateId) {
	var req api.SetTemplateTagsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if err := h.svc.setTemplateTags(r.Context(), id, req.TagIds); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	t, err := h.templateDetail(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, t)
}
