package commerce

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// The test console's store: two orders and two products that exist
// nowhere. Order 1001 and 1002 are the sample customer's; any other number
// is refused, like a real order of somebody else.

const sampleStore = "Sample Store"

func ptr[T any](v T) *T { return &v }

func sampleOrderViews(now time.Time) []orderView {
	return []orderView{
		{Number: "1002", Store: sampleStore, PlacedAt: stamp(now.AddDate(0, 0, -2)), Status: "shipped", StoreStatus: "shipped", Total: "649.8",
			Currency: "TRY", Products: 2, PaymentStatus: "paid", PaymentMethod: "card", PaymentLabel: "Credit card", ShippingTotal: "49.9",
			Lines: []lineView{{Name: "Sample Mug", Options: "Blue", Quantity: "2", Total: "399.9"}, {Name: "Sample T-Shirt", Options: "Black / M", Quantity: "1", Total: "200"}},
			Shipments: []shipmentView{{Carrier: "Sample Cargo", TrackingNumber: "TEST123456", TrackingURL: "https://example.com/track/TEST123456",
				Status: "shipped", ShippedAt: stamp(now.AddDate(0, 0, -1))}}, ShipmentsKnown: ptr(true), AsOf: stamp(now)},
		{Number: "1001", Store: sampleStore, PlacedAt: stamp(now.AddDate(0, 0, -30)), Status: "completed", StoreStatus: "completed", Total: "199.95",
			Currency: "TRY", Products: 1, PaymentStatus: "paid", PaymentMethod: "bank_transfer", PaymentLabel: "Bank transfer",
			Lines: []lineView{{Name: "Sample Mug", Options: "White", Quantity: "1", Total: "199.95"}}, ShipmentsKnown: ptr(false), AsOf: stamp(now)},
	}
}

func sampleProductViews(now time.Time) []productView {
	return []productView{
		{ID: "00000000-0000-4000-8000-000000000001", Name: "Sample Mug", Store: sampleStore, SKU: "MUG", Price: "199.95", Currency: "TRY",
			Stock: "in_stock", Quantity: ptr(int64(24)), URL: "https://example.com/sample-mug", AsOf: stamp(now), Variants: []variantView{
				{Options: "White", SKU: "MUG-W", Price: "199.95", Stock: "in_stock", Quantity: ptr(int64(24))},
				{Options: "Blue", SKU: "MUG-B", Price: "199.95", Stock: "out_of_stock", Quantity: ptr(int64(0))}}},
		{ID: "00000000-0000-4000-8000-000000000002", Name: "Sample T-Shirt", Store: sampleStore, SKU: "TSHIRT", Price: "200", RegularPrice: "250",
			Currency: "TRY", Stock: "in_stock", URL: "https://example.com/sample-t-shirt", AsOf: stamp(now), Variants: []variantView{
				{Options: "Black / M", SKU: "TSHIRT-BM", Price: "200", RegularPrice: "250", Stock: "in_stock", Quantity: ptr(int64(7))},
				{Options: "Black / L", SKU: "TSHIRT-BL", Price: "200", RegularPrice: "250", Stock: "backorder"}}},
	}
}

func sampleOrders(context.Context, ai.LookupScope, json.RawMessage) (ai.LookupAnswer, error) {
	all := sampleOrderViews(time.Now())
	for i := range all {
		o := all[i]
		all[i] = orderView{Number: o.Number, Store: o.Store, PlacedAt: o.PlacedAt, Status: o.Status, StoreStatus: o.StoreStatus, Total: o.Total,
			Currency: o.Currency, Products: o.Products, AsOf: o.AsOf}
	}
	return ai.LookupAnswer{Status: ai.LookupFound, Count: len(all), Data: map[string]any{"orders": all}, Note: noteOrders}, nil
}

func sampleOrder(_ context.Context, _ ai.LookupScope, args json.RawMessage) (ai.LookupAnswer, error) {
	var in struct {
		Number string `json:"order_number"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return ai.LookupAnswer{}, err
	}
	for _, o := range sampleOrderViews(time.Now()) {
		if o.Number == strings.TrimLeft(strings.TrimSpace(in.Number), "# ") {
			return ai.LookupAnswer{Status: ai.LookupFound, Count: 1, Data: map[string]any{"order": o}, Note: noteOrder}, nil
		}
	}
	return refused(), nil
}

// sampleProducts finds both products whatever is searched: the console
// shows how the AI uses an answer, not a search.
func sampleProducts(context.Context, ai.LookupScope, json.RawMessage) (ai.LookupAnswer, error) {
	all := sampleProductViews(time.Now())
	for i := range all {
		all[i].VariantCount, all[i].Variants = int64(len(all[i].Variants)), nil
	}
	return ai.LookupAnswer{Status: ai.LookupFound, Count: len(all), Data: map[string]any{"products": all}, Note: noteProducts}, nil
}

func sampleProduct(_ context.Context, _ ai.LookupScope, args json.RawMessage) (ai.LookupAnswer, error) {
	var in struct {
		ID string `json:"product_id"`
	}
	if err := json.Unmarshal(args, &in); err != nil {
		return ai.LookupAnswer{}, err
	}
	for _, p := range sampleProductViews(time.Now()) {
		if p.ID == in.ID {
			return ai.LookupAnswer{Status: ai.LookupFound, Count: 1, Data: map[string]any{"product": p}}, nil
		}
	}
	return ai.LookupAnswer{Status: ai.LookupNotFound, Note: "Unknown product_id. Use search_products first."}, nil
}
