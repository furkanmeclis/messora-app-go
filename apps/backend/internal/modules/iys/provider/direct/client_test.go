package direct

import (
	"context"
	"errors"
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
		Creds: provider.Credentials{"username": iysfake.DirectUser, "password": iysfake.DirectPass}, ID: provider.Identity{IYSCode: "700", BrandCode: "701"}}
}

func TestCheckMapsStatuses(t *testing.T) {
	f, c := setup(t)
	f.SetStatus("+905320000002", "RET")
	got, err := New().Check(context.Background(), c, []provider.Recipient{{Phone: "+905320000002", Type: "BIREYSEL"}, {Phone: "+905320000003", Type: "BIREYSEL"}})
	if err != nil || got[0].Message != provider.Ret || got[1].Message != provider.None {
		t.Fatalf("%+v %v", got, err)
	}
}

func TestDirectTokenCached(t *testing.T) {
	f, c := setup(t)
	p := New()
	for range 3 {
		if _, err := p.Check(context.Background(), c, []provider.Recipient{{Phone: "+905320000001", Type: "BIREYSEL"}}); err != nil {
			t.Fatal(err)
		}
	}
	if n := f.Requests("/oauth2/token"); n != 1 {
		t.Fatalf("%d token requests", n)
	}
	res, err := p.Report(context.Background(), c, []provider.Change{{Phone: "+905320000001", Status: provider.Ret, Type: "BIREYSEL", At: time.Now(), Source: "HS_MESAJ"}})
	if err != nil || res[0].Ref == "" {
		t.Fatalf("%+v %v", res, err)
	}
}

func TestAuthErrorIsErrAuth(t *testing.T) {
	_, c := setup(t)
	c.Creds["password"] = "wrong"
	if err := New().Test(context.Background(), c); !errors.Is(err, provider.ErrAuth) {
		t.Fatalf("%v", err)
	}
}
