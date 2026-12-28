-- +goose Up
-- No statement timeout: the messages are read once. Nothing waits for a
-- lock here (a recipient a webhook is writing is skipped), so sending goes on.
-- squawk-ignore require-statement-timeout
SET LOCAL lock_timeout = '5s';

-- The signals of campaigns sent before 00330, from their messages. The
-- owner role is bound by row level security: one workspace at a time.
-- +goose StatementBegin
DO $$
DECLARE
    t uuid;
    before text := coalesce(current_setting('app.tenant_id', true), '');
BEGIN
    FOR t IN SELECT id FROM tenants LOOP
        PERFORM set_config('app.tenant_id', t::text, true);
        WITH m AS (
            SELECT campaign_id, contact_id,
                min(coalesce(failed_at, updated_at)) FILTER (WHERE error_code = '131049') AS deferred_at,
                min(coalesce(failed_at, updated_at)) FILTER (WHERE error_code = '131050') AS marketing_off_at,
                min(coalesce(failed_at, updated_at)) FILTER (WHERE error_code = '131048') AS spam_limited_at
            FROM messages
            WHERE campaign_id IS NOT NULL AND error_code IN ('131048', '131049', '131050')
            GROUP BY campaign_id, contact_id
        ), r AS (
            SELECT cr.id, m.deferred_at, m.marketing_off_at, m.spam_limited_at
            FROM m JOIN campaign_recipients cr ON cr.campaign_id = m.campaign_id AND cr.contact_id = m.contact_id
            FOR UPDATE OF cr SKIP LOCKED
        )
        UPDATE campaign_recipients cr SET deferred_at = coalesce(cr.deferred_at, r.deferred_at),
            marketing_off_at = coalesce(cr.marketing_off_at, r.marketing_off_at),
            spam_limited_at = coalesce(cr.spam_limited_at, r.spam_limited_at)
        FROM r WHERE cr.id = r.id;
    END LOOP;
    PERFORM set_config('app.tenant_id', before, true);
END;
$$;
-- +goose StatementEnd

-- +goose Down
SELECT 1;
