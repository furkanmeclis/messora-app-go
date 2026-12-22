package entitlements

import "testing"

// An extension's matrix cell is never better than the cells of what it
// requires (included > purchasable > hidden), through chains.
func TestClampRequires(t *testing.T) {
	rules := map[string]string{"mcp": OfferPurchasable, "mcp-contacts": OfferIncluded, "ai-assistant": OfferIncluded,
		"public-api": OfferIncluded, "a": OfferIncluded, "b": OfferIncluded, "c": OfferHidden}
	requires := map[string][]string{"mcp-contacts": {"mcp"}, "ai-assistant": {"mcp"}, "a": {"b"}, "b": {"c"}}
	ClampRequires(rules, requires)
	want := map[string]string{"mcp": OfferPurchasable, "mcp-contacts": OfferPurchasable, "ai-assistant": OfferPurchasable,
		"public-api": OfferIncluded, "a": OfferHidden, "b": OfferHidden, "c": OfferHidden}
	for k, v := range want {
		if rules[k] != v {
			t.Errorf("%s = %s, want %s", k, rules[k], v)
		}
	}
	// A requirement without a cell leaves the cell alone.
	r := map[string]string{"x": OfferIncluded}
	ClampRequires(r, map[string][]string{"x": {"missing"}})
	if r["x"] != OfferIncluded {
		t.Fatalf("x = %s", r["x"])
	}
}
