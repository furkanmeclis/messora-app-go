package expopush

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSendAndReceipts(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer secret-token" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/send":
			var msgs []Message
			if err := json.NewDecoder(r.Body).Decode(&msgs); err != nil || len(msgs) != 2 {
				t.Errorf("messages: %v %d", err, len(msgs))
			}
			_, _ = w.Write([]byte(`{"data":[{"status":"ok","id":"r1"},{"status":"error","message":"gone","details":{"error":"DeviceNotRegistered"}}]}`))
		case "/getReceipts":
			_, _ = w.Write([]byte(`{"data":{"r1":{"status":"error","details":{"error":"DeviceNotRegistered"}}}}`))
		}
	}))
	defer srv.Close()
	c := New(srv.URL, "secret-token", srv.Client())
	tickets, err := c.Send(context.Background(), []Message{{To: "ExponentPushToken[a]"}, {To: "ExponentPushToken[b]"}})
	if err != nil {
		t.Fatal(err)
	}
	if !tickets[0].OK() || tickets[0].ID != "r1" || tickets[1].OK() || tickets[1].Details.Error != ErrorDeviceNotRegistered {
		t.Fatalf("tickets %+v", tickets)
	}
	rs, err := c.Receipts(context.Background(), []string{"r1", "r2"})
	if err != nil {
		t.Fatal(err)
	}
	if r, ok := rs["r1"]; !ok || r.Details.Error != ErrorDeviceNotRegistered {
		t.Fatalf("receipts %+v", rs)
	}
	if _, ok := rs["r2"]; ok {
		t.Fatal("unknown receipt answered")
	}
	if _, err := New(srv.URL, "wrong", srv.Client()).Send(context.Background(), []Message{{To: "x"}}); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("bad token: %v", err)
	}
}
