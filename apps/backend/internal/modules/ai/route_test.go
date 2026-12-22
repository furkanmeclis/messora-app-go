package ai

import (
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestRouteRequestNamesTheDepartments(t *testing.T) {
	req := RouteRequest(RouteInput{Departments: []RouteDepartment{{ID: uuid.New(), Code: "sales", Name: "Satış", Description: "Fiyat ve sipariş"},
		{ID: uuid.New(), Code: "support", Name: "Destek"}}, Messages: []Message{{Text: " "}, {Text: "Kargom nerede?"}}})
	if req.Output == nil || req.Output.Name != RouteSchemaName {
		t.Fatalf("output: %+v", req.Output)
	}
	enum := req.Output.Schema["properties"].(map[string]any)["department"].(map[string]any)["enum"].([]any)
	if !slices.Equal(enum, []any{"sales", "support", RouteUnsure}) {
		t.Fatalf("enum: %v", enum)
	}
	if !strings.Contains(req.System, "sales: Satış — Fiyat ve sipariş") || len(req.Messages) != 1 || req.Messages[0].Text != "Kargom nerede?" {
		t.Fatalf("request: %+v", req)
	}
}

func TestDecodeRoute(t *testing.T) {
	r, err := DecodeRoute([]byte(`{"department":" Sales ","confidence":1.4}`))
	if err != nil || r.DepartmentCode != "sales" || r.Confidence != 1 {
		t.Fatalf("got %+v, %v", r, err)
	}
	if _, err := DecodeRoute([]byte(`nope`)); KindOf(err) != KindInvalidOutput {
		t.Fatalf("bad json: %v", err)
	}
}
