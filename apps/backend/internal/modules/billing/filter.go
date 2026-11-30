package billing

import (
	"strings"

	"github.com/jackc/pgx/v5/pgtype"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

// ListFilter narrows a platform list (Phase 18 P2): free text and a date
// range (UTC days, both ends included).
type ListFilter struct {
	Q        *string
	From, To pgtype.Date
	Plan     *string
}

// NewListFilter builds a filter from the query parameters. A payment
// reference may be typed as shown (MSR-4F8K-002C-7): dashes and spaces are
// dropped and letters upper-cased, the way references are stored.
func NewListFilter(q *string, from, to *openapi_types.Date) ListFilter {
	var f ListFilter
	if q != nil {
		if v := strings.TrimSpace(*q); v != "" {
			if r := strings.ToUpper(strings.NewReplacer("-", "", " ", "").Replace(v)); strings.HasPrefix(r, "MSR") {
				v = r
			}
			f.Q = &v
		}
	}
	if from != nil {
		f.From = pgtype.Date{Time: from.Time, Valid: true}
	}
	if to != nil {
		f.To = pgtype.Date{Time: to.Time, Valid: true}
	}
	return f
}
