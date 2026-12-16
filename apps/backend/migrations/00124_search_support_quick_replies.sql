-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Quick replies and the company's support tickets are found by the
-- workspace search (search_queue, 00045). What exists already is indexed by
-- the reconcile job (the documents' schema version went up), and a worker
-- of the version before skips entities it does not know. Creating a trigger
-- reads no rows; it holds its table's lock until the commit.
CREATE TRIGGER search_ins AFTER INSERT ON quick_replies REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('quick_reply', 'id');
CREATE TRIGGER search_upd AFTER UPDATE ON quick_replies REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('quick_reply', 'id', 'shortcut', 'title', 'body');
CREATE TRIGGER search_del AFTER DELETE ON quick_replies REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('quick_reply', 'id');

-- A ticket that came by e-mail has no company (00050) and is not
-- searchable: search_queue would break on it, search_outbox needs a
-- company. Only the subject is searched, and a merged ticket is not; the
-- number never changes. A ticket that moves to another company is queued
-- for both, so the old one forgets it.
-- +goose StatementBegin
CREATE FUNCTION search_queue_tickets() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT n.tenant_id, 'support_ticket', n.id FROM new_rows n
        WHERE n.tenant_id IS NOT NULL
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT o.tenant_id, 'support_ticket', o.id FROM old_rows o
        WHERE o.tenant_id IS NOT NULL
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    ELSE
        INSERT INTO search_outbox (tenant_id, entity, entity_id)
        SELECT DISTINCT t.tenant_id, 'support_ticket', n.id
        FROM new_rows n JOIN old_rows o ON o.id = n.id
        CROSS JOIN LATERAL (VALUES (o.tenant_id), (n.tenant_id)) AS t (tenant_id)
        WHERE t.tenant_id IS NOT NULL AND (o.subject IS DISTINCT FROM n.subject
            OR o.merged_into IS DISTINCT FROM n.merged_into OR o.tenant_id IS DISTINCT FROM n.tenant_id)
        ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    END IF;
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER search_ins AFTER INSERT ON support_tickets REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue_tickets();
CREATE TRIGGER search_upd AFTER UPDATE ON support_tickets REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue_tickets();
CREATE TRIGGER search_del AFTER DELETE ON support_tickets REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue_tickets();

-- +goose Down
DROP TRIGGER IF EXISTS search_del ON support_tickets;
DROP TRIGGER IF EXISTS search_upd ON support_tickets;
DROP TRIGGER IF EXISTS search_ins ON support_tickets;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS search_queue_tickets();
DROP TRIGGER IF EXISTS search_del ON quick_replies;
DROP TRIGGER IF EXISTS search_upd ON quick_replies;
DROP TRIGGER IF EXISTS search_ins ON quick_replies;
