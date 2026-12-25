-- Platform queries. Unless noted, they run as
-- messora_platform (tenant.Platform context): the tenant registry, global
-- accounts, memberships of every tenant and the admin panel's own tables.

-- ── Tenants ─────────────────────────────────────────────────────────────────

-- name: CreateTenant :one
INSERT INTO tenants (slug, name, subscription_status, trial_ends_at, plan_key, plan_changed_at, country, country_source)
VALUES (@slug, @name, @subscription_status, sqlc.narg(trial_ends_at), sqlc.narg(plan_key), now(), @country, @country_source)
RETURNING *;

-- name: GetTenantCountry :one
-- The region of the connection's tenant: it decides how the company is billed.
SELECT country FROM tenants WHERE id = app_tenant_id();

-- name: SetTenantCountry :one
-- Platform work (the tenants table): the owner in Settings or the platform admin.
UPDATE tenants SET country = @country, country_source = @country_source, country_changed_at = now(), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: GetTenant :one
SELECT * FROM tenants WHERE id = @id;

-- name: GetTenantForUpdate :one
SELECT * FROM tenants WHERE id = @id FOR UPDATE;

-- name: SlugInUse :one
-- Deleted tenants keep their slug: an address is never handed to someone else.
SELECT EXISTS (SELECT 1 FROM tenants WHERE slug = @slug
               UNION ALL SELECT 1 FROM tenant_domains WHERE hostname = @hostname);

-- name: ListTenants :many
SELECT t.*,
       (SELECT count(*) FROM tenant_memberships m WHERE m.tenant_id = t.id AND m.status = 'active') AS member_count,
       coalesce((SELECT d.hostname FROM tenant_domains d WHERE d.tenant_id = t.id AND d.is_primary), '')::text AS primary_host
FROM tenants t
WHERE (sqlc.narg(query)::text IS NULL
       OR t.slug ILIKE '%' || sqlc.narg(query)::text || '%'
       OR t.name ILIKE '%' || sqlc.narg(query)::text || '%'
       OR EXISTS (SELECT 1 FROM tenant_domains d WHERE d.tenant_id = t.id AND d.hostname ILIKE '%' || sqlc.narg(query)::text || '%'))
  AND (sqlc.narg(status)::text IS NULL OR t.status = sqlc.narg(status)::text)
  AND (sqlc.narg(after)::uuid IS NULL OR t.id < sqlc.narg(after)::uuid)
ORDER BY t.id DESC
LIMIT @lim;

-- name: CountTenants :one
SELECT count(*) FROM tenants t
WHERE (sqlc.narg(query)::text IS NULL
       OR t.slug ILIKE '%' || sqlc.narg(query)::text || '%'
       OR t.name ILIKE '%' || sqlc.narg(query)::text || '%'
       OR EXISTS (SELECT 1 FROM tenant_domains d WHERE d.tenant_id = t.id AND d.hostname ILIKE '%' || sqlc.narg(query)::text || '%'))
  AND (sqlc.narg(status)::text IS NULL OR t.status = sqlc.narg(status)::text);

-- name: UpdateTenant :one
UPDATE tenants SET
    name = coalesce(sqlc.narg(name), name),
    trial_ends_at = CASE WHEN @set_trial::bool THEN sqlc.narg(trial_ends_at) ELSE trial_ends_at END,
    subscription_status = coalesce(sqlc.narg(subscription_status), subscription_status),
    updated_at = now()
WHERE id = @id
RETURNING *;

-- name: SuspendTenant :one
UPDATE tenants SET status = 'suspended', suspended_at = now(), suspended_reason = @reason, updated_at = now()
WHERE id = @id AND status = 'active'
RETURNING *;

-- name: UnsuspendTenant :one
UPDATE tenants SET status = 'active', suspended_at = NULL, suspended_reason = NULL, updated_at = now()
WHERE id = @id AND status = 'suspended'
RETURNING *;

-- name: CountTenantMembers :one
SELECT count(*) FROM tenant_memberships WHERE tenant_id = @tenant_id AND status = 'active';

-- name: PlatformCounts :one
-- @first is the installation's own company: it is no customer.
SELECT
    (SELECT count(*) FROM tenants WHERE id <> @first::uuid AND status <> 'deleted') AS tenants,
    (SELECT count(*) FROM tenants WHERE id <> @first::uuid AND status = 'active') AS active_tenants,
    (SELECT count(*) FROM tenants WHERE id <> @first::uuid AND status = 'suspended') AS suspended_tenants,
    (SELECT count(*) FROM tenants WHERE id <> @first::uuid AND status = 'active' AND subscription_status = 'trial') AS trial_tenants,
    (SELECT count(*) FROM users) AS users,
    (SELECT count(*) FROM tenants WHERE id <> @first::uuid AND created_at > now() - interval '7 days') AS signups_7d,
    (SELECT count(*) FROM support_access_grants WHERE ended_at IS NULL AND expires_at > now()) AS active_support_sessions;

-- name: TenantOwners :many
SELECT u.id, u.email, u.name
FROM tenant_memberships m JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id
WHERE m.tenant_id = @tenant_id AND r.key = 'owner' AND m.status = 'active'
ORDER BY m.created_at;

-- ── Domains ─────────────────────────────────────────────────────────────────

-- name: CreateTenantDomain :one
INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at, is_primary, verification_token)
VALUES (@tenant_id, @hostname, @kind, sqlc.narg(verified_at), @is_primary, sqlc.narg(verification_token))
RETURNING *;

-- name: ListTenantDomains :many
SELECT * FROM tenant_domains WHERE tenant_id = @tenant_id ORDER BY is_primary DESC, created_at;

-- name: GetTenantDomain :one
SELECT * FROM tenant_domains WHERE id = @id;

-- name: ListDomainsToRecheck :many
-- Custom domains added in the last week and still unverified, not checked
-- in the last few minutes: the periodic check verifies them once their
-- TXT record is in place, without the admin pressing "Verify". So does one
-- that lost its verification lately.
SELECT id FROM tenant_domains
WHERE kind = 'custom' AND verified_at IS NULL AND verification_token IS NOT NULL
  AND (created_at > now() - interval '7 days' OR check_failing_since > now() - interval '30 days')
  AND (last_checked_at IS NULL OR last_checked_at < now() - interval '5 minutes')
ORDER BY last_checked_at NULLS FIRST LIMIT 50;

-- name: ListVerifiedDomainsToRecheck :many
-- Verified custom domains whose TXT record was not looked up in the last day.
SELECT id FROM tenant_domains
WHERE kind = 'custom' AND verified_at IS NOT NULL AND verification_token IS NOT NULL
  AND (last_checked_at IS NULL OR last_checked_at < now() - interval '20 hours')
ORDER BY last_checked_at NULLS FIRST LIMIT 20;

-- name: RecordVerifiedDomainCheck :one
-- The daily check of a verified domain. missing: the record is definitely
-- not there; found: it is; neither: the lookup failed and says nothing.
UPDATE tenant_domains SET
    last_checked_at = now(),
    last_check_error = CASE WHEN @found::bool THEN NULL WHEN @missing::bool THEN sqlc.narg(error) ELSE last_check_error END,
    check_failing_since = CASE WHEN @found::bool THEN NULL WHEN @missing::bool THEN coalesce(check_failing_since, now()) ELSE check_failing_since END
WHERE id = @id
RETURNING *;

-- name: UnverifyDomain :exec
UPDATE tenant_domains SET verified_at = NULL, is_primary = false WHERE id = @id;

-- name: PrimaryHost :one
-- The address a tenant's links point at: its primary domain, or its
-- oldest verified one.
SELECT hostname FROM tenant_domains
WHERE tenant_id = @tenant_id AND verified_at IS NOT NULL
ORDER BY is_primary DESC, created_at
LIMIT 1;

-- name: RecordDomainCheck :one
UPDATE tenant_domains SET
    last_checked_at = now(),
    last_check_error = sqlc.narg(error),
    check_failing_since = CASE WHEN @verified::bool THEN NULL ELSE check_failing_since END,
    verified_at = CASE WHEN @verified::bool THEN coalesce(verified_at, now()) ELSE verified_at END
WHERE id = @id
RETURNING *;

-- name: DeleteTenantDomain :execrows
DELETE FROM tenant_domains WHERE id = @id;

-- name: ClearPrimaryDomain :exec
-- Step one of switching the main address: the unique index allows one
-- primary per company and is checked row by row, so the old one is
-- cleared before the new one is set (one UPDATE flipping both can fail).
UPDATE tenant_domains SET is_primary = false WHERE tenant_id = @tenant_id AND is_primary AND id <> @id;

-- name: SetPrimaryDomain :exec
UPDATE tenant_domains SET is_primary = true WHERE id = @id AND tenant_id = @tenant_id;

-- ── Accounts ────────────────────────────────────────────────────────────────

-- name: SearchUsers :many
SELECT u.*,
       (SELECT count(*) FROM tenant_memberships m WHERE m.user_id = u.id) AS membership_count
FROM users u
WHERE (sqlc.narg(query)::text IS NULL
       OR u.email ILIKE '%' || sqlc.narg(query)::text || '%'
       OR u.name ILIKE '%' || sqlc.narg(query)::text || '%')
  AND (sqlc.narg(after)::uuid IS NULL OR u.id < sqlc.narg(after)::uuid)
ORDER BY u.id DESC
LIMIT @lim;

-- name: ListMembershipsOfUser :many
-- Every company the person belongs to, with the address of each.
SELECT t.id AS tenant_id, t.slug, t.name AS tenant_name, t.status AS tenant_status,
       m.status, m.created_at, r.key AS role_key, r.name AS role_name,
       coalesce((SELECT d.hostname FROM tenant_domains d
                 WHERE d.tenant_id = t.id AND d.verified_at IS NOT NULL
                 ORDER BY d.is_primary DESC, d.created_at LIMIT 1), '')::text AS host
FROM tenant_memberships m
JOIN tenants t ON t.id = m.tenant_id
JOIN roles r ON r.id = m.role_id
WHERE m.user_id = @user_id AND t.status <> 'deleted'
ORDER BY t.name, t.id;

-- name: GetMembershipIn :one
SELECT m.status, r.key AS role_key, t.status AS tenant_status
FROM tenant_memberships m JOIN roles r ON r.id = m.role_id JOIN tenants t ON t.id = m.tenant_id
WHERE m.tenant_id = @tenant_id AND m.user_id = @user_id;

-- name: SetUserStatus :exec
UPDATE users SET status = @status, updated_at = now() WHERE id = @id;

-- name: RequirePasswordReset :exec
UPDATE users SET password_reset_required = true, updated_at = now() WHERE id = @id;

-- name: SetPlatformAdmin :exec
-- platform_admin_since keeps the first grant (a repeated grant changes
-- nothing) and is cleared on revocation.
UPDATE users SET is_platform_admin = @is_platform_admin,
    platform_admin_since = CASE WHEN @is_platform_admin::boolean THEN coalesce(platform_admin_since, now()) END,
    platform_mfa_reset = platform_mfa_reset AND @is_platform_admin::boolean,
    updated_at = now()
WHERE id = @id;

-- name: SetPlatformMFAReset :exec
-- Whether a platform admin may reset two-factor sign-in.
UPDATE users SET platform_mfa_reset = @allowed::boolean, updated_at = now() WHERE id = @id AND is_platform_admin;

-- name: GiveFirstPlatformMFAReset :exec
-- The first platform admin (bootstrap, or created on the server) may reset
-- two-factor sign-in while no other active admin may.
UPDATE users u SET platform_mfa_reset = true
WHERE u.id = @id AND u.is_platform_admin
  AND NOT EXISTS (SELECT 1 FROM users o WHERE o.is_platform_admin AND o.status = 'active' AND o.platform_mfa_reset);

-- name: ResetSecondFactor :exec
-- Removes the person's authenticator and asks for a new set-up and a new
-- password at the next sign-in.
UPDATE users SET totp_secret_enc = NULL, totp_confirmed_at = NULL, mfa_setup_required_at = @at::timestamptz,
    password_reset_required = true, updated_at = now()
WHERE id = @id;

-- name: RevokeOAuthGrantsOfUser :execrows
-- The person's connected apps in every company (platform role policy).
UPDATE oauth_grants SET revoked_at = now(), revoked_by = @revoked_by::text, updated_at = now()
WHERE user_id = @user_id AND revoked_at IS NULL;

-- name: WasPlatformAdminSince :one
-- Whether the account's platform admin role was removed at or after @since.
SELECT EXISTS (SELECT 1 FROM platform_audit_logs
    WHERE action = 'platform.admin_revoke' AND entity_id = @id::uuid AND occurred_at >= @since::timestamptz)::boolean;

-- name: CountPlatformAdmins :one
SELECT count(*) FROM users WHERE is_platform_admin AND status = 'active';

-- name: ListPlatformAdminAccounts :many
-- Every platform admin, disabled accounts included (the panel's list).
SELECT id, email, name, status, totp_confirmed_at, last_login_at, platform_admin_since, created_at, platform_mfa_reset
FROM users WHERE is_platform_admin
ORDER BY platform_admin_since NULLS FIRST, created_at, id;

-- name: LockActivePlatformAdmins :many
-- Locks the active platform admins, in a fixed order, for the last-admin
-- check of a revocation: two revocations at once cannot both pass it.
SELECT id FROM users WHERE is_platform_admin AND status = 'active' ORDER BY id FOR UPDATE;

-- name: RevokeUserSessionsEverywhere :execrows
-- Every tenant's sessions of the user (platform role policy).
UPDATE user_sessions SET revoked_at = now()
WHERE user_id = @user_id AND revoked_at IS NULL AND id <> coalesce(sqlc.narg(except_id), '00000000-0000-0000-0000-000000000000'::uuid);

-- name: RevokePlatformSessionsOf :execrows
UPDATE platform_sessions SET revoked_at = now()
WHERE user_id = @user_id AND revoked_at IS NULL AND id <> coalesce(sqlc.narg(except_id), '00000000-0000-0000-0000-000000000000'::uuid);

-- ── E-mail verification ─────────────────────────────────────────────────────

-- name: CreateEmailVerification :exec
INSERT INTO email_verification_tokens (user_id, tenant_id, token_hash, expires_at)
VALUES (@user_id, @tenant_id, @token_hash, @expires_at);

-- name: GetEmailVerification :one
SELECT v.*, u.email, u.email_verified_at, u.name AS user_name, u.locale, t.slug, t.name AS tenant_name
FROM email_verification_tokens v
JOIN users u ON u.id = v.user_id
JOIN tenants t ON t.id = v.tenant_id
WHERE v.token_hash = @token_hash
FOR UPDATE OF v;

-- name: UseEmailVerification :exec
UPDATE email_verification_tokens SET used_at = now() WHERE user_id = @user_id AND used_at IS NULL;

-- name: LatestVerificationTenant :one
SELECT tenant_id FROM email_verification_tokens WHERE user_id = @user_id ORDER BY created_at DESC LIMIT 1;

-- ── Platform sessions ───────────────────────────────────────────────────────

-- name: CreatePlatformSession :one
INSERT INTO platform_sessions (user_id, token_hash, ip, user_agent, reauth_at, expires_at)
VALUES (@user_id, @token_hash, sqlc.narg(ip), sqlc.narg(user_agent), now(), @expires_at)
RETURNING *;

-- name: GetActivePlatformSession :one
SELECT s.*, u.status AS user_status, u.is_platform_admin, u.name AS user_name, u.email, u.totp_confirmed_at
FROM platform_sessions s JOIN users u ON u.id = s.user_id
WHERE s.token_hash = @token_hash AND s.revoked_at IS NULL AND s.expires_at > now();

-- name: TouchPlatformSession :exec
UPDATE platform_sessions SET last_seen_at = now() WHERE id = @id;

-- name: RevokePlatformSession :execrows
UPDATE platform_sessions SET revoked_at = now() WHERE id = @id AND revoked_at IS NULL;

-- name: MarkPlatformSessionReauthenticated :one
UPDATE platform_sessions SET reauth_at = now() WHERE id = @id RETURNING reauth_at;

-- name: DeleteExpiredPlatformSessions :execrows
DELETE FROM platform_sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days';

-- ── Support access ──────────────────────────────────────────────────────────

-- name: CreateSupportGrant :one
INSERT INTO support_access_grants (tenant_id, admin_id, reason, read_only, expires_at)
VALUES (@tenant_id, @admin_id, @reason, @read_only, @expires_at)
RETURNING *;

-- name: GetSupportGrant :one
SELECT g.*, u.email AS admin_email, u.name AS admin_name, t.name AS tenant_name, t.slug
FROM support_access_grants g JOIN users u ON u.id = g.admin_id JOIN tenants t ON t.id = g.tenant_id
WHERE g.id = @id;

-- name: ListSupportGrants :many
SELECT g.*, u.email AS admin_email, u.name AS admin_name, t.name AS tenant_name, t.slug
FROM support_access_grants g JOIN users u ON u.id = g.admin_id JOIN tenants t ON t.id = g.tenant_id
WHERE (sqlc.narg(tenant_id)::uuid IS NULL OR g.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(active)::boolean IS NULL
       OR (sqlc.narg(active)::boolean = (g.ended_at IS NULL AND g.expires_at > now())))
  AND (sqlc.narg(from_date)::date IS NULL OR g.created_at >= sqlc.narg(from_date)::date)
  AND (sqlc.narg(to_date)::date IS NULL OR g.created_at < sqlc.narg(to_date)::date + 1)
ORDER BY g.created_at DESC
LIMIT @lim;

-- name: EndSupportGrant :one
UPDATE support_access_grants SET ended_at = now() WHERE id = @id AND ended_at IS NULL RETURNING *;

-- name: RevokeSupportSessions :execrows
UPDATE user_sessions SET revoked_at = now() WHERE support_grant_id = @grant_id AND revoked_at IS NULL;

-- name: CreateSupportSession :one
-- Inside the tenant (app.tenant_id set for the transaction).
INSERT INTO user_sessions (user_id, token_hash, ip, user_agent, reauth_at, expires_at, support_grant_id, read_only)
VALUES (@user_id, @token_hash, sqlc.narg(ip), sqlc.narg(user_agent), NULL, @expires_at, @support_grant_id, @read_only)
RETURNING *;

-- name: GetSupportGrantForSession :one
-- The grant of a support session, read by the tenant's session lookup.
SELECT g.id, g.reason, g.read_only, g.expires_at, g.ended_at, u.name AS admin_name, u.email AS admin_email
FROM support_access_grants g JOIN users u ON u.id = g.admin_id
WHERE g.id = @id;

-- ── Platform settings and audit ─────────────────────────────────────────────

-- name: GetPlatformSetting :one
SELECT value FROM platform_settings WHERE key = @key;

-- name: UpsertPlatformSetting :exec
INSERT INTO platform_settings (key, value) VALUES (@key, @value)
ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now();

-- name: DeletePlatformSetting :exec
DELETE FROM platform_settings WHERE key = @key;

-- name: InsertPlatformAuditLog :exec
INSERT INTO platform_audit_logs (actor_id, actor_email, action, entity_type, entity_id, tenant_id, request_id, ip, user_agent, changes,
                                 via, via_client)
VALUES (sqlc.narg(actor_id), sqlc.narg(actor_email), @action, sqlc.narg(entity_type), sqlc.narg(entity_id), sqlc.narg(tenant_id),
        sqlc.narg(request_id), sqlc.narg(ip), sqlc.narg(user_agent), @changes, sqlc.narg(via), sqlc.narg(via_client));

-- name: ListPlatformAuditLogs :many
SELECT a.*, t.slug AS tenant_slug
FROM platform_audit_logs a LEFT JOIN tenants t ON t.id = a.tenant_id
WHERE (sqlc.narg(tenant_id)::uuid IS NULL OR a.tenant_id = sqlc.narg(tenant_id)::uuid)
  AND (sqlc.narg(after)::uuid IS NULL OR a.id < sqlc.narg(after)::uuid)
ORDER BY a.id DESC
LIMIT @lim;

-- name: SetTenantLocal :exec
-- Scopes the rest of the transaction to one tenant (row-level security of
-- the tenant tables). Only for platform transactions that create or touch
-- that tenant's rows.
SELECT set_config('app.tenant_id', @tenant_id::text, true);

-- ── The shared app host ────────────────────────────────────────────────────
-- name: SessionTenantByHash :one
-- The tenant of a workspace session, for the shared app host (platform
-- role, migration 00031's policy). Authentication follows in that tenant.
SELECT tenant_id FROM user_sessions WHERE token_hash = @token_hash;

-- name: APIKeyTenantByHash :one
-- The tenant of an API key, for the shared app host (platform role,
-- migration 00037's read-only policy).
SELECT tenant_id FROM api_keys WHERE key_hash = @key_hash;

-- name: ListSignInMemberships :many
-- The workspaces a person can sign in to at the shared app host, the one
-- they signed in to most recently first (support sessions do not count).
SELECT m.tenant_id,
       coalesce((SELECT max(s.created_at) FROM user_sessions s
                 WHERE s.tenant_id = m.tenant_id AND s.user_id = m.user_id AND s.support_grant_id IS NULL),
                'epoch'::timestamptz)::timestamptz AS last_sign_in
FROM tenant_memberships m
JOIN tenants t ON t.id = m.tenant_id
WHERE m.user_id = @user_id AND m.status = 'active' AND t.status = 'active'
ORDER BY last_sign_in DESC, m.created_at, m.tenant_id;

-- name: SetTenantSlug :one
UPDATE tenants SET slug = @slug, updated_at = now() WHERE id = @id RETURNING *;

-- name: TenantSubdomain :one
SELECT * FROM tenant_domains WHERE tenant_id = @tenant_id AND kind = 'subdomain'
ORDER BY created_at LIMIT 1;

-- name: RenameTenantDomain :one
UPDATE tenant_domains SET hostname = @hostname, verified_at = coalesce(verified_at, now())
WHERE id = @id RETURNING *;

-- name: GetBackupProbe :one
-- What the monitor last saw of the database backup.
SELECT level FROM status_probes WHERE key = 'backup';
