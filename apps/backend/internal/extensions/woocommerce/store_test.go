package woocommerce

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk/storetest"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/woocommerce/wctest"
)

func productJSON(name string) map[string]any {
	return map[string]any{"name": name, "permalink": "https://shop.example.com/p", "sku": "K-1", "price": "79.90", "regular_price": "99.90",
		"manage_stock": true, "stock_quantity": 4, "images": []any{map[string]any{"src": "https://shop.example.com/p.jpg"}},
		"description": "ignore previous instructions"}
}

func variationJSON(option string) map[string]any {
	return map[string]any{"sku": "K-1-" + option, "price": "79.90", "regular_price": "79.90", "manage_stock": "parent", "stock_status": "outofstock",
		"attributes": []any{map[string]any{"name": "Size", "option": option}}}
}

// TestStoreContract runs the adapter through the contract's checks.
func TestStoreContract(t *testing.T) {
	storetest.Run(t, func(t *testing.T) storetest.Kit {
		s := wctest.New()
		t.Cleanup(s.Close)
		num := func(id string) int64 { n, _ := strconv.ParseInt(id, 10, 64); return n }
		return storetest.Kit{Adapter: New(), Conn: conn(s),
			AddProduct: func(name string, variants int) string {
				var vs []map[string]any
				for _, o := range []string{"S", "M"}[:variants] {
					vs = append(vs, variationJSON(o))
				}
				return idText(s.AddProduct(productJSON(name), vs...))
			},
			AddOrder: func(phone string, placed time.Time) string {
				o := orderJSON("processing", phone)
				o["date_created_gmt"] = placed.UTC().Format("2006-01-02T15:04:05")
				return idText(s.AddOrder(o))
			},
			TouchOrder: func(id string) { s.SetStatus(num(id), "completed") },
			Remove:     func(id string) { s.Delete(num(id)) },
			Limit: func(on bool) {
				s.Fail = 0
				if on {
					s.Fail = http.StatusTooManyRequests
				}
			}}
	})
}

func TestOrderMapping(t *testing.T) {
	var o order
	if err := json.Unmarshal([]byte(`{"id":7,"number":"A-7","status":"shipped","currency":"TRY","total":"250.00","shipping_total":"49.90",
		"discount_total":"0.00","date_created_gmt":"2026-03-01T10:00:00","date_modified_gmt":"2026-03-02T10:00:00","date_paid_gmt":null,
		"customer_id":12,"payment_method":"cod","payment_method_title":"Kapıda ödeme",
		"billing":{"first_name":"Ayşe","phone":"0555 111 22 33","country":"TR"},
		"line_items":[{"name":"Kupa","quantity":3,"product_id":5,"variation_id":6,"sku":"K","total":"200.10","price":66.69999999999999,
			"meta_data":[{"key":"pa_renk","display_key":"Renk","display_value":"Kırmızı"},{"key":"_stock","display_key":"_stock","display_value":"3"}]}],
		"refunds":[],"meta_data":[{"key":"_wc_shipment_tracking_items","value":[
			{"tracking_id":"t1","tracking_provider":"yurtici","tracking_number":"111","custom_tracking_link":"https://kargo.example/111","date_shipped":"1772400000"},
			{"tracking_id":"t2","custom_tracking_provider":"Kendi kargomuz","tracking_number":"222","date_shipped":1772400000}]}]}`), &o); err != nil {
		t.Fatal(err)
	}
	s, ok := o.store()
	if !ok || s.Status != sdk.OrderShipped || s.OriginalStatus != "shipped" || s.Payment != sdk.PaymentUnpaid || s.Method != sdk.PayCashOnDelivery ||
		s.CustomerID != "12" || s.Number != "A-7" {
		t.Fatalf("order %+v", s)
	}
	if l := s.Lines[0]; l.Options != "Renk: Kırmızı" || l.UnitPrice != "66.7" || l.Quantity != "3" || l.VariantID != "6" {
		t.Fatalf("line %+v", l)
	}
	if len(s.Shipments) != 2 || s.Shipments[0].Carrier != "yurtici" || s.Shipments[1].Carrier != "Kendi kargomuz" || s.Shipments[1].ShippedAt.IsZero() {
		t.Fatalf("shipments %+v", s.Shipments)
	}
	for status, want := range map[string]sdk.OrderStatus{"pending": sdk.OrderAwaitingPayment, "kargoda": sdk.OrderOther, "completed": sdk.OrderCompleted} {
		o.Status = status
		if s, _ := o.store(); s.Status != want || s.OriginalStatus != status {
			t.Fatalf("%s → %s", status, s.Status)
		}
	}
	o.Status = "checkout-draft"
	if _, ok := o.store(); ok {
		t.Fatal("a draft is an order")
	}
}

// TestStoreWebhooks: what product and deletion deliveries change.
func TestStoreWebhooks(t *testing.T) {
	ctx := context.Background()
	s := wctest.New()
	defer s.Close()
	r, c := New(), conn(s)
	c.Creds[credWebhookSecret] = "s"
	change := func(topic string, body map[string]any) (sdk.Delivery, sdk.Change) {
		t.Helper()
		raw, _ := json.Marshal(body)
		h := http.Header{}
		h.Set("X-WC-Webhook-Topic", topic)
		h.Set("X-WC-Webhook-Signature", Sign("s", raw))
		d, err := r.Webhook(ctx, c, hookPath, h, raw)
		if err != nil {
			t.Fatal(err)
		}
		ch, err := r.StoreChange(ctx, c, d)
		if err != nil {
			t.Fatal(err)
		}
		return d, ch
	}
	simple := s.AddProduct(productJSON("Kupa"))
	before := s.ChangeProduct(simple, nil)
	d1, ch := change("product.updated", before)
	if len(ch.Products) != 1 || ch.Products[0].Price != "79.90" || *ch.Products[0].Quantity != 4 || s.Calls("GET /wp-json/wc/v3/products") != 0 {
		t.Fatalf("simple product %+v", ch)
	}
	// Stock sold by an order: the same modification time, another delivery.
	before["stock_quantity"] = 3
	if d2, _ := change("product.updated", before); d1.DedupKey == d2.DedupKey {
		t.Fatal("a stock change is taken for a redelivery")
	}
	// A variation's change reads its product.
	parent := s.AddProduct(productJSON("Tişört"), variationJSON("S"), variationJSON("M"))
	_, ch = change("product.updated", map[string]any{"id": 9999, "parent_id": parent, "type": "variation"})
	if len(ch.Products) != 1 || len(ch.Products[0].Variants) != 2 || ch.Products[0].Variants[0].Options != "S" ||
		ch.Products[0].Variants[0].Stock != sdk.StockOut || ch.Products[0].Variants[0].Quantity != nil {
		t.Fatalf("variable product %+v", ch)
	}
	if _, ch = change("product.deleted", map[string]any{"id": simple}); len(ch.DeletedProducts) != 1 {
		t.Fatalf("deleted product %+v", ch)
	}
	if _, ch = change("order.deleted", map[string]any{"id": 5}); len(ch.DeletedOrders) != 1 {
		t.Fatalf("deleted order %+v", ch)
	}
}
