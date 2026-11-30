package storage

import (
	"context"
	"errors"
	"slices"
	"testing"
)

func TestLocalList(t *testing.T) {
	ctx := context.Background()
	st := newTestStores(t, "")
	a, b := "t/"+LegacyTenant+"/media/2026/11/a.jpg", "t/"+LegacyTenant+"/exports/2026/11/b.csv"
	other := "t/00000000-0000-0000-0000-000000000002/media/2026/11/c.jpg"
	put(t, st.Private, a, "aaa", "image/jpeg")
	put(t, st.Private, b, "bb", "text/csv")
	put(t, st.Private, other, "c", "image/jpeg")
	var keys []string
	sizes := map[string]int64{}
	if err := List(ctx, st.Private, TenantPrefix(LegacyTenant), func(in Info) error {
		keys = append(keys, in.Key)
		sizes[in.Key] = in.Size
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	slices.Sort(keys)
	if len(keys) != 2 || keys[0] != b || keys[1] != a || sizes[a] != 3 || sizes[b] != 2 {
		t.Fatalf("listed %v %v", keys, sizes)
	}
	// A company without objects lists nothing.
	if err := List(ctx, st.Private, TenantPrefix("00000000-0000-0000-0000-000000000009"), func(Info) error {
		t.Fatal("listed an object")
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	// The callback's error stops the walk.
	stop := errors.New("stop")
	if err := List(ctx, st.Private, TenantPrefix(LegacyTenant), func(Info) error { return stop }); !errors.Is(err, stop) {
		t.Fatalf("stop: %v", err)
	}
	for _, bad := range []string{"", "t/x", "../t/", "/t/"} {
		if err := List(ctx, st.Private, bad, func(Info) error { return nil }); !errors.Is(err, ErrInvalidKey) {
			t.Errorf("prefix %q: %v", bad, err)
		}
	}
}
