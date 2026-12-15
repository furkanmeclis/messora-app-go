package contacts

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Deleting a contact also reaches the raw data WhatsApp sent about them
// (docs/WHATSAPP.md "Phone app data"):
//
//   - what is kept for the import of a phone-app number (address book,
//     history, unapplied echoes) loses them at once;
//   - while such an import is running, coexistence_forgotten remembers them,
//     so that no later part of it brings them back;
//   - the raw webhooks lose them with the next CleanWebhooks.
//
// The last two name them by a keyed hash only.

// ErasureKey is the server's secret for IdentityHash.
type ErasureKey []byte

// SetErasureKey installs the key deleted people are remembered with.
func (s *Service) SetErasureKey(k ErasureKey) { s.erasureKey = k }

// errNoErasureKey stops a deletion that could not be completed.
var errNoErasureKey = errors.New("contacts: no erasure key, a deletion could not reach the data WhatsApp sent")

// IdentityHashes are the hashes of how a payload names one person of the
// context's tenant: phones and user ids, or the username when nothing else
// is said. Without the key they cannot be traced back to a number.
func (k ErasureKey) IdentityHashes(ctx context.Context, ids []string, username string) ([][]byte, error) {
	n := named{ids: map[string]bool{}, usernames: map[string]bool{}}
	for _, v := range ids {
		if v = canonicalID(v); v != "" {
			n.ids[v] = true
		}
	}
	if len(n.ids) == 0 && username != "" {
		n.usernames[canonicalUsername(username)] = true
	}
	return k.hashes(ctx, n)
}

func (k ErasureKey) hashes(ctx context.Context, n named) ([][]byte, error) {
	if len(n.ids)+len(n.usernames) == 0 {
		return nil, nil
	}
	if len(k) == 0 {
		return nil, errNoErasureKey
	}
	out := make([][]byte, 0, len(n.ids)+len(n.usernames))
	for v := range n.ids {
		out = append(out, k.hash(tenant.ID(ctx), v))
	}
	for v := range n.usernames {
		out = append(out, k.hash(tenant.ID(ctx), "@"+v))
	}
	return out, nil
}

func (k ErasureKey) hash(tenantID uuid.UUID, v string) []byte {
	return crypto.MAC(k, append(tenantID[:], v...))
}

// canonicalID is a phone as its digits, or a user id as it is.
func canonicalID(v string) string {
	if p, ok := NormalizePhone(v); ok {
		return p[1:]
	}
	return strings.TrimPrefix(v, "+")
}

func canonicalUsername(v string) string {
	return strings.ToLower(strings.TrimPrefix(strings.TrimSpace(v), "@"))
}

// erasePeople is the first step of deleting contacts for good, in the
// deleting transaction: it takes them out of the raw data WhatsApp sent. A
// merge is no deletion and does not come here.
//
// It waits for a running batch of the workspace's imports and keeps the
// next one back until the transaction ends: a batch either ran before, and
// what it created is deleted now, or finds the people remembered.
func (s *Service) erasePeople(ctx context.Context, q *db.Queries, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	importing, err := q.NumbersBeingImported(ctx)
	if err != nil {
		return err
	}
	for _, n := range importing {
		if err := q.EnsureCoexistenceImport(ctx, n); err != nil {
			return err
		}
		if err := q.HoldCoexistenceImport(ctx, n); err != nil {
			return err
		}
	}
	rows, err := q.IdentitiesOfContacts(ctx, ids)
	if err != nil {
		return err
	}
	who := named{ids: map[string]bool{}, usernames: map[string]bool{}}
	for _, r := range rows {
		if r.Kind == "username" {
			who.usernames[canonicalUsername(r.Value)] = true
		} else if v := canonicalID(r.Value); v != "" {
			who.ids[v] = true
		}
	}
	if len(who.ids)+len(who.usernames) == 0 {
		return nil
	}
	if err := takeOutOfImports(ctx, q, who); err != nil {
		return err
	}
	received, err := q.HasWebhookEvents(ctx)
	if err != nil || (!received && len(importing) == 0) {
		return err
	}
	hashes, err := s.erasureKey.hashes(ctx, who)
	if err != nil {
		return err
	}
	for part := range slices.Chunk(hashes, 10_000) {
		if received {
			if err := q.ForgetInWebhooks(ctx, part); err != nil {
				return err
			}
		}
		for _, n := range importing {
			if err := q.ForgetInImport(ctx, db.ForgetInImportParams{PhoneNumberID: n, Hashes: part}); err != nil {
				return err
			}
		}
	}
	return nil
}

// takeOutOfImports removes the people from everything that waits to be
// imported, in one pass.
func takeOutOfImports(ctx context.Context, q *db.Queries, who named) error {
	events, err := q.CoexistenceEventIDs(ctx)
	if err != nil {
		return err
	}
	for _, id := range events {
		ev, err := q.LockCoexistenceEvent(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			continue // imported meanwhile
		}
		if err != nil {
			return err
		}
		value, changed, empty := who.without(ev.Value)
		switch {
		case empty:
			err = q.DeleteCoexistenceEvent(ctx, id)
		case changed:
			err = q.SetCoexistenceEventValue(ctx, db.SetCoexistenceEventValueParams{ID: id, Value: value})
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// cleanBatch is how many raw webhooks CleanWebhooks reads at a time.
const cleanBatch = 200

// CleanWebhooks takes the people deleted since the last time out of the raw
// webhooks from before their deletion, in one pass over the workspace's
// webhooks, however many they are. A webhook that is not processed yet is
// left for the next time.
func (s *Service) CleanWebhooks(ctx context.Context) (changed int, err error) {
	until, err := s.q.WebhookForgetBefore(ctx)
	if err != nil || until.Unix() == 0 {
		return 0, err
	}
	after := db.ListWebhookBodiesParams{Until: until, AfterAt: time.Unix(0, 0), BatchSize: cleanBatch}
	for {
		rows, err := s.q.ListWebhookBodies(ctx, after)
		if err != nil {
			return changed, err
		}
		n, err := s.cleanBodies(ctx, rows)
		changed += n
		if err != nil {
			return changed, err
		}
		if len(rows) < cleanBatch {
			return changed, s.q.DeleteWebhookForget(ctx, until)
		}
		last := rows[len(rows)-1]
		after.AfterAt, after.AfterID = last.ReceivedAt, last.ID
	}
}

func (s *Service) cleanBodies(ctx context.Context, rows []db.ListWebhookBodiesRow) (changed int, err error) {
	// Everybody the batch names, by hash.
	everybody := named{ids: map[string]bool{}, usernames: map[string]bool{}}
	for _, r := range rows {
		_, _ = withoutInWebhook(r.Body, func(ids []string, username string) bool {
			for _, v := range ids {
				everybody.ids[v] = true
			}
			if len(ids) == 0 && username != "" {
				everybody.usernames[username] = true
			}
			return false
		})
	}
	hashes, err := s.erasureKey.hashes(ctx, everybody)
	if err != nil || len(hashes) == 0 {
		return 0, err
	}
	found, err := s.q.WebhookForgotten(ctx, hashes)
	if err != nil || len(found) == 0 {
		return 0, err
	}
	deleted := make(map[string]time.Time, len(found))
	for _, f := range found {
		deleted[string(f.IdentityHash)] = f.RequestedAt
	}
	t := tenant.ID(ctx)
	for _, r := range rows {
		gone := func(v string) bool {
			at, ok := deleted[string(s.erasureKey.hash(t, v))]
			return ok && !at.Before(r.ReceivedAt)
		}
		body, ok := withoutInWebhook(r.Body, func(ids []string, username string) bool {
			return slices.ContainsFunc(ids, gone) || (len(ids) == 0 && username != "" && gone("@"+username))
		})
		if !ok {
			continue
		}
		if err := s.q.SetWebhookEventBody(ctx, db.SetWebhookEventBodyParams{ID: r.ID, Body: body}); err != nil {
			return changed, err
		}
		changed++
	}
	return changed, nil
}

// named is how WhatsApp names people: phones without "+" and user ids, and
// usernames, which count only where nothing else is said.
type named struct{ ids, usernames map[string]bool }

func (n named) is(ids []string, username string) bool {
	return slices.ContainsFunc(ids, func(v string) bool { return n.ids[v] }) || (len(ids) == 0 && n.usernames[username])
}

// without returns a webhook value without the people's chats, messages and
// address book entries. empty: nothing is left to import.
func (n named) without(value []byte) (out []byte, changed, empty bool) {
	v, ok := decodeObject(value)
	if !ok {
		return value, false, false
	}
	left := 0
	for _, key := range []string{"state_sync", "message_echoes", "messages"} {
		k, c := dropPeople(v, key, n.is)
		left, changed = left+k, changed || c
	}
	_, c := dropPeople(v, "contacts", n.is)
	changed = changed || c
	if chunks, ok := v["history"].([]any); ok {
		for _, c := range chunks {
			if chunk, ok := c.(map[string]any); ok {
				_, c := dropPeople(chunk, "threads", n.is)
				changed = changed || c
			}
			left++ // its progress and errors still count
		}
	}
	if !changed {
		return value, false, false
	}
	out, err := json.Marshal(v)
	return out, err == nil, left == 0
}

// withoutInWebhook returns a whole webhook body without the items (messages,
// statuses, contacts, …) whose person is.
func withoutInWebhook(body []byte, is func(ids []string, username string) bool) (out []byte, changed bool) {
	v, ok := decodeObject(body)
	if !ok {
		return body, false
	}
	entries, _ := v["entry"].([]any)
	for _, e := range entries {
		entry, _ := e.(map[string]any)
		changes, _ := entry["changes"].([]any)
		for _, c := range changes {
			change, _ := c.(map[string]any)
			value, _ := change["value"].(map[string]any)
			for key := range value {
				_, c := dropPeople(value, key, is)
				changed = changed || c
			}
		}
	}
	if !changed {
		return body, false
	}
	out, err := json.Marshal(v)
	return out, err == nil
}

// decodeObject reads a JSON object, its numbers as they are.
func decodeObject(b []byte) (map[string]any, bool) {
	var v map[string]any
	d := json.NewDecoder(bytes.NewReader(b))
	d.UseNumber()
	return v, d.Decode(&v) == nil && v != nil
}

// dropPeople takes the items whose person is out of the list o[key], and
// returns how many are left.
func dropPeople(o map[string]any, key string, is func(ids []string, username string) bool) (left int, changed bool) {
	items, ok := o[key].([]any)
	if !ok {
		return 0, false
	}
	kept := slices.DeleteFunc(slices.Clone(items), func(i any) bool { return is(whoIs(i, key == "threads")) })
	if len(kept) != len(items) {
		o[key], changed = kept, true
	}
	return len(kept), changed
}

// idKeys are the fields of Meta's payloads that name a person.
var idKeys = []string{"from", "to", "wa_id", "phone_number", "user_id", "parent_user_id", "from_user_id", "from_parent_user_id",
	"to_user_id", "to_parent_user_id", "recipient_id", "recipient_user_id", "recipient_parent_user_id", "previous_user_id", "previous_parent_user_id"}

// whoIs lists the phones and user ids an item names, and its username.
func whoIs(item any, thread bool) (ids []string, username string) {
	o, ok := item.(map[string]any)
	if !ok {
		return nil, ""
	}
	add := func(v any) {
		switch v := v.(type) {
		case string:
			if v = canonicalID(v); v != "" {
				ids = append(ids, v)
			}
		case json.Number:
			ids = append(ids, v.String())
		}
	}
	if thread {
		add(o["id"])
	}
	for _, part := range []any{o, o["context"], o["contact"], o["profile"], o["system"]} {
		p, ok := part.(map[string]any)
		if !ok {
			continue
		}
		for _, k := range idKeys {
			add(p[k])
		}
		if s, _ := p["username"].(string); s != "" {
			username = canonicalUsername(s)
		}
	}
	return ids, username
}

// WebhookBodyWithout removes the values of the given fields from a stored
// webhook body; the changes stay, so it is still seen that they came.
func WebhookBodyWithout(body []byte, field func(string) bool) ([]byte, error) {
	v, ok := decodeObject(body)
	if !ok {
		return nil, fmt.Errorf("a webhook body that is no object")
	}
	entries, _ := v["entry"].([]any)
	for _, e := range entries {
		entry, _ := e.(map[string]any)
		changes, _ := entry["changes"].([]any)
		for _, c := range changes {
			change, _ := c.(map[string]any)
			if f, _ := change["field"].(string); field(f) {
				delete(change, "value")
			}
		}
	}
	return json.Marshal(v)
}
