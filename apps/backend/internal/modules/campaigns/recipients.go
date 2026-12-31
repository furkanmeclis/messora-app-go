package campaigns

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts/segment"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The recipients table of a campaign: server-side filters, sorting,
// pagination, bulk actions and exports over campaign_recipients joined with
// contacts. Every condition reads the recipient's own (mirrored) columns.

// Recipient status filters. Besides these, every unreached class
// (campaign_recipient_class) can be filtered on.
var recipientStatuses = map[string]string{
	"sent":      "r.sent_at IS NOT NULL",
	"delivered": "r.delivered_at IS NOT NULL",
	"read":      "r.read_at IS NOT NULL",
	"failed":    "campaign_recipient_outcome(r.state, r.msg_status) = 'failed'",
	"pending":   "campaign_recipient_outcome(r.state, r.msg_status) = 'pending'",
	"unknown":   "campaign_recipient_outcome(r.state, r.msg_status) = 'unknown'",
	"blocked":   "campaign_recipient_outcome(r.state, r.msg_status) = 'blocked'",
	"cancelled": "campaign_recipient_outcome(r.state, r.msg_status) = 'cancelled'",
	// The usual follow-up: they saw it and said nothing.
	"read_no_reply": "r.read_at IS NOT NULL AND r.replied_at IS NULL AND r.opted_out_at IS NULL",
	"rejected":      "r.state <> 'retry' AND r.msg_status = 'failed' AND r.error_code ~ '^[0-9]+$'",
	"replied":       "r.replied_at IS NOT NULL",
	"positive":      "r.reaction = 'positive'",
	"negative":      "r.reaction = 'negative'",
	"neutral":       "r.reaction = 'neutral'",
	"opted_out":     "r.opted_out_at IS NOT NULL",
}

// unreachedClasses can be filtered on as statuses.
var unreachedClasses = []string{ClassTemporary, ClassRejectedByMeta, ClassEcosystemLimit, ClassUndeliverable, ClassPermanent,
	ClassNeverSent, ClassUserStoppedMarketing, ClassBlockedByConsent}

// recipientSorts are the sortable columns.
var recipientSorts = map[string]string{
	"created": "r.id", "name": "lower(coalesce(c.name, ''))", "phone": "r.phone_e164", "sent_at": "r.sent_at",
	"delivered_at": "r.delivered_at", "read_at": "r.read_at", "replied_at": "r.replied_at", "cost": "r.cost_amount",
}

// RecipientFilter narrows a campaign's recipients; statuses are ORed, the
// other parts ANDed.
type RecipientFilter struct {
	Query       string      `json:"q,omitempty"`
	Statuses    []string    `json:"status,omitempty"`
	TagID       *uuid.UUID  `json:"tag_id,omitempty"`
	GroupID     *uuid.UUID  `json:"group_id,omitempty"`
	SegmentID   *uuid.UUID  `json:"segment_id,omitempty"`
	ContactType *string     `json:"contact_type,omitempty"`
	AttrKey     string      `json:"attr_key,omitempty"`
	AttrValue   string      `json:"attr_value,omitempty"`
	IDs         []uuid.UUID `json:"ids,omitempty"`         // an explicit selection of recipient ids
	ExcludeIDs  []uuid.UUID `json:"exclude_ids,omitempty"` // everything matching except these
}

// where builds the condition (aliases r and c) for campaign id.
func (s *Service) recipientWhere(ctx context.Context, id uuid.UUID, f RecipientFilter) (string, []any, error) {
	cf := contacts.Filter{Query: f.Query, TagID: f.TagID, GroupID: f.GroupID}
	if f.SegmentID != nil {
		sg, err := s.q.GetSegment(ctx, *f.SegmentID)
		if errors.Is(err, pgx.ErrNoRows) {
			return "", nil, apperr.Validation("segment_id", "Unknown segment.")
		}
		if err != nil {
			return "", nil, err
		}
		n, err := segment.Parse(sg.Definition)
		if err != nil {
			return "", nil, err
		}
		cf.Segment = n
	}
	where, args, err := cf.Where()
	if err != nil {
		return "", nil, err
	}
	bind := func(v any) string {
		args = append(args, v)
		return fmt.Sprintf("$%d", len(args))
	}
	conds := []string{"r.campaign_id = " + bind(id)}
	if where != "TRUE" {
		conds = append(conds, where)
	}
	if len(f.Statuses) > 0 {
		var or []string
		for _, st := range f.Statuses {
			if sql, ok := recipientStatuses[st]; ok {
				or = append(or, sql)
				continue
			}
			if slices.Contains(unreachedClasses, st) {
				or = append(or, "campaign_recipient_class(r.state, r.skip_reason, r.msg_status, r.failure_class) = "+bind(st))
				continue
			}
			return "", nil, apperr.Validation("status", fmt.Sprintf("Unknown status filter %q.", st))
		}
		conds = append(conds, "("+strings.Join(or, " OR ")+")")
	}
	if f.ContactType != nil {
		if *f.ContactType == "" {
			conds = append(conds, "c.contact_type IS NULL")
		} else {
			conds = append(conds, "c.contact_type = "+bind(*f.ContactType))
		}
	}
	if f.AttrKey != "" {
		if len(f.AttrKey) > 100 || len(f.AttrValue) > 200 {
			return "", nil, apperr.Validation("attr_key", "Attribute filters are limited to 100/200 characters.")
		}
		conds = append(conds, "c.attributes ->> "+bind(f.AttrKey)+" = "+bind(f.AttrValue))
	}
	if f.IDs != nil {
		conds = append(conds, "r.id = ANY("+bind(f.IDs)+"::uuid[])")
	}
	if len(f.ExcludeIDs) > 0 {
		conds = append(conds, "NOT (r.id = ANY("+bind(f.ExcludeIDs)+"::uuid[]))")
	}
	return strings.Join(conds, " AND "), args, nil
}

// RecipientRow is one row of the recipients table.
type RecipientRow struct {
	db.CampaignRecipient
	Name, ContactType string
	Cost              *string
	UnreachedClass    string
	ErrorTitle        *string // from the message
	// WaUserID and WaUsername name a contact without a phone.
	WaUserID, WaUsername string
}

const recipientColumns = `r.id, r.campaign_id, r.contact_id, r.phone_e164, r.state, r.skip_reason, r.message_id, r.created_at, r.updated_at,
	r.next_attempt_at, r.resends, r.msg_status, r.attempted_at, r.sent_at, r.delivered_at, r.read_at, r.failed_at, r.error_code,
	r.failure_class, r.cost_amount::text, r.cost_currency, r.replied_at, r.reply_message_id, r.reply_payload, r.reaction,
	r.reaction_source, r.reaction_at, r.opted_out_at, coalesce(c.name, ''), coalesce(c.contact_type, ''),
	coalesce(campaign_recipient_class(r.state, r.skip_reason, r.msg_status, r.failure_class), ''),
	(SELECT m.error_title FROM messages m WHERE m.id = r.message_id),
	coalesce(contact_wa_user_id(r.contact_id), ''), coalesce(contact_wa_username(r.contact_id), '')`

func scanRecipient(rows pgx.Rows) (RecipientRow, error) {
	var x RecipientRow
	r := &x.CampaignRecipient
	err := rows.Scan(&r.ID, &r.CampaignID, &r.ContactID, &r.PhoneE164, &r.State, &r.SkipReason, &r.MessageID, &r.CreatedAt, &r.UpdatedAt,
		&r.NextAttemptAt, &r.Resends, &r.MsgStatus, &r.AttemptedAt, &r.SentAt, &r.DeliveredAt, &r.ReadAt, &r.FailedAt, &r.ErrorCode,
		&r.FailureClass, &x.Cost, &r.CostCurrency, &r.RepliedAt, &r.ReplyMessageID, &r.ReplyPayload, &r.Reaction,
		&r.ReactionSource, &r.ReactionAt, &r.OptedOutAt, &x.Name, &x.ContactType, &x.UnreachedClass, &x.ErrorTitle, &x.WaUserID, &x.WaUsername)
	return x, err
}

// RecipientPage is one page of the recipients table with the total.
type RecipientPage struct {
	Rows  []RecipientRow
	Total int64
}

// SearchRecipients returns a page (offset pagination) sorted by sort
// ("created" by default, "-" prefix = descending) and the matching total.
func (s *Service) SearchRecipients(ctx context.Context, id uuid.UUID, f RecipientFilter, sort string, offset, limit int) (RecipientPage, error) {
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return RecipientPage{}, apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return RecipientPage{}, err
	}
	where, args, err := s.recipientWhere(ctx, id, f)
	if err != nil {
		return RecipientPage{}, err
	}
	order, err := recipientOrder(sort)
	if err != nil {
		return RecipientPage{}, err
	}
	var out RecipientPage
	if err := s.pool.QueryRow(ctx, "SELECT count(*) FROM campaign_recipients r LEFT JOIN contacts c ON c.id = r.contact_id WHERE "+where,
		args...).Scan(&out.Total); err != nil {
		return out, err
	}
	n := len(args)
	rows, err := s.pool.Query(ctx, fmt.Sprintf("SELECT %s FROM campaign_recipients r LEFT JOIN contacts c ON c.id = r.contact_id WHERE %s ORDER BY %s LIMIT $%d OFFSET $%d",
		recipientColumns, where, order, n+1, n+2), append(args, limit, offset)...)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	out.Rows = []RecipientRow{}
	for rows.Next() {
		x, err := scanRecipient(rows)
		if err != nil {
			return out, err
		}
		x.NextAttemptAt = tryAt(c, x.NextAttemptAt)
		out.Rows = append(out.Rows, x)
	}
	return out, rows.Err()
}

func recipientOrder(sort string) (string, error) {
	desc := strings.HasPrefix(sort, "-")
	key := strings.TrimPrefix(sort, "-")
	if key == "" {
		key, desc = "created", true
	}
	col, ok := recipientSorts[key]
	if !ok {
		return "", apperr.Validation("sort", fmt.Sprintf("Cannot sort by %q.", key))
	}
	dir := "ASC NULLS LAST"
	if desc {
		dir = "DESC NULLS LAST"
	}
	return col + " " + dir + ", r.id " + strings.Fields(dir)[0], nil
}

// EachRecipient streams the matching recipients in id order, in pages of
// 1000 (exports).
func (s *Service) EachRecipient(ctx context.Context, id uuid.UUID, f RecipientFilter, fn func(RecipientRow) error) error {
	where, args, err := s.recipientWhere(ctx, id, f)
	if err != nil {
		return err
	}
	after := uuid.Nil
	n := len(args)
	for {
		rows, err := s.pool.Query(ctx, fmt.Sprintf("SELECT %s FROM campaign_recipients r LEFT JOIN contacts c ON c.id = r.contact_id WHERE %s AND r.id > $%d ORDER BY r.id LIMIT 1000",
			recipientColumns, where, n+1), append(args, after)...)
		if err != nil {
			return err
		}
		var batch []RecipientRow
		for rows.Next() {
			x, err := scanRecipient(rows)
			if err != nil {
				rows.Close()
				return err
			}
			batch = append(batch, x)
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return err
		}
		for _, x := range batch {
			if err := fn(x); err != nil {
				return err
			}
		}
		if len(batch) < 1000 {
			return nil
		}
		after = batch[len(batch)-1].ID
	}
}

// CountRecipients counts the matching recipients.
func (s *Service) CountRecipients(ctx context.Context, id uuid.UUID, f RecipientFilter) (int64, error) {
	where, args, err := s.recipientWhere(ctx, id, f)
	if err != nil {
		return 0, err
	}
	var n int64
	err = s.pool.QueryRow(ctx, "SELECT count(*) FROM campaign_recipients r LEFT JOIN contacts c ON c.id = r.contact_id WHERE "+where, args...).Scan(&n)
	return n, err
}

// Bulk actions on a selection of recipients.
const (
	BulkAddTag     = "add_tag"
	BulkAddToGroup = "add_to_group"
	BulkFollowUp   = "follow_up"
)

// BulkResult is what a bulk action did.
type BulkResult struct {
	Affected int64
	// Campaign is the follow-up draft (follow_up).
	Campaign *db.Campaign
}

// BulkRecipients applies action to the matching recipients' contacts: tag
// them, add them to a group, or create a draft follow-up campaign (same
// number and template) whose audience is exactly these contacts.
func (s *Service) BulkRecipients(ctx context.Context, id uuid.UUID, f RecipientFilter, action string, target *uuid.UUID, actor *uuid.UUID) (BulkResult, error) {
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return BulkResult{}, apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return BulkResult{}, err
	}
	where, args, err := s.recipientWhere(ctx, id, f)
	if err != nil {
		return BulkResult{}, err
	}
	sel := "SELECT DISTINCT r.contact_id FROM campaign_recipients r LEFT JOIN contacts c ON c.id = r.contact_id WHERE r.contact_id IS NOT NULL AND " + where
	var out BulkResult
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		switch action {
		case BulkAddTag, BulkAddToGroup:
			if target == nil {
				return apperr.Validation("target_id", "Choose the tag or group.")
			}
			var sql string
			if action == BulkAddTag {
				if _, err := q.GetTag(ctx, *target); errors.Is(err, pgx.ErrNoRows) {
					return apperr.Validation("target_id", "Unknown tag.")
				}
				// A tag an automatic reply had given is a person's from now on.
				if _, err := tx.Exec(ctx, fmt.Sprintf("DELETE FROM auto_reply_tags WHERE tag_id = $%d AND contact_id IN (%s)", len(args)+1, sel),
					append(args, *target)...); err != nil {
					return err
				}
				sql = fmt.Sprintf("INSERT INTO contact_tags (contact_id, tag_id) SELECT x.contact_id, $%d FROM (%s) x ON CONFLICT DO NOTHING", len(args)+1, sel)
			} else {
				if _, err := q.GetContactGroup(ctx, *target); errors.Is(err, pgx.ErrNoRows) {
					return apperr.Validation("target_id", "Unknown group.")
				}
				sql = fmt.Sprintf("INSERT INTO contact_group_members (group_id, contact_id) SELECT $%d, x.contact_id FROM (%s) x ON CONFLICT DO NOTHING", len(args)+1, sel)
			}
			tag, err := tx.Exec(ctx, sql, append(args, *target)...)
			if err != nil {
				return err
			}
			out.Affected = tag.RowsAffected()
		case BulkFollowUp:
			rows, err := tx.Query(ctx, sel+fmt.Sprintf(" LIMIT %d", MaxAudienceContacts+1), args...)
			if err != nil {
				return err
			}
			ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
			if err != nil {
				return err
			}
			if len(ids) == 0 {
				return apperr.Validation("selection", "The selection has no contacts.")
			}
			if len(ids) > MaxAudienceContacts {
				return apperr.Validation("selection", fmt.Sprintf("A follow-up campaign takes at most %d contacts; narrow the selection.", MaxAudienceContacts))
			}
			slices.SortFunc(ids, func(a, b uuid.UUID) int { return strings.Compare(a.String(), b.String()) })
			aj, _ := jsonMarshal(Audience{ContactIDs: ids})
			name := c.Name
			if len([]rune(name)) > 105 {
				name = string([]rune(name)[:105])
			}
			member, key := creator(ctx)
			fc, err := q.InsertCampaign(ctx, db.InsertCampaignParams{Name: name + " — takip", PhoneNumberID: c.PhoneNumberID,
				TemplateName: c.TemplateName, TemplateLanguage: c.TemplateLanguage, TemplateParams: c.TemplateParams, Audience: aj,
				CreatedBy: member, CreatedByApiKey: key, OfferID: c.OfferID, Priority: c.Priority, MaxMps: c.MaxMps})
			if err != nil {
				return err
			}
			if _, err := q.SetCampaignReactionMap(ctx, db.SetCampaignReactionMapParams{ID: fc.ID, ReactionMap: c.ReactionMap}); err != nil {
				return err
			}
			if err := q.CopyCampaignLabels(ctx, db.CopyCampaignLabelsParams{ToID: fc.ID, FromID: id}); err != nil {
				return err
			}
			out.Campaign, out.Affected = &fc, int64(len(ids))
			if err := audit.Record(ctx, q, audit.Entry{Action: "campaign.create", EntityType: "campaign", EntityID: &fc.ID,
				Changes: map[string]any{"follow_up_of": id, "contacts": len(ids)}}); err != nil {
				return err
			}
		default:
			return apperr.Validation("action", "Unknown action.")
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign.recipients_bulk", EntityType: "campaign", EntityID: &id,
			Changes: map[string]any{"action": action, "target_id": target, "affected": out.Affected}})
	})
	return out, err
}

// ── Breakdowns ───────────────────────────────────────────────────────────

// Breakdown dimensions.
const (
	DimGroup       = "group"
	DimSegment     = "segment"
	DimTag         = "tag"
	DimContactType = "contact_type"
	DimAttribute   = "attribute"
)

// maxBuckets is how many rows of a breakdown are shown.
const maxBuckets = 100

// Bucket is one row of a breakdown.
type Bucket struct {
	Key, Label                                                               string
	Recipients, Sent, Delivered, Read, Replied, Positive, Negative, OptedOut int64
	Cost                                                                     string
	// Blocked were never written to (consent), Failed were rejected or did
	// not arrive.
	Blocked, Failed int64
}

// bucketMetrics are the figures of a Bucket after its key and label, in the
// order of Bucket.fields.
var bucketMetrics = []struct{ sum, where string }{
	{"count(*)", ""},
	{"count(*)", "r.sent_at IS NOT NULL"},
	{"count(*)", "r.delivered_at IS NOT NULL"},
	{"count(*)", "r.read_at IS NOT NULL"},
	{"count(*)", "r.replied_at IS NOT NULL"},
	{"count(*)", "r.reaction = 'positive'"},
	{"count(*)", "r.reaction = 'negative'"},
	{"count(*)", "r.opted_out_at IS NOT NULL"},
	{"sum(r.cost_amount)", ""},
	{"count(*)", recipientStatuses["blocked"]},
	{"count(*)", "r.state <> 'retry' AND r.msg_status = 'failed'"},
}

func (b *Bucket) fields() []any {
	return []any{&b.Recipients, &b.Sent, &b.Delivered, &b.Read, &b.Replied, &b.Positive, &b.Negative, &b.OptedOut, &b.Cost, &b.Blocked, &b.Failed}
}

// metricsOf selects the figures of the recipients that also meet cond ("":
// of all of them).
func metricsOf(cond string) string {
	cols := make([]string, len(bucketMetrics))
	for i, m := range bucketMetrics {
		where := m.where
		switch {
		case where == "":
			where = cond
		case cond != "":
			where += " AND (" + cond + ")"
		}
		cols[i] = m.sum
		if where != "" {
			cols[i] += " FILTER (WHERE " + where + ")"
		}
		if strings.HasPrefix(m.sum, "sum") {
			cols[i] = "coalesce(" + cols[i] + ", 0)::text"
		}
	}
	return strings.Join(cols, ", ")
}

// Breakdown computes a campaign's figures per group, segment, tag, contact
// type or value of a custom attribute in one query over its recipients. A
// contact in two tags (groups, segments) counts in both.
func (s *Service) Breakdown(ctx context.Context, id uuid.UUID, dim, attrKey string) ([]Bucket, error) {
	if _, err := s.q.GetCampaign(ctx, id); errors.Is(err, pgx.ErrNoRows) {
		return nil, apperr.NotFound("Campaign not found.")
	}
	out, _, err := s.breakdown(ctx, s.pool, []uuid.UUID{id}, dim, attrKey)
	return out, err
}

// querier is a pool or a transaction.
type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// breakdown is the figures of campaigns per value of the dimension, largest
// first, at most maxBuckets, and how many values there are.
func (s *Service) breakdown(ctx context.Context, on querier, ids []uuid.UUID, dim, attrKey string) ([]Bucket, int, error) {
	var key, label, join string
	args := []any{ids}
	switch dim {
	case DimTag:
		key, label, join = "t.id::text", "t.name", "JOIN contact_tags ct ON ct.contact_id = r.contact_id JOIN tags t ON t.id = ct.tag_id"
	case DimGroup:
		key, label, join = "g.id::text", "g.name", "JOIN contact_group_members gm ON gm.contact_id = r.contact_id JOIN contact_groups g ON g.id = gm.group_id"
	case DimContactType:
		key, join = "coalesce(c.contact_type, '')", "LEFT JOIN contacts c ON c.id = r.contact_id"
		label = key
	case DimAttribute:
		if strings.TrimSpace(attrKey) == "" || len(attrKey) > 100 {
			return nil, 0, apperr.Validation("attr_key", "Choose the attribute.")
		}
		args = append(args, attrKey)
		key, join = "coalesce(c.attributes ->> $2, '')", "LEFT JOIN contacts c ON c.id = r.contact_id"
		label = key
	case DimSegment:
		out, err := s.segmentBreakdown(ctx, on, ids)
		return out, len(out), err
	default:
		return nil, 0, apperr.Validation("dimension", "Break down by group, segment, tag, contact_type or attribute.")
	}
	rows, err := on.Query(ctx, "SELECT "+key+", "+label+", "+metricsOf("")+", count(*) OVER () FROM campaign_recipients r "+join+
		" WHERE r.campaign_id = ANY($1) GROUP BY 1, 2 ORDER BY count(*) DESC, 2 LIMIT "+strconv.Itoa(maxBuckets), args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	out, all := []Bucket{}, 0
	for rows.Next() {
		var b Bucket
		if err := rows.Scan(append(append([]any{&b.Key, &b.Label}, b.fields()...), &all)...); err != nil {
			return nil, 0, err
		}
		out = append(out, b)
	}
	return out, all, rows.Err()
}

// segmentBreakdown evaluates every segment (at most 30) as a FILTER over
// the campaigns' recipients, all in one query.
func (s *Service) segmentBreakdown(ctx context.Context, on querier, ids []uuid.UUID) ([]Bucket, error) {
	segs, err := s.q.ListSegments(ctx)
	if err != nil {
		return nil, err
	}
	if len(segs) > 30 {
		segs = segs[:30]
	}
	args := []any{ids}
	var cols []string
	var kept []db.Segment
	for _, sg := range segs {
		n, err := segment.Parse(sg.Definition)
		if err != nil {
			continue
		}
		c, err := segment.Compile(n, len(args)+1)
		if err != nil {
			continue
		}
		args = append(args, c.Args...)
		cols = append(cols, metricsOf(c.SQL))
		kept = append(kept, sg)
	}
	out := []Bucket{}
	if len(kept) == 0 {
		return out, nil
	}
	row := on.QueryRow(ctx, "SELECT "+strings.Join(cols, ", ")+
		" FROM campaign_recipients r JOIN contacts c ON c.id = r.contact_id WHERE r.campaign_id = ANY($1)", args...)
	vals := make([]any, 0, len(kept)*len(bucketMetrics))
	buckets := make([]Bucket, len(kept))
	for i := range kept {
		b := &buckets[i]
		b.Key, b.Label = kept[i].ID.String(), kept[i].Name
		vals = append(vals, b.fields()...)
	}
	if err := row.Scan(vals...); err != nil {
		return nil, err
	}
	for _, b := range buckets {
		if b.Recipients > 0 {
			out = append(out, b)
		}
	}
	slices.SortStableFunc(out, func(a, b Bucket) int { return cmp.Compare(b.Recipients, a.Recipients) })
	return out, nil
}

// PeriodBreakdown is the figures of every campaign that started in a period
// together, per value of a dimension.
type PeriodBreakdown struct {
	Campaigns int
	// Total counts every message once; a contact in two tags is in both of
	// their buckets.
	Total   Bucket
	Buckets []Bucket
	// Values is how many buckets there are; Buckets has the largest.
	Values int
}

// BreakdownBetween is Breakdown over the campaigns started in [from, to).
func (s *Service) BreakdownBetween(ctx context.Context, from, to time.Time, dim, attrKey string) (PeriodBreakdown, error) {
	out := PeriodBreakdown{Buckets: []Bucket{}, Total: Bucket{Cost: "0"}}
	if !from.Before(to) {
		return out, apperr.Validation("to", "The end must be after the start.")
	}
	err := s.stopAt(ctx, time.Now().Add(20*time.Second), func(tx pgx.Tx, _ *db.Queries) error {
		rows, err := tx.Query(ctx, "SELECT id FROM campaigns WHERE started_at >= $1 AND started_at < $2 LIMIT $3", from, to, MaxCompareCampaigns+1)
		if err != nil {
			return err
		}
		ids, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
		if err != nil {
			return err
		}
		if len(ids) > MaxCompareCampaigns {
			return apperr.Conflict("COMPARE_TOO_LARGE", "More than 500 campaigns started in this period; choose a shorter one.")
		}
		out.Campaigns = len(ids)
		if ids == nil {
			ids = []uuid.UUID{}
		}
		if err := tx.QueryRow(ctx, "SELECT "+metricsOf("")+" FROM campaign_recipients r WHERE r.campaign_id = ANY($1)", ids).Scan(out.Total.fields()...); err != nil {
			return err
		}
		out.Buckets, out.Values, err = s.breakdown(ctx, tx, ids, dim, attrKey)
		return err
	})
	return out, err
}

// HourlyPoint is one hour of a campaign's activity.
type HourlyPoint struct {
	Hour                                   time.Time
	Sent, Delivered, Read, Replied, Failed int64
}

// Hourly returns the campaign's sends, deliveries, reads, replies and
// failures per hour.
func (s *Service) Hourly(ctx context.Context, id uuid.UUID) ([]HourlyPoint, error) {
	rows, err := s.q.CampaignHourly(ctx, id)
	if err != nil {
		return nil, err
	}
	out := []HourlyPoint{}
	idx := map[time.Time]int{}
	for _, r := range rows {
		i, ok := idx[r.Hour]
		if !ok {
			out = append(out, HourlyPoint{Hour: r.Hour})
			i = len(out) - 1
			idx[r.Hour] = i
		}
		p := &out[i]
		switch r.Kind {
		case "sent":
			p.Sent = r.N
		case "delivered":
			p.Delivered = r.N
		case "read":
			p.Read = r.N
		case "replied":
			p.Replied = r.N
		case "failed":
			p.Failed = r.N
		}
	}
	slices.SortFunc(out, func(a, b HourlyPoint) int { return a.Hour.Compare(b.Hour) })
	return out, nil
}
