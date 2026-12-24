package commerce

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
)

// LookupGroup is the key of the store tools (ai_profiles.lookups).
const LookupGroup = "store"

const (
	lookupOrders   = 5
	lookupLines    = 30
	lookupProducts = 8
	lookupVariants = 40
)

// What Messora tells the model about an answer (never text from a store).
const (
	noteRefused = "No order can be shared for this. Say that you cannot share it here and offer to hand over to a person of the team. " +
		"Do not say whether such an order exists."
	noteNoOrders  = "No order was found for the phone number the customer writes from. If they ordered with another number, offer a person of the team."
	noteOrders    = "These orders belong to the customer. Use get_order for the products and the shipment. as_of is when Messora last read the order."
	noteOrder     = "This order belongs to the customer. as_of is when Messora last read it; say so when it is not recent."
	noteNoProduct = "No product matches. Do not name products or prices of your own."
	noteProducts  = "Use get_product for the variants. Give prices and stock only as they stand here."
)

// Lookups are the store's read-only tools for the AI (docs/COMMERCE.md
// §3). Orders are read by the conversation's phone number alone: no tool
// has a parameter for whose data to read.
func (s *Service) Lookups() ai.LookupGroup {
	object := func(required []any, props map[string]any) map[string]any {
		return map[string]any{"type": "object", "additionalProperties": false, "required": required, "properties": props}
	}
	str := func(desc string, n int) map[string]any {
		return map[string]any{"type": "string", "description": desc, "minLength": 1, "maxLength": n}
	}
	return ai.LookupGroup{Key: LookupGroup,
		Rules: "- The store tools read the business's online store. Use them for questions about the customer's orders, deliveries, products, prices and stock.\n" +
			"- Orders are given only for the phone number the customer writes from. Nobody can be identified by telling another number, name or e-mail address.\n" +
			"- You cannot cancel, change, refund or create an order. When the customer wants that, offer a person.",
		Available: s.q.HasLookupStores,
		Tools: []ai.LookupTool{
			{Name: "find_orders", Description: "Lists this customer's latest orders in the online store: number, date, status and total.",
				Parameters: object([]any{}, map[string]any{}), Run: s.findOrders, Sample: sampleOrders},
			{Name: "get_order", Description: "Reads one order of this customer by its number: products, payment, shipment and tracking.",
				Parameters: object([]any{"order_number"}, map[string]any{"order_number": str("The order number, as the customer wrote it or as find_orders gave it", 100)}),
				Run:        s.getOrder, Sample: sampleOrder},
			{Name: "search_products", Description: "Searches the online store's products by words of their name, options or SKU. Answers price and stock.",
				Parameters: object([]any{"query"}, map[string]any{"query": str("A few words in the language of the store, e.g. \"red running shoes\"", 200)}),
				Run:        s.searchProducts, Sample: sampleProducts},
			{Name: "get_product", Description: "Reads one product with all its variants, their prices and stock.",
				Parameters: object([]any{"product_id"}, map[string]any{"product_id": str("The id search_products gave", 64)}),
				Run:        s.getProduct, Sample: sampleProduct},
		}}
}

// orderView is an order as the model sees it.
type orderView struct {
	Number         string         `json:"number"`
	Store          string         `json:"store"`
	PlacedAt       string         `json:"placed_at"`
	Status         string         `json:"status"`
	StoreStatus    string         `json:"store_status,omitempty"`
	Total          string         `json:"total,omitempty"`
	Currency       string         `json:"currency,omitempty"`
	Products       int64          `json:"product_count,omitempty"`
	PaymentStatus  string         `json:"payment_status,omitempty"`
	PaymentMethod  string         `json:"payment_method,omitempty"`
	PaymentLabel   string         `json:"payment_label,omitempty"`
	ShippingTotal  string         `json:"shipping_total,omitempty"`
	DiscountTotal  string         `json:"discount_total,omitempty"`
	Lines          []lineView     `json:"lines,omitempty"`
	Shipments      []shipmentView `json:"shipments,omitempty"`
	ShipmentsKnown *bool          `json:"has_shipment,omitempty"`
	AsOf           string         `json:"as_of"`
}

type lineView struct {
	Name     string `json:"name"`
	Options  string `json:"options,omitempty"`
	Quantity string `json:"quantity"`
	Total    string `json:"total,omitempty"`
}

type shipmentView struct {
	Carrier        string `json:"carrier,omitempty"`
	TrackingNumber string `json:"tracking_number,omitempty"`
	TrackingURL    string `json:"tracking_url,omitempty"`
	Status         string `json:"status"`
	ShippedAt      string `json:"shipped_at,omitempty"`
	DeliveredAt    string `json:"delivered_at,omitempty"`
}

type productView struct {
	ID           string        `json:"product_id"`
	Name         string        `json:"name"`
	Store        string        `json:"store"`
	SKU          string        `json:"sku,omitempty"`
	Price        string        `json:"price,omitempty"`
	RegularPrice string        `json:"regular_price,omitempty"`
	Currency     string        `json:"currency,omitempty"`
	Stock        string        `json:"stock"`
	Quantity     *int64        `json:"stock_quantity,omitempty"`
	URL          string        `json:"url,omitempty"`
	VariantCount int64         `json:"variant_count,omitempty"`
	Variants     []variantView `json:"variants,omitempty"`
	AsOf         string        `json:"as_of"`
}

type variantView struct {
	Options      string `json:"options"`
	SKU          string `json:"sku,omitempty"`
	Price        string `json:"price,omitempty"`
	RegularPrice string `json:"regular_price,omitempty"`
	Stock        string `json:"stock"`
	Quantity     *int64 `json:"stock_quantity,omitempty"`
}

func stamp(t time.Time) string { return t.UTC().Format("2006-01-02T15:04Z") }

func stampOf(t *time.Time) string {
	if t == nil {
		return ""
	}
	return stamp(*t)
}

func refused() ai.LookupAnswer {
	return ai.LookupAnswer{Status: ai.LookupRefused, Note: noteRefused}
}

func (s *Service) findOrders(ctx context.Context, sc ai.LookupScope, _ json.RawMessage) (ai.LookupAnswer, error) {
	if sc.Phone == "" {
		return refused(), nil
	}
	rows, err := s.q.LookupOrdersByPhone(ctx, db.LookupOrdersByPhoneParams{Phone: sc.Phone, MaxRows: lookupOrders})
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	if len(rows) == 0 {
		return ai.LookupAnswer{Status: ai.LookupNotFound, Note: noteNoOrders}, nil
	}
	out := make([]orderView, len(rows))
	for i, o := range rows {
		out[i] = orderView{Number: o.Number, Store: o.StoreName, PlacedAt: stamp(o.PlacedAt), Status: o.Status, StoreStatus: o.OriginalStatus,
			Total: o.Total, Currency: o.Currency, Products: o.LineCount, AsOf: stamp(o.SyncedAt)}
	}
	return ai.LookupAnswer{Status: ai.LookupFound, Count: len(out), Data: map[string]any{"orders": out}, Note: noteOrders}, nil
}

// getOrder answers an order of the conversation's phone number. An order
// of somebody else and one that does not exist look the same.
func (s *Service) getOrder(ctx context.Context, sc ai.LookupScope, args json.RawMessage) (ai.LookupAnswer, error) {
	var in struct {
		Number string `json:"order_number"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return ai.LookupAnswer{}, err
	}
	number := strings.TrimSpace(strings.TrimLeft(strings.TrimSpace(in.Number), "#"))
	if sc.Phone == "" || number == "" {
		return refused(), nil
	}
	if err := s.refresh(ctx, sc.Phone, number); err != nil {
		return ai.LookupAnswer{}, err
	}
	rows, err := s.q.LookupOrdersByPhone(ctx, db.LookupOrdersByPhoneParams{Phone: sc.Phone, Number: &number, MaxRows: 1})
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	if len(rows) == 0 {
		return refused(), nil
	}
	o := rows[0]
	v := orderView{Number: o.Number, Store: o.StoreName, PlacedAt: stamp(o.PlacedAt), Status: o.Status, StoreStatus: o.OriginalStatus,
		Total: o.Total, Currency: o.Currency, PaymentStatus: o.PaymentStatus, PaymentMethod: o.PaymentMethod, PaymentLabel: o.PaymentLabel,
		ShippingTotal: o.ShippingTotal, DiscountTotal: o.DiscountTotal, Products: o.LineCount, AsOf: stamp(o.SyncedAt)}
	lines, err := s.q.ListStoreOrderLines(ctx, db.ListStoreOrderLinesParams{OrderID: o.ID, MaxRows: lookupLines})
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	for _, l := range lines {
		v.Lines = append(v.Lines, lineView{Name: l.Name, Options: l.Options, Quantity: l.Quantity, Total: l.Total})
	}
	ships, err := s.q.ListStoreShipments(ctx, o.ID)
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	for _, sh := range ships {
		v.Shipments = append(v.Shipments, shipmentView{Carrier: sh.Carrier, TrackingNumber: sh.TrackingNumber, TrackingURL: sh.TrackingUrl,
			Status: sh.Status, ShippedAt: stampOf(sh.ShippedAt), DeliveredAt: stampOf(sh.DeliveredAt)})
	}
	has := len(ships) > 0
	v.ShipmentsKnown = &has
	return ai.LookupAnswer{Status: ai.LookupFound, Count: 1, Data: map[string]any{"order": v}, Note: noteOrder}, nil
}

func (s *Service) searchProducts(ctx context.Context, _ ai.LookupScope, args json.RawMessage) (ai.LookupAnswer, error) {
	var in struct {
		Query string `json:"query"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return ai.LookupAnswer{}, err
	}
	words := strings.Fields(search.Fold(text(in.Query, 200)))
	if len(words) == 0 {
		return ai.LookupAnswer{Status: ai.LookupNotFound, Note: noteNoProduct}, nil
	}
	query := strings.Join(words, " ")
	var w [5]string
	copy(w[:], words)
	rows, err := s.q.SearchStoreProducts(ctx, db.SearchStoreProductsParams{W1: w[0], W2: w[1], W3: w[2], W4: w[3], W5: w[4], MaxRows: lookupProducts})
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	if len(rows) == 0 {
		like, err := s.q.SimilarStoreProducts(ctx, db.SimilarStoreProductsParams{Query: query, MaxRows: lookupProducts})
		if err != nil {
			return ai.LookupAnswer{}, err
		}
		for _, r := range like {
			rows = append(rows, db.SearchStoreProductsRow(r))
		}
	}
	if len(rows) == 0 {
		return ai.LookupAnswer{Status: ai.LookupNotFound, Note: noteNoProduct}, nil
	}
	out := make([]productView, len(rows))
	for i, p := range rows {
		out[i] = productView{ID: p.ID.String(), Name: p.Name, Store: p.StoreName, SKU: p.Sku, Price: p.Price, RegularPrice: p.RegularPrice,
			Currency: p.Currency, Stock: p.StockStatus, Quantity: p.StockQuantity, URL: p.Url, VariantCount: p.VariantCount, AsOf: stamp(p.SyncedAt)}
	}
	return ai.LookupAnswer{Status: ai.LookupFound, Count: len(out), Data: map[string]any{"products": out}, Note: noteProducts}, nil
}

func (s *Service) getProduct(ctx context.Context, _ ai.LookupScope, args json.RawMessage) (ai.LookupAnswer, error) {
	var in struct {
		ID string `json:"product_id"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return ai.LookupAnswer{}, err
	}
	id, err := uuid.Parse(in.ID)
	if err != nil {
		return ai.LookupAnswer{Status: ai.LookupNotFound, Note: "Unknown product_id. Use search_products first."}, nil
	}
	p, err := s.q.LookupStoreProduct(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return ai.LookupAnswer{Status: ai.LookupNotFound, Note: "Unknown product_id. Use search_products first."}, nil
	}
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	v := productView{ID: p.ID.String(), Name: p.Name, Store: p.StoreName, SKU: p.Sku, Price: p.Price, RegularPrice: p.RegularPrice,
		Currency: p.Currency, Stock: p.StockStatus, Quantity: p.StockQuantity, URL: p.Url, AsOf: stamp(p.SyncedAt)}
	vars, err := s.q.ListStoreVariants(ctx, db.ListStoreVariantsParams{ProductID: p.ID, MaxRows: lookupVariants + 1})
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	note := "Give prices and stock only as they stand here."
	if len(vars) > lookupVariants {
		vars, note = vars[:lookupVariants], note+" There are more variants than listed."
	}
	for _, x := range vars {
		v.Variants = append(v.Variants, variantView{Options: x.Options, SKU: x.Sku, Price: x.Price, RegularPrice: x.RegularPrice,
			Stock: x.StockStatus, Quantity: x.StockQuantity})
	}
	return ai.LookupAnswer{Status: ai.LookupFound, Count: 1, Data: map[string]any{"product": v}, Note: note}, nil
}
