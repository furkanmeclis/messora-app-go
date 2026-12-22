package platform

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

// The admin panel filters companies by region and by who set it.
func TestTenantPageCountryFilter(t *testing.T) {
	de := "DE"
	sources := []api.CountrySource{api.CountrySourceDerived, api.CountrySourceBackfill}
	w := tenantWhere(api.ListPlatformTenantsParams{Country: &de, CountrySource: &sources})
	sql := w.sql()
	if !strings.Contains(sql, "t.country = $1") || !strings.Contains(sql, "t.country_source = ANY($2)") {
		t.Fatalf("where: %s", sql)
	}
	if len(w.args) != 2 || w.args[0] != "DE" {
		t.Fatalf("args: %#v", w.args)
	}
	if got, ok := w.args[1].([]string); !ok || len(got) != 2 || got[0] != "derived" || got[1] != "backfill" {
		t.Fatalf("sources: %#v", w.args[1])
	}
	if w := tenantWhere(api.ListPlatformTenantsParams{}); w.sql() != "TRUE" {
		t.Fatalf("no filter: %s", w.sql())
	}
}
