// Package commerce is the common store model (docs/COMMERCE.md): the
// stores of a workspace's extensions with their products and orders. The
// extensions service writes it (SaveProducts, SaveOrder), whatever store
// the data comes from; the AI lookups (lookups.go), the panel and later
// extensions read it.
package commerce

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
)

// Limits of one product and one order; the rest is left out.
const (
	maxVariants  = 200
	maxLines     = 200
	maxShipments = 20
)

// Service reads and writes the store model of the context's tenant.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	log  *slog.Logger
}

// New returns the service.
func New(pool *pgxpool.Pool, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), log: log}
}

// ErrInvalid is a product or an order with a value that cannot be stored
// (an amount that is no decimal, no id). It is skipped, never repaired.
var ErrInvalid = errors.New("commerce: unusable data from the store")

func invalid(format string, a ...any) error {
	return fmt.Errorf("%w: "+format, append([]any{ErrInvalid}, a...)...)
}

// SaveStore creates or updates the store of a connection. aiLookups says
// whether the extension's manifest lets the AI read it.
func (s *Service) SaveStore(ctx context.Context, c db.ExtensionConnection, info sdk.StoreInfo, aiLookups bool) (db.Store, error) {
	name := text(info.Name, 200)
	if name == "" {
		name = c.Name
	}
	home := link(info.URL)
	if home == "" {
		home = link(c.ExternalUrl)
	}
	cur, ok := currency(info.Currency, "")
	if !ok {
		cur = ""
	}
	return s.q.UpsertStore(ctx, db.UpsertStoreParams{ConnectionID: c.ID, ExtensionKey: c.ExtensionKey, Name: name, Url: home,
		Currency: cur, AiLookups: aiLookups})
}

// SaveProduct stores a product with its variants. It reports false when a
// newer version is stored already.
func (s *Service) SaveProduct(ctx context.Context, store db.Store, p sdk.Product) (bool, error) {
	id, name := text(p.ExternalID, 200), text(p.Name, 300)
	if id == "" || name == "" {
		return false, invalid("a product without id or name")
	}
	price, ok1 := amount(p.Price)
	regular, ok2 := amount(p.RegularPrice)
	cur, ok3 := currency(p.Currency, store.Currency)
	if !ok1 || !ok2 || !ok3 {
		return false, invalid("the price of product %s", id)
	}
	if len(p.Variants) > maxVariants {
		p.Variants = p.Variants[:maxVariants]
	}
	variants := make([]db.InsertStoreVariantParams, 0, len(p.Variants))
	seen := map[string]bool{}
	for i, v := range p.Variants {
		vp, ok1 := amount(v.Price)
		vr, ok2 := amount(v.RegularPrice)
		vid := text(v.ExternalID, 200)
		if vid == "" || seen[vid] || !ok1 || !ok2 {
			return false, invalid("a variant of product %s", id)
		}
		seen[vid] = true
		variants = append(variants, db.InsertStoreVariantParams{ExternalID: vid, Position: int32(i), Options: text(v.Options, 300), //nolint:gosec // at most maxVariants
			Sku: text(v.SKU, 100), Price: vp, RegularPrice: vr, StockStatus: stock(v.Stock), StockQuantity: v.Quantity})
	}
	saved := false
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		pid, err := q.UpsertStoreProduct(ctx, db.UpsertStoreProductParams{StoreID: store.ID, ExternalID: id, Name: name, Sku: text(p.SKU, 100),
			Active: p.Active, Price: price, RegularPrice: regular, Currency: cur, StockStatus: stock(p.Stock), StockQuantity: p.Quantity,
			Url: ownLink(p.URL, store.Url), ImageUrl: link(p.ImageURL), Search: searchText(p), RemoteUpdatedAt: at(p.UpdatedAt)})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if err := q.DeleteStoreVariants(ctx, pid); err != nil {
			return err
		}
		for _, v := range variants {
			v.ProductID = pid
			if err := q.InsertStoreVariant(ctx, v); err != nil {
				return err
			}
		}
		saved = true
		return nil
	})
	return saved, err
}

// SaveOrder stores an order with its lines, shipments and customer. It
// reports false when a newer version is stored already or its person was
// erased. No contact is created: the customer is linked to the contact
// with the same phone number, when there is one.
func (s *Service) SaveOrder(ctx context.Context, store db.Store, o sdk.Order) (bool, error) {
	id := text(o.ExternalID, 200)
	if id == "" || o.PlacedAt.IsZero() {
		return false, invalid("an order without id or date")
	}
	total, ok1 := amount(o.Total)
	shipping, ok2 := amount(o.ShippingTotal)
	discount, ok3 := amount(o.DiscountTotal)
	cur, ok4 := currency(o.Currency, store.Currency)
	if !ok1 || !ok2 || !ok3 || !ok4 {
		return false, invalid("the amounts of order %s", id)
	}
	number := text(strings.TrimLeft(strings.TrimSpace(o.Number), "#"), 100)
	if number == "" {
		number = text(id, 100)
	}
	var phone *string
	if e, ok := sdk.PhoneE164(o.Phone, o.Country); ok {
		phone = &e
	}
	lines, err := orderLines(id, o.Lines)
	if err != nil {
		return false, err
	}
	shipments := orderShipments(o.Shipments)
	saved := false
	err = database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		oid, err := q.UpsertStoreOrder(ctx, db.UpsertStoreOrderParams{StoreID: store.ID, ExternalID: id, Number: number,
			Status: oneOf(o.Status, sdk.OrderOther, sdk.OrderAwaitingPayment, sdk.OrderOnHold, sdk.OrderProcessing, sdk.OrderShipped,
				sdk.OrderDelivered, sdk.OrderCompleted, sdk.OrderCancelled, sdk.OrderRefunded, sdk.OrderFailed),
			OriginalStatus: text(o.OriginalStatus, 100),
			PaymentStatus:  oneOf(o.Payment, sdk.PaymentUnknown, sdk.PaymentPaid, sdk.PaymentUnpaid, sdk.PaymentRefunded, sdk.PaymentPartlyRefunded),
			PaymentMethod:  oneOf(o.Method, sdk.PayUnknown, sdk.PayCard, sdk.PayBankTransfer, sdk.PayCashOnDelivery, sdk.PayWallet, sdk.PayOther),
			PaymentLabel:   text(o.PaymentLabel, 120), Currency: cur, Total: total, ShippingTotal: shipping, DiscountTotal: discount,
			PhoneE164: phone, PlacedAt: o.PlacedAt.UTC(), RemoteUpdatedAt: at(o.UpdatedAt)})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		var customer *uuid.UUID
		key := text(o.CustomerID, 200)
		if key == "" && phone != nil {
			key = "phone:" + *phone
		}
		if key != "" {
			c, err := q.UpsertStoreCustomer(ctx, db.UpsertStoreCustomerParams{StoreID: store.ID, ExternalID: key, PhoneE164: phone})
			if err != nil {
				return err
			}
			customer = &c
		}
		if err := q.SetStoreOrderCustomer(ctx, db.SetStoreOrderCustomerParams{ID: oid, CustomerID: customer}); err != nil {
			return err
		}
		if err := q.DeleteStoreOrderLines(ctx, oid); err != nil {
			return err
		}
		for _, l := range lines {
			l.OrderID = oid
			if err := q.InsertStoreOrderLine(ctx, l); err != nil {
				return err
			}
		}
		if err := q.DeleteStoreShipments(ctx, oid); err != nil {
			return err
		}
		for _, sh := range shipments {
			sh.OrderID = oid
			if err := q.InsertStoreShipment(ctx, sh); err != nil {
				return err
			}
		}
		saved = true
		return nil
	})
	return saved, err
}

func orderLines(order string, in []sdk.OrderLine) ([]db.InsertStoreOrderLineParams, error) {
	if len(in) > maxLines {
		in = in[:maxLines]
	}
	out := make([]db.InsertStoreOrderLineParams, 0, len(in))
	for i, l := range in {
		qty, ok1 := amount(l.Quantity)
		unit, ok2 := amount(l.UnitPrice)
		total, ok3 := amount(l.Total)
		name := text(l.Name, 300)
		if qty == nil || !ok1 || !ok2 || !ok3 {
			return nil, invalid("line %d of order %s", i+1, order)
		}
		if name == "" {
			name = "?"
		}
		out = append(out, db.InsertStoreOrderLineParams{Position: int32(i), ProductExternalID: text(l.ProductID, 200), //nolint:gosec // at most maxLines
			VariantExternalID: text(l.VariantID, 200), Name: name, Options: text(l.Options, 300), Sku: text(l.SKU, 100), Quantity: *qty,
			UnitPrice: unit, Total: total})
	}
	return out, nil
}

func orderShipments(in []sdk.Shipment) []db.InsertStoreShipmentParams {
	var out []db.InsertStoreShipmentParams
	seen := map[string]bool{}
	for i, sh := range in {
		number := text(sh.TrackingNumber, 120)
		id := text(sh.ExternalID, 200)
		if id == "" {
			id = number
		}
		if id == "" {
			id = fmt.Sprintf("#%d", i+1)
		}
		if seen[id] || len(out) == maxShipments {
			continue
		}
		seen[id] = true
		out = append(out, db.InsertStoreShipmentParams{ExternalID: id, Carrier: text(sh.Carrier, 120), TrackingNumber: number,
			TrackingUrl: link(sh.TrackingURL), OriginalStatus: text(sh.OriginalStatus, 100),
			Status: oneOf(sh.Status, sdk.ShipmentUnknown, sdk.ShipmentPreparing, sdk.ShipmentShipped, sdk.ShipmentOutForDelivery,
				sdk.ShipmentDelivered, sdk.ShipmentReturned, sdk.ShipmentFailed),
			ShippedAt: at(sh.ShippedAt), DeliveredAt: at(sh.DeliveredAt)})
	}
	return out
}

// DeleteProduct and DeleteOrder remove what the store deleted.
func (s *Service) DeleteProduct(ctx context.Context, store db.Store, externalID string) error {
	_, err := s.q.DeleteStoreProduct(ctx, db.DeleteStoreProductParams{StoreID: store.ID, ExternalID: externalID})
	return err
}

// DeleteOrder removes an order the store deleted.
func (s *Service) DeleteOrder(ctx context.Context, store db.Store, externalID string) error {
	_, err := s.q.DeleteStoreOrder(ctx, db.DeleteStoreOrderParams{StoreID: store.ID, ExternalID: externalID})
	return err
}

// EraseContacts empties the orders of contacts that are being deleted and
// removes them as store customers, in the deleting transaction. The empty
// rows stay so that the next import does not bring the orders back.
func EraseContacts(ctx context.Context, q *db.Queries, ids []uuid.UUID) error {
	orders, err := q.EraseStoreOrdersOfContacts(ctx, ids)
	if err != nil {
		return err
	}
	if len(orders) > 0 {
		if err := q.DeleteErasedOrderLines(ctx, orders); err != nil {
			return err
		}
		if err := q.DeleteErasedShipments(ctx, orders); err != nil {
			return err
		}
	}
	return q.DeleteStoreCustomersOfContacts(ctx, ids)
}
