-- Notifications (internal/modules/notify, migration 00038).

-- ── Recipients ─────────────────────────────────────────────────────────────

-- name: ListNotifyRecipients :many
-- Active members of the workspace among ids (all active members with an
-- empty list), with what preferences and rendering need. perm, when not
-- empty, keeps only members whose role grants it.
SELECT u.id, u.name, u.email, u.locale, u.timezone FROM users u
JOIN tenant_memberships m ON m.user_id = u.id AND m.status = 'active'
WHERE u.status = 'active'
  AND (cardinality(@ids::uuid[]) = 0 OR u.id = ANY(@ids::uuid[]))
  AND (@perm::text = '' OR EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id = m.role_id AND rp.permission_key = @perm::text))
ORDER BY u.id;

-- name: ListMentionCandidates :many
-- Active members who can read conversations, for @mentions in notes.
SELECT u.id, u.name, u.email, bool_or(rp.permission_key = 'conversations.read_all')::bool AS reads_all FROM users u
JOIN tenant_memberships m ON m.user_id = u.id AND m.status = 'active'
JOIN role_permissions rp ON rp.role_id = m.role_id
WHERE u.status = 'active' AND rp.permission_key IN ('conversations.read', 'conversations.read_all')
GROUP BY u.id, u.name, u.email;

-- name: InsertNotificationReceipt :execrows
INSERT INTO notification_receipts (event_key, user_id) VALUES (@event_key, @user_id)
ON CONFLICT DO NOTHING;

-- name: ListWaitMembers :many
-- Every active member with what decides whether they can answer a customer
-- who waits (their permissions and active departments) and how they are told.
SELECT u.id, u.locale, u.timezone,
    (SELECT coalesce(array_agg(rp.permission_key), '{}') FROM role_permissions rp WHERE rp.role_id = m.role_id
        AND rp.permission_key IN ('conversations.read', 'conversations.read_all', 'conversations.reply'))::text[] AS permissions,
    (SELECT coalesce(array_agg(dm.department_id), '{}') FROM department_members dm JOIN departments d ON d.id = dm.department_id
        WHERE dm.user_id = u.id AND d.status = 'active')::uuid[] AS departments,
    p.events, p.email_digest, p.quiet_enabled, p.quiet_start, p.quiet_end
FROM users u
JOIN tenant_memberships m ON m.user_id = u.id AND m.status = 'active'
LEFT JOIN notification_preferences p ON p.user_id = u.id
WHERE u.status = 'active'
ORDER BY u.id;

-- ── Notifications ──────────────────────────────────────────────────────────

-- name: FindCoalescibleNotification :one
-- The recipient's unread notification of the same kind and object updated
-- within the window, locked: a repeated event folds into it.
SELECT * FROM notifications
WHERE user_id = @user_id AND kind = @kind AND group_key = @group_key AND group_key <> ''
  AND read_at IS NULL AND in_app = @in_app AND updated_at >= now() - make_interval(secs => @window_seconds::double precision)
ORDER BY updated_at DESC LIMIT 1 FOR UPDATE;

-- name: UpdateCoalescedNotification :one
UPDATE notifications SET count = count + 1, title = @title, body = @body, link = @link, data = @data, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: InsertNotification :one
INSERT INTO notifications (user_id, kind, category, group_key, title, body, link, data, in_app)
VALUES (@user_id, @kind, @category, @group_key, @title, @body, @link, @data, @in_app)
RETURNING *;

-- name: GetNotification :one
SELECT * FROM notifications WHERE id = @id;

-- name: ListNotifications :many
-- A person's notifications, newest first (cursor: older than before).
-- categories, when not NULL, keeps only those (an empty list: none).
SELECT * FROM notifications
WHERE user_id = @user_id AND in_app
  AND (sqlc.narg(before)::uuid IS NULL OR id < sqlc.narg(before)::uuid)
  AND (NOT @unread_only::bool OR read_at IS NULL)
  AND (sqlc.narg(categories)::text[] IS NULL OR category = ANY(sqlc.narg(categories)::text[]))
ORDER BY id DESC
LIMIT @lim;

-- name: CountUnreadNotifications :one
SELECT count(*) FROM notifications WHERE user_id = @user_id AND in_app AND read_at IS NULL;

-- name: CountUnreadNotificationsIn :one
-- As CountUnreadNotifications, of these categories only.
SELECT count(*) FROM notifications
WHERE user_id = @user_id AND in_app AND read_at IS NULL AND category = ANY(@categories::text[]);

-- name: ListNotificationsSince :many
-- Notifications created or updated since a moment (realtime re-sync).
SELECT * FROM notifications WHERE user_id = @user_id AND in_app AND updated_at >= @since
ORDER BY updated_at LIMIT @lim;

-- name: MarkNotificationRead :execrows
UPDATE notifications SET read_at = now() WHERE id = @id AND user_id = @user_id AND in_app AND read_at IS NULL;

-- name: MarkAllNotificationsRead :execrows
UPDATE notifications SET read_at = now() WHERE user_id = @user_id AND in_app AND read_at IS NULL;

-- name: MarkGroupNotificationsRead :many
-- The recipient's unread notifications of these kinds about these objects
-- (group_keys, e.g. the conversations they just read), and those of the
-- gathering kinds that are only about one of them. The first are served by
-- notifications_group_idx (the group_key <> '' term matches its predicate).
UPDATE notifications SET read_at = now()
WHERE id IN (
    SELECT n.id FROM notifications n
    WHERE n.user_id = @user_id AND n.kind = ANY(@kinds::text[]) AND n.group_key = ANY (@group_keys::text[]) AND n.group_key <> ''
      AND n.in_app AND n.read_at IS NULL
    UNION ALL
    SELECT n.id FROM notifications n
    WHERE n.user_id = @user_id AND n.kind = ANY(@gathering::text[]) AND n.group_key = ANY(@gathering_groups::text[]) AND n.group_key <> ''
      AND n.count = 1 AND n.data->>'conversation_id' = ANY (@group_keys::text[]) AND n.in_app AND n.read_at IS NULL)
RETURNING id;

-- ── Customers who wait (waits.go, migration 00430) ─────────────────────────

-- name: ListNotificationWaits :many
-- What everybody was told about customers who wait. live: the notification
-- with the number (shown, and the conversation when it is about one) is
-- unread.
SELECT w.user_id, w.kind, w.notification_id, w.announced_at, w.due_at, n.read_at, w.held, (n.id IS NOT NULL AND n.read_at IS NULL)::bool AS live,
    coalesce(n.count, 0)::int AS shown, coalesce(n.data->>'conversation_id', '')::text AS conversation
FROM notification_waits w LEFT JOIN notifications n ON n.id = w.notification_id;

-- name: OpenNotificationWaits :one
-- Whether there is something to bring up to date.
SELECT EXISTS (
    SELECT 1 FROM notification_waits w LEFT JOIN notifications n ON n.id = w.notification_id
    WHERE w.due_at IS NOT NULL OR w.held OR (n.id IS NOT NULL AND n.read_at IS NULL));

-- name: SaveNotificationWait :exec
INSERT INTO notification_waits (user_id, kind, notification_id, announced_at, due_at, held)
VALUES (@user_id, @kind, sqlc.narg(notification_id), sqlc.narg(announced_at), sqlc.narg(due_at), @held)
ON CONFLICT (tenant_id, user_id, kind) DO UPDATE SET notification_id = excluded.notification_id,
    announced_at = excluded.announced_at, due_at = excluded.due_at, held = excluded.held;

-- name: SetNotificationWaitsDue :exec
UPDATE notification_waits SET due_at = @at::timestamptz WHERE kind = @kind AND user_id = ANY (@users::uuid[]);

-- name: InsertWaitNotification :one
INSERT INTO notifications (user_id, kind, category, group_key, title, body, link, data, in_app, count)
VALUES (@user_id, @kind, @category, @group_key, @title, @body, @link, @data, @in_app, @count)
RETURNING *;

-- name: UpdateWaitNotification :many
-- Another number in an unread notification. One that its reader is marking
-- read at the moment is left alone: waiting for it could deadlock.
UPDATE notifications SET count = @count, title = @title, body = @body, link = @link, data = @data, updated_at = now()
WHERE id = (SELECT n.id FROM notifications n WHERE n.id = @id AND n.read_at IS NULL FOR UPDATE SKIP LOCKED)
RETURNING *;

-- name: EndWaitNotification :many
-- Read, because nobody waits any more or a newer one takes its place (see
-- UpdateWaitNotification about the lock).
UPDATE notifications SET read_at = now()
WHERE id = (SELECT n.id FROM notifications n WHERE n.id = @id AND n.read_at IS NULL FOR UPDATE SKIP LOCKED)
RETURNING *;

-- name: SetNotificationEmailPending :exec
UPDATE notifications SET email_pending = true WHERE id = @id;

-- name: ListPendingEmailUsers :many
-- Recipients with e-mail waiting for their digest.
SELECT DISTINCT user_id FROM notifications WHERE email_pending;

-- name: TakePendingEmails :many
-- Takes (clears) a person's waiting e-mails, oldest first.
UPDATE notifications SET email_pending = false
WHERE id IN (SELECT n.id FROM notifications n WHERE n.user_id = @user_id AND n.email_pending ORDER BY n.id LIMIT @lim FOR UPDATE)
RETURNING *;

-- name: DeleteOldNotifications :execrows
-- Retention: read notifications after read_days, all after all_days.
DELETE FROM notifications
WHERE (read_at IS NOT NULL AND read_at < now() - make_interval(days => @read_days::int))
   OR created_at < now() - make_interval(days => @all_days::int);

-- name: DeleteOldNotificationReceipts :execrows
DELETE FROM notification_receipts WHERE created_at < now() - make_interval(days => @days::int);

-- ── Preferences ────────────────────────────────────────────────────────────

-- name: GetNotificationPreferences :one
SELECT * FROM notification_preferences WHERE user_id = @user_id;

-- name: UpsertNotificationPreferences :one
INSERT INTO notification_preferences (user_id, events, email_digest, quiet_enabled, quiet_start, quiet_end)
VALUES (@user_id, @events, sqlc.narg(email_digest), @quiet_enabled, @quiet_start, @quiet_end)
ON CONFLICT (tenant_id, user_id) DO UPDATE SET events = excluded.events, email_digest = excluded.email_digest,
    quiet_enabled = excluded.quiet_enabled, quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end, updated_at = now()
RETURNING *;

-- name: TouchNotificationDigest :exec
INSERT INTO notification_preferences (user_id, last_digest_at) VALUES (@user_id, @at)
ON CONFLICT (tenant_id, user_id) DO UPDATE SET last_digest_at = excluded.last_digest_at;

-- name: GetNotificationDefaults :one
SELECT * FROM notification_workspace_defaults LIMIT 1;

-- name: UpsertNotificationDefaults :one
INSERT INTO notification_workspace_defaults (events, email_digest, updated_by) VALUES (@events, @email_digest, sqlc.narg(updated_by))
ON CONFLICT (tenant_id) DO UPDATE SET events = excluded.events, email_digest = excluded.email_digest,
    updated_by = excluded.updated_by, updated_at = now()
RETURNING *;

-- ── Web push devices ───────────────────────────────────────────────────────

-- name: UpsertPushSubscription :one
-- A browser subscribes again with the same endpoint (new keys, or another
-- person signed in on that browser): the row follows.
INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
VALUES (@user_id, @endpoint, @p256dh, @auth, @user_agent)
ON CONFLICT (tenant_id, endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, failures = 0
RETURNING *;

-- name: ListPushSubscriptions :many
SELECT * FROM push_subscriptions WHERE user_id = @user_id ORDER BY id;

-- name: DeletePushSubscription :execrows
DELETE FROM push_subscriptions WHERE id = @id AND user_id = @user_id;

-- name: DeletePushSubscriptionByID :exec
DELETE FROM push_subscriptions WHERE id = @id;

-- name: MarkPushSubscriptionUsed :exec
UPDATE push_subscriptions SET last_used_at = now(), failures = 0 WHERE id = @id;

-- name: MarkPushSubscriptionFailed :one
UPDATE push_subscriptions SET failures = failures + 1 WHERE id = @id RETURNING failures;

-- name: InsertPlanLimitNotice :execrows
-- The once-per-period marker of a plan-limit notification: 0 rows when
-- this limit, period and level were notified before.
INSERT INTO plan_limit_notices (resource, period_start, level, used, max)
VALUES (@resource, @period_start, @level, @used, @max)
ON CONFLICT DO NOTHING;

-- name: PlanLimitNoticeExists :one
-- Reports the marker of a plan-limit notification already sent (read
-- before InsertPlanLimitNotice so creations above the threshold do not
-- write, and wait on, the marker every time).
SELECT EXISTS (
    SELECT 1 FROM plan_limit_notices
    WHERE tenant_id = app_tenant_id() AND resource = @resource AND period_start = @period_start AND level = @level
);

-- name: EndGroupNotifications :many
-- Everybody's unread notifications of a kind about one object: it is settled.
UPDATE notifications SET read_at = now()
WHERE kind = @kind AND group_key = @group_key AND group_key <> '' AND read_at IS NULL
RETURNING id, user_id, in_app;
