package departments

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// NumberMethod places a conversation by the number it came in on
// (department_number_rules).
type NumberMethod struct{}

// Kind implements Method.
func (NumberMethod) Kind() string { return MethodNumber }

// Place implements Method.
func (NumberMethod) Place(ctx context.Context, q *db.Queries, in RouteInput) (Decision, bool, error) {
	id, err := q.DepartmentForNumber(ctx, in.Conversation.PhoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Decision{}, false, nil
	}
	if err != nil {
		return Decision{}, false, err
	}
	return Decision{DepartmentID: id}, true, nil
}

// TagMethod places a conversation by the contact's tags: the first tag
// rule by position (department_tag_rules).
type TagMethod struct{}

// Kind implements Method.
func (TagMethod) Kind() string { return MethodTag }

// Place implements Method.
func (TagMethod) Place(ctx context.Context, q *db.Queries, in RouteInput) (Decision, bool, error) {
	id, err := q.DepartmentForContactTags(ctx, in.Conversation.ContactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Decision{}, false, nil
	}
	if err != nil {
		return Decision{}, false, err
	}
	return Decision{DepartmentID: id}, true, nil
}
