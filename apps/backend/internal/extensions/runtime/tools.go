package runtime

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
)

// credAPIKey is the sealed copy of the connection's key: connecting again
// hands the same key over.
const credAPIKey = "messora_api_key" //nolint:gosec // the field's name, not a key

func (h *host) need(perm string) error {
	if !h.l.manifest.permits(perm) {
		return fmt.Errorf("%w: %s", sdk.ErrNotPermitted, perm)
	}
	return nil
}

func (h *host) contacts(perm string) (Contacts, error) {
	if err := h.need(perm); err != nil {
		return nil, err
	}
	if h.s.o.Contacts == nil {
		return nil, errors.New("extensions: contacts are not available")
	}
	return h.s.o.Contacts, nil
}

// FindContact implements sdk.Host.
func (h *host) FindContact(ctx context.Context, in sdk.ContactInput) (uuid.UUID, error) {
	c, err := h.contacts(permContactsWrite)
	if err != nil {
		return uuid.Nil, err
	}
	phone, ok := sdk.PhoneE164(in.Phone, in.Country)
	if !ok {
		return uuid.Nil, nil
	}
	return c.Find(ctx, phone)
}

// ReadContact implements sdk.Host.
func (h *host) ReadContact(ctx context.Context, id uuid.UUID) (sdk.Contact, error) {
	c, err := h.contacts(permContactsRead)
	if err != nil {
		return sdk.Contact{}, err
	}
	return c.Read(ctx, id)
}

// UpdateContact implements sdk.Host.
func (h *host) UpdateContact(ctx context.Context, id uuid.UUID, up sdk.ContactUpdate) error {
	c, err := h.contacts(permContactsWrite)
	if err != nil {
		return err
	}
	return c.Update(ctx, id, up)
}

// OptOut implements sdk.Host.
func (h *host) OptOut(ctx context.Context, id uuid.UUID, reason string) error {
	c, err := h.contacts(permConsentWrite)
	if err != nil {
		return err
	}
	return c.OptOut(ctx, id, reason)
}

// Link implements sdk.Host.
func (h *host) Link(ctx context.Context, contact uuid.UUID, rec sdk.ContactRecord) error {
	if err := h.need(permContactsRead); err != nil {
		return err
	}
	card := map[string]sdk.CardValue{}
	if c := h.l.manifest.points.Card(); c != nil {
		for _, f := range c.Fields {
			if v, ok := rec.Card[f.Key]; ok {
				v.Value, v.Label = clip(v.Value), clip(v.Label)
				card[f.Key] = v
			}
		}
	}
	raw, err := json.Marshal(card)
	if err != nil {
		return err
	}
	if !strings.HasPrefix(rec.URL, "https://") {
		rec.URL = ""
	}
	if _, err := h.s.q.UpsertExtensionContact(ctx, db.UpsertExtensionContactParams{ConnectionID: h.l.row.ID, ContactID: contact,
		ExternalID: rec.ID, ExternalUrl: rec.URL, PersonID: rec.PersonID, Ambiguous: rec.Ambiguous, Card: raw}); err != nil {
		return err
	}
	if rec.PersonID == "" || !h.l.settings.Bool(sdk.SettingAssign) || !h.l.manifest.permits(permAssign) || h.s.o.Assigner == nil {
		return nil
	}
	p, err := h.s.q.GetExtensionPerson(ctx, db.GetExtensionPersonParams{ConnectionID: h.l.row.ID, ExternalID: rec.PersonID})
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && p.UserID == nil) {
		return nil
	}
	if err != nil {
		return err
	}
	return h.s.o.Assigner.AssignContact(ctx, contact, *p.UserID, rec.Reassign)
}

// clip keeps a card value to what the card shows.
func clip(s string) string {
	if r := []rune(s); len(r) > 600 {
		return string(r[:600]) + "…"
	}
	return s
}

func record(c db.ExtensionContact) sdk.ContactRecord {
	out := sdk.ContactRecord{ID: c.ExternalID, URL: c.ExternalUrl, PersonID: c.PersonID, Ambiguous: c.Ambiguous, Card: map[string]sdk.CardValue{}}
	_ = json.Unmarshal(c.Card, &out.Card)
	return out
}

// Linked implements sdk.Host.
func (h *host) Linked(ctx context.Context, contact uuid.UUID) (sdk.ContactRecord, bool, error) {
	c, err := h.s.q.GetExtensionContact(ctx, db.GetExtensionContactParams{ConnectionID: h.l.row.ID, ContactID: contact})
	if errors.Is(err, pgx.ErrNoRows) {
		return sdk.ContactRecord{}, false, nil
	}
	return record(c), err == nil, err
}

// LinkedTo implements sdk.Host.
func (h *host) LinkedTo(ctx context.Context, externalID string) (uuid.UUID, error) {
	if externalID == "" {
		return uuid.Nil, nil
	}
	c, err := h.s.q.ExtensionContactByExternal(ctx, db.ExtensionContactByExternalParams{ConnectionID: h.l.row.ID, ExternalID: externalID})
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, nil
	}
	return c.ContactID, err
}

// SetOptions implements sdk.Host.
func (h *host) SetOptions(ctx context.Context, source string, options []sdk.Option) error {
	if !h.l.manifest.points.OptionSource(source) {
		return fmt.Errorf("extensions: %s declares no option source %q", h.l.row.ExtensionKey, source)
	}
	if options == nil {
		options = []sdk.Option{}
	}
	raw, err := json.Marshal(options[:min(len(options), 500)])
	if err != nil {
		return err
	}
	return h.s.q.UpsertExtensionOptions(ctx, db.UpsertExtensionOptionsParams{ConnectionID: h.l.row.ID, Source: source, Options: raw})
}

// SetPeople implements sdk.Host.
func (h *host) SetPeople(ctx context.Context, people []sdk.Person) error {
	if h.l.manifest.points.Contributes.People == nil {
		return fmt.Errorf("extensions: %s declares no people", h.l.row.ExtensionKey)
	}
	return database.InTx(ctx, h.s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		ids := []string{}
		for _, p := range people[:min(len(people), 1000)] {
			if p.ID == "" || len(p.ID) > 200 {
				continue
			}
			ids = append(ids, p.ID)
			email := strings.TrimSpace(p.Email)
			if len(email) > 254 {
				email = ""
			}
			name := []rune(strings.TrimSpace(p.Name))
			if err := q.UpsertExtensionPerson(ctx, db.UpsertExtensionPersonParams{ConnectionID: h.l.row.ID, ExternalID: p.ID,
				Name: string(name[:min(len(name), 200)]), Email: email}); err != nil {
				return err
			}
		}
		return q.KeepExtensionPeople(ctx, db.KeepExtensionPeopleParams{ConnectionID: h.l.row.ID, ExternalIds: ids})
	})
}

// store seals one credential inside tx's queries and keeps it in conn.
func (h *host) store(ctx context.Context, q *db.Queries, field, value string) error {
	if err := connect.StoreCredentials(ctx, q, h.s.o.Sealer, h.l.row, map[string]string{field: value}, nil); err != nil {
		return err
	}
	h.l.conn.Creds[field] = value
	return nil
}

// credential reads a field again under the connection's lock: two checks of
// one connection never make two keys.
func (h *host) credential(ctx context.Context, q *db.Queries, field string) (string, error) {
	if _, err := q.LockExtensionConnection(ctx, h.l.row.ID); err != nil {
		return "", err
	}
	creds, err := connect.LoadCredentials(ctx, q, h.s.o.Sealer, h.l.row)
	return creds[field], err
}

// APIKey implements sdk.Host. The key's secret exists in the clear only in
// the answer; it is never logged.
func (h *host) APIKey(ctx context.Context) (string, error) {
	if err := h.need(permAPIKeysIssue); err != nil {
		return "", err
	}
	c := h.l.manifest.points.Connection
	if c == nil || c.APIKey == nil {
		return "", fmt.Errorf("%w: connection.api_key", sdk.ErrNotPermitted)
	}
	if err := c.APIKey.Check(); err != nil {
		return "", fmt.Errorf("extensions: %s: %w", h.l.row.ExtensionKey, err)
	}
	var out string
	err := database.InTx(ctx, h.s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		current, err := h.credential(ctx, q, credAPIKey)
		if err != nil {
			return err
		}
		keys, err := q.ListConnectionApiKeys(ctx, h.l.row.ID)
		if err != nil {
			return err
		}
		if len(keys) > 0 {
			if current != "" && keys[0].RevokedAt == nil {
				out = current
				return nil
			}
			return sdk.Errorf(sdk.CodeRevoked, true, "the connection's API key was revoked in Messora; remove the connection and connect again")
		}
		known, err := q.ListPermissions(ctx)
		if err != nil {
			return err
		}
		scopes := slices.Clone(c.APIKey.Scopes)
		slices.Sort(scopes)
		for _, sc := range scopes {
			if !slices.ContainsFunc(known, func(p db.Permission) bool { return p.Key == sc }) {
				return fmt.Errorf("extensions: %s asks for the unknown scope %q", h.l.row.ExtensionKey, sc)
			}
		}
		secret, err := crypto.NewToken(identity.LiveKeyPrefix)
		if err != nil {
			return err
		}
		name := []rune(h.l.row.Name)
		k, err := q.InsertConnectionApiKey(ctx, db.InsertConnectionApiKeyParams{Name: string(name[:min(len(name), 100)]),
			Prefix: secret[:len(identity.LiveKeyPrefix)+6], KeyHash: crypto.HashToken(secret), Scopes: scopes,
			CreatedBy: h.l.row.CreatedBy, ConnectionID: h.l.row.ID})
		if err != nil {
			return err
		}
		if err := h.store(ctx, q, credAPIKey, secret); err != nil {
			return err
		}
		out = secret
		return audit.Record(ctx, q, audit.Entry{Action: "api_key.create", EntityType: "api_key", EntityID: &k.ID,
			Changes: map[string]any{"name": k.Name, "scopes": scopes, "extension": h.l.row.ExtensionKey}})
	})
	return out, err
}

// Secret implements sdk.Host.
func (h *host) Secret(ctx context.Context, field string) (string, error) {
	if v := h.l.conn.Creds[field]; v != "" {
		return v, nil
	}
	var out string
	err := database.InTx(ctx, h.s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		current, err := h.credential(ctx, q, field)
		if err != nil || current != "" {
			out = current
			return err
		}
		b := make([]byte, 32)
		if _, err := rand.Read(b); err != nil {
			return err
		}
		out = base64.RawURLEncoding.EncodeToString(b)
		return h.store(ctx, q, field, out)
	})
	return out, err
}

// Revoked implements sdk.Host.
func (h *host) Revoked(ctx context.Context) error {
	return database.InTx(ctx, h.s.o.Pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		id := h.l.row.ID
		if err := connect.EndAccess(ctx, q, id); err != nil {
			return err
		}
		keep := ""
		if c := h.l.manifest.points.Connection; c != nil {
			keep = c.AddressField
		}
		for f := range h.l.conn.Creds {
			if f == keep {
				continue
			}
			if err := q.DeleteExtensionCredential(ctx, db.DeleteExtensionCredentialParams{ConnectionID: id, Field: f}); err != nil {
				return err
			}
		}
		_, err := q.SetExtensionConnectionStatus(ctx, db.SetExtensionConnectionStatusParams{ID: id, Status: connect.StatusFailing,
			ErrorCode: sdk.CodeRevoked, ErrorMessage: "The connection was ended at the other side."})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return err
	})
}
