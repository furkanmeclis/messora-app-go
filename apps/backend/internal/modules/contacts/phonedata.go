package contacts

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// forgetPhoneData takes a contact out of the phone data that is kept for
// the import (address book, history, unapplied echoes), so that deleting
// them is not undone by it. Run it before the contact's row is locked: the
// import locks in this order too.
func forgetPhoneData(ctx context.Context, q *db.Queries, id uuid.UUID) error {
	c, err := q.GetContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	ids, err := q.ListContactIdentities(ctx, id)
	if err != nil {
		return err
	}
	who := named{ids: map[string]bool{}, usernames: map[string]bool{}}
	if p := strings.TrimPrefix(c.Phone(), "+"); p != "" {
		who.ids[p] = true
	}
	for _, i := range ids {
		switch v := strings.TrimPrefix(i.Value, "+"); {
		case v == "":
		case i.Kind == "username":
			who.usernames[strings.ToLower(v)] = true
		default:
			who.ids[v] = true
		}
	}
	var values []string
	for _, m := range []map[string]bool{who.ids, who.usernames} {
		for v := range m {
			values = append(values, v)
		}
	}
	if len(values) == 0 {
		return nil
	}
	events, err := q.CoexistenceEventsNaming(ctx, values)
	if err != nil {
		return err
	}
	for _, eid := range events {
		ev, err := q.LockCoexistenceEvent(ctx, eid)
		if errors.Is(err, pgx.ErrNoRows) {
			continue // imported meanwhile
		}
		if err != nil {
			return err
		}
		value, changed, empty := who.without(ev.Value)
		switch {
		case empty:
			err = q.DeleteCoexistenceEvent(ctx, eid)
		case changed:
			err = q.SetCoexistenceEventValue(ctx, db.SetCoexistenceEventValueParams{ID: eid, Value: value})
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// named is how WhatsApp names one person: phones without "+" and user ids,
// and usernames, which count only where nothing else is said.
type named struct{ ids, usernames map[string]bool }

// without returns a webhook value without the person's chats, messages and
// address book entries. empty: nothing is left to import.
func (n named) without(value []byte) (out []byte, changed, empty bool) {
	var v map[string]any
	if json.Unmarshal(value, &v) != nil {
		return value, false, false
	}
	left := 0
	drop := func(o map[string]any, key string) int {
		items, ok := o[key].([]any)
		if !ok {
			return 0
		}
		kept := slices.DeleteFunc(slices.Clone(items), func(i any) bool { return n.is(i, key == "threads") })
		if len(kept) != len(items) {
			o[key], changed = kept, true
		}
		return len(kept)
	}
	for _, key := range []string{"state_sync", "message_echoes", "messages"} {
		left += drop(v, key)
	}
	drop(v, "contacts")
	if chunks, ok := v["history"].([]any); ok {
		for _, c := range chunks {
			chunk, ok := c.(map[string]any)
			if !ok {
				left++
				continue
			}
			drop(chunk, "threads")
			left++ // its progress and errors still count
		}
	}
	if !changed {
		return value, false, false
	}
	out, err := json.Marshal(v)
	return out, err == nil, left == 0
}

func (n named) is(item any, thread bool) bool {
	o, ok := item.(map[string]any)
	if !ok {
		return false
	}
	keys := []string{"from", "to", "wa_id", "phone_number", "user_id", "parent_user_id", "from_user_id", "from_parent_user_id", "to_user_id", "to_parent_user_id"}
	if thread {
		keys = append(keys, "id")
	}
	someID, username := false, ""
	for _, part := range []any{o, o["context"], o["contact"], o["profile"]} {
		p, ok := part.(map[string]any)
		if !ok {
			continue
		}
		for _, k := range keys {
			s, _ := p[k].(string)
			if s = strings.TrimPrefix(s, "+"); s == "" {
				continue
			}
			if n.ids[s] {
				return true
			}
			someID = true
		}
		if s, _ := p["username"].(string); s != "" {
			username = strings.ToLower(s)
		}
	}
	return !someID && n.usernames[username]
}
