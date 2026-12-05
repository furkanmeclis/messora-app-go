package httpx

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

func TestReporterGetsPanicsAndInternalErrors(t *testing.T) {
	var got []ErrorReport
	rep := func(_ context.Context, r ErrorReport) { got = append(got, r) }
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	r := chi.NewRouter()
	r.Use(RequestID, WithReporter(rep), Recover(log))
	r.Get("/boom/{id}", func(http.ResponseWriter, *http.Request) { panic("boom") })
	r.Get("/fail", func(w http.ResponseWriter, r *http.Request) { WriteError(w, r, errors.New("db down"), log) })
	r.Get("/notfound", func(w http.ResponseWriter, r *http.Request) { NotFound(w, r) })
	for _, p := range []string{"/boom/42", "/fail", "/notfound"} {
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, p, nil))
	}
	if len(got) != 2 {
		t.Fatalf("reports: %+v", got)
	}
	if got[0].Kind != "panic" || got[0].Message != "boom" || got[0].Route != "/boom/{id}" || !strings.Contains(got[0].Stack, "goroutine") ||
		got[0].RequestID == "" {
		t.Fatalf("panic report: %+v", got[0])
	}
	if got[1].Kind != "error" || got[1].Message != "db down" || got[1].Method != http.MethodGet {
		t.Fatalf("error report: %+v", got[1])
	}
}

func TestClientCanceledIsNotReported(t *testing.T) {
	var got []ErrorReport
	rep := func(_ context.Context, r ErrorReport) { got = append(got, r) }
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	r := chi.NewRouter()
	r.Use(RequestID, WithReporter(rep), Recover(log))
	r.Get("/media", func(w http.ResponseWriter, r *http.Request) {
		WriteError(w, r, fmt.Errorf("storage: get: %w", context.Canceled), log)
	})
	// Canceled while the client is still there (a server-side timeout or
	// shutdown) stays an error.
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/media", nil))
	if rec.Code != http.StatusInternalServerError || len(got) != 1 {
		t.Fatalf("live client: status %d, reports %+v", rec.Code, got)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	rec = httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/media", nil).WithContext(ctx))
	if rec.Code != StatusClientClosedRequest || len(got) != 1 {
		t.Fatalf("gone client: status %d, reports %+v", rec.Code, got)
	}
}
