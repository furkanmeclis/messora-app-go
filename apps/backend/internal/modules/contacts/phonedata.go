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
// context's tenant. telling ones say who it is: phones and user ids, or the
// username when nothing else is said; all has the username in any case.
// Without the key they cannot be traced back to a number.
func (k ErasureKey) IdentityHashes(ctx context.Context, ids []string, usernames ...string) (telling, all [][]byte, err error) {
	n := nobody()
	for _, v := range ids {
		if v = canonicalID(v); v != "" {
			n.ids[v] = true
		}
	}
	if telling, err = k.hashes(ctx, n); err != nil {
		return nil, nil, err
	}
	n.ids = nil
	for _, v := range usernames {
		if v = canonicalUsername(v); v != "" {
			n.usernames[v] = true
		}
	}
	byName, err := k.hashes(ctx, n)
	if len(telling) == 0 {
		return byName, byName, err
	}
	return telling, slices.Concat(telling, byName), err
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
	who := nobody()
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
// imported. First it adds to who the other names that data gives them: the
// import must know them by those, too.
func takeOutOfImports(ctx context.Context, q *db.Queries, who named) error {
	events, err := q.CoexistenceEventIDs(ctx)
	if err != nil {
		return err
	}
	each := func(fn func(ev db.CoexistenceEvent) error) error {
		for _, id := range events {
			ev, err := q.LockCoexistenceEvent(ctx, id)
			if errors.Is(err, pgx.ErrNoRows) {
				continue // imported meanwhile
			}
			if err != nil {
				return err
			}
			if err := fn(ev); err != nil {
				return err
			}
		}
		return nil
	}
	same := links{}
	if err := each(func(ev db.CoexistenceEvent) error { same.read(ev.Value); return nil }); err != nil {
		return err
	}
	same.extend(who)
	return each(func(ev db.CoexistenceEvent) error {
		value, changed, empty := who.without(ev.Value)
		switch {
		case empty:
			return q.DeleteCoexistenceEvent(ctx, ev.ID)
		case changed:
			return q.SetCoexistenceEventValue(ctx, db.SetCoexistenceEventValueParams{ID: ev.ID, Value: value})
		}
		return nil
	})
}

// links are the names that payloads give one person together: each name's
// others. Usernames start with "@".
type links map[string]map[string]bool

// sides are the fields that name one person each. The business itself is
// the other side of every message, so the two are never taken together.
var sides = [][]string{
	{"from", "from_user_id", "from_parent_user_id"},
	{"to", "to_user_id", "to_parent_user_id"},
	{"phone_number", "wa_id", "user_id", "parent_user_id"},
}

// read adds what a kept value of the WhatsApp Business app says.
func (l links) read(value []byte) {
	v, ok := decodeObject(value)
	if !ok {
		return
	}
	list := func(o map[string]any, key string, fn func(item map[string]any)) {
		items, _ := o[key].([]any)
		for _, i := range items {
			if item, ok := i.(map[string]any); ok {
				fn(item)
			}
		}
	}
	for _, key := range []string{"state_sync", "message_echoes", "messages", "contacts"} {
		list(v, key, func(item map[string]any) { l.item(item) })
	}
	list(v, "history", func(chunk map[string]any) {
		list(chunk, "threads", func(t map[string]any) {
			id, _ := t["id"].(string)
			l.item(t, id)
			list(t, "messages", func(m map[string]any) { l.item(m) })
		})
	})
}

// item links the names an item gives each person; also are further names
// of the person it is about.
func (l links) item(item map[string]any, also ...string) {
	for i, keys := range sides {
		var names []string
		add := func(v string) {
			if v = canonicalID(v); v != "" {
				names = append(names, v)
			}
		}
		about := i == len(sides)-1
		if about {
			for _, v := range also {
				add(v)
			}
		}
		for _, part := range []any{item, item["context"], item["contact"], item["profile"]} {
			p, _ := part.(map[string]any)
			for _, k := range keys {
				switch v := p[k].(type) {
				case string:
					add(v)
				case json.Number:
					add(v.String())
				}
			}
			if s, _ := p["username"].(string); about && canonicalUsername(s) != "" {
				names = append(names, "@"+canonicalUsername(s))
			}
		}
		for _, a := range names {
			for _, b := range names {
				if a != b {
					if l[a] == nil {
						l[a] = map[string]bool{}
					}
					l[a][b] = true
				}
			}
		}
	}
}

// extend adds everybody's other names to who, and the others of those. A
// username leads to nobody: it can have been somebody else's.
func (l links) extend(who named) {
	var todo []string
	for v := range who.ids {
		todo = append(todo, v)
	}
	for len(todo) > 0 {
		v := todo[len(todo)-1]
		todo = todo[:len(todo)-1]
		for other := range l[v] {
			if name, ok := strings.CutPrefix(other, "@"); ok {
				who.usernames[name] = true
			} else if !who.ids[other] {
				who.ids[other] = true
				todo = append(todo, other)
			}
		}
	}
}

// cleanBatch is how many raw webhooks CleanWebhooks reads at a time.
const cleanBatch = 200

// CleanWebhooks takes the people deleted since the last time out of the raw
// webhooks from before their deletion, in one pass over the workspace's
// webhooks, however many they are. A webhook that is not processed yet is
// left for the next time, and so are the people deleted since it came or
// while the pass runs.
func (s *Service) CleanWebhooks(ctx context.Context) (changed int, err error) {
	forget, err := s.q.ListWebhookForget(ctx)
	if err != nil || len(forget) == 0 {
		return 0, err
	}
	deleted := make(map[string]time.Time, len(forget))
	var done db.DeleteWebhookForgetParams
	for _, f := range forget {
		deleted[string(f.IdentityHash)] = f.RequestedAt
		if f.Settled {
			done.Hashes, done.Requested = append(done.Hashes, f.IdentityHash), append(done.Requested, f.RequestedAt)
		}
	}
	after := db.ListWebhookBodiesParams{Until: forget[len(forget)-1].RequestedAt, AfterAt: time.Unix(0, 0), BatchSize: cleanBatch}
	for {
		rows, err := s.q.ListWebhookBodies(ctx, after)
		if err != nil {
			return changed, err
		}
		n, err := s.cleanBodies(ctx, rows, deleted)
		changed += n
		if err != nil {
			return changed, err
		}
		if len(rows) < cleanBatch {
			return changed, s.q.DeleteWebhookForget(ctx, done)
		}
		last := rows[len(rows)-1]
		after.AfterAt, after.AfterID = last.ReceivedAt, last.ID
	}
}

// cleanBodies takes the deleted people (by hash, as of when) out of rows.
func (s *Service) cleanBodies(ctx context.Context, rows []db.ListWebhookBodiesRow, deleted map[string]time.Time) (changed int, err error) {
	if len(s.erasureKey) == 0 {
		return 0, errNoErasureKey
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

func nobody() named { return named{ids: map[string]bool{}, usernames: map[string]bool{}} }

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
