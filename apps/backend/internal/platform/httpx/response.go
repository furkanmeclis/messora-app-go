// Package httpx holds HTTP plumbing shared by every module: the response
// envelope, error format and middleware.
package httpx

import (
	"encoding/json"
	"net/http"
)

// Meta is attached to every response.
type Meta struct {
	RequestID  string `json:"request_id"`
	NextCursor string `json:"next_cursor,omitempty"`
	Total      *int64 `json:"total,omitempty"`
}

// Envelope is the success body: {"data": …, "meta": {…}}.
type Envelope struct {
	Data any  `json:"data"`
	Meta Meta `json:"meta"`
}

// ErrorDetail describes one invalid field or sub-problem.
type ErrorDetail struct {
	Field string `json:"field,omitempty"`
	Code  string `json:"code"`
	Msg   string `json:"message,omitempty"`
}

// ErrorBody is the error payload.
type ErrorBody struct {
	Code    string        `json:"code"`
	Message string        `json:"message"`
	Details []ErrorDetail `json:"details"`
	// Explanation is an optional plain-language explanation of the error
	// (a Meta refusal), in the request's language.
	Explanation any `json:"explanation,omitempty"`
	// Advanced is the message that came in between (409
	// CONVERSATION_ADVANCED).
	Advanced any `json:"advanced,omitempty"`
}

// ErrorEnvelope is the error body: {"error": {…}, "meta": {…}}.
type ErrorEnvelope struct {
	Error ErrorBody `json:"error"`
	Meta  Meta      `json:"meta"`
}

// Standard error codes.
const (
	CodeValidation       = "VALIDATION_ERROR"
	CodeNotFound         = "NOT_FOUND"
	CodeMethodNotAllowed = "METHOD_NOT_ALLOWED"
	CodeUnauthorized     = "UNAUTHORIZED"
	CodeForbidden        = "FORBIDDEN"
	CodeConflict         = "CONFLICT"
	CodeRateLimited      = "RATE_LIMITED"
	CodeInternal         = "INTERNAL_ERROR"
	CodeUnavailable      = "SERVICE_UNAVAILABLE"
)

// JSON writes data inside the success envelope.
func JSON(w http.ResponseWriter, r *http.Request, status int, data any) {
	write(w, status, Envelope{Data: data, Meta: Meta{RequestID: RequestIDFrom(r.Context())}})
}

// JSONPage writes a page of results with the cursor for the next page.
func JSONPage(w http.ResponseWriter, r *http.Request, status int, data any, nextCursor string) {
	write(w, status, Envelope{Data: data, Meta: Meta{RequestID: RequestIDFrom(r.Context()), NextCursor: nextCursor}})
}

// JSONTotal writes one page of a list with the number of matching items.
func JSONTotal(w http.ResponseWriter, r *http.Request, status int, data any, total int64) {
	write(w, status, Envelope{Data: data, Meta: Meta{RequestID: RequestIDFrom(r.Context()), Total: &total}})
}

// Error writes the error envelope. message must be safe to show to clients.
func Error(w http.ResponseWriter, r *http.Request, status int, code, message string, details ...ErrorDetail) {
	ErrorExplained(w, r, status, code, message, nil, details...)
}

// ErrorExplained is Error with an explanation (nil for none).
func ErrorExplained(w http.ResponseWriter, r *http.Request, status int, code, message string, explanation any, details ...ErrorDetail) {
	writeErrorBody(w, r, status, ErrorBody{Code: code, Message: message, Details: details, Explanation: explanation})
}

func writeErrorBody(w http.ResponseWriter, r *http.Request, status int, body ErrorBody) {
	if body.Details == nil {
		body.Details = []ErrorDetail{}
	}
	write(w, status, ErrorEnvelope{Error: body, Meta: Meta{RequestID: RequestIDFrom(r.Context())}})
}

func write(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

// NotFound is the router's 404 handler.
func NotFound(w http.ResponseWriter, r *http.Request) {
	Error(w, r, http.StatusNotFound, CodeNotFound, "Resource not found")
}

// MethodNotAllowed is the router's 405 handler.
func MethodNotAllowed(w http.ResponseWriter, r *http.Request) {
	Error(w, r, http.StatusMethodNotAllowed, CodeMethodNotAllowed, "Method not allowed")
}
