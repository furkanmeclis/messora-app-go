package extensions

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The contact card (docs/EXTENSIONS.md §6 contact_cards, §13.8): a
// contact's record in a connected system, beside the conversation. The API
// shows the stored copy and asks messora-extensions for a newer one; it
// never calls the third party itself.
const (
	// PermCardsWrite is what running a card's actions needs.
	PermCardsWrite = "contact_cards.write"

	cardWait  = 5 * time.Second
	cardPoll  = 150 * time.Millisecond
	cardFresh = time.Minute
	cardForce = 5 * time.Second
)

// Cards are the contact's cards in l; write: with the actions.
func (s *Service) Cards(ctx context.Context, contact uuid.UUID, l string, write bool) ([]api.ContactCard, error) {
	l = lang(l)
	conns, err := s.cards(ctx, s.q)
	if err != nil {
		return nil, err
	}
	out := make([]api.ContactCard, 0, len(conns))
	if len(conns) == 0 {
		return out, nil
	}
	states, err := s.q.ContactCardStates(ctx, contact)
	if err != nil {
		return nil, err
	}
	all, err := s.q.ListAllExtensionConnections(ctx)
	if err != nil {
		return nil, err
	}
	live, err := s.liveOptions(ctx, all)
	if err != nil {
		return nil, err
	}
	for _, cc := range conns {
		c := api.ContactCard{ConnectionId: cc.row.ID, Extension: cc.row.ExtensionKey, Name: cc.row.Name, Label: cc.v.text(l, cc.card.Label),
			ConnectionStatus: api.ExtensionConnectionStatus(cc.row.Status), ConnectionError: cc.row.ErrorCode,
			Fields: []api.ContactCardField{}, Actions: []api.ContactCardAction{}}
		if icon := s.currentIcon(ctx, s.q, cc.row.ExtensionKey, cc.v.row.Icon); icon != "" {
			c.IconSvg = &icon
		}
		got, err := s.q.GetExtensionContact(ctx, db.GetExtensionContactParams{ConnectionID: cc.row.ID, ContactID: contact})
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if err == nil {
			at := got.SyncedAt
			c.SyncedAt, c.Found, c.Ambiguous, c.Url = &at, got.ExternalID != "", got.Ambiguous, got.ExternalUrl
			if c.Found {
				c.Fields = cardFields(cc, l, got.Card)
			}
		}
		for _, st := range states {
			if st.ConnectionID != cc.row.ID || (c.SyncedAt != nil && c.SyncedAt.After(st.QueuedAt)) {
				continue
			}
			switch {
			case st.Status == connect.OperationFailed:
				code := st.ErrorCode
				c.RefreshError = &code
			case st.Status == connect.OperationPending && time.Since(st.QueuedAt) >= cardWait:
				code := "timeout"
				c.RefreshError = &code
			}
		}
		if write {
			points := func(ids ...string) []registry.Point {
				var ps []registry.Point
				for _, id := range ids {
					if p, ok := cc.points.Action(id); ok {
						ps = append(ps, p)
					}
				}
				return ps
			}
			c.Actions = cardActions(cc.v, l, points(cc.card.Actions...), live[cc.row.ExtensionKey])
			if create := cardActions(cc.v, l, points(cc.card.Create), live[cc.row.ExtensionKey]); len(create) == 1 {
				c.Create = &create[0]
			}
		}
		out = append(out, c)
	}
	return out, nil
}

func cardFields(cc cardConnection, l string, raw []byte) []api.ContactCardField {
	values := map[string]sdk.CardValue{}
	_ = json.Unmarshal(raw, &values)
	out := []api.ContactCardField{}
	for _, f := range cc.card.Fields {
		v, ok := values[f.Key]
		if !ok {
			continue
		}
		typ := f.Type
		if typ == "" {
			typ = "text"
		}
		x := api.ContactCardField{Key: f.Key, Type: api.ContactCardFieldType(typ), Label: cc.v.text(l, f.Label), Value: v.Text(), At: v.At}
		if typ == "money" {
			x.Value = v.Value
			if v.Label != "" {
				x.Detail = &v.Label
			}
			if v.Currency != "" {
				x.Currency = &v.Currency
			}
		}
		out = append(out, x)
	}
	return out
}

// RefreshCards has the contact's old cards read again and waits for them up
// to cardWait. force asks again for all but the ones read just now.
func (s *Service) RefreshCards(ctx context.Context, contact uuid.UUID, force bool) error {
	conns, err := s.cards(ctx, s.q)
	if err != nil {
		return err
	}
	old := cardFresh
	if force {
		old = cardForce
	}
	var ids []uuid.UUID
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		for _, cc := range conns {
			if cc.row.Status == connect.StatusConnecting || cc.row.ErrorCode == sdk.CodeRevoked {
				continue
			}
			got, err := q.GetExtensionContact(ctx, db.GetExtensionContactParams{ConnectionID: cc.row.ID, ContactID: contact})
			if err == nil && time.Since(got.SyncedAt) < old {
				continue
			}
			if err != nil && !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
			id, err := queueRefresh(ctx, tx, q, cc.row.ID, contact)
			if errors.Is(err, pgx.ErrNoRows) {
				continue // done between the two reads
			}
			if err != nil {
				return err
			}
			ids = append(ids, id)
		}
		return nil
	})
	if err != nil {
		return err
	}
	return s.waitFor(ctx, ids)
}

// waitFor waits until the operations have ended, at most cardWait.
func (s *Service) waitFor(ctx context.Context, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	end := time.NewTimer(cardWait)
	defer end.Stop()
	poll := time.NewTicker(cardPoll)
	defer poll.Stop()
	for {
		n, err := s.q.CountPendingExtensionOperations(ctx, ids)
		if err != nil || n == 0 {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-end.C:
			return nil
		case <-poll.C:
		}
	}
}

// CardAction runs one of the card's actions for the contact.
func (s *Service) CardAction(ctx context.Context, contact, connection uuid.UUID, action string, params map[string]string) (api.ExtensionOperation, error) {
	conns, err := s.cards(ctx, s.q)
	if err != nil {
		return api.ExtensionOperation{}, err
	}
	i := slices.IndexFunc(conns, func(c cardConnection) bool { return c.row.ID == connection })
	if i < 0 {
		return api.ExtensionOperation{}, apperr.NotFound("Connection not found.")
	}
	cc := conns[i]
	p, ok := cc.points.Action(action)
	if !ok || (action != cc.card.Create && !slices.Contains(cc.card.Actions, action)) {
		return api.ExtensionOperation{}, apperr.Validation("action", "The card has no such action.")
	}
	if err := checkParams(p, params, "params", true, true); err != nil {
		return api.ExtensionOperation{}, err
	}
	var op db.ExtensionOperation
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		var err error
		op, err = connect.QueueOperation(ctx, tx, q, db.InsertExtensionOperationParams{ConnectionID: connection, Action: action,
			Source: connect.SourceMember, UserID: memberID(principal.From(ctx)), ContactID: &contact}, params, nil)
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "extension.card_action", EntityType: "contact", EntityID: &contact,
			Changes: map[string]any{"extension": cc.row.ExtensionKey, "action": action}})
	})
	if err != nil {
		return api.ExtensionOperation{}, err
	}
	if err := s.waitFor(ctx, []uuid.UUID{op.ID}); err != nil {
		return api.ExtensionOperation{}, err
	}
	if op, err = s.q.GetExtensionOperation(ctx, op.ID); err != nil {
		return api.ExtensionOperation{}, err
	}
	return operationToAPI(op), nil
}

func operationToAPI(op db.ExtensionOperation) api.ExtensionOperation {
	out := api.ExtensionOperation{Id: op.ID, Status: api.ExtensionLogStatus(op.Status)}
	if op.ErrorCode != "" && op.Status != connect.OperationDone {
		out.ErrorCode, out.Error = &op.ErrorCode, &op.Error
	}
	return out
}

func (h *Handler) writeCards(w http.ResponseWriter, r *http.Request, contact uuid.UUID, l *api.Locale) {
	out, err := h.svc.Cards(r.Context(), contact, h.langOf(r, l), principal.From(r.Context()).Has(PermCardsWrite))
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListContactCards implements api.ServerInterface.
func (h *Handler) ListContactCards(w http.ResponseWriter, r *http.Request, id api.ConversationId, p api.ListContactCardsParams) {
	contact, err := h.contact(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.writeCards(w, r, contact, p.Lang)
}

// RefreshContactCards implements api.ServerInterface.
func (h *Handler) RefreshContactCards(w http.ResponseWriter, r *http.Request, id api.ConversationId, p api.RefreshContactCardsParams) {
	var req api.RefreshContactCardsRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	contact, err := h.contact(r.Context(), principal.From(r.Context()), id)
	if err == nil {
		err = h.svc.RefreshCards(r.Context(), contact, req.Force != nil && *req.Force)
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	h.writeCards(w, r, contact, p.Lang)
}

// RunContactCardAction implements api.ServerInterface.
func (h *Handler) RunContactCardAction(w http.ResponseWriter, r *http.Request, id api.ConversationId, connection uuid.UUID) {
	var req api.ContactCardActionRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	contact, err := h.contact(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.CardAction(r.Context(), contact, connection, req.Action, req.Params)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}
