-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- One task per workspace customers wrote to records the requests to stop that customers wrote
-- before their usual forms were recognised (docs/CONSENT.md). It waits ten
-- minutes, until the servers that know the task have started. The owner role
-- is bound by row level security: one workspace at a time.
-- +goose StatementBegin
DO $$
DECLARE
    t uuid;
BEGIN
    FOR t IN SELECT id FROM tenants LOOP
        PERFORM set_config('app.tenant_id', t::text, true);
        INSERT INTO outbox_events (tenant_id, topic, payload, available_at)
        SELECT t, 'task:whatsapp:past_opt_out_requests', '{}'::jsonb, now() + interval '10 minutes'
        WHERE EXISTS (SELECT 1 FROM contacts WHERE tenant_id = t AND last_inbound_at IS NOT NULL);
    END LOOP;
    PERFORM set_config('app.tenant_id', '', true);
END;
$$;
-- +goose StatementEnd

-- +goose Down
SELECT 1;
