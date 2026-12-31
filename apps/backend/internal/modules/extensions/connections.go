package extensions

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// authorizeWindow is how long an authorization at the third party may take.
const authorizeWindow = time.Hour

// errConnNotFound is a connection the workspace does not have (or of
// another extension).
var errConnNotFound = apperr.NotFound("Connection not found.")

// installedConnection is the installed version's connection section.
func (s *Service) installedConnection(ctx context.Context, q *db.Queries, key string) (db.ExtensionInstallation, registry.Connection, version, error) {
	inst, err := q.GetExtensionInstallation(ctx, key)
	if errors.Is(err, pgx.ErrNoRows) {
		return inst, registry.Connection{}, version{}, apperr.Conflict("NOT_INSTALLED", "Install the extension first.")
	}
	if err != nil {
		return inst, registry.Connection{}, version{}, err
	}
	row, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
	if err != nil {
		return inst, registry.Connection{}, version{}, err
	}
	v, err := decode(row)
	if err != nil {
		return inst, registry.Connection{}, version{}, err
	}
	pts, err := registry.ParseContributions(row.Manifest)
	if err != nil {
		return inst, registry.Connection{}, v, err
	}
	if pts.Connection == nil || pts.Connection.Auth == "none" {
		return inst, registry.Connection{}, v, apperr.Validation("extension", "This extension does not connect to anything.")
	}
	return inst, *pts.Connection, v, nil
}

// CreateConnection is a member connecting an account of the third party.
type CreateConnection struct {
	Name   string
	Method string
	Fields map[string]string
}

// fieldValues checks the fields given for method against the manifest:
// api_key takes every field, oauth2 only those the authorization needs.
// URLs are normalized; secrets are kept as they are.
func fieldValues(c registry.Connection, method string, given map[string]string) (map[string]string, error) {
	want := c.Fields
	if method == "oauth2" {
		if c.Auth != "oauth2" || c.OAuth == nil {
			return nil, apperr.Validation("method", "This extension connects with an API key.")
		}
		want = nil
		for _, k := range c.OAuth.Fields {
			if f, ok := c.Field(k); ok {
				want = append(want, f)
			}
		}
	} else if c.Auth != "api_key" && (c.Auth != "oauth2" || !c.Manual) {
		return nil, apperr.Validation("method", "This extension connects through the third party's approval.")
	}
	for k := range given {
		if !slices.ContainsFunc(want, func(f registry.Field) bool { return f.Key == k }) {
			return nil, apperr.Validation("fields."+k, "Unknown field.")
		}
	}
	out := make(map[string]string, len(want))
	for _, f := range want {
		v := given[f.Key]
		if f.Type != "secret" {
			v = strings.TrimSpace(v)
		}
		if v == "" && f.Default != nil {
			v = defaultString(f.Default)
		}
		if strings.TrimSpace(v) == "" {
			if f.Optional {
				continue
			}
			return nil, apperr.Validation("fields."+f.Key, "This field is required.")
		}
		if len(v) > 4096 {
			return nil, apperr.Validation("fields."+f.Key, "The value is too long.")
		}
		if f.Type == "url" {
			n, err := connect.NormalizeAddress(v)
			if err != nil {
				return nil, apperr.Validation("fields."+f.Key, "Enter the https:// address of a public site.")
			}
			v = n
		}
		if f.Type == "number" {
			if _, err := strconv.ParseFloat(v, 64); err != nil {
				return nil, apperr.Validation("fields."+f.Key, "Enter a number.")
			}
		}
		out[f.Key] = v
	}
	return out, nil
}

func defaultString(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	case bool:
		return strconv.FormatBool(x)
	}
	return ""
}

// Connect stores a new connection. api_key: the extensions service tests
// it (connecting). oauth2: the connection waits (pending) for the third
// party's approval at authorize_url, which the answer carries.
func (s *Service) Connect(ctx context.Context, key string, in CreateConnection) (api.ExtensionConnection, error) {
	if s.sealer == nil {
		return api.ExtensionConnection{}, apperr.Unavailable("CONNECTIONS_UNAVAILABLE", "Connections are not available on this installation.")
	}
	actor := principal.From(ctx)
	var out api.ExtensionConnection
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		inst, c, v, err := s.installedConnection(ctx, q, key)
		if err != nil {
			return err
		}
		values, err := fieldValues(c, in.Method, in.Fields)
		if err != nil {
			return err
		}
		address := values[c.AddressField]
		existing, err := q.ListExtensionConnections(ctx, key)
		if err != nil {
			return err
		}
		for _, e := range existing {
			switch {
			case address != "" && e.ExternalUrl == address && e.Status == connect.StatusPending:
				// An authorization that was not finished: start over.
				if _, err := q.DeleteExtensionConnection(ctx, e.ID); err != nil {
					return err
				}
			case address != "" && e.ExternalUrl == address:
				return apperr.Conflict("CONNECTION_EXISTS", "This address is connected already.")
			case !c.Multiple && e.Status == connect.StatusPending:
				// The one account's authorization was not finished: start over.
				if _, err := q.DeleteExtensionConnection(ctx, e.ID); err != nil {
					return err
				}
			case !c.Multiple:
				return apperr.Conflict("SINGLE_CONNECTION", "This extension connects one account; remove the current one first.")
			}
		}
		name := strings.TrimSpace(in.Name)
		if name == "" {
			name = displayName(address, v.text(registry.Fallback, v.manifest.Name))
		}
		if len([]rune(name)) > 120 {
			return apperr.Validation("name", "The name is limited to 120 characters.")
		}
		p := db.InsertExtensionConnectionParams{InstallationID: &inst.ID, ExtensionKey: key, Name: name, ExternalUrl: address,
			Method: in.Method, Status: connect.StatusConnecting, CreatedBy: memberID(actor)}
		state := ""
		if k := c.APIKey; k != nil {
			// The connection's key does what the member connecting may do.
			for _, sc := range k.Scopes {
				if actor != nil && !actor.Has(sc) {
					return apperr.Forbidden("SCOPE_NOT_ALLOWED", fmt.Sprintf("Connecting gives the other side the permission %q, which you do not have yourself.", sc))
				}
			}
		}
		if c.APIKey != nil || (c.OAuth != nil && c.OAuth.WorkspaceParam != "") {
			if s.workspaceURL != nil {
				if p.WorkspaceUrl, err = s.workspaceURL(ctx); err != nil {
					return err
				}
			}
			if p.WorkspaceUrl == "" {
				return apperr.Unavailable("WORKSPACE_ADDRESS_MISSING", "The workspace has no address of its own yet.")
			}
		}
		if in.Method == "oauth2" {
			var hash []byte
			if state, hash, err = connect.NewState(); err != nil {
				return err
			}
			exp := time.Now().Add(authorizeWindow)
			p.Status, p.ConnectStateHash, p.ConnectExpiresAt = connect.StatusPending, hash, &exp
		}
		row, err := q.InsertExtensionConnection(ctx, p)
		if isUnique(err) {
			return apperr.Conflict("CONNECTION_EXISTS", "This address is connected already.")
		}
		if err != nil {
			return err
		}
		if in.Method == "oauth2" && c.OAuth.Flow == registry.FlowAuthorizationCode {
			// The member's browser comes back through the callback.
			if err := q.SetExtensionConnectionReturn(ctx, db.SetExtensionConnectionReturnParams{ID: row.ID, ReturnUrl: s.returnURL(ctx, key, row.ID)}); err != nil {
				return err
			}
		}
		secret := func(f string) bool { fd, ok := c.Field(f); return ok && fd.Type == "secret" }
		if err := connect.StoreCredentials(ctx, q, s.sealer, row, values, secret); err != nil {
			return err
		}
		if in.Method == "api_key" {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeConnect), connect.ConnectionTask{ConnectionID: row.ID}, 0); err != nil {
				return err
			}
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "extension.connect", EntityType: "extension_connection", EntityID: &row.ID,
			Changes: map[string]any{"extension": key, "name": name, "address": address, "method": in.Method}}); err != nil {
			return err
		}
		if out, err = s.connectionToAPI(ctx, q, row); err != nil {
			return err
		}
		if in.Method == "oauth2" {
			clientID := c.OAuth.ClientID
			if c.OAuth.ClientIDEnv != "" {
				clientID = os.Getenv(c.OAuth.ClientIDEnv)
			}
			a := connect.Authorization{State: state, CallbackURL: connect.CallbackURL(s.publicURL), ReturnURL: s.returnURL(ctx, key, row.ID),
				ClientID: clientID, Workspace: row.WorkspaceUrl}
			if c.OAuth.PKCE {
				var verifier string
				if verifier, a.Challenge, err = connect.NewVerifier(); err != nil {
					return err
				}
				if err := connect.StoreCredentials(ctx, q, s.sealer, row, map[string]string{connect.FieldVerifier: verifier}, nil); err != nil {
					return err
				}
			}
			u, err := connect.AuthorizeURL(c, values, a)
			if err != nil {
				return apperr.Validation("fields", "The authorization address cannot be built: "+err.Error())
			}
			out.AuthorizeUrl = &u
		}
		return nil
	})
	return out, err
}

// returnURL is where the third party sends the member back: the
// extension's page in the panel, on the host the request came to.
func (s *Service) returnURL(ctx context.Context, key string, id uuid.UUID) string {
	origin := ""
	if s.origin != nil {
		origin = strings.TrimRight(s.origin(ctx), "/")
	}
	return origin + "/market/" + key + "?connection=" + id.String()
}

// displayName is a connection's default name: the address's host, else
// the extension's name.
func displayName(address, fallback string) string {
	if u, err := url.Parse(address); err == nil && u.Host != "" {
		return strings.TrimPrefix(u.Host, "www.")
	}
	return fallback
}

// Connections lists the installed extension's connections.
func (s *Service) Connections(ctx context.Context, key string) ([]api.ExtensionConnection, error) {
	if _, err := s.q.GetExtensionInstallation(ctx, key); errors.Is(err, pgx.ErrNoRows) || key == "clickfix" {
		return []api.ExtensionConnection{}, nil
	} else if err != nil {
		return nil, err
	}
	rows, err := s.q.ListExtensionConnections(ctx, key)
	if err != nil {
		return nil, err
	}
	out := make([]api.ExtensionConnection, 0, len(rows))
	for _, r := range rows {
		c, err := s.connectionToAPI(ctx, s.q, r)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, nil
}

func (s *Service) connection(ctx context.Context, q *db.Queries, key string, id uuid.UUID, lock bool) (db.ExtensionConnection, error) {
	var row db.ExtensionConnection
	var err error
	if lock {
		row, err = q.LockExtensionConnection(ctx, id)
	} else {
		row, err = q.GetExtensionConnection(ctx, id)
	}
	// ClickFix's connections are managed by their own module.
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (row.ExtensionKey != key || key == "clickfix" || row.Status == connect.StatusRemoving)) {
		return row, errConnNotFound
	}
	return row, err
}

// Connection is one connection with its health.
func (s *Service) Connection(ctx context.Context, key string, id uuid.UUID) (api.ExtensionConnection, error) {
	row, err := s.connection(ctx, s.q, key, id, false)
	if err != nil {
		return api.ExtensionConnection{}, err
	}
	return s.connectionToAPI(ctx, s.q, row)
}

// RenameConnection renames a connection.
func (s *Service) RenameConnection(ctx context.Context, key string, id uuid.UUID, name string) (api.ExtensionConnection, error) {
	name = strings.TrimSpace(name)
	if name == "" || len([]rune(name)) > 120 {
		return api.ExtensionConnection{}, apperr.Validation("name", "The name is 1 to 120 characters.")
	}
	var out api.ExtensionConnection
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if _, err := s.connection(ctx, q, key, id, true); err != nil {
			return err
		}
		row, err := q.RenameExtensionConnection(ctx, db.RenameExtensionConnectionParams{ID: id, Name: name})
		if err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "extension.connection_rename", EntityType: "extension_connection", EntityID: &id,
			Changes: map[string]any{"name": name}}); err != nil {
			return err
		}
		out, err = s.connectionToAPI(ctx, q, row)
		return err
	})
	return out, err
}

// CheckConnection queues a check of a connection.
func (s *Service) CheckConnection(ctx context.Context, key string, id uuid.UUID) (api.ExtensionConnection, error) {
	var out api.ExtensionConnection
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		row, err := s.connection(ctx, q, key, id, true)
		if err != nil {
			return err
		}
		if row.Status == connect.StatusPending {
			return apperr.Conflict("CONNECTION_PENDING", "The connection waits for the approval at the third party.")
		}
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeCheck), connect.ConnectionTask{ConnectionID: id}, 0); err != nil {
			return err
		}
		out, err = s.connectionToAPI(ctx, q, row)
		return err
	})
	return out, err
}

// Disconnect removes a connection: the extensions service undoes what it
// set up at the third party, then deletes the connection and its
// credentials.
func (s *Service) Disconnect(ctx context.Context, key string, id uuid.UUID) (api.ExtensionConnection, error) {
	var out api.ExtensionConnection
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		if _, err := s.connection(ctx, q, key, id, true); err != nil {
			return err
		}
		row, err := removeConnection(ctx, tx, q, id)
		if err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "extension.disconnect", EntityType: "extension_connection", EntityID: &id,
			Changes: map[string]any{"extension": key, "name": row.Name, "address": row.ExternalUrl}}); err != nil {
			return err
		}
		out, err = s.connectionToAPI(ctx, q, row)
		return err
	})
	return out, err
}

// removeConnection marks a connection removing and queues its clean-up.
// What it has in Messora ends at once: its API key and the webhook
// addresses registered with it.
func removeConnection(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID) (db.ExtensionConnection, error) {
	row, err := q.MarkExtensionConnectionRemoving(ctx, id)
	if err != nil {
		return row, err
	}
	if err := connect.EndAccess(ctx, q, id); err != nil {
		return row, err
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeDisconnect), connect.ConnectionTask{ConnectionID: id}, 0)
	return row, err
}

func (s *Service) connectionToAPI(ctx context.Context, q *db.Queries, r db.ExtensionConnection) (api.ExtensionConnection, error) {
	out := api.ExtensionConnection{Id: r.ID, Extension: r.ExtensionKey, Name: r.Name, ExternalUrl: r.ExternalUrl,
		Method: api.ExtensionConnectionMethod(r.Method), Status: api.ExtensionConnectionStatus(r.Status), ErrorCode: r.ErrorCode,
		ErrorMessage: r.ErrorMessage, LastCheckedAt: r.LastCheckedAt, LastOkAt: r.LastOkAt, CreatedAt: r.CreatedAt,
		Credentials: []api.ExtensionConnectionCredential{}}
	creds, err := q.ListExtensionCredentials(ctx, r.ID)
	if err != nil {
		return out, err
	}
	own, err := s.connectionFields(ctx, q, r.ExtensionKey)
	if err != nil {
		return out, err
	}
	for _, c := range creds {
		if own != nil && !own[c.Field] {
			continue // what Messora itself stored with the connection
		}
		out.Credentials = append(out.Credentials, api.ExtensionConnectionCredential{Field: c.Field, Hint: c.Hint})
	}
	st, err := q.ExtensionDeliveryStats(ctx, r.ID)
	if err != nil {
		return out, err
	}
	out.Webhooks = &struct {
		Failed         int64      `json:"failed"`
		LastReceivedAt *time.Time `json:"last_received_at,omitempty"`
		Processed      int64      `json:"processed"`
	}{Failed: st.Failed, Processed: st.Processed}
	if st.LastReceivedAt.Unix() > 0 {
		t := st.LastReceivedAt
		out.Webhooks.LastReceivedAt = &t
	}
	return out, nil
}

// connectionFields are the field keys of the installed manifest's
// connection (nil when the extension is not installed).
func (s *Service) connectionFields(ctx context.Context, q *db.Queries, key string) (map[string]bool, error) {
	inst, err := q.GetExtensionInstallation(ctx, key)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	row, err := q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
	if err != nil {
		return nil, err
	}
	pts, err := registry.ParseContributions(row.Manifest)
	if err != nil || pts.Connection == nil {
		return nil, err
	}
	out := map[string]bool{}
	for _, f := range pts.Connection.Fields {
		out[f.Key] = true
	}
	return out, nil
}

// connectionSpec is the extension's connection section for the panel.
func connectionSpec(v version, manifest []byte, l string) *api.ExtensionConnectionSpec {
	pts, err := registry.ParseContributions(manifest)
	if err != nil || pts.Connection == nil || pts.Connection.Auth == "none" {
		return nil
	}
	c := pts.Connection
	out := &api.ExtensionConnectionSpec{Auth: api.ExtensionConnectionSpecAuth(c.Auth), Multiple: c.Multiple, Manual: c.Manual,
		Fields: []api.ExtensionConnectionField{}, OauthFields: []string{}}
	for _, f := range c.Fields {
		af := api.ExtensionConnectionField{Key: f.Key, Type: api.ExtensionConnectionFieldType(f.Type), Label: v.text(l, f.Label),
			Optional: f.Optional}
		if f.Help != "" {
			h := v.text(l, f.Help)
			af.Help = &h
		}
		if f.Placeholder != "" {
			p := f.Placeholder
			af.Placeholder = &p
		}
		if d := defaultString(f.Default); d != "" && f.Type != "secret" {
			af.Default = &d
		}
		out.Fields = append(out.Fields, af)
	}
	if c.OAuth != nil {
		out.OauthFields = append(out.OauthFields, c.OAuth.Fields...)
	}
	return out
}
