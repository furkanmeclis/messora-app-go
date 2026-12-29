package autoreply

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

const (
	previewDays  = 7
	previewLimit = 2000
	previewItems = 50
	previewBatch = 200 // contacts read at once
)

// PreviewItem is a message the settings would mark.
type PreviewItem struct {
	Message db.AutoReplyThreadsRow
	Reading Reading
}

// Preview is what settings would have done with the last days' messages.
type Preview struct {
	Checked, Marked, Undecided int
	Truncated                  bool
	Items                      []PreviewItem
}

// Preview applies settings to the customer texts of the last 7 days, of one
// number or of every number that has no settings of its own. It writes
// nothing and does not ask the AI.
func (s *Service) Preview(ctx context.Context, st Settings, phone *uuid.UUID) (Preview, error) {
	out := Preview{}
	if err := st.Validate(); err != nil || st.Mode == ModeOff {
		return out, err
	}
	st.compile()
	all, err := s.settings(ctx, s.q)
	if err != nil {
		return out, err
	}
	set, err := consent.CachedSettings(ctx, s.q)
	if err != nil {
		return out, err
	}
	since := s.now().Add(-previewDays * 24 * time.Hour)
	rows, err := s.q.AutoReplyPreviewMessages(ctx, db.AutoReplyPreviewMessagesParams{Since: since, PhoneNumberID: phone, Lim: previewLimit + 1})
	if err != nil {
		return out, err
	}
	if out.Truncated = len(rows) > previewLimit; out.Truncated {
		rows = rows[:previewLimit]
	}
	wanted, contacts := map[uuid.UUID]bool{}, []uuid.UUID{}
	seen := map[uuid.UUID]bool{}
	for _, r := range rows {
		wanted[r.ID] = true
		if !seen[r.ContactID] {
			seen[r.ContactID] = true
			contacts = append(contacts, r.ContactID)
		}
	}
	for part := range slices.Chunk(contacts, previewBatch) {
		msgs, err := s.q.AutoReplyThreads(ctx, db.AutoReplyThreadsParams{ContactIds: part, Since: since.Add(-lookBack), PerContact: threadLimit})
		if err != nil {
			return out, err
		}
		for len(msgs) > 0 {
			n := 1
			for n < len(msgs) && msgs[n].ContactID == msgs[0].ContactID {
				n++
			}
			thread := msgs[:n]
			msgs = msgs[n:]
			for i := range thread {
				// What was decided before was decided with other settings.
				thread[i].Verdict = ""
			}
			for i := n - 1; i >= 0; i-- { // oldest first: a marked message is no conversation
				m := &thread[i]
				if _, own := all.Numbers[m.PhoneNumberID]; !wanted[m.ID] || (phone == nil && own) {
					continue
				}
				out.Checked++
				if !eligible(m.Type, m.Body, m.Quoted, set.Keywords) {
					continue
				}
				r := read(st, *m, thread)
				switch {
				case r.automatic(st):
					m.Verdict = Automatic
					out.Marked++
					out.Items = append(out.Items, PreviewItem{Message: *m, Reading: r})
				case r.undecided(st):
					out.Undecided++
				}
			}
		}
	}
	slices.SortFunc(out.Items, func(a, b PreviewItem) int { return b.Message.OccurredAt.Compare(a.Message.OccurredAt) })
	if len(out.Items) > previewItems {
		out.Items = out.Items[:previewItems]
	}
	return out, nil
}

const (
	recountDays  = 30
	recountLimit = 1000
	// reliableShare is how many of a campaign's replies must have a known
	// delivery time before its past is judged.
	reliableShare = 0.95
)

// Recount is what RecountCampaigns did.
type Recount struct {
	Checked, Changed int
	Unreliable       []db.AutoReplyRecountCampaignsRow
	Remaining        bool
}

var errNotApplied = apperr.Conflict("AUTO_REPLIES_NOT_APPLIED", "Automatic replies count as campaign replies: turn the effect on first.")

// RecountCampaigns takes automatic replies out of the campaigns of the last
// days, with the saved settings. Only counts and labels change.
func (s *Service) RecountCampaigns(ctx context.Context) (Recount, error) {
	out := Recount{}
	all, err := Load(ctx, s.q)
	if err != nil {
		return out, err
	}
	phones, err := s.q.ListPhoneNumbers(ctx)
	if err != nil {
		return out, err
	}
	var numbers []uuid.UUID
	for _, p := range phones {
		if slices.Contains(all.For(p.ID).skips(), messaging.SkipCampaign) {
			numbers = append(numbers, p.ID)
		}
	}
	if len(numbers) == 0 {
		return out, errNotApplied
	}
	since := s.now().Add(-recountDays * 24 * time.Hour)
	camps, err := s.q.AutoReplyRecountCampaigns(ctx, db.AutoReplyRecountCampaignsParams{Since: since, Numbers: numbers})
	if err != nil {
		return out, err
	}
	for _, c := range camps {
		if float64(c.Measurable) < reliableShare*float64(c.Replies) {
			out.Unreliable = append(out.Unreliable, c)
			continue
		}
		left := recountLimit - out.Checked
		if left <= 0 {
			out.Remaining = true
			break
		}
		replies, err := s.q.AutoReplyRecountReplies(ctx, db.AutoReplyRecountRepliesParams{CampaignID: c.CampaignID, Since: since, Numbers: numbers, Lim: int32(left)}) //nolint:gosec // bounded
		if err != nil {
			return out, err
		}
		out.Remaining = out.Remaining || int64(len(replies)) < c.Replies
		for _, r := range replies {
			changed, err := s.recount(ctx, all, c.CampaignID, r)
			if err != nil {
				return out, err
			}
			out.Checked++
			if changed {
				out.Changed++
			}
		}
		if err := s.inTx(ctx, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
			return s.publishProgress(ctx, tx, q, c.CampaignID)
		}); err != nil {
			return out, err
		}
	}
	return out, nil
}

// recount judges one counted reply of a past campaign. The decision is
// stored either way, so that a second run goes on with the next ones.
func (s *Service) recount(ctx context.Context, all Stored, campaign uuid.UUID, r db.AutoReplyRecountRepliesRow) (bool, error) {
	changed := false
	err := s.inTx(ctx, func(ctx context.Context, tx pgx.Tx, q *db.Queries) error {
		changed = false
		l, err := s.lock(ctx, q, r.MessageID)
		if err != nil {
			return err
		}
		k := l.k
		if l.has {
			if k.Verdict != Automatic || slices.Contains(k.Skipped, messaging.SkipCampaign) {
				return nil // decided meanwhile
			}
		} else if k, err = s.judgePast(ctx, q, all.For(r.PhoneNumberID), l.m); err != nil || k.Verdict != Automatic {
			return err
		}
		changed = true
		k.Skipped = append(k.Skipped, messaging.SkipCampaign)
		k.CampaignID, k.RecipientID = &campaign, &r.RecipientID
		if _, err := save(ctx, q, k); err != nil {
			return err
		}
		return s.camp.UncountReply(ctx, tx, q, campaign, r.RecipientID, l.m, false)
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil // deleted meanwhile
	}
	return changed && err == nil, err
}

// judgePast stores what the signals say about an old message.
func (s *Service) judgePast(ctx context.Context, q *db.Queries, st Settings, m db.Message) (db.AutoReplyCheck, error) {
	in := db.InsertAutoReplyCheckParams{MessageID: m.ID, ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID, Verdict: Real,
		DecidedBy: BySignals, Signals: []string{}, Skipped: []string{}, AiState: aiNone, TextHash: hashOf(m.Body)}
	ok, err := eligibleMessage(ctx, q, m)
	if err != nil {
		return db.AutoReplyCheck{}, err
	}
	if ok {
		r, err := reading(ctx, q, st, m)
		if err != nil {
			return db.AutoReplyCheck{}, err
		}
		in.Signals, in.Phrase, in.DelaySeconds = r.Signals, r.Phrase, r.Delay
		if r.automatic(st) {
			in.Verdict = Automatic
		}
	}
	return q.InsertAutoReplyCheck(ctx, in)
}
