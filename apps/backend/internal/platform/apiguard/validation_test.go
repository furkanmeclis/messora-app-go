package apiguard

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers"

	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// A 422 names the field at fault: the parameter for a parameter, the
// path inside the body for a body.
func TestValidationErrorFields(t *testing.T) {
	length := openapi3.NewStringSchema().WithMinLength(8)
	limit := openapi3.NewIntegerSchema().WithMax(200)
	op := &openapi3.Operation{
		Parameters: openapi3.Parameters{
			{Value: openapi3.NewHeaderParameter("Idempotency-Key").WithRequired(true).WithSchema(length)},
			{Value: openapi3.NewQueryParameter("limit").WithSchema(limit)},
		},
		RequestBody: &openapi3.RequestBodyRef{Value: openapi3.NewRequestBody().WithJSONSchema(
			openapi3.NewObjectSchema().WithProperty("amount", openapi3.NewIntegerSchema()))},
	}
	r := httptest.NewRequest(http.MethodPost, "/x?limit=900", strings.NewReader(`{"amount":"ten"}`))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Idempotency-Key", "short")
	err := openapi3filter.ValidateRequest(context.Background(), &openapi3filter.RequestValidationInput{Request: r,
		Route: &routers.Route{Spec: &openapi3.T{}, Method: http.MethodPost, PathItem: &openapi3.PathItem{}, Operation: op}, QueryParams: r.URL.Query(),
		Options: &openapi3filter.Options{MultiError: true}})
	var v *httpx.ValidationErrors
	if !errors.As(validationError(err), &v) {
		t.Fatalf("not a validation error: %v", err)
	}
	got := map[string]bool{}
	for _, d := range v.Details {
		got[d.Field] = true
	}
	for _, want := range []string{"Idempotency-Key", "limit", "amount"} {
		if !got[want] {
			t.Errorf("no error names %s: %+v", want, v.Details)
		}
	}
}
