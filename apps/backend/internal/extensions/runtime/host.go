package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// Permissions a Host checks (extension.schema.json's permissions).
const (
	permContactsWrite     = "contacts.write"
	permAutomationsExtend = "automations.extend"
	permContactsRead      = registry.PermContactsRead
	permConsentWrite      = "contacts.consent.write"
	permAssign            = "conversations.assign"
	permAPIKeysIssue      = registry.PermAPIKeysIssue
)

// host is sdk.Host for one connection.
type host struct {
	s *Service
	l loaded
}

func (s *Service) host(l loaded) sdk.Host { return &host{s: s, l: l} }

// Contact implements sdk.Host.
func (h *host) Contact(ctx context.Context, in sdk.ContactInput) (uuid.UUID, bool, error) {
	if !h.l.manifest.permits(permContactsWrite) {
		return uuid.Nil, false, fmt.Errorf("%w: %s", sdk.ErrNotPermitted, permContactsWrite)
	}
	phone, ok := sdk.PhoneE164(in.Phone, in.Country)
	if !ok {
		return uuid.Nil, false, sdk.Errorf(sdk.CodeInvalid, true, "the phone number cannot be read")
	}
	if h.s.o.Contacts == nil {
		return uuid.Nil, false, errors.New("extensions: contacts are not available")
	}
	return h.s.o.Contacts.FindOrCreate(ctx, phone, in.Name, in.Email)
}

// Emit implements sdk.Host: the event is checked against the manifest's
// triggers and written to the outbox; the worker matches it against the
// workspace's automations (trigger.Emit writes nothing when none listens).
func (h *host) Emit(ctx context.Context, e sdk.Event) error {
	if !h.l.manifest.permits(permAutomationsExtend) {
		return fmt.Errorf("%w: %s", sdk.ErrNotPermitted, permAutomationsExtend)
	}
	if _, ok := h.l.manifest.points.Trigger(e.Event); !ok {
		return fmt.Errorf("extensions: %s declares no event %q", h.l.row.ExtensionKey, e.Event)
	}
	if e.Key == "" || e.ContactID == uuid.Nil {
		return errors.New("extensions: an event needs a key and a contact")
	}
	conn := h.l.row.ID
	ev := trigger.Event{Type: trigger.ExtensionEvent, Key: "ext:" + h.l.row.ExtensionKey + ":" + conn.String() + ":" + e.Key,
		ContactID: e.ContactID, Extension: h.l.row.ExtensionKey, Event: e.Event, ConnectionID: &conn, Data: e.Data}
	return database.InTx(ctx, h.s.o.Pool, func(tx pgx.Tx) error {
		return trigger.Emit(ctx, tx, db.New(tx), ev)
	})
}

// Record implements sdk.Host.
func (h *host) Record(ctx context.Context, kind, id string, into any) (bool, error) {
	r, err := h.s.q.GetExtensionRecord(ctx, db.GetExtensionRecordParams{ConnectionID: h.l.row.ID, Kind: kind, ExternalID: id})
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, json.Unmarshal(r.Data, into)
}

// SetRecord implements sdk.Host.
func (h *host) SetRecord(ctx context.Context, kind, id string, data any) error {
	raw, err := json.Marshal(data)
	if err != nil {
		return err
	}
	return h.s.q.UpsertExtensionRecord(ctx, db.UpsertExtensionRecordParams{ConnectionID: h.l.row.ID, Kind: kind, ExternalID: id, Data: raw})
}

// Schedule implements sdk.Host.
func (h *host) Schedule(ctx context.Context, name string, data map[string]string, delay time.Duration) error {
	_, err := outbox.Write(ctx, h.s.o.Pool, outbox.TaskTopic(connect.TypeRuntime),
		connect.RuntimeTask{ConnectionID: h.l.row.ID, Name: name, Data: data}, delay)
	return err
}
