package sdk

import (
	"context"
	"errors"
	"time"
)

// The store adapter contract (docs/COMMERCE.md §2): an extension that
// connects stores implements StoreAdapter next to Runtime and translates
// the store's products and orders into the types below. The extensions
// service does the rest: it asks for pages, keeps the cursor and the rate
// limit, checks and stores what it gets, and answers live lookups.

// Resources of a store.
const (
	ResourceProducts = "products"
	ResourceOrders   = "orders"
)

// OrderStatus is a normalised order status.
type OrderStatus string

// Order statuses. An unknown one is OrderOther, never a guess.
const (
	OrderAwaitingPayment OrderStatus = "awaiting_payment"
	OrderOnHold          OrderStatus = "on_hold"
	OrderProcessing      OrderStatus = "processing"
	OrderShipped         OrderStatus = "shipped"
	OrderDelivered       OrderStatus = "delivered"
	OrderCompleted       OrderStatus = "completed"
	OrderCancelled       OrderStatus = "cancelled"
	OrderRefunded        OrderStatus = "refunded"
	OrderFailed          OrderStatus = "failed"
	OrderOther           OrderStatus = "other"
)

// PaymentStatus is a normalised payment status.
type PaymentStatus string

// Payment statuses.
const (
	PaymentPaid           PaymentStatus = "paid"
	PaymentUnpaid         PaymentStatus = "unpaid"
	PaymentRefunded       PaymentStatus = "refunded"
	PaymentPartlyRefunded PaymentStatus = "partly_refunded"
	PaymentUnknown        PaymentStatus = "unknown"
)

// PaymentMethod is a normalised payment method.
type PaymentMethod string

// Payment methods.
const (
	PayCard           PaymentMethod = "card"
	PayBankTransfer   PaymentMethod = "bank_transfer"
	PayCashOnDelivery PaymentMethod = "cash_on_delivery"
	PayWallet         PaymentMethod = "wallet"
	PayOther          PaymentMethod = "other"
	PayUnknown        PaymentMethod = "unknown"
)

// ShipmentStatus is a normalised shipment status.
type ShipmentStatus string

// Shipment statuses.
const (
	ShipmentPreparing      ShipmentStatus = "preparing"
	ShipmentShipped        ShipmentStatus = "shipped"
	ShipmentOutForDelivery ShipmentStatus = "out_for_delivery"
	ShipmentDelivered      ShipmentStatus = "delivered"
	ShipmentReturned       ShipmentStatus = "returned"
	ShipmentFailed         ShipmentStatus = "failed"
	ShipmentUnknown        ShipmentStatus = "unknown"
)

// StockStatus is a normalised stock status.
type StockStatus string

// Stock statuses.
const (
	StockIn        StockStatus = "in_stock"
	StockOut       StockStatus = "out_of_stock"
	StockBackorder StockStatus = "backorder"
	StockUnknown   StockStatus = "unknown"
)

// StoreInfo describes a store.
type StoreInfo struct {
	Name     string
	URL      string // the shop's own address: product links must stay on it
	Currency string // ISO 4217
}

// Product is a product as every store has it. Amounts are decimals as
// text ("1249.90"), "" when there is none; the service refuses others.
type Product struct {
	ExternalID string
	Name       string
	SKU        string
	// Active: a customer can see it in the shop now.
	Active       bool
	Price        string
	RegularPrice string // before a discount, "" when there is none
	Currency     string // "" = the store's
	Stock        StockStatus
	Quantity     *int64 // nil when the store does not count it
	URL          string
	ImageURL     string
	Variants     []Variant
	// UpdatedAt is the store's own time of the last change; an older
	// version never replaces a newer one. Zero when the store has none.
	UpdatedAt time.Time
}

// Variant is one version of a product a customer can buy.
type Variant struct {
	ExternalID   string
	Options      string // what makes it: "Red / L"
	SKU          string
	Price        string
	RegularPrice string
	Stock        StockStatus
	Quantity     *int64
}

// Order is an order as every store has it. It has no field for a name, an
// e-mail, an address or a note: they are not stored.
type Order struct {
	ExternalID     string
	Number         string // what the customer knows it by
	Status         OrderStatus
	OriginalStatus string // the store's own word
	Payment        PaymentStatus
	Method         PaymentMethod
	PaymentLabel   string // the store's name of the method
	Currency       string // "" = the store's
	Total          string
	ShippingTotal  string
	DiscountTotal  string
	// Phone as the store has it and Country (ISO 3166) to read a national
	// number. The phone decides whom the AI may tell about the order.
	Phone, Country string
	// CustomerID is the store's customer, "" for a guest.
	CustomerID string
	PlacedAt   time.Time
	UpdatedAt  time.Time
	Lines      []OrderLine
	Shipments  []Shipment
}

// OrderLine is something ordered.
type OrderLine struct {
	ProductID, VariantID string
	Name                 string
	Options              string
	SKU                  string
	Quantity             string // a decimal: "1", "0.5"
	UnitPrice            string
	Total                string
}

// Shipment is a parcel of an order.
type Shipment struct {
	ExternalID     string // "" = its tracking number
	Carrier        string
	TrackingNumber string
	TrackingURL    string
	Status         ShipmentStatus
	OriginalStatus string
	ShippedAt      time.Time
	DeliveredAt    time.Time
}

// PageRequest asks for one page of a resource.
type PageRequest struct {
	Resource string // ResourceProducts or ResourceOrders
	// Cursor is the previous page's Next, "" for the first page.
	Cursor string
	// Since: only what changed at or after it (a catch-up); zero = all.
	Since time.Time
	// From: only orders placed at or after it (the import); zero = all.
	From time.Time
	// Limit is the wanted number of items.
	Limit int
}

// Page is a part of a resource.
type Page struct {
	Products []Product
	Orders   []Order
	// Next continues after this page, "" when it was the last. It must
	// stay valid while the store changes: a position by id, not a page
	// number over a list that shifts.
	Next string
	// Requests is how many requests to the store the page took (for the
	// rate limit), at least 1.
	Requests int
}

// OrderRef names an order: by the store's id when it is known, else by the
// number a customer wrote.
type OrderRef struct{ ExternalID, Number string }

// Change is what a webhook changed.
type Change struct {
	Products        []Product
	Orders          []Order
	DeletedProducts []string // external ids
	DeletedOrders   []string
}

// Empty reports a webhook that changed nothing in the store model.
func (c Change) Empty() bool {
	return len(c.Products)+len(c.Orders)+len(c.DeletedProducts)+len(c.DeletedOrders) == 0
}

// ErrNotFound is an order or product the store does not have.
var ErrNotFound = errors.New("sdk: the store has no such object")

// StoreAdapter is the store side of an extension's Runtime. Its methods
// only read, and they fail with an *Error so that the service can tell a
// passing error (retried) from a permanent one.
type StoreAdapter interface {
	// StoreInfo reads the store's name, address and currency.
	StoreInfo(ctx context.Context, c *Conn) (StoreInfo, error)
	// StorePage reads one page of products or orders.
	StorePage(ctx context.Context, c *Conn, r PageRequest) (Page, error)
	// StoreOrder reads one order as it is now (ErrNotFound when there is
	// none).
	StoreOrder(ctx context.Context, c *Conn, ref OrderRef) (Order, error)
	// StoreChange reads what a recorded webhook changed; an empty Change
	// for one that is about something else.
	StoreChange(ctx context.Context, c *Conn, d Delivery) (Change, error)
}
