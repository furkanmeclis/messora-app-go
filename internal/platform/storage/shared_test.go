package storage

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"
)

// At the shared app host a signed link is a capability: served without a
// tenant, but still only with a valid signature.
func TestSignedLinksAtTheSharedHost(t *testing.T) {
	st := newTestStores(t, "")
	key := MustKey("acme", "media", "")
	put(t, st.Private, key, "x", "")
	u, err := st.Private.PresignGet(WithTenant(context.Background(), "acme"), key, time.Minute, PresignOptions{})
	if err != nil {
		t.Fatal(err)
	}
	get := func(raw string) int {
		p, _ := url.Parse(raw)
		r := httptest.NewRequest(http.MethodGet, p.RequestURI(), nil)
		r = r.WithContext(WithSharedHost(r.Context()))
		w := httptest.NewRecorder()
		st.Handler().ServeHTTP(w, r)
		return w.Code
	}
	if code := get(u); code != 200 {
		t.Fatalf("shared host: %d", code)
	}
	if code := get(u + "x"); code != http.StatusForbidden {
		t.Fatalf("tampered link at the shared host: %d", code)
	}
}
