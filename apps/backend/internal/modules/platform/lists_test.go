package platform

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The admin panel filters companies by region and by who set it.
func TestTenantPageCountryFilter(t *testing.T) {
	de := "DE"
	sources := []api.CountrySource{api.CountrySourceDerived, api.CountrySourceBackfill}
	w := tenantWhere(api.ListPlatformTenantsParams{Country: &de, CountrySource: &sources})
	sql := w.sql()
	if !strings.Contains(sql, "t.country = $2") || !strings.Contains(sql, "t.country_source = ANY($3)") {
		t.Fatalf("where: %s", sql)
	}
	if len(w.args) != 3 || w.args[0] != tenant.DefaultID || w.args[1] != "DE" {
		t.Fatalf("args: %#v", w.args)
	}
	if got, ok := w.args[2].([]string); !ok || len(got) != 2 || got[0] != "derived" || got[1] != "backfill" {
		t.Fatalf("sources: %#v", w.args[2])
	}
	if w := tenantWhere(api.ListPlatformTenantsParams{}); w.sql() != "t.id <> $1" {
		t.Fatalf("no filter: %s", w.sql())
	}
}
