package iletimerkezi

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider/iysfake"
)

func setup(t *testing.T) (*iysfake.Server, provider.Config) {
	t.Helper()
	f := iysfake.New()
	t.Cleanup(f.Close)
	return f, provider.Config{HTTP: f.Client(), BaseURL: f.URL,
		Creds: provider.Credentials{"api_key": iysfake.IletiKey, "api_hash": iysfake.IletiHash}, ID: provider.Identity{BrandCode: "1234"}}
}

func TestCheckMapsStatuses(t *testing.T) {
	f, c := setup(t)
	f.SetStatus("+905320000001", "ONAY")
	f.SetStatus("+905320000002", "RET")
	got, err := Provider{}.Check(context.Background(), c, []provider.Recipient{
		{Phone: "+905320000001", Type: "BIREYSEL"}, {Phone: "+905320000002", Type: "BIREYSEL"}, {Phone: "+905320000003", Type: "BIREYSEL"}})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{provider.Onay, provider.Ret, provider.None}
	for i, s := range got {
		if s.Message != want[i] {
			t.Errorf("%s: %s, want %s", s.Phone, s.Message, want[i])
		}
	}
}

func TestReportBatchesAtMax(t *testing.T) {
	f, c := setup(t)
	cs := make([]provider.Change, 10001)
	for i := range cs {
		cs[i] = provider.Change{Phone: fmt.Sprintf("+90532%07d", i), Status: provider.Ret, Type: "BIREYSEL", At: time.Now(), Source: "HS_MESAJ"}
	}
	res, err := Provider{}.Report(context.Background(), c, cs)
	if err != nil {
		t.Fatal(err)
	}
	if n := f.Requests("/v1/consent/create/json"); n != 3 {
		t.Fatalf("%d requests, want 3", n)
	}
	if len(res) != len(cs) || len(f.Reported()) != len(cs) {
		t.Fatalf("%d results, %d reported", len(res), len(f.Reported()))
	}
}

func TestAuthErrorIsErrAuth(t *testing.T) {
	_, c := setup(t)
	c.Creds["api_hash"] = "wrong"
	if err := (Provider{}).Test(context.Background(), c); !errors.Is(err, provider.ErrAuth) {
		t.Fatalf("%v", err)
	}
	if _, err := (Provider{}).Check(context.Background(), c, []provider.Recipient{{Phone: "+905320000001", Type: "BIREYSEL"}}); !errors.Is(err, provider.ErrAuth) {
		t.Fatalf("check: %v", err)
	}
}

func TestRateLimitedCarriesRetryAfter(t *testing.T) {
	f, c := setup(t)
	f.SetRateLimited(true)
	_, err := Provider{}.Check(context.Background(), c, []provider.Recipient{{Phone: "+905320000001", Type: "BIREYSEL"}})
	var rl *provider.RateLimitedError
	if !errors.As(err, &rl) || rl.RetryAfter != 7*time.Second {
		t.Fatalf("%v", err)
	}
}

func TestUnavailable(t *testing.T) {
	f, c := setup(t)
	f.SetDown(true)
	if err := (Provider{}).Test(context.Background(), c); !errors.Is(err, provider.ErrUnavailable) {
		t.Fatalf("%v", err)
	}
}
