package platform

import (
	"context"
	"net/netip"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/support"
)

// accountUse adds to an account's page how the person signs in, where they
// are signed in, their phones and the support tickets they opened.
func (s *Service) accountUse(ctx context.Context, id uuid.UUID, out *api.PlatformUserDetail) error {
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FROM webauthn_credentials WHERE user_id = $1`, id).Scan(&out.SignIn.Passkeys); err != nil {
		return err
	}
	rows, err := s.pool.Query(ctx, `SELECT created_at, last_used_at, provider FROM user_identities WHERE user_id = $1 ORDER BY provider`, id)
	if err != nil {
		return err
	}
	if out.SignIn.Providers, err = collect(rows, out.SignIn.Providers); err != nil {
		return err
	}

	rows, err = s.pool.Query(ctx, `SELECT x.id, t.id, t.slug, t.name, x.device_id IS NOT NULL, x.user_agent, x.ip, x.created_at, x.last_seen_at
		FROM user_sessions x JOIN tenants t ON t.id = x.tenant_id
		WHERE x.user_id = $1 AND x.revoked_at IS NULL AND x.expires_at > now() AND x.support_grant_id IS NULL
		ORDER BY x.last_seen_at DESC, x.id LIMIT 20`, id)
	if err != nil {
		return err
	}
	out.Sessions, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (v api.PlatformUserSession, err error) {
		var ip *netip.Addr
		err = r.Scan(&v.Id, &v.Tenant.Id, &v.Tenant.Slug, &v.Tenant.Name, &v.Mobile, &v.UserAgent, &ip, &v.CreatedAt, &v.LastSeenAt)
		if ip != nil {
			a := ip.String()
			v.Ip = &a
		}
		return v, err
	})
	if err != nil {
		return err
	}

	rows, err = s.pool.Query(ctx, `SELECT d.id, t.id, t.slug, t.name, d.platform, d.name, d.os_version, d.app_version, d.last_seen_at
		FROM mobile_devices d JOIN tenants t ON t.id = d.tenant_id
		WHERE d.user_id = $1 ORDER BY d.last_seen_at DESC, d.id LIMIT 20`, id)
	if err != nil {
		return err
	}
	out.Devices, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (v api.PlatformUserDevice, err error) {
		err = r.Scan(&v.Id, &v.Tenant.Id, &v.Tenant.Slug, &v.Tenant.Name, &v.Platform, &v.Name, &v.OsVersion, &v.AppVersion, &v.LastSeenAt)
		return v, err
	})
	if err != nil {
		return err
	}

	rows, err = s.pool.Query(ctx, `SELECT id, number, subject, status, last_activity_at FROM support_tickets
		WHERE created_by = $1 OR linked_user_id = $1 ORDER BY id DESC LIMIT 10`, id)
	if err != nil {
		return err
	}
	out.Tickets, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (v api.PlatformUserTicket, err error) {
		var n int64
		err = r.Scan(&v.Id, &n, &v.Subject, &v.Status, &v.LastActivityAt)
		v.Number = support.Number(n)
		return v, err
	})
	return err
}

// collect scans rows into structs of into's element type, field by field: the
// API's inline types have no name to give.
func collect[T any](rows pgx.Rows, _ []T) ([]T, error) {
	return pgx.CollectRows(rows, pgx.RowToStructByPos[T])
}
