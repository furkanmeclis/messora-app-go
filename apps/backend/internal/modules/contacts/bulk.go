package contacts

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts/segment"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Sort orders a contact list.
type Sort string

// Sort orders.
const (
	SortNewest      Sort = "newest"
	SortOldest      Sort = "oldest"
	SortNameAsc     Sort = "name_asc"
	SortNameDesc    Sort = "name_desc"
	SortLastMessage Sort = "last_message"
)

// Every order ends with the id so pages are stable.
var orderBy = map[Sort]string{
	SortNewest:      "c.id DESC",
	SortOldest:      "c.id ASC",
	SortNameAsc:     "lower(coalesce(nullif(c.name, ''), nullif(c.profile_name, ''), c.phone_e164, contact_wa_username(c.id))) ASC, c.id",
	SortNameDesc:    "lower(coalesce(nullif(c.name, ''), nullif(c.profile_name, ''), c.phone_e164, contact_wa_username(c.id))) DESC, c.id DESC",
	SortLastMessage: "c.last_inbound_at DESC NULLS LAST, c.id DESC",
}

// ListPage returns one page (by offset) of matching contacts and the total.
func (s *Service) ListPage(ctx context.Context, f Filter, sort Sort, page, limit int) ([]db.Contact, int64, error) {
	order, ok := orderBy[sort]
	if !ok {
		order = orderBy[SortNewest]
	}
	where, args, err := f.where()
	if err != nil {
		return nil, 0, err
	}
	var total int64
	if err := s.pool.QueryRow(ctx, "SELECT count(*) FROM contacts c WHERE "+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	args = append(args, limit, (page-1)*limit)
	sql := fmt.Sprintf("SELECT "+contactColumns+" FROM contacts c WHERE %s ORDER BY %s LIMIT $%d OFFSET $%d", where, order, len(args)-1, len(args))
	rows, err := s.pool.Query(ctx, sql, args...)
	if err != nil {
		return nil, 0, err
	}
	out, err := pgx.CollectRows(rows, pgx.RowToStructByPos[db.Contact])
	return out, total, err
}

// MaxBulk bounds one bulk action.
const MaxBulk = 200_000

// BulkAction is a change applied to many contacts at once.
type BulkAction string

// Bulk actions.
const (
	BulkAddTag          BulkAction = "add_tag"
	BulkRemoveTag       BulkAction = "remove_tag"
	BulkAddToGroup      BulkAction = "add_to_group"
	BulkRemoveFromGroup BulkAction = "remove_from_group"
	BulkOptOut          BulkAction = "opt_out"
	BulkOptIn           BulkAction = "opt_in"
	BulkDelete          BulkAction = "delete"
)

// BulkRequest selects contacts by ids or by filter (minus Exclude).
type BulkRequest struct {
	Action  BulkAction
	IDs     []uuid.UUID
	Filter  *Filter
	Exclude []uuid.UUID
	TagID   *uuid.UUID
	TagName string
	GroupID *uuid.UUID
	Actor   *uuid.UUID
	// Category limits a consent action to marketing or service ("": both).
	Category string
	// Note is why (consent actions), kept in each contact's history.
	Note string
	// Erase deletes for good instead of into the trash (BulkDelete).
	Erase bool
}

// BulkResult reports how many contacts were selected and changed.
type BulkResult struct {
	Matched  int64
	Affected int64
	// SkippedOptedOut are the contacts an opt-in left alone: they refused.
	SkippedOptedOut int64
	// Skipped are those contacts by name, at most maxSkippedNames.
	Skipped []BulkSkipped
}

// BulkSkipped is a contact a bulk action left alone.
type BulkSkipped struct {
	ID   uuid.UUID
	Name string
}

const maxSkippedNames = 100

var serviceRefused = segment.ConsentExpr("service_consent") + " IN ('opted_out', 'opt_out_requested')"

// refused: the contact refused messages of a category, here or in WhatsApp.
func refused(marketing, service bool) string {
	switch {
	case !service:
		return segment.MarketingRefused
	case !marketing:
		return "(" + serviceRefused + ")"
	}
	return "(" + segment.MarketingRefused + " OR " + serviceRefused + ")"
}

// Bulk applies one action to the selected contacts in a single transaction.
func (s *Service) Bulk(ctx context.Context, req BulkRequest) (BulkResult, error) {
	var res BulkResult
	if (req.Filter == nil) == (len(req.IDs) == 0) {
		return res, apperr.Validation("ids", "Choose contacts either by ids or by filter.")
	}
	// The target set, materialised once into a temporary table.
	var where string
	var args []any
	if req.Filter != nil {
		w, a, err := req.Filter.where()
		if err != nil {
			return res, err
		}
		where, args = w, a
	} else {
		args = []any{req.IDs}
		where = "c.id = ANY($1::uuid[])"
	}
	if len(req.Exclude) > 0 {
		args = append(args, req.Exclude)
		where += fmt.Sprintf(" AND NOT (c.id = ANY($%d::uuid[]))", len(args))
	}

	err := s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := tx.Exec(ctx, "CREATE TEMP TABLE bulk_target (id uuid PRIMARY KEY) ON COMMIT DROP"); err != nil {
			return err
		}
		args := append(args, MaxBulk+1)
		tag, err := tx.Exec(ctx, fmt.Sprintf("INSERT INTO bulk_target SELECT c.id FROM contacts c WHERE %s LIMIT $%d", where, len(args)), args...)
		if err != nil {
			return err
		}
		res.Matched = tag.RowsAffected()
		if res.Matched > MaxBulk {
			return apperr.Validation("", fmt.Sprintf("A bulk action is limited to %d contacts. Narrow the selection.", MaxBulk))
		}
		changes := map[string]any{"matched": res.Matched}
		switch req.Action {
		case BulkAddTag:
			t, err := s.bulkTag(ctx, q, req)
			if err != nil {
				return err
			}
			// A tag an automatic reply had given is a person's from now on.
			if _, err := tx.Exec(ctx, `DELETE FROM auto_reply_tags WHERE tag_id = $1 AND contact_id IN (SELECT id FROM bulk_target)`, t.ID); err != nil {
				return err
			}
			rows, err := tx.Query(ctx, `INSERT INTO contact_tags (contact_id, tag_id)
				SELECT id, $1 FROM bulk_target ON CONFLICT DO NOTHING RETURNING contact_id`, t.ID)
			if err != nil {
				return err
			}
			added, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
			if err != nil {
				return err
			}
			res.Affected = int64(len(added))
			now := time.Now().UnixNano()
			for _, id := range added {
				if err := trigger.Emit(ctx, tx, q, trigger.Event{Type: trigger.TagAdded,
					Key: fmt.Sprintf("tag:%s:%s:%d", id, t.ID, now), ContactID: id, Tag: t.Name}); err != nil {
					return err
				}
			}
			changes["tag"] = t.Name
		case BulkRemoveTag:
			if req.TagID == nil {
				return apperr.Validation("tag_id", "Choose a tag.")
			}
			tag, err := tx.Exec(ctx, `DELETE FROM contact_tags WHERE tag_id = $1 AND contact_id IN (SELECT id FROM bulk_target)`, *req.TagID)
			if err != nil {
				return err
			}
			res.Affected = tag.RowsAffected()
			changes["tag_id"] = req.TagID.String()
		case BulkAddToGroup, BulkRemoveFromGroup:
			if req.GroupID == nil {
				return apperr.Validation("group_id", "Choose a group.")
			}
			if _, err := q.GetContactGroup(ctx, *req.GroupID); err != nil {
				if errors.Is(err, pgx.ErrNoRows) {
					return apperr.Validation("group_id", "Unknown group.")
				}
				return err
			}
			sql := `INSERT INTO contact_group_members (group_id, contact_id) SELECT $1, id FROM bulk_target ON CONFLICT DO NOTHING`
			if req.Action == BulkRemoveFromGroup {
				sql = `DELETE FROM contact_group_members WHERE group_id = $1 AND contact_id IN (SELECT id FROM bulk_target)`
			}
			tag, err := tx.Exec(ctx, sql, *req.GroupID)
			if err != nil {
				return err
			}
			res.Affected = tag.RowsAffected()
			changes["group_id"] = req.GroupID.String()
		case BulkOptOut, BulkOptIn:
			optOut := req.Action == BulkOptOut
			marketing, service := req.Category != consent.CatService, req.Category != consent.CatMarketing
			// Only contacts whose state changes get a consent record. An opt-in
			// never overrides a refusal: that takes the contact's own page.
			if len([]rune(req.Note)) > 500 {
				return apperr.Validation("note", "Note is limited to 500 characters.")
			}
			if c := req.Category; c != "" {
				if c != consent.CatMarketing && c != consent.CatService {
					return apperr.Validation("category", "Category must be marketing, service or all.")
				}
				changes["category"] = c
			}
			status, only := string(consent.OptedIn), " AND NOT "+refused(marketing, service)
			if optOut {
				status, only = string(consent.OptedOut), ""
			} else {
				from := " FROM contacts c JOIN bulk_target b ON b.id = c.id WHERE " + refused(marketing, service)
				if err := tx.QueryRow(ctx, "SELECT count(*)"+from).Scan(&res.SkippedOptedOut); err != nil {
					return err
				}
				rows, err := tx.Query(ctx, "SELECT c.id, coalesce(nullif(c.name, ''), nullif(c.profile_name, ''), c.phone_e164, '') AS name"+from+
					fmt.Sprintf(" ORDER BY lower(coalesce(nullif(c.name, ''), nullif(c.profile_name, ''), c.phone_e164, '')), c.id LIMIT %d", maxSkippedNames))
				if err != nil {
					return err
				}
				if res.Skipped, err = pgx.CollectRows(rows, pgx.RowToStructByPos[BulkSkipped]); err != nil {
					return err
				}
				changes["skipped_opted_out"] = res.SkippedOptedOut
			}
			rows, err := tx.Query(ctx, `WITH t AS (
					SELECT c.id, c.opted_out_at IS NOT NULL AS was_out,
						-- The legacy flag means: opted out of both categories.
						$1 AND ($4 OR `+segment.ConsentExpr("marketing_consent")+` = 'opted_out')
						   AND ($5 OR `+segment.ConsentExpr("service_consent")+` = 'opted_out') AS is_out
					FROM contacts c
					WHERE c.id IN (SELECT id FROM bulk_target)
					  AND ($4 AND c.marketing_consent <> $2 OR $5 AND c.service_consent <> $2
					       OR $4 AND $5 AND (c.opted_out_at IS NULL) = $1)`+only+`
					FOR UPDATE)
				UPDATE contacts c SET
					opted_out_at = CASE WHEN t.is_out THEN coalesce(c.opted_out_at, now()) END,
					opt_out_reason = CASE WHEN t.is_out THEN nullif($3, '') END,
					marketing_consent = CASE WHEN $4 THEN $2 ELSE c.marketing_consent END,
					marketing_consent_at = CASE WHEN $4 THEN now() ELSE c.marketing_consent_at END,
					marketing_consent_source = CASE WHEN $4 THEN 'bulk' ELSE c.marketing_consent_source END,
					marketing_consent_reason = CASE WHEN $4 THEN nullif($3, '') ELSE c.marketing_consent_reason END,
					service_consent = CASE WHEN $5 THEN $2 ELSE c.service_consent END,
					service_consent_at = CASE WHEN $5 THEN now() ELSE c.service_consent_at END,
					service_consent_source = CASE WHEN $5 THEN 'bulk' ELSE c.service_consent_source END,
					service_consent_reason = CASE WHEN $5 THEN nullif($3, '') ELSE c.service_consent_reason END,
					updated_at = now()
				FROM t WHERE c.id = t.id
				RETURNING c.id, t.was_out <> t.is_out`, optOut, status, req.Note, marketing, service)
			if err != nil {
				return err
			}
			type row struct {
				ID      uuid.UUID
				Flipped bool // the legacy "opted out" flag changed
			}
			all, err := pgx.CollectRows(rows, pgx.RowToStructByPos[row])
			if err != nil {
				return err
			}
			changed := make([]uuid.UUID, 0, len(all))
			var flipped []uuid.UUID
			for _, r := range all {
				changed = append(changed, r.ID)
				if r.Flipped {
					flipped = append(flipped, r.ID)
				}
			}
			kind, typ := "opt_in", webhooks.TypeContactOptedIn
			if optOut {
				kind, typ = "opt_out", webhooks.TypeContactOptedOut
			}
			if _, err := tx.Exec(ctx, `INSERT INTO consent_events (contact_id, kind, source, note, actor_id, status, category)
				SELECT unnest($1::uuid[]), $2, 'bulk', $5, $3, $4, nullif($6, '')`, changed, kind, req.Actor, status, req.Note, req.Category); err != nil {
				return err
			}
			for _, id := range flipped {
				if err := webhooks.ContactChanged(ctx, tx, typ, id); err != nil {
					return err
				}
			}
			res.Affected = int64(len(changed))
		case BulkDelete:
			rows, err := tx.Query(ctx, `SELECT id FROM bulk_target`)
			if err != nil {
				return err
			}
			ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
			if err != nil {
				return err
			}
			// Into the trash, or for good (an erasure request).
			if req.Erase {
				res.Affected, err = s.eraseIn(ctx, tx, q, ids)
			} else {
				res.Affected, err = trash(ctx, q, ids, req.Actor)
			}
			if err != nil {
				return err
			}
			changes["erased"] = req.Erase
		default:
			return apperr.Validation("action", "Unknown action.")
		}
		changes["affected"] = res.Affected
		return audit.Record(ctx, q, audit.Entry{Action: "contact.bulk_" + string(req.Action), EntityType: "contact", Changes: changes})
	})
	return res, err
}

func (s *Service) bulkTag(ctx context.Context, q *db.Queries, req BulkRequest) (db.Tag, error) {
	if req.TagID != nil {
		t, err := q.GetTag(ctx, *req.TagID)
		if errors.Is(err, pgx.ErrNoRows) {
			return t, apperr.Validation("tag_id", "Unknown tag.")
		}
		return t, err
	}
	if req.TagName == "" {
		return db.Tag{}, apperr.Validation("tag_id", "Choose a tag.")
	}
	return q.UpsertTag(ctx, db.UpsertTagParams{Name: req.TagName, Color: "gray"})
}
