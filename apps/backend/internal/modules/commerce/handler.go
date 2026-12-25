package commerce

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// panelOrders is how many orders stand beside a conversation.
const panelOrders = 20

// Handler serves the store endpoints. contact returns the contact of a
// conversation the caller may read, else a not-found error.
type Handler struct {
	svc     *Service
	contact func(ctx context.Context, p *principal.Principal, conversation uuid.UUID) (uuid.UUID, error)
	log     *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, contact func(ctx context.Context, p *principal.Principal, conversation uuid.UUID) (uuid.UUID, error), log *slog.Logger) *Handler {
	return &Handler{svc: svc, contact: contact, log: log}
}

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

// Stores returns the connected stores; id narrows to one.
func (s *Service) Stores(ctx context.Context, id *uuid.UUID) ([]api.Store, error) {
	rows, err := s.q.ListStoresForPanel(ctx, id)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.Store.ID
	}
	syncs, err := s.q.ListStoreSyncs(ctx, ids)
	if err != nil {
		return nil, err
	}
	by := map[uuid.UUID][]db.StoreSync{}
	for _, y := range syncs {
		by[y.StoreID] = append(by[y.StoreID], y)
	}
	out := make([]api.Store, len(rows))
	for i, r := range rows {
		out[i] = storeToAPI(r, by[r.Store.ID])
	}
	return out, nil
}

// Store returns one store.
func (s *Service) Store(ctx context.Context, id uuid.UUID) (api.Store, error) {
	list, err := s.Stores(ctx, &id)
	if err != nil {
		return api.Store{}, err
	}
	if len(list) == 0 {
		return api.Store{}, apperr.NotFound("Store not found.")
	}
	return list[0], nil
}

// RequestSync has the extensions service read the whole store again.
func (s *Service) RequestSync(ctx context.Context, id uuid.UUID) (api.Store, error) {
	st, err := s.Store(ctx, id)
	if err != nil {
		return st, err
	}
	if st.State == api.StoreStatePaused || st.ConnectionError != "" {
		return st, apperr.Conflict("STORE_NOT_CONNECTED", "The store's connection is not active. Check the connection first.")
	}
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		if _, err := db.New(tx).RequestStoreSync(ctx, id); err != nil {
			return err
		}
		_, err := outbox.Write(ctx, tx, outbox.TaskTopic(connect.TypeStoreSync), connect.ConnectionTask{ConnectionID: st.ConnectionId}, 0)
		return err
	})
	if err != nil {
		return st, err
	}
	return s.Store(ctx, id)
}

func syncState(y db.StoreSync) api.StoreSyncState {
	switch {
	case y.Failures > 0:
		return api.StoreSyncStateFailing
	case y.RunStartedAt != nil:
		return api.StoreSyncStateRunning
	case y.LastSuccessAt == nil || y.FullRequested:
		return api.StoreSyncStateWaiting
	default:
		return api.StoreSyncStateOk
	}
}

func storeToAPI(r db.ListStoresForPanelRow, syncs []db.StoreSync) api.Store {
	st := r.Store
	out := api.Store{Id: st.ID, ExtensionKey: st.ExtensionKey, ConnectionId: st.ConnectionID, Name: st.Name, Url: st.Url, Currency: st.Currency,
		AiLookups: st.AiLookups, ProductCount: r.Products, OrderCount: r.Orders, CreatedAt: st.CreatedAt, Syncs: make([]api.StoreSync, len(syncs))}
	failing := r.ConnectionStatus == connect.StatusFailing
	if failing {
		out.ConnectionError = r.ConnectionError
	}
	first, running := false, false
	for i, y := range syncs {
		state := syncState(y)
		failing = failing || state == api.StoreSyncStateFailing
		first = first || y.LastFullAt == nil
		running = running || state == api.StoreSyncStateRunning || state == api.StoreSyncStateWaiting
		out.Syncs[i] = api.StoreSync{Resource: api.StoreSyncResource(y.Resource), State: state, Mode: api.StoreSyncMode(y.Mode), Items: y.Items,
			Skipped: y.Skipped, RunStartedAt: y.RunStartedAt, LastSuccessAt: y.LastSuccessAt, LastFullAt: y.LastFullAt, NextRunAt: y.NextRunAt,
			ErrorCode: y.ErrorCode, ErrorMessage: y.ErrorMessage}
	}
	active := r.ConnectionStatus == connect.StatusActive || r.ConnectionStatus == connect.StatusFailing
	switch {
	case r.InstallationStatus != "active" || !active:
		out.State = api.StoreStatePaused
	case failing:
		out.State = api.StoreStateFailing
	case first:
		out.State = api.StoreStateImporting
	case running:
		out.State = api.StoreStateSyncing
	default:
		out.State = api.StoreStateOk
	}
	return out
}

// ContactOrders returns a contact's latest orders for the team.
func (s *Service) ContactOrders(ctx context.Context, contact uuid.UUID) ([]api.StoreOrder, error) {
	rows, err := s.q.ListContactOrders(ctx, db.ListContactOrdersParams{ContactID: contact, MaxRows: panelOrders})
	if err != nil || len(rows) == 0 {
		return []api.StoreOrder{}, err
	}
	out := make([]api.StoreOrder, len(rows))
	ids := make([]uuid.UUID, len(rows))
	at := make(map[uuid.UUID]*api.StoreOrder, len(rows))
	for i, o := range rows {
		ids[i] = o.ID
		out[i] = api.StoreOrder{Id: o.ID, StoreId: o.StoreID, StoreName: o.StoreName, Number: o.Number, Status: api.StoreOrderStatus(o.Status),
			OriginalStatus: o.OriginalStatus, PaymentStatus: api.StoreOrderPaymentStatus(o.PaymentStatus),
			PaymentMethod: api.StoreOrderPaymentMethod(o.PaymentMethod), PaymentLabel: o.PaymentLabel, Currency: o.Currency, Total: o.Total,
			ShippingTotal: o.ShippingTotal, DiscountTotal: o.DiscountTotal, PlacedAt: o.PlacedAt, SyncedAt: o.SyncedAt,
			Lines: []api.StoreOrderLine{}, Shipments: []api.StoreShipment{}}
		at[o.ID] = &out[i]
	}
	lines, err := s.q.ListLinesOfOrders(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, l := range lines {
		o := at[l.OrderID]
		o.Lines = append(o.Lines, api.StoreOrderLine{Name: l.Name, Options: l.Options, Sku: l.Sku, Quantity: l.Quantity, UnitPrice: l.UnitPrice, Total: l.Total})
	}
	shipments, err := s.q.ListShipmentsOfOrders(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, x := range shipments {
		o := at[x.OrderID]
		o.Shipments = append(o.Shipments, api.StoreShipment{Carrier: x.Carrier, TrackingNumber: x.TrackingNumber, TrackingUrl: x.TrackingUrl,
			Status: api.StoreShipmentStatus(x.Status), OriginalStatus: x.OriginalStatus, ShippedAt: x.ShippedAt, DeliveredAt: x.DeliveredAt})
	}
	return out, nil
}

// ListStores implements api.ServerInterface.
func (h *Handler) ListStores(w http.ResponseWriter, r *http.Request) {
	out, err := h.svc.Stores(r.Context(), nil)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetStore implements api.ServerInterface.
func (h *Handler) GetStore(w http.ResponseWriter, r *http.Request, id api.StoreId) {
	out, err := h.svc.Store(r.Context(), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// SyncStore implements api.ServerInterface.
func (h *Handler) SyncStore(w http.ResponseWriter, r *http.Request, id api.StoreId) {
	out, err := h.svc.RequestSync(r.Context(), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusAccepted, out)
}

// ListConversationOrders implements api.ServerInterface.
func (h *Handler) ListConversationOrders(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	contact, err := h.contact(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	connected, err := h.svc.q.HasStores(r.Context())
	if err != nil {
		h.fail(w, r, err)
		return
	}
	orders, err := h.svc.ContactOrders(r.Context(), contact)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.CustomerOrders{Connected: connected, Orders: orders})
}
