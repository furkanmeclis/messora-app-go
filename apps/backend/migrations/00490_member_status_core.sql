-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The status of a member belongs to the core now (docs/PRESENCE.md). What a
-- person chose themselves survives their absence: the presence sweep shows
-- them offline, and a break or busy is theirs again when they come back.
ALTER TABLE member_status ADD COLUMN chosen text CHECK (chosen IN ('busy', 'break')),
    ADD COLUMN chosen_back_at timestamptz;
UPDATE member_status SET chosen = status, chosen_back_at = back_at WHERE status IN ('busy', 'break') AND NOT auto;

-- What a member's status is now: offline without activity in the panel or the
-- app for ten minutes (departments.OfflineAfter), what they chose while they
-- are there, and available when they chose nothing. Automatic assignment to a
-- department reads the stored status, as before.
-- +goose StatementBegin
CREATE FUNCTION current_member_status(p_user uuid) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE
        WHEN NOT EXISTS (SELECT 1 FROM user_sessions s WHERE s.user_id = p_user AND s.revoked_at IS NULL AND s.support_grant_id IS NULL
                AND s.last_seen_at >= now() - interval '10 minutes')
            AND NOT EXISTS (SELECT 1 FROM mobile_devices d WHERE d.user_id = p_user AND d.last_seen_at >= now() - interval '10 minutes')
            THEN 'offline'
        WHEN ms.user_id IS NULL THEN 'available'
        WHEN ms.status = 'offline' AND ms.auto THEN
            CASE WHEN ms.chosen IS NOT NULL AND (ms.chosen_back_at IS NULL OR ms.chosen_back_at > now()) THEN ms.chosen ELSE 'available' END
        ELSE ms.status
    END
    FROM (SELECT 1) one LEFT JOIN member_status ms ON ms.user_id = p_user
$$;
-- +goose StatementEnd

-- +goose Down
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS current_member_status(uuid);
-- squawk-ignore ban-drop-column
ALTER TABLE member_status DROP COLUMN chosen, DROP COLUMN chosen_back_at;
