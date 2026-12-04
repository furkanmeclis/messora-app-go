package messaging

import (
	"bytes"
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/linkpreview"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
)

// How long a stored preview answers for new messages with the same link.
// Older messages keep the stored one.
const (
	linkPreviewTTL = 7 * 24 * time.Hour
	// A page that had none may only have been down.
	linkNoPreviewTTL = time.Hour
)

// LinkFetcher reads the preview of a page (*linkpreview.Fetcher).
type LinkFetcher interface {
	Fetch(ctx context.Context, link string) (linkpreview.Preview, error)
}

// SetLinkFetcher replaces the preview fetcher (tests).
func (s *Service) SetLinkFetcher(f LinkFetcher) { s.links = f }

// LinkOf is the address whose preview a message shows: the first link of a
// text message, as on WhatsApp.
func LinkOf(m db.Message) (string, bool) {
	if m.Type != "text" {
		return "", false
	}
	return linkpreview.First(m.Body)
}

// scheduleLinkPreview queues the look-up of a new message's link. The task
// names the message, never the address.
func scheduleLinkPreview(ctx context.Context, tx pgx.Tx, m db.Message) error {
	if _, ok := LinkOf(m); !ok {
		return nil
	}
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeLinkPreview), map[string]string{"message_id": m.ID.String()}, 0)
	return err
}

// FetchLinkPreview stores the preview of a message's link, unless a recent
// one is there, and tells open threads. Only infrastructure errors are
// returned (and retried).
func (s *Service) FetchLinkPreview(ctx context.Context, messageID uuid.UUID) error {
	m, err := s.q.GetMessage(ctx, messageID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	link, ok := LinkOf(m)
	if !ok {
		return nil
	}
	hash := linkpreview.Hash(link)
	old, err := s.q.GetLinkPreviewByHash(ctx, hash)
	known := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	ready := known && old.Status == "ready"
	if age := time.Since(old.FetchedAt); known && (age < linkNoPreviewTTL || (ready && age < linkPreviewTTL)) {
		if !ready {
			return nil
		}
		return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
			return announceUpdated(ctx, tx, q, m, realtime.ChangedLinkPreview)
		})
	}
	p, err := s.links.Fetch(ctx, link)
	if ctx.Err() != nil {
		return ctx.Err()
	}
	if err != nil {
		if ready {
			return nil // the page is down: the stored preview stays
		}
		_, err := s.q.UpsertLinkPreview(ctx, db.UpsertLinkPreviewParams{UrlHash: hash, Status: "none"})
		return err
	}
	row := db.UpsertLinkPreviewParams{UrlHash: hash, Status: "ready", Title: p.Title, Description: p.Description, SiteName: p.SiteName}
	if p.Image != nil {
		key, err := storage.Key(storage.TenantKey(ctx), "previews", "jpg")
		if err != nil {
			return err
		}
		if err := s.media.st.Put(ctx, key, bytes.NewReader(p.Image), int64(len(p.Image)), "image/jpeg", storage.PutOptions{}); err != nil {
			return err
		}
		row.ImageKey, row.ImageWidth, row.ImageHeight = &key, int64(p.ImageWidth), int64(p.ImageHeight)
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if _, err := q.UpsertLinkPreview(ctx, row); err != nil {
			return err
		}
		return announceUpdated(ctx, tx, q, m, realtime.ChangedLinkPreview)
	})
	// The object no row names any more: the replaced one, or the new one
	// when it was not recorded.
	unused := old.ImageKey
	if err != nil {
		unused = row.ImageKey
	}
	if unused != nil {
		_ = s.media.st.Delete(context.WithoutCancel(ctx), *unused)
	}
	return err
}

// announceUpdated publishes message.updated for m on its conversation's
// channels; changed names what there is to see. Numbers in notification
// mode have no inbox to tell.
func announceUpdated(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, changed string) error {
	quiet, err := q.PhoneNumberNotificationOnly(ctx, m.PhoneNumberID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if quiet {
		return nil
	}
	c, err := q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	ev := realtime.NewMessageEvent(realtime.TypeMessageUpdated, m)
	ev.Changed = changed
	return realtime.PublishMessage(ctx, tx, ev, &c)
}

// LinkPreviews are the stored previews of a page of messages, by message.
func LinkPreviews(ctx context.Context, q *db.Queries, rows []db.Message) (map[uuid.UUID]db.LinkPreview, error) {
	of := map[uuid.UUID]string{}
	var hashes []string
	for _, m := range rows {
		if link, ok := LinkOf(m); ok {
			of[m.ID] = linkpreview.Hash(link)
			hashes = append(hashes, of[m.ID])
		}
	}
	if len(hashes) == 0 {
		return nil, nil
	}
	list, err := q.ListLinkPreviews(ctx, hashes)
	if err != nil {
		return nil, err
	}
	byHash := make(map[string]db.LinkPreview, len(list))
	for _, p := range list {
		byHash[p.UrlHash] = p
	}
	out := map[uuid.UUID]db.LinkPreview{}
	for id, h := range of {
		if p, ok := byHash[h]; ok {
			out[id] = p
		}
	}
	return out, nil
}
