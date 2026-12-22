package identity

import (
	"context"
	"slices"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// PermissionExtender returns permissions a member holds beyond their
// company role's (a department lead may create templates while the
// Departments extension is active). It runs under the member's tenant.
type PermissionExtender func(ctx context.Context, q *db.Queries, userID uuid.UUID) ([]string, error)

// AddPermissionExtender installs f: its keys are added to every member
// principal (sessions and connected apps) built from now on. Install them
// at wiring time, before the service serves requests.
func (s *Service) AddPermissionExtender(f PermissionExtender) { s.permExt = append(s.permExt, f) }

// extendPermissions merges the extenders' keys into perms, de-duplicated
// and sorted (principal.Has searches them).
func (s *Service) extendPermissions(ctx context.Context, userID uuid.UUID, perms []string) ([]string, error) {
	for _, f := range s.permExt {
		extra, err := f(ctx, s.q, userID)
		if err != nil {
			return nil, err
		}
		perms = append(perms, extra...)
	}
	slices.Sort(perms)
	return slices.Compact(perms), nil
}
