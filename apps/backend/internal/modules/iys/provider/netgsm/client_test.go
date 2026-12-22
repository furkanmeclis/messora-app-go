package netgsm

import (
	"context"
	"errors"
	"net/http/httptest"
	"strings"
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
		Creds: provider.Credentials{"user_code": iysfake.NetgsmUser, "password": iysfake.NetgsmPass}, ID: provider.Identity{BrandCode: "1234"}}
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

func TestReportReturnsRefs(t *testing.T) {
	f, c := setup(t)
	res, err := Provider{}.Report(context.Background(), c, []provider.Change{{Phone: "+905320000001", Status: provider.Ret, Type: "BIREYSEL", At: time.Now(), Source: "HS_MESAJ"}})
	if err != nil || len(res) != 1 || res[0].Ref == "" || res[0].Error != "" {
		t.Fatalf("%+v %v", res, err)
	}
	if len(f.Reported()) != 1 {
		t.Fatal("not reported")
	}
}

func TestAuthErrorIsErrAuth(t *testing.T) {
	_, c := setup(t)
	c.Creds["password"] = "wrong"
	if err := (Provider{}).Test(context.Background(), c); !errors.Is(err, provider.ErrAuth) {
		t.Fatalf("%v", err)
	}
}

func TestNetgsmWebhookRejectsBadToken(t *testing.T) {
	body := `{"recipient":"+905320000001","type":"MESAJ","status":"RET","recipientType":"BIREYSEL","consentDate":"2026-12-22 10:00:00"}`
	if _, err := ParseConsentChange(httptest.NewRequest("POST", "/", strings.NewReader(body)), "token-a", "token-b"); err == nil {
		t.Fatal("bad token accepted")
	}
	got, err := ParseConsentChange(httptest.NewRequest("POST", "/", strings.NewReader(body)), "token-a", "token-a")
	if err != nil || len(got) != 1 || got[0].Message != provider.Ret || got[0].Phone != "+905320000001" {
		t.Fatalf("%+v %v", got, err)
	}
	list := `[` + body + `,{"recipient":"+905320000002","type":"ARAMA","status":"ONAY"}]`
	got, err = ParseConsentChange(httptest.NewRequest("POST", "/", strings.NewReader(list)), "t", "t")
	if err != nil || len(got) != 2 || got[1].Call != provider.Onay || got[1].Message != "" {
		t.Fatalf("list: %+v %v", got, err)
	}
}
