package settings

import (
	"context"
	"errors"
	"net/http"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// An invalid region is refused before the database is touched.
func TestSetRegionValidates(t *testing.T) {
	r := NewRegionService(nil, nil)
	p := &principal.Principal{Kind: principal.KindUser}
	for _, c := range []string{"XX", "tr", "", "TUR"} {
		_, err := r.Set(context.Background(), p, c)
		var e *apperr.Error
		if !errors.As(err, &e) || e.Status != http.StatusUnprocessableEntity || e.Field != "country" {
			t.Errorf("%q: %v", c, err)
		}
	}
}

func TestRegionLockedError(t *testing.T) {
	if ErrRegionLocked.Status != http.StatusConflict || ErrRegionLocked.Code != "REGION_LOCKED" {
		t.Fatalf("%+v", ErrRegionLocked)
	}
}
