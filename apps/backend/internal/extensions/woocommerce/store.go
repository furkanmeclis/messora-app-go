package woocommerce

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// The store adapter (docs/COMMERCE.md §2): WooCommerce's products and
// orders as the common store model has them.

// Fields asked of the store: nothing else of an order (names, addresses,
// notes) is sent to Messora by the import.
const (
	orderFields = "id,number,status,currency,total,shipping_total,discount_total,date_created_gmt,date_modified_gmt,date_paid_gmt," +
		"customer_id,payment_method,payment_method_title,billing.phone,billing.country,line_items,refunds,meta_data"
	productFields = "id,name,type,status,catalog_visibility,permalink,sku,price,regular_price,manage_stock,stock_quantity,stock_status," +
		"images,variations,date_modified_gmt"
	variationFields = "id,sku,status,price,regular_price,manage_stock,stock_quantity,stock_status,attributes"
)

// Bounds of one page: products with variations take a request each.
const (
	maxVariationReads = 20
	maxVariationPages = 2
)

// wcTime reads WooCommerce's GMT times ("2026-01-31T09:30:00").
func wcTime(s string) time.Time {
	t, err := time.Parse("2006-01-02T15:04:05", s)
	if err != nil {
		return time.Time{}
	}
	return t.UTC()
}

func idText(id int64) string {
	if id <= 0 {
		return ""
	}
	return strconv.FormatInt(id, 10)
}

// orderStatuses are WooCommerce's own statuses and the usual ones of
// shipping plugins.
var orderStatuses = map[string]sdk.OrderStatus{
	"pending": sdk.OrderAwaitingPayment, "checkout-draft": sdk.OrderAwaitingPayment, "on-hold": sdk.OrderOnHold,
	"processing": sdk.OrderProcessing, "completed": sdk.OrderCompleted, "cancelled": sdk.OrderCancelled, "refunded": sdk.OrderRefunded,
	"failed": sdk.OrderFailed, "shipped": sdk.OrderShipped, "delivered": sdk.OrderDelivered,
}

// paymentMethods are the gateway ids whose kind is known.
var paymentMethods = map[string]sdk.PaymentMethod{
	"cod": sdk.PayCashOnDelivery, "bacs": sdk.PayBankTransfer, "stripe": sdk.PayCard, "woocommerce_payments": sdk.PayCard,
	"iyzico": sdk.PayCard, "paytr": sdk.PayCard, "paytrcheckout": sdk.PayCard, "paypal": sdk.PayWallet, "ppcp-gateway": sdk.PayWallet,
	"cheque": sdk.PayOther,
}

// store is the order as the common model has it; false for a draft that
// is no order yet.
func (o order) store() (sdk.Order, bool) {
	placed := wcTime(o.DateCreatedGMT)
	if o.ID <= 0 || placed.IsZero() || o.Status == "checkout-draft" || o.Status == "auto-draft" {
		return sdk.Order{}, false
	}
	out := sdk.Order{ExternalID: idText(o.ID), Number: o.Number, OriginalStatus: o.Status, PaymentLabel: o.PaymentTitle, Currency: o.Currency,
		Total: o.Total, ShippingTotal: o.ShippingTotal, DiscountTotal: o.DiscountTotal, Phone: o.Billing.Phone, Country: o.Billing.Country,
		CustomerID: idText(o.CustomerID), PlacedAt: placed, UpdatedAt: wcTime(o.DateModifiedGMT),
		Status: cmp.Or(orderStatuses[o.Status], sdk.OrderOther), Payment: o.payment(), Method: sdk.PayUnknown}
	if o.PaymentMethod != "" {
		out.Method = cmp.Or(paymentMethods[o.PaymentMethod], sdk.PayOther)
	}
	for _, li := range o.LineItems {
		l := sdk.OrderLine{ProductID: idText(li.ProductID), VariantID: idText(li.VariationID), Name: li.Name, SKU: li.SKU,
			Quantity: strconv.FormatFloat(li.Quantity, 'f', -1, 64), Total: li.Total}
		if p, err := strconv.ParseFloat(li.Price.String(), 64); err == nil {
			// The API gives the unit price as a number, sometimes with the
			// noise of a division; four decimals are the model's.
			l.UnitPrice = strings.TrimSuffix(strings.TrimRight(strconv.FormatFloat(p, 'f', 4, 64), "0"), ".")
		}
		if li.VariationID > 0 {
			var opts []string
			for _, m := range li.MetaData {
				var v string
				if strings.HasPrefix(m.Key, "_") || json.Unmarshal(m.DisplayValue, &v) != nil || v == "" {
					continue
				}
				opts = append(opts, m.DisplayKey+": "+v)
			}
			l.Options = strings.Join(opts, " / ")
		}
		out.Lines = append(out.Lines, l)
	}
	out.Shipments = o.shipments()
	return out, true
}

func (o order) payment() sdk.PaymentStatus {
	// Cash on delivery is paid when the order is completed.
	toCollect := o.PaymentMethod == "cod" && o.Status != "completed"
	switch {
	case o.Status == "refunded":
		return sdk.PaymentRefunded
	case len(o.Refunds) > 0:
		return sdk.PaymentPartlyRefunded
	case o.DatePaidGMT != "" && !toCollect:
		return sdk.PaymentPaid
	case unpaid(o.Status), toCollect:
		return sdk.PaymentUnpaid
	}
	return sdk.PaymentUnknown
}

// shipments reads the order meta of the shipment tracking plugins.
func (o order) shipments() []sdk.Shipment {
	for _, m := range o.MetaData {
		if m.Key != "_wc_shipment_tracking_items" {
			continue
		}
		var items []struct {
			ID          string          `json:"tracking_id"`
			Number      string          `json:"tracking_number"`
			Provider    string          `json:"tracking_provider"`
			Custom      string          `json:"custom_tracking_provider"`
			Link        string          `json:"custom_tracking_link"`
			Formatted   string          `json:"formatted_tracking_link"`
			DateShipped json.RawMessage `json:"date_shipped"`
		}
		if json.Unmarshal(m.Value, &items) != nil {
			return nil
		}
		var out []sdk.Shipment
		for _, it := range items {
			sh := sdk.Shipment{ExternalID: it.ID, Carrier: cmp.Or(it.Custom, it.Provider), TrackingNumber: it.Number,
				TrackingURL: cmp.Or(it.Link, it.Formatted), Status: sdk.ShipmentShipped}
			if n, err := strconv.ParseInt(strings.Trim(string(it.DateShipped), `"`), 10, 64); err == nil && n > 0 {
				sh.ShippedAt = time.Unix(n, 0).UTC()
			}
			if o.Status == "delivered" {
				sh.Status = sdk.ShipmentDelivered
			}
			out = append(out, sh)
		}
		return out
	}
	return nil
}

// product is the part of a WooCommerce product Messora reads.
type product struct {
	ID              int64           `json:"id"`
	ParentID        int64           `json:"parent_id"`
	Name            string          `json:"name"`
	Type            string          `json:"type"`
	Status          string          `json:"status"`
	Visibility      string          `json:"catalog_visibility"`
	Permalink       string          `json:"permalink"`
	SKU             string          `json:"sku"`
	Price           string          `json:"price"`
	RegularPrice    string          `json:"regular_price"`
	ManageStock     any             `json:"manage_stock"` // a variation may say "parent"
	StockQuantity   *float64        `json:"stock_quantity"`
	StockStatus     string          `json:"stock_status"`
	DateModifiedGMT string          `json:"date_modified_gmt"`
	Variations      json.RawMessage `json:"variations"`
	Images          []struct {
		Src string `json:"src"`
	} `json:"images"`
	Attributes []struct {
		Option string `json:"option"`
	} `json:"attributes"`
}

func (p product) variable() bool { return p.Type == "variable" || p.Type == "variable-subscription" }

func (p product) stock() (sdk.StockStatus, *int64) {
	var qty *int64
	if on, ok := p.ManageStock.(bool); ok && on && p.StockQuantity != nil {
		n := int64(*p.StockQuantity)
		qty = &n
	}
	switch p.StockStatus {
	case "instock":
		return sdk.StockIn, qty
	case "outofstock":
		return sdk.StockOut, qty
	case "onbackorder":
		return sdk.StockBackorder, qty
	}
	return sdk.StockUnknown, qty
}

// listPrice is the price before a discount, "" when there is none.
func (p product) listPrice() string {
	if p.RegularPrice == p.Price {
		return ""
	}
	return p.RegularPrice
}

func (p product) store(variations []product) sdk.Product {
	out := sdk.Product{ExternalID: idText(p.ID), Name: p.Name, SKU: p.SKU, Active: p.Status == "publish" && p.Visibility != "hidden",
		Price: p.Price, RegularPrice: p.listPrice(), URL: p.Permalink, UpdatedAt: wcTime(p.DateModifiedGMT)}
	out.Stock, out.Quantity = p.stock()
	if len(p.Images) > 0 {
		out.ImageURL = p.Images[0].Src
	}
	for _, v := range variations {
		if v.Status != "" && v.Status != "publish" {
			continue
		}
		var opts []string
		for _, a := range v.Attributes {
			if a.Option != "" {
				opts = append(opts, a.Option)
			}
		}
		sv := sdk.Variant{ExternalID: idText(v.ID), Options: strings.Join(opts, " / "), SKU: v.SKU, Price: v.Price, RegularPrice: v.listPrice()}
		sv.Stock, sv.Quantity = v.stock()
		out.Variants = append(out.Variants, sv)
	}
	return out
}

// withVariations reads a product's variations, when it has some, and
// reports the requests it took.
func withVariations(ctx context.Context, cl *client, p product) (sdk.Product, int, error) {
	if !p.variable() {
		return p.store(nil), 0, nil
	}
	var all []product
	n := 0
	for page := 1; page <= maxVariationPages; page++ {
		var got []product
		n++
		err := cl.do(ctx, http.MethodGet, idPath("/products", p.ID)+"/variations",
			url.Values{"per_page": {"100"}, "page": {strconv.Itoa(page)}, "_fields": {variationFields}}, nil, &got)
		if isNotFound(err) {
			break // deleted meanwhile
		}
		if err != nil {
			return sdk.Product{}, n, err
		}
		all = append(all, got...)
		if len(got) < 100 {
			break
		}
	}
	return p.store(all), n, nil
}

// StoreInfo implements sdk.StoreAdapter. A key that may not read the
// settings leaves the currency open; orders carry their own.
func (*Runtime) StoreInfo(ctx context.Context, c *sdk.Conn) (sdk.StoreInfo, error) {
	cl, err := newClient(c)
	if err != nil {
		return sdk.StoreInfo{}, err
	}
	info := sdk.StoreInfo{Name: c.Name, URL: c.ExternalURL}
	var set struct {
		Value string `json:"value"`
	}
	err = cl.do(ctx, http.MethodGet, "/settings/general/woocommerce_currency", nil, nil, &set)
	if code := sdk.CodeOf(err); err != nil && !isNotFound(err) && code != sdk.CodeForbidden && code != sdk.CodeAuth {
		return info, err
	}
	info.Currency = set.Value
	return info, nil
}

// position is the cursor of a list: how many items were read and the id
// of the last one.
type position struct {
	offset int
	last   int64
}

func readPosition(cursor string) (position, error) {
	if cursor == "" {
		return position{}, nil
	}
	a, b, _ := strings.Cut(cursor, ".")
	off, err1 := strconv.Atoi(a)
	last, err2 := strconv.ParseInt(b, 10, 64)
	if err1 != nil || err2 != nil || off < 1 || last < 1 {
		return position{}, sdk.Errorf(sdk.CodeInvalid, true, "bad cursor")
	}
	return position{off, last}, nil
}

func (p position) String() string { return fmt.Sprintf("%d.%d", p.offset, p.last) }

// listAfter reads the items after pos, ordered by id. WooCommerce has no
// "after this id": the read starts at the last item seen, and steps back
// when the list got shorter meanwhile, so that no item is left out. first
// is the offset of the first returned item.
func listAfter[T any](ctx context.Context, cl *client, path string, q url.Values, pos position, limit int, id func(T) int64) (items []T, first int, more bool, requests int, err error) {
	q.Set("orderby", "id")
	q.Set("order", "asc")
	q.Set("per_page", strconv.Itoa(limit))
	offset := max(pos.offset-1, 0)
	for {
		q.Set("offset", strconv.Itoa(offset))
		var got []T
		requests++
		if err := cl.do(ctx, http.MethodGet, path, q, nil, &got); err != nil {
			return nil, 0, false, requests, asRemote(err)
		}
		if offset > 0 && (len(got) == 0 || id(got[0]) > pos.last) {
			offset = max(offset-limit, 0)
			continue
		}
		more = len(got) == limit
		n := 0
		for n < len(got) && id(got[n]) <= pos.last {
			n++
		}
		if n == len(got) && more {
			// Only known items: older ones came into the list.
			offset += limit - 1
			continue
		}
		return got[n:], offset + n, more, requests, nil
	}
}

// StorePage implements sdk.StoreAdapter.
func (*Runtime) StorePage(ctx context.Context, c *sdk.Conn, r sdk.PageRequest) (sdk.Page, error) {
	cl, err := newClient(c)
	if err != nil {
		return sdk.Page{}, err
	}
	pos, err := readPosition(r.Cursor)
	if err != nil {
		return sdk.Page{}, err
	}
	limit := min(max(r.Limit, 2), 100)
	q := url.Values{"status": {"any"}}
	if !r.Since.IsZero() {
		q.Set("modified_after", r.Since.UTC().Format("2006-01-02T15:04:05"))
		q.Set("dates_are_gmt", "true")
	}
	var page sdk.Page
	if r.Resource == sdk.ResourceOrders {
		if !r.From.IsZero() {
			q.Set("after", r.From.UTC().Format("2006-01-02T15:04:05"))
			q.Set("dates_are_gmt", "true")
		}
		q.Set("_fields", orderFields)
		got, first, more, n, err := listAfter(ctx, cl, "/orders", q, pos, limit, func(o order) int64 { return o.ID })
		if err != nil {
			return page, err
		}
		page.Requests = n
		for _, o := range got {
			if so, ok := o.store(); ok {
				page.Orders = append(page.Orders, so)
			}
		}
		if more {
			page.Next = position{first + len(got), got[len(got)-1].ID}.String()
		}
		return page, nil
	}
	q.Set("_fields", productFields)
	got, first, more, n, err := listAfter(ctx, cl, "/products", q, pos, limit, func(p product) int64 { return p.ID })
	if err != nil {
		return page, err
	}
	page.Requests = n
	reads := 0
	for i, p := range got {
		sp, n, err := withVariations(ctx, cl, p)
		if err != nil {
			return page, err
		}
		page.Products = append(page.Products, sp)
		page.Requests += n
		reads += n
		if last := i == len(got)-1; (last && more) || (!last && reads >= maxVariationReads) {
			page.Next = position{first + i + 1, p.ID}.String()
			break
		}
	}
	return page, nil
}

// StoreOrder implements sdk.StoreAdapter. An order number is the id
// unless a plugin numbers orders its own way; then the search finds it.
func (*Runtime) StoreOrder(ctx context.Context, c *sdk.Conn, ref sdk.OrderRef) (sdk.Order, error) {
	cl, err := newClient(c)
	if err != nil {
		return sdk.Order{}, err
	}
	fields := url.Values{"_fields": {orderFields}}
	id, err := strconv.ParseInt(cmp.Or(ref.ExternalID, ref.Number), 10, 64)
	if err == nil && id > 0 {
		var o order
		err := cl.do(ctx, http.MethodGet, idPath("/orders", id), fields, nil, &o)
		if err != nil && !isNotFound(err) {
			return sdk.Order{}, err
		}
		if err == nil && o.Status != "trash" && (ref.ExternalID != "" || strings.EqualFold(o.Number, ref.Number)) {
			if so, ok := o.store(); ok {
				return so, nil
			}
		}
	}
	if ref.ExternalID != "" || ref.Number == "" {
		return sdk.Order{}, sdk.ErrNotFound
	}
	fields.Set("search", ref.Number)
	fields.Set("per_page", "10")
	var got []order
	if err := cl.do(ctx, http.MethodGet, "/orders", fields, nil, &got); err != nil {
		return sdk.Order{}, asRemote(err)
	}
	for _, o := range got {
		if strings.EqualFold(strings.TrimLeft(o.Number, "#"), ref.Number) {
			if so, ok := o.store(); ok {
				return so, nil
			}
		}
	}
	return sdk.Order{}, sdk.ErrNotFound
}

// storePayload is what a delivery about a product or a deletion keeps.
type storePayload struct {
	ID int64 `json:"id"`
	// Read: the product has variations, which the webhook does not carry.
	Read    bool         `json:"read,omitempty"`
	Product *sdk.Product `json:"product,omitempty"`
}

// storeDelivery names a webhook about a product or a deletion. Stock sold
// by an order does not change a product's modification time, so the body
// itself is a part of the key.
func storeDelivery(topic string, body []byte) (sdk.Delivery, error) {
	var p product
	if err := json.Unmarshal(body, &p); err != nil || p.ID <= 0 {
		return sdk.Delivery{}, sdk.ErrIgnore
	}
	keep := storePayload{ID: p.ID}
	if !strings.HasSuffix(topic, ".deleted") {
		switch {
		case p.Type == "variation" && p.ParentID > 0:
			keep.ID, keep.Read = p.ParentID, true
		case p.variable():
			keep.Read = true
		default:
			sp := p.store(nil)
			keep.Product = &sp
		}
	}
	payload, err := json.Marshal(keep)
	if err != nil {
		return sdk.Delivery{}, err
	}
	sum := sha256.Sum256(body)
	return sdk.Delivery{Topic: topic, DedupKey: dedup(fmt.Sprintf("%s:%d:%s:%x", topic, p.ID, p.DateModifiedGMT, sum[:8])), Payload: payload}, nil
}

// StoreChange implements sdk.StoreAdapter.
func (*Runtime) StoreChange(ctx context.Context, c *sdk.Conn, d sdk.Delivery) (sdk.Change, error) {
	switch d.Topic {
	case "order.created", "order.updated":
		var o compactOrder
		if err := json.Unmarshal(d.Payload, &o); err != nil {
			return sdk.Change{}, sdk.Errorf(sdk.CodeInvalid, true, "bad order")
		}
		if o.Store == nil {
			return sdk.Change{}, nil
		}
		return sdk.Change{Orders: []sdk.Order{*o.Store}}, nil
	case "order.deleted", "product.deleted", "product.created", "product.updated":
	default:
		return sdk.Change{}, nil
	}
	var p storePayload
	if err := json.Unmarshal(d.Payload, &p); err != nil || p.ID <= 0 {
		return sdk.Change{}, sdk.Errorf(sdk.CodeInvalid, true, "bad payload")
	}
	switch {
	case d.Topic == "order.deleted":
		return sdk.Change{DeletedOrders: []string{idText(p.ID)}}, nil
	case d.Topic == "product.deleted":
		return sdk.Change{DeletedProducts: []string{idText(p.ID)}}, nil
	case p.Product != nil:
		return sdk.Change{Products: []sdk.Product{*p.Product}}, nil
	}
	cl, err := newClient(c)
	if err != nil {
		return sdk.Change{}, err
	}
	var got product
	err = cl.do(ctx, http.MethodGet, idPath("/products", p.ID), url.Values{"_fields": {productFields}}, nil, &got)
	if isNotFound(err) {
		return sdk.Change{DeletedProducts: []string{idText(p.ID)}}, nil
	}
	if err != nil {
		return sdk.Change{}, err
	}
	sp, _, err := withVariations(ctx, cl, got)
	if err != nil {
		return sdk.Change{}, err
	}
	return sdk.Change{Products: []sdk.Product{sp}}, nil
}

var _ sdk.StoreAdapter = (*Runtime)(nil)
