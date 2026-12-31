// Package clickfix is the Messora side of the ClickFix connection
// (docs/CLICKFIX.md): the approval and the code exchange that open a
// connection, the numbers open to it with the owner of their automatic
// replies, and its end. What a connection's key may see is enforced where
// the data is served (principal.Connection, webhook_event_reaches).
package clickfix

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Key is the extension's key.
const Key = "clickfix"

// TypeTick is the periodic task that ends what is over: connections not
// activated in time, ended ones past their last event, connections the plan
// no longer covers and old requests.
const TypeTick = "clickfix:tick"

// Owners of a number's automatic replies.
const (
	Messora  = "messora"
	ClickFix = "clickfix"
	Off      = "off"
)

// Reasons of connection.revoked.
const (
	reasonDisconnected = "disconnected"
	reasonUninstalled  = "uninstalled"
	reasonReplaced     = "replaced"
	reasonPlan         = "plan"
)

const (
	requestTTL  = 30 * time.Minute
	codeTTL     = 5 * time.Minute
	activateTTL = 30 * time.Minute
	// purgeAfter is how long the webhook endpoint of an ended connection
	// waits for connection.revoked to be delivered.
	purgeAfter = 24 * time.Hour
)

// scopes are the permissions of a connection's key (docs/CLICKFIX.md §3);
// never campaigns.start.
var scopes = []string{"contacts.read", "conversations.assign", "conversations.read_all", "conversations.reply", "messages.send",
	"templates.read", "webhooks.manage"}

// Client is one of the two registered connect clients.
type Client struct {
	ID          string
	Secret      string // "" = off
	RedirectURI string
	// Workspaces limits the client to these workspaces (nil: all).
	Workspaces []uuid.UUID
}

// The registered return addresses; they match exactly.
const (
	redirectLive = "https://getclickfix.com/api/v1/channels/messora/oauth/callback"
	redirectDev  = "http://localhost:3000/api/v1/channels/messora/oauth/callback"
	clientLive   = "clickfix"
	clientDev    = "clickfix-dev"
)

// Clients are the registered clients with their secrets.
func Clients(liveSecret, devSecret string, devWorkspaces []uuid.UUID) []Client {
	return []Client{{ID: clientLive, Secret: liveSecret, RedirectURI: redirectLive},
		{ID: clientDev, Secret: devSecret, RedirectURI: redirectDev, Workspaces: append([]uuid.UUID{}, devWorkspaces...)}}
}

// Tenants answers a workspace by its id (tenant.Resolver).
type Tenants interface {
	ByID(ctx context.Context, id uuid.UUID) (tenant.Info, error)
}

// Options configures the service.
type Options struct {
	Clients []Client
	Tenants Tenants
	Plans   func() entitlements.Provider // nil: no plan checks
	// Origin is the shared app address (iss, api_base).
	Origin string
	// OwnerChanged follows a change of who answers automatically on a
	// number, in the transaction that makes it.
	OwnerChanged func(ctx context.Context, tx pgx.Tx, q *db.Queries, number uuid.UUID) error
	Logger       *slog.Logger
	Now          func() time.Time
}

// Service is the module.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	return &Service{pool: pool, q: db.New(pool), o: o}
}

func (s *Service) tx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	return database.InTx(ctx, s.pool, func(tx pgx.Tx) error { return fn(tx, db.New(tx)) })
}

func isNoRows(err error) bool { return errors.Is(err, pgx.ErrNoRows) }

// violates reports whether err breaks the unique index name.
func violates(err error, name string) bool {
	var pe *pgconn.PgError
	return errors.As(err, &pe) && pe.Code == "23505" && pe.ConstraintName == name
}

var (
	errNotFound = apperr.NotFound("Connection not found.")
	// errNumberInUse never says to which organisation the number is open.
	errNumberInUse = apperr.Conflict("number_in_use", "A number is open to another ClickFix connection.")
)

// inPlan reports whether the workspace's plan has what a connection needs.
func (s *Service) inPlan(ctx context.Context) (bool, error) {
	if s.o.Plans == nil {
		return true, nil
	}
	p, err := s.o.Plans().Limits(ctx, tenant.ID(ctx))
	if err != nil {
		return false, err
	}
	return p.Has(entitlements.PublicAPI) && p.Has(entitlements.Webhooks), nil
}

func numbersToAPI(rows []db.ListClickfixNumbersRow) []api.ConnectionNumber {
	out := make([]api.ConnectionNumber, 0, len(rows))
	for _, n := range rows {
		out = append(out, api.ConnectionNumber{Id: n.PhoneNumberID, DisplayPhoneNumber: n.DisplayPhoneNumber, VerifiedName: n.VerifiedName,
			AiReplies: api.AutomaticReplyOwner(n.AiReplies), Automations: api.AutomaticReplyOwner(n.Automations)})
	}
	return out
}

// state is the body of GET /connection and of connection.updated.
func state(ctx context.Context, q *db.Queries, c db.ClickfixConnection) (api.ConnectionState, error) {
	rows, err := q.ListClickfixNumbers(ctx, c.ConnectionID)
	if err != nil {
		return api.ConnectionState{}, err
	}
	return api.ConnectionState{ConnectionId: c.ConnectionID, Status: api.ConnectionStateStatus(c.Status), SettingsVersion: c.SettingsVersion,
		Numbers: numbersToAPI(rows)}, nil
}

func toAPI(ctx context.Context, q *db.Queries, c db.ClickfixConnection) (api.ClickfixConnection, error) {
	rows, err := q.ListClickfixNumbers(ctx, c.ConnectionID)
	if err != nil {
		return api.ClickfixConnection{}, err
	}
	out := api.ClickfixConnection{Id: c.ConnectionID, OrganizationId: c.OrganizationID, OrganizationName: c.OrganizationName,
		Test: c.ClientID == clientDev, SettingsVersion: c.SettingsVersion, Numbers: numbersToAPI(rows)}
	if c.ActivatedAt != nil {
		out.ActivatedAt = *c.ActivatedAt
	}
	return out, nil
}

// own is the connection of the calling key.
func own(ctx context.Context) (uuid.UUID, error) {
	p := principal.From(ctx)
	if p == nil || p.Connection == nil {
		return uuid.Nil, apperr.Forbidden("NOT_A_CONNECTION", "This API key does not belong to a ClickFix connection")
	}
	return p.Connection.ID, nil
}

// State answers the calling key's connection.
func (s *Service) State(ctx context.Context) (api.ConnectionState, error) {
	id, err := own(ctx)
	if err != nil {
		return api.ConnectionState{}, err
	}
	c, err := s.q.GetClickfixConnection(ctx, id)
	if err != nil {
		return api.ConnectionState{}, err
	}
	return state(ctx, s.q, c)
}

// Activate opens the calling key's connection: its numbers become visible
// to it and an earlier connection of the organisation ends (replaced).
func (s *Service) Activate(ctx context.Context) (api.ConnectionState, error) {
	id, err := own(ctx)
	if err != nil {
		return api.ConnectionState{}, err
	}
	var out api.ConnectionState
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		// Openings and closings of a workspace run one at a time: two
		// activations of one organisation never wait for each other's rows.
		if err := lock(ctx, tx); err != nil {
			return err
		}
		c, err := q.LockClickfixConnection(ctx, id)
		if err != nil {
			return err
		}
		if c.Status == "active" {
			out, err = state(ctx, q, c)
			return err
		}
		if c.Status != "pending" || !s.o.Now().Before(c.ActivateBefore) {
			return apperr.Unauthorized("API_KEY_INVALID", "The API key is invalid, expired or revoked")
		}
		old, err := q.ActiveClickfixConnectionOf(ctx, db.ActiveClickfixConnectionOfParams{OrganizationID: c.OrganizationID, ExceptID: id})
		if err == nil {
			err = s.end(ctx, tx, q, old, reasonReplaced)
		} else if isNoRows(err) {
			err = nil
		}
		if err != nil {
			return err
		}
		if c, err = q.ActivateClickfixConnection(ctx, id); err != nil {
			return err
		}
		if err := q.SetClickfixNumbersActive(ctx, db.SetClickfixNumbersActiveParams{ConnectionID: id, Active: true}); err != nil {
			if violates(err, "clickfix_numbers_open_key") {
				return errNumberInUse
			}
			return err
		}
		if err := s.ownersChanged(ctx, tx, q, id); err != nil {
			return err
		}
		if err := q.SetClickfixRowStatus(ctx, db.SetClickfixRowStatusParams{ID: id, Status: "active"}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "clickfix.connect", EntityType: "clickfix_connection", EntityID: &id,
			Changes: map[string]any{"organization": c.OrganizationName}}); err != nil {
			return err
		}
		out, err = state(ctx, q, c)
		return err
	})
	return out, err
}

// ownersChanged follows a change of all numbers of a connection.
func (s *Service) ownersChanged(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID) error {
	rows, err := q.ListClickfixNumbers(ctx, id)
	if err != nil {
		return err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.PhoneNumberID
	}
	return s.follow(ctx, tx, q, ids)
}

// follow drops the automatic replies of the side that may not answer on the
// numbers any more, one number after the other in a fixed order.
func (s *Service) follow(ctx context.Context, tx pgx.Tx, q *db.Queries, numbers []uuid.UUID) error {
	if s.o.OwnerChanged == nil {
		return nil
	}
	slices.SortFunc(numbers, func(a, b uuid.UUID) int { return bytes.Compare(a[:], b[:]) })
	for _, n := range numbers {
		if err := s.o.OwnerChanged(ctx, tx, q, n); err != nil {
			return err
		}
	}
	return nil
}

// lock takes the workspace's ClickFix lock until tx ends.
func lock(ctx context.Context, tx pgx.Tx) error {
	_, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('clickfix:' || $1::text, 0))`, tenant.ID(ctx).String())
	return err
}

// revokedData is the connection.revoked event.
type revokedData struct {
	ConnectionID uuid.UUID `json:"connection_id"`
	Reason       string    `json:"reason"`
}

// end takes a connection's access away in tx: the key dies and the numbers
// close at once. ClickFix is told by connection.revoked; the endpoint goes
// with the connection when that was delivered, a day later at the latest,
// or right here when no endpoint waits for it.
func (s *Service) end(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.ClickfixConnection, reason string) error {
	id := c.ConnectionID
	if _, err := q.RevokeClickfixConnection(ctx, db.RevokeClickfixConnectionParams{ConnectionID: id, Reason: reason,
		PurgeAfter: s.o.Now().Add(purgeAfter)}); err != nil {
		if isNoRows(err) {
			return nil // ended already
		}
		return err
	}
	if err := q.SetClickfixNumbersActive(ctx, db.SetClickfixNumbersActiveParams{ConnectionID: id, Active: false}); err != nil {
		return err
	}
	if err := s.ownersChanged(ctx, tx, q, id); err != nil {
		return err
	}
	if _, err := q.RevokeConnectionApiKeys(ctx, id); err != nil {
		return err
	}
	if err := q.SetClickfixRowStatus(ctx, db.SetClickfixRowStatusParams{ID: id, Status: "removing"}); err != nil {
		return err
	}
	if err := audit.Record(ctx, q, audit.Entry{Action: "clickfix.disconnect", EntityType: "clickfix_connection", EntityID: &id,
		Changes: map[string]any{"organization": c.OrganizationName, "reason": reason}}); err != nil {
		return err
	}
	told, err := webhooks.ConnectionEvent(ctx, tx, webhooks.TypeConnectionRevoked, id, revokedData{ConnectionID: id, Reason: reason})
	if err != nil || told {
		return err
	}
	_, err = q.DeleteClickfixConnection(ctx, id)
	return err
}

// EndOwn ends the calling key's connection at ClickFix's request. Nothing
// is sent: ClickFix knows.
func (s *Service) EndOwn(ctx context.Context, id uuid.UUID) error {
	mine, err := own(ctx)
	if err != nil {
		return err
	}
	if id != mine {
		return errNotFound
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := lock(ctx, tx); err != nil {
			return err
		}
		c, err := q.LockClickfixConnection(ctx, id)
		if err != nil {
			return err
		}
		if _, err := q.RevokeConnectionApiKeys(ctx, id); err != nil {
			return err
		}
		if _, err := q.DeleteClickfixConnection(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "clickfix.disconnect", EntityType: "clickfix_connection", EntityID: &id,
			Changes: map[string]any{"organization": c.OrganizationName, "reason": "clickfix"}})
	})
}

// Overview lists the active connections and the workspace's numbers.
func (s *Service) Overview(ctx context.Context) (api.ClickfixOverview, error) {
	out := api.ClickfixOverview{Connections: []api.ClickfixConnection{}}
	rows, err := s.q.ListClickfixConnections(ctx)
	if err != nil {
		return out, err
	}
	for _, c := range rows {
		v, err := toAPI(ctx, s.q, c)
		if err != nil {
			return out, err
		}
		out.Connections = append(out.Connections, v)
	}
	if out.Numbers, err = numbers(ctx, s.q); err != nil {
		return out, err
	}
	if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser {
		r, err := s.q.LatestClickfixRequest(ctx, p.ID)
		if err != nil && !isNoRows(err) {
			return out, err
		}
		if err == nil {
			out.WaitingRequest = &struct {
				Id               uuid.UUID `json:"id"`
				OrganizationName string    `json:"organization_name"`
			}{r.ID, r.OrganizationName}
		}
	}
	return out, nil
}

func numbers(ctx context.Context, q *db.Queries) ([]api.ClickfixNumber, error) {
	rows, err := q.ListClickfixPhoneNumbers(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.ClickfixNumber, 0, len(rows))
	for _, n := range rows {
		out = append(out, api.ClickfixNumber{Id: n.ID, DisplayPhoneNumber: n.DisplayPhoneNumber, VerifiedName: n.VerifiedName,
			InUse: n.ConnectionID != nil, ConnectionId: n.ConnectionID})
	}
	return out, nil
}

// choice is one opened number with the owners of its automatic replies.
type choice struct {
	ID          uuid.UUID `json:"id"`
	AIReplies   string    `json:"ai_replies"`
	Automations string    `json:"automations"`
}

// choices checks the numbers a member opened to connection except
// (uuid.Nil: a new one): the workspace's own, once each, and none open to
// another connection.
func choices(ctx context.Context, q *db.Queries, in []api.ClickfixNumberChoice, except uuid.UUID) ([]choice, error) {
	if len(in) == 0 {
		return nil, apperr.Validation("numbers", "Choose at least one number.")
	}
	rows, err := q.ListClickfixPhoneNumbers(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]choice, 0, len(in))
	for _, n := range in {
		i := slices.IndexFunc(rows, func(r db.ListClickfixPhoneNumbersRow) bool { return r.ID == n.Id })
		if i < 0 {
			return nil, apperr.Validation("numbers", "Unknown number.")
		}
		if slices.ContainsFunc(out, func(c choice) bool { return c.ID == n.Id }) {
			return nil, apperr.Validation("numbers", "A number is listed twice.")
		}
		if by := rows[i].ConnectionID; by != nil && *by != except {
			return nil, errNumberInUse
		}
		c := choice{ID: n.Id, AIReplies: Messora, Automations: Messora}
		if n.AiReplies != nil {
			c.AIReplies = string(*n.AiReplies)
		}
		if n.Automations != nil {
			c.Automations = string(*n.Automations)
		}
		out = append(out, c)
	}
	return out, nil
}

// Update replaces a connection's open numbers and the owners of their
// automatic replies.
func (s *Service) Update(ctx context.Context, id uuid.UUID, in api.UpdateClickfixConnectionRequest) (api.ClickfixConnection, error) {
	var out api.ClickfixConnection
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := lock(ctx, tx); err != nil {
			return err
		}
		c, err := q.LockClickfixConnection(ctx, id)
		if isNoRows(err) || err == nil && c.Status != "active" {
			return errNotFound
		}
		if err != nil {
			return err
		}
		want, err := choices(ctx, q, in.Numbers, id)
		if err != nil {
			return err
		}
		have, err := q.ListClickfixNumbers(ctx, id)
		if err != nil {
			return err
		}
		changed := len(want) != len(have)
		keep := make([]uuid.UUID, len(want))
		for i, w := range want {
			keep[i] = w.ID
			j := slices.IndexFunc(have, func(h db.ListClickfixNumbersRow) bool { return h.PhoneNumberID == w.ID })
			switch {
			case j < 0:
				changed = true
				err = q.InsertClickfixNumber(ctx, db.InsertClickfixNumberParams{ConnectionID: id, PhoneNumberID: w.ID, AiReplies: w.AIReplies,
					Automations: w.Automations, Active: true})
			case have[j].AiReplies != w.AIReplies || have[j].Automations != w.Automations:
				changed = true
				err = q.UpdateClickfixNumber(ctx, db.UpdateClickfixNumberParams{ConnectionID: id, PhoneNumberID: w.ID, AiReplies: w.AIReplies,
					Automations: w.Automations})
			}
			if violates(err, "clickfix_numbers_open_key") {
				return errNumberInUse
			}
			if err != nil {
				return err
			}
		}
		if changed {
			if err := q.DeleteClickfixNumbersExcept(ctx, db.DeleteClickfixNumbersExceptParams{ConnectionID: id, Keep: keep}); err != nil {
				return err
			}
			if c, err = q.BumpClickfixSettings(ctx, id); err != nil {
				return err
			}
			// Also of the numbers that left: Messora answers there again.
			for _, h := range have {
				if !slices.Contains(keep, h.PhoneNumberID) {
					keep = append(keep, h.PhoneNumberID)
				}
			}
			if err := s.follow(ctx, tx, q, keep); err != nil {
				return err
			}
			st, err := state(ctx, q, c)
			if err != nil {
				return err
			}
			if _, err := webhooks.ConnectionEvent(ctx, tx, webhooks.TypeConnectionUpdated, id, st); err != nil {
				return err
			}
			if err := audit.Record(ctx, q, audit.Entry{Action: "clickfix.update", EntityType: "clickfix_connection", EntityID: &id,
				Changes: map[string]any{"organization": c.OrganizationName, "numbers": want}}); err != nil {
				return err
			}
		}
		out, err = toAPI(ctx, q, c)
		return err
	})
	return out, err
}

// Disconnect ends a connection from the panel.
func (s *Service) Disconnect(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := lock(ctx, tx); err != nil {
			return err
		}
		c, err := q.LockClickfixConnection(ctx, id)
		if isNoRows(err) || err == nil && c.Status != "active" {
			return errNotFound
		}
		if err != nil {
			return err
		}
		return s.end(ctx, tx, q, c, reasonDisconnected)
	})
}

func (s *Service) endAll(ctx context.Context, tx pgx.Tx, reason string) error {
	if err := lock(ctx, tx); err != nil {
		return err
	}
	q := db.New(tx)
	rows, err := q.LockLiveClickfixConnections(ctx)
	if err != nil {
		return err
	}
	for _, c := range rows {
		if err := s.end(ctx, tx, q, c, reason); err != nil {
			return err
		}
	}
	return nil
}

// Extensions is the part of the market the module needs.
type Extensions interface {
	OnStateChange(key string, fn func(ctx context.Context, tx pgx.Tx, active bool) error)
}

// RegisterExtension ends every connection when the extension is removed.
func (s *Service) RegisterExtension(ext Extensions) {
	ext.OnStateChange(Key, func(ctx context.Context, tx pgx.Tx, active bool) error {
		if active {
			return nil
		}
		return s.endAll(ctx, tx, reasonUninstalled)
	})
}

// Tick ends what is over in the workspace.
func (s *Service) Tick(ctx context.Context) error {
	if _, err := s.q.DeleteOldClickfixRequests(ctx); err != nil {
		return err
	}
	ids, err := s.q.ListEndedClickfixConnections(ctx)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
			if _, err := q.RevokeConnectionApiKeys(ctx, id); err != nil {
				return err
			}
			_, err := q.DeleteClickfixConnection(ctx, id)
			return err
		}); err != nil {
			return err
		}
	}
	live, err := s.q.ListClickfixConnections(ctx)
	if err != nil || len(live) == 0 {
		return err
	}
	if ok, err := s.inPlan(ctx); err != nil || ok {
		return err
	}
	return s.tx(ctx, func(tx pgx.Tx, _ *db.Queries) error { return s.endAll(ctx, tx, reasonPlan) })
}
