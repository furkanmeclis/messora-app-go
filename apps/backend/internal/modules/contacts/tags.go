package contacts

import (
	"bytes"
	"context"
	"encoding/json"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

// MergeTag moves everything of tag id to tag into and deletes it: its
// contacts, department rule and campaign audiences (by id), and the
// segments and automations that name it.
func (s *Service) MergeTag(ctx context.Context, id, into uuid.UUID) (db.Tag, error) {
	var kept db.Tag
	if id == into {
		return kept, apperr.Validation("into_tag_id", "A tag cannot be merged with itself.")
	}
	err := s.txx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		tags, err := q.LockTags(ctx, []uuid.UUID{id, into})
		if err != nil {
			return err
		}
		if len(tags) != 2 {
			return apperr.NotFound("Tag not found.")
		}
		drop := tags[0]
		kept = tags[1]
		if drop.ID != id {
			drop, kept = kept, drop
		}
		moved, err := q.MoveContactTags(ctx, db.MoveContactTagsParams{IntoID: into, TagID: id})
		if err != nil {
			return err
		}
		if err := q.MoveDepartmentTagRules(ctx, db.MoveDepartmentTagRulesParams{IntoID: into, TagID: id}); err != nil {
			return err
		}
		if err := q.MoveCampaignTagAudiences(ctx, db.MoveCampaignTagAudiencesParams{IntoID: into.String(), TagID: id.String()}); err != nil {
			return err
		}
		if err := renameTagInRules(ctx, q, drop.Name, kept.Name); err != nil {
			return err
		}
		if _, err := q.DeleteTag(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "tag.merged", EntityType: "tag", EntityID: &into,
			Changes: map[string]any{"from": drop.Name, "to": kept.Name, "merged_tag_id": id, "contacts": moved}})
	})
	return kept, err
}

// renameTagInRules makes the segments and automations that name tag from
// name tag to.
func renameTagInRules(ctx context.Context, q *db.Queries, from, to string) error {
	segments, err := q.SegmentsForTagMerge(ctx)
	if err != nil {
		return err
	}
	for _, sg := range segments {
		def, changed, err := renameTag(sg.Definition, from, to)
		if err != nil {
			return err
		}
		if changed {
			if err := q.SetSegmentDefinition(ctx, db.SetSegmentDefinitionParams{ID: sg.ID, Definition: def}); err != nil {
				return err
			}
		}
	}
	automations, err := q.AutomationsForTagMerge(ctx)
	if err != nil {
		return err
	}
	for _, a := range automations {
		p := db.SetAutomationTagsParams{ID: a.ID, Trigger: a.Trigger, Steps: a.Steps, Program: a.Program}
		any := false
		for _, doc := range []*[]byte{&p.Trigger, &p.Steps, &p.Program} {
			out, changed, err := renameTag(*doc, from, to)
			if err != nil {
				return err
			}
			*doc, any = out, any || changed
		}
		if any {
			if err := q.SetAutomationTags(ctx, p); err != nil {
				return err
			}
		}
	}
	return nil
}

// renameTag replaces tag from by to where a segment definition or an
// automation's trigger, steps or program names a tag: rules and conditions
// on a tag (value), steps and triggers with a tag, and the tags an AI step
// chooses from.
func renameTag(raw []byte, from, to string) ([]byte, bool, error) {
	if len(raw) == 0 {
		return raw, false, nil
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var doc any
	if err := dec.Decode(&doc); err != nil {
		return nil, false, err
	}
	changed := false
	// name replaces a tag name, or the names of a list (each once).
	name := func(v any) any {
		switch v := v.(type) {
		case string:
			if fold.Equal(v, from) && v != to {
				changed = true
				return to
			}
		case []any:
			out, had := make([]any, 0, len(v)), map[string]bool{}
			for _, x := range v {
				t, ok := x.(string)
				if ok && fold.Equal(t, from) {
					t, x, changed = to, to, true
				}
				if !ok || !had[t] {
					out = append(out, x)
				}
				had[t] = true
			}
			return out
		}
		return v
	}
	var walk func(any)
	walk = func(n any) {
		switch n := n.(type) {
		case []any:
			for _, x := range n {
				walk(x)
			}
		case map[string]any:
			switch n["field"] {
			case "tag", "contact.tag", "event.tag":
				n["value"] = name(n["value"])
				if n["value"] == nil { // is_set, is_not_set
					delete(n, "value")
				}
			}
			for k, v := range n {
				switch k {
				case "tag", "tags":
					n[k] = name(v)
				case "headers", "params", "template", "value": // texts of their own
				default:
					walk(v)
				}
			}
		}
	}
	walk(doc)
	if !changed {
		return raw, false, nil
	}
	out, err := json.Marshal(doc)
	return out, true, err
}
