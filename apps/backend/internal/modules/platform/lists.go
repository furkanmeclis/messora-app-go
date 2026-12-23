package platform

import (
	"context"
	"encoding/json"
	"fmt"
	"net/netip"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The admin panel's lists: filters, sorting and numbered
// pages with a total next to the original cursor paging. The statements are
// built here because sqlc cannot vary ORDER BY; every value is a bound
// parameter, only the ORDER BY clause comes from a fixed map.

// Page is one page of a list.
type Page[T any] struct {
	Rows []T
	// Next is the cursor of the next page (cursor paging), Total the
	// matching rows (numbered pages); one of them is set.
	Next  string
	Total *int64
}

// where collects the conditions and arguments of a statement.
type where struct {
	conds []string
	args  []any
}

func (w *where) add(cond string, args ...any) {
	// $? placeholders are numbered in order.
	for _, a := range args {
		w.args = append(w.args, a)
		cond = strings.Replace(cond, "$?", fmt.Sprintf("$%d", len(w.args)), 1)
	}
	w.conds = append(w.conds, cond)
}

// like adds one ILIKE pattern used by every $? of cond.
func (w *where) like(cond, q string) {
	w.args = append(w.args, "%"+escapeLike(q)+"%")
	w.conds = append(w.conds, strings.ReplaceAll(cond, "$?", fmt.Sprintf("$%d", len(w.args))))
}

func (w *where) sql() string {
	if len(w.conds) == 0 {
		return "TRUE"
	}
	return strings.Join(w.conds, " AND ")
}

func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

func trimmed(p *string) string {
	if p == nil {
		return ""
	}
	return strings.TrimSpace(*p)
}

// dateRange adds created_at bounds (UTC days, both included).
func (w *where) dateRange(col string, from, to *openapi_types.Date) {
	if from != nil {
		w.add(col+" >= $?", from.Time)
	}
	if to != nil {
		w.add(col+" < $?", to.AddDate(0, 0, 1))
	}
}

// paging returns limit and offset of a numbered page, or the keyset cursor.
func paging(page *int, limit *int, cursor *string) (lim int32, offset int, after *uuid.UUID, numbered bool, err error) {
	lim = 50
	if limit != nil {
		lim = pageLimit(*limit)
	}
	if page != nil {
		return lim, (max(*page, 1) - 1) * int(lim), nil, true, nil
	}
	if cursor != nil && *cursor != "" {
		id, perr := uuid.Parse(*cursor)
		if perr != nil {
			return 0, 0, nil, false, apperr.Validation("cursor", "Invalid cursor")
		}
		after = &id
	}
	return lim, 0, after, false, nil
}

// run executes a page: count + rows for numbered pages, keyset otherwise.
func runPage[T any](ctx context.Context, s *Service, from string, w *where, order string, lim int32, offset int, after *uuid.UUID,
	numbered bool, cols string, scan func(pgx.Rows) (T, uuid.UUID, error), idCol string) (Page[T], error) {
	ctx = pctx(ctx)
	var out Page[T]
	if numbered {
		var total int64
		if err := s.pool.QueryRow(ctx, "SELECT count(*) FROM "+from+" WHERE "+w.sql(), w.args...).Scan(&total); err != nil {
			return out, err
		}
		out.Total = &total
	} else if after != nil {
		w.add(idCol+" < $?", *after)
	}
	args := append([]any{}, w.args...)
	args = append(args, lim+1)
	q := fmt.Sprintf("SELECT %s FROM %s WHERE %s ORDER BY %s LIMIT $%d", cols, from, w.sql(), order, len(args))
	if numbered {
		args = append(args, offset)
		q += fmt.Sprintf(" OFFSET $%d", len(args))
	}
	rows, err := s.pool.Query(ctx, q, args...)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	var ids []uuid.UUID
	for rows.Next() {
		v, id, err := scan(rows)
		if err != nil {
			return out, err
		}
		out.Rows = append(out.Rows, v)
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return out, err
	}
	if len(out.Rows) > int(lim) {
		out.Rows = out.Rows[:lim]
		if !numbered {
			out.Next = ids[lim-1].String()
		}
	}
	return out, nil
}

// ── Tenants ────────────────────────────────────────────────────────────────

var tenantOrder = map[api.PlatformTenantSort]string{
	api.PlatformTenantSortNewest:      "t.id DESC",
	api.PlatformTenantSortOldest:      "t.id ASC",
	api.PlatformTenantSortNameAsc:     "lower(t.name) ASC, t.id DESC",
	api.PlatformTenantSortNameDesc:    "lower(t.name) DESC, t.id DESC",
	api.PlatformTenantSortMembersDesc: "member_count DESC, t.id DESC",
	api.PlatformTenantSortTrialEnds:   "t.trial_ends_at ASC NULLS LAST, t.id DESC",
}

// TenantPage lists companies with the admin panel's filters.
func (s *Service) TenantPage(ctx context.Context, p api.ListPlatformTenantsParams) (Page[api.PlatformTenant], error) {
	lim, offset, after, numbered, err := paging(p.Page, p.Limit, p.Cursor)
	if err != nil {
		return Page[api.PlatformTenant]{}, err
	}
	order := tenantOrder[api.PlatformTenantSortNewest]
	if p.Sort != nil {
		o, ok := tenantOrder[*p.Sort]
		if !ok {
			return Page[api.PlatformTenant]{}, apperr.Validation("sort", "Unknown sort")
		}
		order, numbered = o, true
		if p.Page == nil {
			after = nil
		}
	}
	w := tenantWhere(p)
	const from = `(SELECT t.*, (SELECT count(*) FROM tenant_memberships m WHERE m.tenant_id = t.id AND m.status = 'active') AS member_count,
		coalesce((SELECT d.hostname FROM tenant_domains d WHERE d.tenant_id = t.id AND d.is_primary), '') AS primary_host FROM tenants t) t`
	cols := "t.id, t.slug, t.name, t.status, t.suspended_at, t.created_at, t.subscription_status, t.trial_ends_at, t.suspended_reason, t.plan_key, t.member_count, t.primary_host, t.country, t.country_source"
	return runPage(ctx, s, from, w, order, lim, offset, after, numbered, cols, func(r pgx.Rows) (api.PlatformTenant, uuid.UUID, error) {
		var t db.Tenant
		var members int64
		var host string
		if err := r.Scan(&t.ID, &t.Slug, &t.Name, &t.Status, &t.SuspendedAt, &t.CreatedAt, &t.SubscriptionStatus, &t.TrialEndsAt,
			&t.SuspendedReason, &t.PlanKey, &members, &host, &t.Country, &t.CountrySource); err != nil {
			return api.PlatformTenant{}, uuid.Nil, err
		}
		v := tenantView(t)
		v.MemberCount, v.PrimaryHost, v.Url = members, strPtr(host), s.linksURL(ctx, t.ID, host)
		return v, t.ID, nil
	}, "t.id")
}

// tenantWhere builds the conditions of the company list's filters.
func tenantWhere(p api.ListPlatformTenantsParams) *where {
	w := &where{}
	// The installation's own company is no customer: it is not listed.
	w.add("t.id <> $?", tenant.DefaultID)
	if q := trimmed(p.Q); q != "" {
		w.like(`(t.slug ILIKE $? OR t.name ILIKE $? OR EXISTS (SELECT 1 FROM tenant_domains d WHERE d.tenant_id = t.id AND d.hostname ILIKE $?))`, q)
	}
	if p.Status != nil {
		w.add("t.status = $?", string(*p.Status))
	}
	if p.SubscriptionStatus != nil {
		w.add("t.subscription_status = $?", string(*p.SubscriptionStatus))
	}
	switch plan := trimmed(p.Plan); plan {
	case "":
	case "none":
		w.add("t.plan_key IS NULL")
	default:
		w.add("t.plan_key = $?", plan)
	}
	if c := trimmed(p.Country); c != "" {
		w.add("t.country = $?", c)
	}
	if p.CountrySource != nil && len(*p.CountrySource) > 0 {
		sources := make([]string, len(*p.CountrySource))
		for i, s := range *p.CountrySource {
			sources[i] = string(s)
		}
		w.add("t.country_source = ANY($?)", sources)
	}
	w.dateRange("t.created_at", p.From, p.To)
	return w
}

// ── Accounts ───────────────────────────────────────────────────────────────

var userOrder = map[api.PlatformUserSort]string{
	api.PlatformUserSortNewest:    "u.id DESC",
	api.PlatformUserSortOldest:    "u.id ASC",
	api.PlatformUserSortEmailAsc:  "u.email ASC",
	api.PlatformUserSortEmailDesc: "u.email DESC",
	api.PlatformUserSortLastLogin: "u.last_login_at DESC NULLS LAST, u.id DESC",
}

// UserPage searches accounts with the admin panel's filters.
func (s *Service) UserPage(ctx context.Context, p api.ListPlatformUsersParams) (Page[api.PlatformUser], error) {
	lim, offset, after, numbered, err := paging(p.Page, p.Limit, p.Cursor)
	if err != nil {
		return Page[api.PlatformUser]{}, err
	}
	order := userOrder[api.PlatformUserSortNewest]
	if p.Sort != nil {
		o, ok := userOrder[*p.Sort]
		if !ok {
			return Page[api.PlatformUser]{}, apperr.Validation("sort", "Unknown sort")
		}
		order, numbered = o, true
	}
	w := &where{}
	if q := trimmed(p.Q); q != "" {
		w.like("(u.email::text ILIKE $? OR u.name ILIKE $?)", q)
	}
	if p.Status != nil {
		w.add("u.status = $?", string(*p.Status))
	}
	if p.PlatformAdmin != nil {
		w.add("u.is_platform_admin = $?", *p.PlatformAdmin)
	}
	if p.Mfa != nil {
		w.add("(u.totp_confirmed_at IS NOT NULL) = $?", *p.Mfa)
	}
	cols := `u.id, u.email, u.name, u.status, u.totp_confirmed_at, u.locked_until, u.last_login_at, u.created_at, u.email_verified_at,
		u.is_platform_admin, u.password_reset_required, (SELECT count(*) FROM tenant_memberships m WHERE m.user_id = u.id), u.country`
	return runPage(ctx, s, "users u", w, order, lim, offset, after, numbered, cols, func(r pgx.Rows) (api.PlatformUser, uuid.UUID, error) {
		var u db.User
		var n int64
		if err := r.Scan(&u.ID, &u.Email, &u.Name, &u.Status, &u.TotpConfirmedAt, &u.LockedUntil, &u.LastLoginAt, &u.CreatedAt,
			&u.EmailVerifiedAt, &u.IsPlatformAdmin, &u.PasswordResetRequired, &n, &u.Country); err != nil {
			return api.PlatformUser{}, uuid.Nil, err
		}
		return userView(u, n), u.ID, nil
	}, "u.id")
}

// ── Audit ──────────────────────────────────────────────────────────────────

// AuditPage lists platform audit entries with the admin panel's filters.
func (s *Service) AuditPage(ctx context.Context, p api.ListPlatformAuditLogsParams) (Page[api.PlatformAuditLog], error) {
	lim, offset, after, numbered, err := paging(p.Page, p.Limit, p.Cursor)
	if err != nil {
		return Page[api.PlatformAuditLog]{}, err
	}
	w := &where{}
	if p.TenantId != nil {
		w.add("a.tenant_id = $?", *p.TenantId)
	}
	if act := trimmed(p.Action); act != "" {
		if strings.HasSuffix(act, ".") {
			w.add("a.action LIKE $?", escapeLike(act)+"%")
		} else {
			w.add("a.action = $?", act)
		}
	}
	if et := trimmed(p.EntityType); et != "" {
		w.add("a.entity_type = $?", et)
	}
	if p.EntityId != nil {
		w.add("a.entity_id = $?", *p.EntityId)
	}
	if pk := trimmed(p.PlanKey); pk != "" {
		w.add("a.entity_type = 'plan' AND a.changes->>'key' = $?", pk)
	}
	if q := trimmed(p.Q); q != "" {
		w.like("(coalesce(a.actor_email, '') ILIKE $? OR a.action ILIKE $? OR a.changes::text ILIKE $?)", q)
	}
	w.dateRange("a.occurred_at", p.From, p.To)
	from := "platform_audit_logs a LEFT JOIN tenants t ON t.id = a.tenant_id"
	cols := "a.id, a.occurred_at, a.actor_id, a.actor_email, a.action, a.entity_type, a.entity_id, a.ip, a.changes, a.tenant_id, t.slug"
	return runPage(ctx, s, from, w, "a.id DESC", lim, offset, after, numbered, cols, func(r pgx.Rows) (api.PlatformAuditLog, uuid.UUID, error) {
		var e api.PlatformAuditLog
		var ip *netip.Addr
		var changes []byte
		var tid *uuid.UUID
		var slug *string
		if err := r.Scan(&e.Id, &e.OccurredAt, &e.ActorId, &e.ActorEmail, &e.Action, &e.EntityType, &e.EntityId, &ip, &changes, &tid, &slug); err != nil {
			return e, uuid.Nil, err
		}
		e.Changes = map[string]any{}
		_ = json.Unmarshal(changes, &e.Changes)
		if ip != nil {
			v := ip.String()
			e.Ip = &v
		}
		if tid != nil && slug != nil {
			e.Tenant = &struct {
				Id   uuid.UUID `json:"id"`
				Slug string    `json:"slug"`
			}{Id: *tid, Slug: *slug}
		}
		return e, e.Id, nil
	}, "a.id")
}
