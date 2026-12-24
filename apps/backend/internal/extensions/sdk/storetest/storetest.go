// Package storetest checks a store adapter against the contract
// (docs/COMMERCE.md §2). Every store extension runs its adapter through
// Run with a fake of its store; Shop (shop.go) is a second store that has
// nothing in common with WooCommerce.
package storetest

import (
	"context"
	"errors"
	"regexp"
	"strconv"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// Kit is an adapter with a fake of its store.
type Kit struct {
	Adapter sdk.StoreAdapter
	Conn    *sdk.Conn
	// AddProduct and AddOrder put one more object in the store and return
	// the store's id. variants is the number of versions of the product.
	AddProduct func(name string, variants int) string
	AddOrder   func(phone string, placed time.Time) string
	// TouchOrder changes an order (its status) now.
	TouchOrder func(id string)
	// Remove deletes an order or a product.
	Remove func(id string)
	// Limit makes the store answer its rate limit until it is called with
	// false.
	Limit func(on bool)
}

var decimal = regexp.MustCompile(`^(\d+(\.\d+)?)?$`)

// Run checks the contract. newKit returns an empty store each time.
func Run(t *testing.T, newKit func(t *testing.T) Kit) {
	t.Helper()
	ctx := context.Background()

	t.Run("store", func(t *testing.T) {
		k := newKit(t)
		info, err := k.Adapter.StoreInfo(ctx, k.Conn)
		if err != nil || info.URL == "" || len(info.Currency) != 3 {
			t.Fatalf("store %+v, %v", info, err)
		}
	})

	t.Run("empty", func(t *testing.T) {
		k := newKit(t)
		for _, r := range []string{sdk.ResourceProducts, sdk.ResourceOrders} {
			p, err := k.Adapter.StorePage(ctx, k.Conn, sdk.PageRequest{Resource: r, Limit: 5})
			if err != nil || p.Next != "" || len(p.Products)+len(p.Orders) != 0 {
				t.Fatalf("%s of an empty store: %+v, %v", r, p, err)
			}
		}
	})

	t.Run("products", func(t *testing.T) {
		k := newKit(t)
		var want []string
		for i := range 23 {
			want = append(want, k.AddProduct("Product "+strconv.Itoa(i), i%3))
		}
		got := map[string]sdk.Product{}
		read(ctx, t, k, sdk.PageRequest{Resource: sdk.ResourceProducts, Limit: 5}, func(p sdk.Page) {
			for _, x := range p.Products {
				got[x.ExternalID] = x
			}
		})
		if len(got) != len(want) {
			t.Fatalf("%d of %d products", len(got), len(want))
		}
		for i, id := range want {
			p := got[id]
			if p.Name != "Product "+strconv.Itoa(i) || len(p.Variants) != i%3 || p.Stock == "" || !p.Active || p.UpdatedAt.IsZero() {
				t.Fatalf("product %d: %+v", i, p)
			}
			amounts(t, p.Price, p.RegularPrice)
			for _, v := range p.Variants {
				if v.ExternalID == "" || v.Options == "" {
					t.Fatalf("variant %+v", v)
				}
				amounts(t, v.Price, v.RegularPrice)
			}
		}
	})

	t.Run("a list that changes while it is read", func(t *testing.T) {
		k := newKit(t)
		var ids []string
		for i := range 20 {
			ids = append(ids, k.AddProduct("P"+strconv.Itoa(i), 0))
		}
		seen, pages := map[string]bool{}, 0
		read(ctx, t, k, sdk.PageRequest{Resource: sdk.ResourceProducts, Limit: 5}, func(p sdk.Page) {
			for _, x := range p.Products {
				seen[x.ExternalID] = true
			}
			if pages++; pages == 2 {
				k.Remove(ids[0])
				k.Remove(ids[1])
				k.Remove(ids[7])
				ids = append(ids, k.AddProduct("late", 0))
			}
		})
		for i, id := range ids {
			if !seen[id] && i != 7 {
				t.Fatalf("product %d was left out", i)
			}
		}
	})

	t.Run("orders", func(t *testing.T) {
		k := newKit(t)
		now := time.Now().UTC().Truncate(time.Second)
		old := k.AddOrder("+905551112233", now.Add(-400*24*time.Hour))
		recent := k.AddOrder("+905551112233", now.Add(-48*time.Hour))
		all := orders(ctx, t, k, sdk.PageRequest{Resource: sdk.ResourceOrders, Limit: 5})
		if len(all) != 2 {
			t.Fatalf("%d orders", len(all))
		}
		o := all[recent]
		if phone, ok := sdk.PhoneE164(o.Phone, o.Country); !ok || phone != "+905551112233" {
			t.Fatalf("phone %q %q", o.Phone, o.Country)
		}
		if o.Number == "" || o.Status == "" || o.OriginalStatus == "" || !o.PlacedAt.Equal(now.Add(-48*time.Hour)) || o.UpdatedAt.IsZero() || len(o.Lines) == 0 {
			t.Fatalf("order %+v", o)
		}
		amounts(t, o.Total, o.ShippingTotal, o.DiscountTotal)
		for _, l := range o.Lines {
			if l.Name == "" || l.Quantity == "" {
				t.Fatalf("line %+v", l)
			}
			amounts(t, l.Quantity, l.UnitPrice, l.Total)
		}
		from := orders(ctx, t, k, sdk.PageRequest{Resource: sdk.ResourceOrders, Limit: 5, From: now.Add(-180 * 24 * time.Hour)})
		if _, ok := from[old]; ok || len(from) != 1 {
			t.Fatalf("the import's start is ignored: %d orders", len(from))
		}
		time.Sleep(2100 * time.Millisecond) // stores keep whole seconds
		since := time.Now().UTC()
		k.TouchOrder(old)
		changed := orders(ctx, t, k, sdk.PageRequest{Resource: sdk.ResourceOrders, Limit: 5, Since: since.Add(-time.Second)})
		if _, ok := changed[old]; !ok || len(changed) != 1 {
			t.Fatalf("changes since: %d orders", len(changed))
		}
		if changed[old].UpdatedAt.Before(all[old].UpdatedAt) || changed[old].OriginalStatus == all[old].OriginalStatus {
			t.Fatalf("the change is not newer: %+v", changed[old])
		}
	})

	t.Run("one order", func(t *testing.T) {
		k := newKit(t)
		id := k.AddOrder("+905551112233", time.Now().Add(-time.Hour))
		o, err := k.Adapter.StoreOrder(ctx, k.Conn, sdk.OrderRef{ExternalID: id})
		if err != nil || o.ExternalID != id {
			t.Fatalf("by id: %+v, %v", o, err)
		}
		if n, err := k.Adapter.StoreOrder(ctx, k.Conn, sdk.OrderRef{Number: o.Number}); err != nil || n.ExternalID != id {
			t.Fatalf("by number %q: %+v, %v", o.Number, n, err)
		}
		for _, ref := range []sdk.OrderRef{{Number: "no-such-order"}, {Number: "987654321"}, {ExternalID: "987654321"}, {}} {
			if _, err := k.Adapter.StoreOrder(ctx, k.Conn, ref); !errors.Is(err, sdk.ErrNotFound) {
				t.Fatalf("missing order %+v: %v", ref, err)
			}
		}
	})

	t.Run("rate limit", func(t *testing.T) {
		k := newKit(t)
		for i := range 12 {
			k.AddProduct("P"+strconv.Itoa(i), 0)
		}
		first, err := k.Adapter.StorePage(ctx, k.Conn, sdk.PageRequest{Resource: sdk.ResourceProducts, Limit: 5})
		if err != nil || first.Next == "" {
			t.Fatalf("first page: %+v, %v", first, err)
		}
		r := sdk.PageRequest{Resource: sdk.ResourceProducts, Limit: 5, Cursor: first.Next}
		k.Limit(true)
		_, err = k.Adapter.StorePage(ctx, k.Conn, r)
		var e *sdk.Error
		if !errors.As(err, &e) || e.Code != sdk.CodeRateLimited || e.Permanent {
			t.Fatalf("rate limit: %v", err)
		}
		k.Limit(false)
		n := len(first.Products)
		read(ctx, t, k, r, func(p sdk.Page) { n += len(p.Products) })
		if n < 12 {
			t.Fatalf("%d of 12 products after the limit", n)
		}
	})
}

// read asks for pages until the last one.
func read(ctx context.Context, t *testing.T, k Kit, r sdk.PageRequest, each func(sdk.Page)) {
	t.Helper()
	for range 200 {
		p, err := k.Adapter.StorePage(ctx, k.Conn, r)
		if err != nil {
			t.Fatal(err)
		}
		if p.Requests < 1 {
			t.Fatal("a page without requests")
		}
		each(p)
		if p.Next == "" {
			return
		}
		if p.Next == r.Cursor {
			t.Fatalf("the cursor stays at %q", p.Next)
		}
		r.Cursor = p.Next
	}
	t.Fatal("the list does not end")
}

func orders(ctx context.Context, t *testing.T, k Kit, r sdk.PageRequest) map[string]sdk.Order {
	t.Helper()
	out := map[string]sdk.Order{}
	read(ctx, t, k, r, func(p sdk.Page) {
		for _, o := range p.Orders {
			out[o.ExternalID] = o
		}
	})
	return out
}

func amounts(t *testing.T, vs ...string) {
	t.Helper()
	for _, v := range vs {
		if !decimal.MatchString(v) {
			t.Fatalf("%q is no decimal", v)
		}
	}
}
