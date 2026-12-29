package contacts

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/commerce"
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
// context's tenant, the business's own names left out. telling ones say who it is: phones and user ids, or the
// username when nothing else is said; all has the username in any case.
// Without the key they cannot be traced back to a number.
func (k ErasureKey) IdentityHashes(ctx context.Context, own Business, ids []string, usernames ...string) (telling, all [][]byte, err error) {
	n := nobody()
	for _, v := range ids {
		if v = canonicalID(v); v != "" && !own[v] {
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

// Business is how WhatsApp names the workspace itself: the phones and Meta's
// ids of its numbers. It is the other side of every chat, so it is never
// taken for a person, whatever a payload or a contact says.
type Business map[string]bool

// BusinessOf reads the names of the context's workspace.
func BusinessOf(ctx context.Context, q *db.Queries) (Business, error) {
	names, err := q.BusinessNames(ctx)
	if err != nil {
		return nil, err
	}
	b := make(Business, len(names))
	for _, n := range names {
		b[canonicalID(n)] = true
	}
	return b, nil
}

// in is b with the number a webhook value came for.
func (b Business) in(value map[string]any) Business {
	md, _ := value["metadata"].(map[string]any)
	out := b
	for _, k := range []string{"display_phone_number", "phone_number_id"} {
		s, _ := md[k].(string)
		if s = canonicalID(s); s != "" && !out[s] {
			out = maps.Clone(out)
			if out == nil {
				out = Business{}
			}
			out[s] = true
		}
	}
	return out
}

// erasePeople is the first step of deleting contacts for good, in the
// deleting transaction: it takes them out of the campaigns' recipient lists
// (a refusal stays, without the number) and of the raw data WhatsApp sent, and
// empties their orders in the workspace's stores. A
// merge is no deletion and does not come here.
//
// It waits for a running batch of the workspace's imports and keeps the
// next one back until the transaction ends: a batch either ran before, and
// what it created is deleted now, or finds the people remembered.
func (s *Service) erasePeople(ctx context.Context, q *db.Queries, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	for _, step := range []func(context.Context, []uuid.UUID) error{q.KeepErasedOptOuts, q.ForgetMetaUserPreferences, q.KeepErasedAutoReplies, q.ForgetCampaignRecipients} {
		if err := step(ctx, ids); err != nil {
			return err
		}
	}
	if err := commerce.EraseContacts(ctx, q, ids); err != nil {
		return err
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
	own, err := BusinessOf(ctx, q)
	if err != nil {
		return err
	}
	rows, err := q.IdentitiesOfContacts(ctx, ids)
	if err != nil {
		return err
	}
	people := map[uuid.UUID]named{}
	for _, r := range rows {
		p, ok := people[r.ContactID]
		if !ok {
			p = nobody()
			people[r.ContactID] = p
		}
		if r.Kind == "username" {
			p.usernames[canonicalUsername(r.Value)] = true
		} else if v := canonicalID(r.Value); v != "" && !own[v] {
			p.ids[v] = true
		}
	}
	who, err := s.takeOutOfImports(ctx, q, people, own)
	if err != nil || len(who.ids)+len(who.usernames) == 0 {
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
// imported. who is all their names, with the others that data gives them:
// the import must know them by those, too.
func (s *Service) takeOutOfImports(ctx context.Context, q *db.Queries, people map[uuid.UUID]named, own Business) (who named, err error) {
	who = nobody()
	events, err := q.CoexistenceEventIDs(ctx)
	if err != nil {
		return who, err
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
	if err := each(func(ev db.CoexistenceEvent) error { own = same.read(ev.Value, own); return nil }); err != nil {
		return who, err
	}
	tooMany := 0
	for _, p := range people {
		maps.DeleteFunc(p.ids, func(v string, _ bool) bool { return own[v] })
		if !same.extend(p, own) {
			tooMany++
		}
		maps.Copy(who.ids, p.ids)
		maps.Copy(who.usernames, p.usernames)
	}
	if tooMany > 0 {
		s.log.WarnContext(ctx, "deleted people whom the phone app's data gives too many names: only the contacts' own are used", "people", tooMany)
	}
	return who, each(func(ev db.CoexistenceEvent) error {
		value, changed, empty := who.without(ev.Value, own)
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

// read adds what a kept value of the WhatsApp Business app says, and
// returns own with the number the value came for.
func (l links) read(value []byte, own Business) Business {
	v, ok := decodeObject(value)
	if !ok {
		return own
	}
	own = own.in(v)
	list := func(o map[string]any, key string, fn func(item any)) {
		items, _ := o[key].([]any)
		for _, i := range items {
			fn(i)
		}
	}
	for _, key := range []string{"state_sync", "message_echoes", "messages", "contacts"} {
		list(v, key, func(item any) { l.add(namesIn(item, false, own)) })
	}
	list(v, "history", func(chunk any) {
		c, _ := chunk.(map[string]any)
		list(c, "threads", func(thread any) {
			l.add(namesIn(thread, true, own))
			t, _ := thread.(map[string]any)
			list(t, "messages", func(m any) { l.add(namesIn(m, false, own)) })
		})
	})
	return own
}

func (l links) add(people [][]string) {
	for _, names := range people {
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

// maxLinked is how many further names of one person are believed. A person
// has a phone, a user id or two and a username; a longer chain means that
// the data mixes people up, and following it would take out all of them.
const maxLinked = 10

// extend adds the person's other names to who, and the others of those. A
// username leads to nobody: it can have been somebody else's. false: there
// are too many, and who stays as it was.
func (l links) extend(who named, own Business) bool {
	todo := slices.Collect(maps.Keys(who.ids))
	more := nobody()
	for len(todo) > 0 {
		v := todo[len(todo)-1]
		todo = todo[:len(todo)-1]
		for other := range l[v] {
			if name, ok := strings.CutPrefix(other, "@"); ok {
				if !who.usernames[name] {
					more.usernames[name] = true
				}
			} else if !who.ids[other] && !more.ids[other] && !own[other] {
				more.ids[other] = true
				todo = append(todo, other)
			}
		}
		if len(more.ids)+len(more.usernames) > maxLinked {
			return false
		}
	}
	maps.Copy(who.ids, more.ids)
	maps.Copy(who.usernames, more.usernames)
	return true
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
	own, err := BusinessOf(ctx, s.q)
	if err != nil {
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
		n, err := s.cleanBodies(ctx, rows, deleted, own)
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
func (s *Service) cleanBodies(ctx context.Context, rows []db.ListWebhookBodiesRow, deleted map[string]time.Time, own Business) (changed int, err error) {
	if len(s.erasureKey) == 0 {
		return 0, errNoErasureKey
	}
	t := tenant.ID(ctx)
	for _, r := range rows {
		gone := func(v string) bool {
			at, ok := deleted[string(s.erasureKey.hash(t, v))]
			return ok && !at.Before(r.ReceivedAt)
		}
		body, ok := withoutInWebhook(r.Body, own, func(ids []string, username string) bool {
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
func (n named) without(value []byte, own Business) (out []byte, changed, empty bool) {
	v, ok := decodeObject(value)
	if !ok {
		return value, false, false
	}
	own = own.in(v)
	left := 0
	for _, key := range []string{"state_sync", "message_echoes", "messages"} {
		k, c := dropPeople(v, key, own, n.is)
		left, changed = left+k, changed || c
	}
	_, c := dropPeople(v, "contacts", own, n.is)
	changed = changed || c
	if chunks, ok := v["history"].([]any); ok {
		for _, c := range chunks {
			if chunk, ok := c.(map[string]any); ok {
				_, c := dropPeople(chunk, "threads", own, n.is)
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
func withoutInWebhook(body []byte, own Business, is func(ids []string, username string) bool) (out []byte, changed bool) {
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
			own := own.in(value)
			for key := range value {
				_, c := dropPeople(value, key, own, is)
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
func dropPeople(o map[string]any, key string, own Business, is func(ids []string, username string) bool) (left int, changed bool) {
	items, ok := o[key].([]any)
	if !ok {
		return 0, false
	}
	kept := slices.DeleteFunc(slices.Clone(items), func(i any) bool { return is(whoIs(i, key == "threads", own)) })
	if len(kept) != len(items) {
		o[key], changed = kept, true
	}
	return len(kept), changed
}

// The fields of Meta's payloads that name a person, by the side of the
// message they stand for, or for the person an item is about.
var (
	messageSides = [][]string{
		{"from", "from_user_id", "from_parent_user_id"},
		{"to", "to_user_id", "to_parent_user_id"},
		{"recipient_id", "recipient_user_id", "recipient_parent_user_id"},
	}
	aboutKeys = []string{"phone_number", "wa_id", "user_id", "parent_user_id", "previous_user_id", "previous_parent_user_id"}
)

// namesIn lists the people an item of a payload is from, to or about, each
// with all the names it gives them: phones, user ids and "@" usernames. The
// business is left out with everything said about it. Only a chat has a
// context that says who it is with; the context of a message is the
// message it quotes, and says nothing about who the message is with.
func namesIn(item any, thread bool, own Business) (people [][]string) {
	o, ok := item.(map[string]any)
	if !ok {
		return nil
	}
	read := func(names []string, part any, keys ...string) []string {
		p, _ := part.(map[string]any)
		for _, k := range keys {
			v, _ := p[k].(string)
			if n, ok := p[k].(json.Number); ok {
				v = n.String()
			}
			if v = canonicalID(v); v != "" {
				names = append(names, v)
			}
		}
		return names
	}
	for _, keys := range messageSides {
		people = append(people, read(nil, o, keys...))
	}
	var about []string
	parts := []any{o, o["contact"], o["profile"], o["system"]}
	if thread {
		about = read(about, o, "id")
		parts = []any{o, o["context"]}
	}
	for _, part := range parts {
		about = read(about, part, aboutKeys...)
		p, _ := part.(map[string]any)
		if s, _ := p["username"].(string); canonicalUsername(s) != "" {
			about = append(about, "@"+canonicalUsername(s))
		}
	}
	people = append(people, about)
	return slices.DeleteFunc(people, func(names []string) bool {
		return len(names) == 0 || slices.ContainsFunc(names, func(v string) bool { return own[v] })
	})
}

// whoIs lists the phones and user ids of the people an item is from, to or
// about, and the username it has.
func whoIs(item any, thread bool, own Business) (ids []string, username string) {
	for _, names := range namesIn(item, thread, own) {
		for _, v := range names {
			if name, ok := strings.CutPrefix(v, "@"); ok {
				username = name
			} else {
				ids = append(ids, v)
			}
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
