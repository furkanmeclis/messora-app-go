package mcp

import (
	"context"
	"testing"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

// The admin server lists every admin tool: reads marked read-only, the
// customer reply open-world.
func TestAdminServerAnnotations(t *testing.T) {
	s := New(Options{AdminCatalogue: adminCatalogue(t)})
	ct, st := sdk.NewInMemoryTransports()
	ctx := context.Background()
	if _, err := s.adminServer().Connect(ctx, st, nil); err != nil {
		t.Fatal(err)
	}
	cs, err := sdk.NewClient(&sdk.Implementation{Name: "t", Version: "1"}, nil).Connect(ctx, ct, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = cs.Close() }()
	res, err := cs.ListTools(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Tools) != 37 {
		t.Fatalf("%d tools", len(res.Tools))
	}
	for _, tool := range res.Tools {
		a := tool.Annotations
		switch tool.Name {
		case "list_errors", "get_ticket":
			if !a.ReadOnlyHint {
				t.Errorf("%s not read-only", tool.Name)
			}
		case "reply_to_ticket":
			if a.ReadOnlyHint || a.OpenWorldHint == nil || !*a.OpenWorldHint {
				t.Errorf("reply_to_ticket: %+v", a)
			}
		case "update_error":
			if a.ReadOnlyHint {
				t.Errorf("update_error read-only")
			}
		}
	}
}
