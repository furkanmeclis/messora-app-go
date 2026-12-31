package messaging

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
)

// TypePastOptOutRequests records the requests to stop that customers wrote
// before Messora recognised the usual ways of asking (consent.Keywords).
// Migration 00406 queues it once for every workspace customers wrote to.
const TypePastOptOutRequests = "whatsapp:past_opt_out_requests"

// pastContactsPage is how many contacts are read at a time.
const pastContactsPage = 500

// pastMessage is one earlier message of a contact, oldest first.
type pastMessage struct {
	body string
	at   time.Time
}

// openRequest is the last request to stop among a contact's messages. A
// later resubscribe word takes it back; a stop word was applied when it came.
func openRequest(k consent.Keywords, msgs []pastMessage) (pastMessage, bool) {
	for _, m := range slices.Backward(msgs) {
		switch k.Match(m.body) {
		case consent.KindRequest:
			return m, true
		case consent.KindResume, consent.KindStop:
			return pastMessage{}, false
		}
	}
	return pastMessage{}, false
}

// decidedSince reports whether somebody decided about this contact's
// marketing consent after at. A list (an import, a bulk change) is no answer
// to the person's own request, as it never overrules a recorded one.
func decidedSince(c db.Contact, at time.Time) bool {
	if c.MarketingConsentAt == nil || c.MarketingConsentAt.Before(at) {
		return false
	}
	src := deref(c.MarketingConsentSource)
	return src != consent.SourceImport && src != consent.SourceBulk
}

// RecordPastOptOutRequests marks marketing as opt-out requested for every
// contact whose earlier messages ask to stop, as a new message would. Service
// consent stays as it is. It is quiet: nobody is written to or notified and
// no automation starts. Running it again changes nothing.
func (s *Service) RecordPastOptOutRequests(ctx context.Context) (int, error) {
	set, err := consent.CachedSettings(ctx, s.q)
	if err != nil {
		return 0, err
	}
	var changed int
	defer func() {
		if changed > 0 {
			s.log.InfoContext(ctx, "earlier opt-out requests recorded", "contacts", changed)
		}
	}()
	for after := uuid.Nil; ; {
		ids, msgs, err := s.pastMessages(ctx, after)
		if err != nil || len(ids) == 0 {
			return changed, err
		}
		for _, id := range ids {
			m, ok := openRequest(set.Keywords, msgs[id])
			if !ok {
				continue
			}
			done, err := s.recordPastRequest(ctx, id, m)
			if err != nil {
				return changed, err
			}
			if done {
				changed++
			}
		}
		after = ids[len(ids)-1]
	}
}

func (s *Service) recordPastRequest(ctx context.Context, id uuid.UUID, m pastMessage) (bool, error) {
	var done bool
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockContact(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // merged or deleted since the page was read
		}
		if err != nil {
			return err
		}
		st := consent.StateOf(c).Marketing.Status
		if st == consent.OptedOut || st == consent.OptOutRequested || decidedSince(c, m.at) {
			return nil
		}
		res, err := consent.Apply(ctx, tx, q, consent.Change{ContactID: id, Categories: []string{consent.CatMarketing},
			Status: consent.OptOutRequested, Source: consent.SourceKeyword,
			Reason: "Earlier message (" + m.at.UTC().Format(time.DateOnly) + "): " + truncate(m.body, 200)})
		done = len(res.Changed) > 0
		return err
	})
	return done, err
}

// pastMessages reads the next page of contacts who wrote and have not
// refused marketing, by id, with their short text messages, oldest first.
func (s *Service) pastMessages(ctx context.Context, after uuid.UUID) ([]uuid.UUID, map[uuid.UUID][]pastMessage, error) {
	rows, err := s.pool.Query(ctx, `
		WITH page AS (
			SELECT id FROM contacts
			WHERE id > $1 AND last_inbound_at IS NOT NULL AND deleted_at IS NULL AND opted_out_at IS NULL
				AND marketing_consent NOT IN ('opted_out', 'opt_out_requested')
			ORDER BY id LIMIT $2
		)
		SELECT page.id, coalesce(m.body, ''), coalesce(m.occurred_at, 'epoch')
		FROM page LEFT JOIN messages m ON m.contact_id = page.id AND m.direction = 'inbound'
			AND m.type IN ('text', 'button') AND length(m.body) BETWEEN 1 AND 600
		ORDER BY page.id, m.occurred_at, m.id`, after, pastContactsPage)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	var ids []uuid.UUID
	msgs := map[uuid.UUID][]pastMessage{}
	for rows.Next() {
		var id uuid.UUID
		var m pastMessage
		if err := rows.Scan(&id, &m.body, &m.at); err != nil {
			return nil, nil, err
		}
		if len(ids) == 0 || ids[len(ids)-1] != id {
			ids = append(ids, id)
		}
		msgs[id] = append(msgs[id], m)
	}
	return ids, msgs, rows.Err()
}
