-- +goose NO TRANSACTION
-- +goose Up
-- The signals of campaigns sent before 00330, from their messages. Sending
-- goes on meanwhile: at most 1000 recipients are written per transaction, so
-- none stays locked until the whole backfill is done, and one that a
-- webhook is writing is skipped and tried again (for up to 5 seconds per
-- workspace). An interrupted run can start again: what is filled is left out.
-- The owner role is bound by row level security: one workspace at a time.
-- +goose StatementBegin
DO $$
DECLARE
    t uuid;
    n bigint;
    waits int;
BEGIN
    CREATE TEMP TABLE IF NOT EXISTS campaign_signals_todo
        (id uuid PRIMARY KEY, deferred_at timestamptz, marketing_off_at timestamptz, spam_limited_at timestamptz);
    COMMIT;
    FOR t IN SELECT id FROM tenants LOOP
        -- Local settings end with each COMMIT and never stay on the connection.
        PERFORM set_config('app.tenant_id', t::text, true);
        DELETE FROM campaign_signals_todo;
        INSERT INTO campaign_signals_todo
        SELECT cr.id, m.deferred_at, m.marketing_off_at, m.spam_limited_at
        FROM (
            SELECT campaign_id, contact_id,
                min(coalesce(failed_at, updated_at)) FILTER (WHERE error_code = '131049') AS deferred_at,
                min(coalesce(failed_at, updated_at)) FILTER (WHERE error_code = '131050') AS marketing_off_at,
                min(coalesce(failed_at, updated_at)) FILTER (WHERE error_code = '131048') AS spam_limited_at
            FROM messages
            WHERE campaign_id IS NOT NULL AND error_code IN ('131048', '131049', '131050')
            GROUP BY campaign_id, contact_id
        ) m JOIN campaign_recipients cr ON cr.campaign_id = m.campaign_id AND cr.contact_id = m.contact_id
        WHERE (cr.deferred_at IS NULL AND m.deferred_at IS NOT NULL)
            OR (cr.marketing_off_at IS NULL AND m.marketing_off_at IS NOT NULL)
            OR (cr.spam_limited_at IS NULL AND m.spam_limited_at IS NOT NULL);
        COMMIT;
        waits := 0;
        LOOP
            PERFORM set_config('app.tenant_id', t::text, true);
            WITH pick AS (
                SELECT cr.id, d.deferred_at, d.marketing_off_at, d.spam_limited_at
                FROM campaign_signals_todo d JOIN campaign_recipients cr ON cr.id = d.id
                LIMIT 1000
                FOR UPDATE OF cr SKIP LOCKED
            ), done AS (
                UPDATE campaign_recipients cr SET deferred_at = coalesce(cr.deferred_at, pick.deferred_at),
                    marketing_off_at = coalesce(cr.marketing_off_at, pick.marketing_off_at),
                    spam_limited_at = coalesce(cr.spam_limited_at, pick.spam_limited_at)
                FROM pick WHERE cr.id = pick.id
                RETURNING cr.id
            )
            DELETE FROM campaign_signals_todo d USING done WHERE d.id = done.id;
            GET DIAGNOSTICS n = ROW_COUNT;
            COMMIT;
            IF n = 0 THEN
                EXIT WHEN waits >= 25 OR NOT EXISTS (SELECT 1 FROM campaign_signals_todo);
                waits := waits + 1;
                PERFORM pg_sleep(0.2);
                COMMIT;
            END IF;
        END LOOP;
    END LOOP;
    DROP TABLE campaign_signals_todo;
END;
$$;
-- +goose StatementEnd

-- +goose Down
SELECT 1;
