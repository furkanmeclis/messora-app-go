package identity

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func TestPermissionExtenderMerges(t *testing.T) {
	s := &Service{}
	agent := uuid.New()
	s.AddPermissionExtender(func(_ context.Context, _ *db.Queries, id uuid.UUID) ([]string, error) {
		if id == agent {
			return []string{"templates.create", "conversations.read"}, nil
		}
		return nil, nil
	})
	base := []string{"contacts.read", "conversations.read", "templates.read"}
	got, err := s.extendPermissions(context.Background(), agent, slices.Clone(base))
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"contacts.read", "conversations.read", "templates.create", "templates.read"}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	if got, _ := s.extendPermissions(context.Background(), uuid.New(), slices.Clone(base)); !slices.Equal(got, base) {
		t.Fatalf("other user: %v", got)
	}
	boom := errors.New("boom")
	s.AddPermissionExtender(func(context.Context, *db.Queries, uuid.UUID) ([]string, error) { return nil, boom })
	if _, err := s.extendPermissions(context.Background(), agent, base); !errors.Is(err, boom) {
		t.Fatalf("error: %v", err)
	}
}
