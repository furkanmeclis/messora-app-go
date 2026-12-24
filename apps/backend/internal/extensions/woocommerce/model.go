package woocommerce

import (
	"encoding/json"
	"strconv"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// order is the part of a WooCommerce order (REST API v3) Messora reads.
type order struct {
	ID              int64  `json:"id"`
	Number          string `json:"number"`
	Status          string `json:"status"`
	Currency        string `json:"currency"`
	Total           string `json:"total"`
	DateModifiedGMT string `json:"date_modified_gmt"`
	DateCreatedGMT  string `json:"date_created_gmt"`
	DatePaidGMT     string `json:"date_paid_gmt"`
	ShippingTotal   string `json:"shipping_total"`
	DiscountTotal   string `json:"discount_total"`
	CustomerID      int64  `json:"customer_id"`
	PaymentMethod   string `json:"payment_method"`
	PaymentTitle    string `json:"payment_method_title"`
	PaymentURL      string `json:"payment_url"`
	Billing         struct {
		FirstName string `json:"first_name"`
		LastName  string `json:"last_name"`
		Email     string `json:"email"`
		Phone     string `json:"phone"`
		Country   string `json:"country"`
	} `json:"billing"`
	LineItems []struct {
		Name        string      `json:"name"`
		Quantity    float64     `json:"quantity"`
		ProductID   int64       `json:"product_id"`
		VariationID int64       `json:"variation_id"`
		SKU         string      `json:"sku"`
		Total       string      `json:"total"`
		Price       json.Number `json:"price"`
		MetaData    []struct {
			Key          string          `json:"key"`
			DisplayKey   string          `json:"display_key"`
			DisplayValue json.RawMessage `json:"display_value"`
		} `json:"meta_data"`
	} `json:"line_items"`
	Refunds []struct {
		Total string `json:"total"`
	} `json:"refunds"`
	MetaData []struct {
		Key   string          `json:"key"`
		Value json.RawMessage `json:"value"`
	} `json:"meta_data"`
}

// compactOrder is what a delivery keeps of an order until it is processed
// (the data declaration's order fields, nothing else).
type compactOrder struct {
	ID             int64  `json:"id"`
	Number         string `json:"number,omitempty"`
	Status         string `json:"status"`
	Currency       string `json:"currency,omitempty"`
	Total          string `json:"total,omitempty"`
	Modified       string `json:"modified,omitempty"`
	PaymentMethod  string `json:"payment_method,omitempty"`
	PaymentURL     string `json:"payment_url,omitempty"`
	Items          string `json:"items,omitempty"`
	ItemCount      int    `json:"item_count"`
	FirstName      string `json:"first_name,omitempty"`
	LastName       string `json:"last_name,omitempty"`
	Email          string `json:"email,omitempty"`
	Phone          string `json:"phone,omitempty"`
	Country        string `json:"country,omitempty"`
	TrackingNumber string `json:"tracking_number,omitempty"`
	TrackingURL    string `json:"tracking_url,omitempty"`
	// Store is the order for the common store model.
	Store *sdk.Order `json:"store,omitempty"`
}

// maxItems is how many products the items variable names.
const maxItems = 5

func clip(s string, n int) string {
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		return string(r[:n-1]) + "…"
	}
	return s
}

func (o order) compact() compactOrder {
	c := compactOrder{ID: o.ID, Number: clip(o.Number, 40), Status: clip(o.Status, 40), Currency: clip(o.Currency, 10),
		Total: clip(o.Total, 40), Modified: clip(o.DateModifiedGMT, 40), PaymentMethod: clip(o.PaymentTitle, 120),
		PaymentURL: clip(o.PaymentURL, 1000), FirstName: clip(o.Billing.FirstName, 120), LastName: clip(o.Billing.LastName, 120),
		Email: clip(o.Billing.Email, 254), Phone: clip(o.Billing.Phone, 40), Country: clip(o.Billing.Country, 2)}
	if c.Number == "" {
		c.Number = strconv.FormatInt(o.ID, 10)
	}
	var names []string
	for _, li := range o.LineItems {
		q := int(li.Quantity)
		if q < 1 {
			q = 1
		}
		c.ItemCount += q
		if len(names) < maxItems {
			n := clip(li.Name, 80)
			if q > 1 {
				n += " ×" + strconv.Itoa(q)
			}
			names = append(names, n)
		}
	}
	if more := len(o.LineItems) - len(names); more > 0 {
		names = append(names, "+"+strconv.Itoa(more))
	}
	c.Items = clip(strings.Join(names, ", "), 500)
	c.TrackingNumber, c.TrackingURL = o.tracking()
	if so, ok := o.store(); ok {
		c.Store = &so
	}
	return c
}

// tracking reads the first shipment of the shipment tracking plugins'
// order meta (_wc_shipment_tracking_items), when there is one.
func (o order) tracking() (number, link string) {
	for _, m := range o.MetaData {
		if m.Key != "_wc_shipment_tracking_items" {
			continue
		}
		var items []struct {
			Number     string `json:"tracking_number"`
			Link       string `json:"custom_tracking_link"`
			Formatted  string `json:"formatted_tracking_link"`
			TrackingID string `json:"tracking_id"`
		}
		if json.Unmarshal(m.Value, &items) != nil || len(items) == 0 {
			return "", ""
		}
		it := items[len(items)-1]
		link = it.Link
		if link == "" {
			link = it.Formatted
		}
		if !strings.HasPrefix(link, "https://") && !strings.HasPrefix(link, "http://") {
			link = ""
		}
		return clip(it.Number, 80), clip(link, 1000)
	}
	return "", ""
}

// data are the event's variables ({{event:<key>}}).
func (o compactOrder) data(store string) map[string]string {
	return map[string]string{
		"order_id": strconv.FormatInt(o.ID, 10), "order_number": o.Number, "status": o.Status, "total": o.Total,
		"currency": o.Currency, "payment_method": o.PaymentMethod, "items": o.Items, "item_count": strconv.Itoa(o.ItemCount),
		"first_name": o.FirstName, "last_name": o.LastName, "email": o.Email, "payment_url": o.PaymentURL,
		"tracking_number": o.TrackingNumber, "tracking_url": o.TrackingURL, "store_name": store,
	}
}

// customer is the part of a WooCommerce customer Messora reads.
type customer struct {
	ID        int64  `json:"id"`
	Email     string `json:"email"`
	FirstName string `json:"first_name"`
	LastName  string `json:"last_name"`
	Billing   struct {
		Phone   string `json:"phone"`
		Country string `json:"country"`
	} `json:"billing"`
}

type compactCustomer struct {
	ID        int64  `json:"id"`
	FirstName string `json:"first_name,omitempty"`
	LastName  string `json:"last_name,omitempty"`
	Email     string `json:"email,omitempty"`
	Phone     string `json:"phone,omitempty"`
	Country   string `json:"country,omitempty"`
}

func (c customer) compact() compactCustomer {
	return compactCustomer{ID: c.ID, FirstName: clip(c.FirstName, 120), LastName: clip(c.LastName, 120), Email: clip(c.Email, 254),
		Phone: clip(c.Billing.Phone, 40), Country: clip(c.Billing.Country, 2)}
}
