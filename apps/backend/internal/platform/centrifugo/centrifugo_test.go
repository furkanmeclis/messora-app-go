package centrifugo

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/config"
)

func TestPublishBatch(t *testing.T) {
	var status int
	var answer, sent string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		sent = string(body)
		w.WriteHeader(status)
		_, _ = w.Write([]byte(answer))
	}))
	defer srv.Close()
	c, err := New(config.CentrifugoConfig{APIURL: srv.URL + "/api", APIKey: "x"})
	if err != nil {
		t.Fatal(err)
	}
	ps := []Publication{{"a", []byte(`{}`), "outbox:1"}, {"b", []byte(`{}`), "outbox:2"}}

	// Each publication has its own result, also in an answer of 200.
	status, answer = 200, `{"replies":[{"error":{"code":102,"message":"unknown channel"}},{"publish":{}}]}`
	errs, err := c.PublishBatch(context.Background(), ps)
	if err != nil || len(errs) != 2 || errs[0] == nil || errs[1] != nil {
		t.Fatalf("%v %v", errs, err)
	}
	if !strings.Contains(sent, "outbox:1") || !strings.Contains(sent, "outbox:2") {
		t.Fatalf("idempotency keys missing: %s", sent)
	}

	// Refused because of something in it, or not taken at all.
	for code, refused := range map[int]bool{400: true, 413: true, 422: true, 401: false, 429: false, 500: false, 503: false} {
		status, answer = code, ""
		if _, err := c.PublishBatch(context.Background(), ps); err == nil || errors.Is(err, ErrRefused) != refused {
			t.Errorf("%d: %v", code, err)
		}
	}
	if _, err := c.PublishBatch(context.Background(), []Publication{{"a", []byte(`{`), ""}}); !errors.Is(err, ErrRefused) {
		t.Errorf("broken data: %v", err)
	}
	srv.Close()
	if _, err := c.PublishBatch(context.Background(), ps); err == nil || errors.Is(err, ErrRefused) {
		t.Errorf("no server: %v", err)
	}
}
