package httpx

import (
	"context"
	"net/http"
	"runtime/debug"

	"github.com/go-chi/chi/v5"
)

// ErrorReport is a server error for error tracking (internal/modules/errtrack):
// a panic or an unexpected error answered with 500.
type ErrorReport struct {
	// Kind is "panic" or "error".
	Kind    string
	Message string
	Stack   string
	// Method and Route (the chi route template, never the raw path).
	Method, Route string
	RequestID     string
}

// Reporter receives error reports. It must not block.
type Reporter func(ctx context.Context, rep ErrorReport)

type reporterKey struct{}

// WithReporter makes rep receive the error reports of requests below it.
// The middleware that installs it must run before Recover.
func WithReporter(rep Reporter) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), reporterKey{}, rep)))
		})
	}
}

// report sends an error report of r, when a reporter is installed.
func report(r *http.Request, kind, msg string) {
	rep, ok := r.Context().Value(reporterKey{}).(Reporter)
	if !ok || rep == nil {
		return
	}
	route := ""
	if rc := chi.RouteContext(r.Context()); rc != nil {
		route = rc.RoutePattern()
	}
	rep(r.Context(), ErrorReport{Kind: kind, Message: msg, Stack: string(debug.Stack()), Method: r.Method, Route: route,
		RequestID: RequestIDFrom(r.Context())})
}
