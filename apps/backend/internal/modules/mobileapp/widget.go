package mobileapp

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/modules/conversations"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// PermCampaignsRead lets a member see campaigns.
const PermCampaignsRead = "campaigns.read"

// WidgetConversation is one of the latest conversations.
type WidgetConversation struct {
	ID              uuid.UUID
	ContactName     string
	Preview         string
	LastMessageType string
	Outbound        bool
	LastMessageAt   time.Time
	Unread          bool
}

// WidgetInbox is the inbox part (nil without conversations.read).
type WidgetInbox struct {
	Unread, Unassigned, AssignedToMe int64
	Conversations                    []WidgetConversation
}

// WidgetCampaign is the running or last finished campaign.
type WidgetCampaign struct {
	ID                             uuid.UUID
	Name, Status                   string
	Recipients                     int64
	Sent, Delivered, Read, Replied int64
	StartedAt, FinishedAt          *time.Time
}

// WidgetSummary is everything a home-screen widget shows.
type WidgetSummary struct {
	Inbox       *WidgetInbox
	Campaign    *WidgetCampaign
	GeneratedAt time.Time
}

// PreviewRunes bounds a message preview.
const PreviewRunes = 80

// preview is a message's first PreviewRunes characters on one line.
func preview(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= PreviewRunes {
		return s
	}
	r := []rune(s)
	return strings.TrimSpace(string(r[:PreviewRunes-1])) + "…"
}

// WidgetSummary reads the widgets' data in one round trip, as p sees it:
// the conversations p may read (assigned to p or to nobody without
// conversations.read_all), campaigns only with campaigns.read.
func (s *Service) WidgetSummary(ctx context.Context, p *principal.Principal) (WidgetSummary, error) {
	out := WidgetSummary{GeneratedAt: s.now().UTC()}
	inbox := p != nil && (p.Has(conversations.PermRead) || p.Has(conversations.PermReadAll))
	camp := p != nil && p.Has(PermCampaignsRead)
	if !inbox && !camp {
		return out, nil
	}
	var viewer uuid.UUID
	if p != nil {
		viewer = p.ID
	}
	v := conversations.BasicViewer(p)
	if s.o.Viewer != nil && inbox {
		var err error
		if v, err = s.o.Viewer(ctx, p); err != nil {
			return out, err
		}
	}
	seeAll, mode, mine := v.SeesAll, v.DeptMode, v.SQLDepartments()
	b := &pgx.Batch{}
	if inbox {
		out.Inbox = &WidgetInbox{Conversations: []WidgetConversation{}}
		b.Queue(`SELECT count(*) FILTER (WHERE c.unread_count > 0), count(*) FILTER (WHERE c.assignee_id IS NULL),
			  count(*) FILTER (WHERE c.assignee_id = $2)
			FROM conversations c JOIN phone_numbers pn ON pn.id = c.phone_number_id
			WHERE c.status = 'open' AND NOT pn.notification_only
			  AND ($1 OR c.assignee_id = $2 OR (NOT $3 AND c.assignee_id IS NULL)
			    OR ($3 AND c.routing_state <> 'pending' AND (c.department_id = ANY ($4) OR (cardinality($4::uuid[]) = 0
			      AND c.assignee_id IS NULL AND c.department_id IS NULL) OR conversation_granted(c.id, $2, $4))))`, seeAll, viewer, mode, mine).
			QueryRow(func(row pgx.Row) error {
				return row.Scan(&out.Inbox.Unread, &out.Inbox.Unassigned, &out.Inbox.AssignedToMe)
			})
		b.Queue(`SELECT c.id, coalesce(nullif(ct.name, ''), nullif(ct.profile_name, ''), ct.phone_e164, '@' || nullif(contact_wa_username(ct.id), ''), ''), c.last_message_at,
			  c.unread_count > 0, coalesce(m.direction, ''), coalesce(m.type, ''), coalesce(m.body, '')
			FROM conversations c
			JOIN contacts ct ON ct.id = c.contact_id
			JOIN phone_numbers pn ON pn.id = c.phone_number_id
			LEFT JOIN messages m ON m.id = c.last_message_id
			WHERE NOT pn.notification_only AND ($1 OR c.assignee_id = $2 OR (NOT $3 AND c.assignee_id IS NULL)
			    OR ($3 AND c.routing_state <> 'pending' AND (c.department_id = ANY ($4) OR (cardinality($4::uuid[]) = 0
			      AND c.assignee_id IS NULL AND c.department_id IS NULL) OR conversation_granted(c.id, $2, $4))))
			ORDER BY c.last_message_at DESC, c.id DESC
			LIMIT 3`, seeAll, viewer, mode, mine).
			Query(func(rows pgx.Rows) error {
				for rows.Next() {
					var c WidgetConversation
					var direction, body string
					if err := rows.Scan(&c.ID, &c.ContactName, &c.LastMessageAt, &c.Unread, &direction, &c.LastMessageType, &body); err != nil {
						return err
					}
					c.Outbound, c.Preview = direction == "outbound", preview(body)
					c.LastMessageAt = c.LastMessageAt.UTC()
					out.Inbox.Conversations = append(out.Inbox.Conversations, c)
				}
				return rows.Err()
			})
	}
	if camp {
		b.Queue(`SELECT c.id, c.name, c.status, coalesce(cc.recipients, c.total_recipients), coalesce(cc.sent, 0),
			  coalesce(cc.delivered, 0), coalesce(cc.read, 0), coalesce(cc.replied, 0), c.started_at, c.finished_at
			FROM campaigns c LEFT JOIN campaign_counter_totals cc ON cc.campaign_id = c.id
			WHERE c.status IN ('preparing', 'running', 'paused', 'completed', 'cancelled', 'failed')
			ORDER BY c.status IN ('preparing', 'running', 'paused') DESC, coalesce(c.finished_at, c.started_at, c.updated_at) DESC, c.id DESC
			LIMIT 1`).
			Query(func(rows pgx.Rows) error {
				for rows.Next() {
					var c WidgetCampaign
					if err := rows.Scan(&c.ID, &c.Name, &c.Status, &c.Recipients, &c.Sent, &c.Delivered, &c.Read, &c.Replied,
						&c.StartedAt, &c.FinishedAt); err != nil {
						return err
					}
					out.Campaign = &c
				}
				return rows.Err()
			})
	}
	if err := s.pool.SendBatch(ctx, b).Close(); err != nil {
		return WidgetSummary{}, err
	}
	return out, nil
}
