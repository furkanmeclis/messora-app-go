package departments

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
)

// PayloadDepartment is webhooks.DepartmentRefFunc: the conversation's
// department and routing reason while the extension is active (the
// fields disappear otherwise, D20).
func (s *Service) PayloadDepartment(ctx context.Context, q *db.Queries, conversationID uuid.UUID) (*webhooks.DepartmentRef, string, error) {
	ok, err := s.gate.Active(ctx, KeyDepartments)
	if err != nil || !ok {
		return nil, "", err
	}
	c, err := q.GetConversation(ctx, conversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, "", nil
	}
	if err != nil || c.DepartmentID == nil {
		return nil, "", err
	}
	d, err := q.GetDepartment(ctx, *c.DepartmentID)
	if err != nil {
		return nil, "", err
	}
	reason := ""
	if c.RoutingReason != nil {
		reason = *c.RoutingReason
	}
	return &webhooks.DepartmentRef{ID: d.ID, Code: d.Code, Name: d.Name}, reason, nil
}

// ScopeExtension is the extension an API key scope comes with ("" for
// the core): the departments, tickets and SLA modules, and the transfer
// and routing permissions.
func ScopeExtension(scope, module string) string {
	switch {
	case scope == "conversations.transfer" || scope == "conversations.route" || module == "departments":
		return KeyDepartments
	case module == "tickets":
		return KeyTickets
	case module == "sla":
		return KeySLA
	}
	return ""
}

// ScopeAllowed is the identity module's scope gate: a scope whose
// extension is not active cannot be granted to an API key (existing keys
// keep it; the extension gate refuses their calls).
func (s *Service) ScopeAllowed(ctx context.Context, scope, module string) (string, bool, error) {
	key := ScopeExtension(scope, module)
	if key == "" {
		return "", true, nil
	}
	ok, err := s.gate.Active(ctx, key)
	return key, ok, err
}

// ExtensionActive reports whether an extension is active (the webhook
// event list marks the departments events with it).
func (s *Service) ExtensionActive(ctx context.Context, key string) (bool, error) {
	return s.gate.Active(ctx, key)
}
