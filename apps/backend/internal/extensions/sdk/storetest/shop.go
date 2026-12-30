package storetest

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// Shop is a fake store and its adapter in one, unlike WooCommerce on
// purpose: ids are words, amounts are cents, statuses are numbers, lists
// are continued with a token, order numbers are not ids, there are no
// webhooks and a national phone number comes without a country.
type Shop struct {
	mu       sync.Mutex
	seq      int
	items    []shopItem
	purchase []shopPurchase
	limited  bool
	// Fail is what every read answers, nil for none.
	Fail error
	// Reads counts the pages and orders read.
	Reads int
}

type shopItem struct {
	seq     int
	id      string
	title   string
	cents   int64
	left    int64
	sizes   []string
	changed time.Time
}

type shopPurchase struct {
	seq     int
	id      string
	code    string
	state   int
	cents   int64
	phone   string
	placed  time.Time
	changed time.Time
	parcel  string
	item    string
}

func cents(n int64) string { return fmt.Sprintf("%d.%02d", n/100, n%100) }

// AddItem adds a product; sizes are its variants.
func (s *Shop) AddItem(title string, price, left int64, sizes ...string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.seq++
	id := "item-" + strconv.Itoa(s.seq)
	s.items = append(s.items, shopItem{s.seq, id, title, price, left, sizes, time.Now().UTC()})
	return id
}

// Buy adds an order and returns its id and its number.
func (s *Shop) Buy(phone, item string, price int64, placed time.Time) (id, code string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.seq++
	id, code = "buy-"+strconv.Itoa(s.seq), "TR"+strconv.Itoa(5000+s.seq)
	s.purchase = append(s.purchase, shopPurchase{seq: s.seq, id: id, code: code, state: 10, cents: price, phone: phone,
		placed: placed.UTC(), changed: time.Now().UTC(), item: item})
	return id, code
}

// Send ships an order.
func (s *Shop) Send(id, parcel string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.purchase {
		if s.purchase[i].id == id {
			s.purchase[i].state, s.purchase[i].parcel, s.purchase[i].changed = 20, parcel, time.Now().UTC()
		}
	}
}

// Remove deletes an order or a product.
func (s *Shop) Remove(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.items = slices.DeleteFunc(s.items, func(i shopItem) bool { return i.id == id })
	s.purchase = slices.DeleteFunc(s.purchase, func(p shopPurchase) bool { return p.id == id })
}

// Limit switches the shop's rate limit on.
func (s *Shop) Limit(on bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.limited = on
}

// SetFail sets what every read answers.
func (s *Shop) SetFail(err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.Fail = err
}

func (s *Shop) enter() error {
	s.Reads++
	if s.limited {
		e := sdk.Errorf(sdk.CodeRateLimited, false, "slow down")
		e.RetryAfter = 2 * time.Minute
		return e
	}
	return s.Fail
}

// StoreInfo implements sdk.StoreAdapter.
func (s *Shop) StoreInfo(_ context.Context, c *sdk.Conn) (sdk.StoreInfo, error) {
	return sdk.StoreInfo{Name: "Token shop", URL: c.ExternalURL, Currency: "EUR"}, nil
}

// StorePage implements sdk.StoreAdapter; the token names the last object
// given.
func (s *Shop) StorePage(_ context.Context, _ *sdk.Conn, r sdk.PageRequest) (sdk.Page, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.enter(); err != nil {
		return sdk.Page{}, err
	}
	after := 0
	if r.Cursor != "" {
		n, err := strconv.Atoi(strings.TrimPrefix(r.Cursor, "token:"))
		if err != nil {
			return sdk.Page{}, sdk.Errorf(sdk.CodeInvalid, true, "unknown token")
		}
		after = n
	}
	page := sdk.Page{Requests: 1}
	full := func(seq int) bool {
		if len(page.Products)+len(page.Orders) < r.Limit {
			return false
		}
		page.Next = "token:" + strconv.Itoa(seq)
		return true
	}
	last := after
	if r.Resource == sdk.ResourceProducts {
		for _, i := range s.items {
			if i.seq <= after || i.changed.Before(r.Since) {
				continue
			}
			if full(last) {
				break
			}
			page.Products, last = append(page.Products, i.product()), i.seq
		}
		return page, nil
	}
	for _, p := range s.purchase {
		if p.seq <= after || p.changed.Before(r.Since) || p.placed.Before(r.From) {
			continue
		}
		if full(last) {
			break
		}
		page.Orders, last = append(page.Orders, p.order()), p.seq
	}
	return page, nil
}

func (i shopItem) product() sdk.Product {
	p := sdk.Product{ExternalID: i.id, Name: i.title, Active: true, Price: cents(i.cents), Stock: sdk.StockIn, Quantity: &i.left, UpdatedAt: i.changed}
	if i.left == 0 {
		p.Stock = sdk.StockOut
	}
	for _, size := range i.sizes {
		p.Variants = append(p.Variants, sdk.Variant{ExternalID: i.id + "/" + size, Options: size, Price: cents(i.cents), Stock: p.Stock})
	}
	return p
}

func (p shopPurchase) order() sdk.Order {
	o := sdk.Order{ExternalID: p.id, Number: p.code, OriginalStatus: strconv.Itoa(p.state), Status: sdk.OrderProcessing, Payment: sdk.PaymentUnpaid,
		Method: sdk.PayCashOnDelivery, Total: cents(p.cents), Phone: p.phone, Country: "TR", PlacedAt: p.placed, UpdatedAt: p.changed,
		Lines: []sdk.OrderLine{{Name: p.item, Quantity: "1", Total: cents(p.cents)}}}
	if p.state == 20 {
		o.Status = sdk.OrderShipped
		o.Shipments = []sdk.Shipment{{Carrier: "Test Kargo", TrackingNumber: p.parcel, Status: sdk.ShipmentShipped}}
	}
	return o
}

// StoreOrder implements sdk.StoreAdapter.
func (s *Shop) StoreOrder(_ context.Context, _ *sdk.Conn, ref sdk.OrderRef) (sdk.Order, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.enter(); err != nil {
		return sdk.Order{}, err
	}
	for _, p := range s.purchase {
		if (ref.ExternalID != "" && p.id == ref.ExternalID) || (ref.ExternalID == "" && p.code == ref.Number) {
			return p.order(), nil
		}
	}
	return sdk.Order{}, sdk.ErrNotFound
}

// StoreChange implements sdk.StoreAdapter: the shop has no webhooks.
func (s *Shop) StoreChange(context.Context, *sdk.Conn, sdk.Delivery) (sdk.Change, error) {
	return sdk.Change{}, nil
}

// ShopKey is the extension the shop stands in for in tests.
const ShopKey = "test-shop"

// The rest of sdk.Runtime: a connection that needs nothing.

// Key implements sdk.Runtime.
func (*Shop) Key() string { return ShopKey }

// Connect implements sdk.Runtime.
func (*Shop) Connect(context.Context, *sdk.Conn, sdk.Host) (sdk.Setup, error) {
	return sdk.Setup{}, nil
}

// Probe implements sdk.Runtime.
func (*Shop) Probe(context.Context, *sdk.Conn) error { return nil }

// Disconnect implements sdk.Runtime.
func (*Shop) Disconnect(context.Context, *sdk.Conn) error { return nil }

// Callback implements sdk.Runtime.
func (*Shop) Callback(context.Context, *sdk.Conn, *http.Request, []byte) (map[string]string, error) {
	return nil, sdk.ErrIgnore
}

// Webhook implements sdk.Runtime.
func (*Shop) Webhook(context.Context, *sdk.Conn, string, http.Header, []byte) (sdk.Delivery, error) {
	return sdk.Delivery{}, sdk.ErrIgnore
}

// Process implements sdk.Runtime.
func (*Shop) Process(context.Context, *sdk.Conn, sdk.Host, sdk.Delivery) error { return sdk.ErrIgnore }

// Action implements sdk.Runtime.
func (*Shop) Action(context.Context, *sdk.Conn, sdk.Host, sdk.Action) (map[string]any, error) {
	return nil, sdk.Errorf(sdk.CodeInvalid, true, "no actions")
}

// Task implements sdk.Runtime.
func (*Shop) Task(context.Context, *sdk.Conn, sdk.Host, string, map[string]string) error { return nil }

// ShopManifest is the manifest of the shop's extension.
func ShopManifest() json.RawMessage {
	return json.RawMessage(`{"key":"test-shop","permissions":["stores.write"],"limits":{"requests_per_minute":600},
		"contributes":{"store":{"resources":["products","orders"],"ai_lookups":true}},
		"connection":{"auth":"api_key","multiple":true,"fields":[{"key":"token","type":"secret"}]}}`)
}

var (
	_ sdk.Runtime      = (*Shop)(nil)
	_ sdk.StoreAdapter = (*Shop)(nil)
)
