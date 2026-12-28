-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '5min';
-- What is left of a contact that was erased (docs/CONSENT.md "Erased
-- contacts"). Campaigns keep the recipient without its number, for their
-- totals. A refusal outlives the contact as a digest of the number: a contact
-- with that number starts with the refusal, however it is created.
CREATE TABLE erased_opt_outs (
    tenant_id            uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    phone_digest         bytea NOT NULL CHECK (length(phone_digest) = 32),
    -- When each category was refused; NULL: it was not.
    marketing_at         timestamptz,
    marketing_source     text,
    service_at           timestamptz,
    service_source       text,
    -- "Stop" for this business's marketing in WhatsApp.
    meta_stopped_at      timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, phone_digest)
);
ALTER TABLE erased_opt_outs ENABLE ROW LEVEL SECURITY;
ALTER TABLE erased_opt_outs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON erased_opt_outs USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose StatementBegin
CREATE FUNCTION erased_phone_digest(tenant uuid, phone text) RETURNS bytea LANGUAGE sql IMMUTABLE AS $$
    SELECT sha256(convert_to(tenant::text || ':' || phone, 'UTF8'));
$$;
-- +goose StatementEnd

-- A contact that gets a number takes over what was refused with it.
-- +goose StatementBegin
CREATE FUNCTION contact_erased_opt_out() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    e erased_opt_outs;
BEGIN
    DELETE FROM erased_opt_outs WHERE tenant_id = NEW.tenant_id AND phone_digest = erased_phone_digest(NEW.tenant_id, NEW.phone_e164)
    RETURNING * INTO e;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;
    IF e.marketing_at IS NOT NULL THEN
        NEW.marketing_consent := 'opted_out';
        NEW.marketing_consent_at := e.marketing_at;
        NEW.marketing_consent_source := e.marketing_source;
    END IF;
    IF e.service_at IS NOT NULL THEN
        NEW.service_consent := 'opted_out';
        NEW.service_consent_at := e.service_at;
        NEW.service_consent_source := e.service_source;
    END IF;
    IF e.marketing_at IS NOT NULL AND e.service_at IS NOT NULL THEN
        NEW.opted_out_at := greatest(e.marketing_at, e.service_at);
    END IF;
    NEW.meta_marketing_stopped_at := coalesce(NEW.meta_marketing_stopped_at, e.meta_stopped_at);
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER erased_opt_out_new BEFORE INSERT ON contacts
    FOR EACH ROW WHEN (NEW.phone_e164 IS NOT NULL) EXECUTE FUNCTION contact_erased_opt_out();
CREATE TRIGGER erased_opt_out_phone BEFORE UPDATE OF phone_e164 ON contacts
    FOR EACH ROW WHEN (NEW.phone_e164 IS NOT NULL AND OLD.phone_e164 IS DISTINCT FROM NEW.phone_e164)
    EXECUTE FUNCTION contact_erased_opt_out();

-- The owner role may not be a superuser: the tables are opened for the
-- backfill and closed again in the same transaction.
ALTER TABLE campaign_recipients NO FORCE ROW LEVEL SECURITY;
ALTER TABLE contacts NO FORCE ROW LEVEL SECURITY;
ALTER TABLE erased_opt_outs NO FORCE ROW LEVEL SECURITY;
-- Contacts erased before this release: who opted out after a campaign is
-- known from there, unless the number is a contact again.
INSERT INTO erased_opt_outs (tenant_id, phone_digest, marketing_at, marketing_source)
SELECT r.tenant_id, erased_phone_digest(r.tenant_id, r.phone_e164), max(r.opted_out_at), 'keyword'
FROM campaign_recipients r
WHERE r.contact_id IS NULL AND r.phone_e164 IS NOT NULL AND r.opted_out_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.tenant_id = r.tenant_id AND c.phone_e164 = r.phone_e164)
GROUP BY 1, 2;
UPDATE campaign_recipients SET phone_e164 = NULL WHERE contact_id IS NULL AND phone_e164 IS NOT NULL;
ALTER TABLE erased_opt_outs FORCE ROW LEVEL SECURITY;
ALTER TABLE contacts FORCE ROW LEVEL SECURITY;
ALTER TABLE campaign_recipients FORCE ROW LEVEL SECURITY;

-- The messages of an erased contact are gone, their numbers in the campaign's
-- totals are not: a campaign with erased recipients keeps its counters of
-- settled messages, only those in flight are counted again.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION campaign_counters_recompute(cid uuid)
 RETURNS boolean
 LANGUAGE plpgsql
AS $function$
DECLARE
    drifted boolean;
BEGIN
    INSERT INTO campaign_counters (tenant_id, campaign_id)
    SELECT c.tenant_id, c.id FROM campaigns c WHERE c.id = cid
    ON CONFLICT DO NOTHING;
    PERFORM 1 FROM campaign_counters WHERE campaign_id = cid FOR UPDATE;
    WITH r AS (
        SELECT count(*) AS recipients,
            bool_or(contact_id IS NULL) AS erased,
            count(*) FILTER (WHERE state = 'pending') AS r_pending,
            count(*) FILTER (WHERE state = 'queued') AS r_queued,
            count(*) FILTER (WHERE state = 'skipped') AS r_skipped,
            count(*) FILTER (WHERE state = 'cancelled') AS r_cancelled,
            count(*) FILTER (WHERE state = 'retry') AS r_retry,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'pending') AS o_pending,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'sent') AS o_sent,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'delivered') AS o_delivered,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'read') AS o_read,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'failed') AS o_failed,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'unknown') AS o_unknown,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'blocked') AS o_blocked,
            count(*) FILTER (WHERE campaign_recipient_outcome(state, msg_status) = 'cancelled') AS o_cancelled,
            count(sent_at) AS sent,
            count(delivered_at) AS delivered,
            count(read_at) AS read,
            count(*) FILTER (WHERE msg_status = 'failed' AND error_code ~ '^[0-9]+$') AS rejected,
            count(replied_at) AS replied,
            count(*) FILTER (WHERE reaction = 'positive') AS positive,
            count(*) FILTER (WHERE reaction = 'negative') AS negative,
            count(*) FILTER (WHERE reaction = 'neutral') AS neutral,
            count(opted_out_at) AS opted_out
        FROM campaign_recipients WHERE campaign_id = cid
    ), n AS (
        SELECT count(*) FILTER (WHERE status = 'pending') AS m_pending,
            count(*) FILTER (WHERE status = 'sending') AS m_sending,
            count(*) FILTER (WHERE status = 'unknown') AS m_unknown,
            count(*) FILTER (WHERE status = 'sent') AS m_sent,
            count(*) FILTER (WHERE status = 'delivered') AS m_delivered,
            count(*) FILTER (WHERE status = 'read') AS m_read,
            count(*) FILTER (WHERE status = 'failed') AS m_failed,
            count(*) FILTER (WHERE status = 'held') AS m_held,
            count(*) FILTER (WHERE status = 'cancelled') AS m_cancelled,
            count(*) FILTER (WHERE status = 'deferred') AS m_deferred,
            count(*) FILTER (WHERE status = 'skipped') AS m_skipped,
            count(*) FILTER (WHERE error_code = '131048') AS err_131048,
            count(*) FILTER (WHERE error_code = '131049') AS err_131049,
            count(*) FILTER (WHERE error_code = '131050') AS err_131050,
            count(cost_amount) AS priced,
            count(*) FILTER (WHERE pricing_type = 'regular' AND cost_amount IS NULL) AS unpriced,
            coalesce(sum(cost_amount), 0) AS cost
        FROM messages WHERE campaign_id = cid
    ), m AS (
        SELECT n.m_pending, n.m_sending, n.m_held, n.m_deferred,
            CASE WHEN r.erased THEN k.m_unknown ELSE n.m_unknown END AS m_unknown,
            CASE WHEN r.erased THEN k.m_sent ELSE n.m_sent END AS m_sent,
            CASE WHEN r.erased THEN k.m_delivered ELSE n.m_delivered END AS m_delivered,
            CASE WHEN r.erased THEN k.m_read ELSE n.m_read END AS m_read,
            CASE WHEN r.erased THEN k.m_failed ELSE n.m_failed END AS m_failed,
            CASE WHEN r.erased THEN k.m_cancelled ELSE n.m_cancelled END AS m_cancelled,
            CASE WHEN r.erased THEN k.m_skipped ELSE n.m_skipped END AS m_skipped,
            CASE WHEN r.erased THEN k.err_131048 ELSE n.err_131048 END AS err_131048,
            CASE WHEN r.erased THEN k.err_131049 ELSE n.err_131049 END AS err_131049,
            CASE WHEN r.erased THEN k.err_131050 ELSE n.err_131050 END AS err_131050,
            CASE WHEN r.erased THEN k.priced ELSE n.priced END AS priced,
            CASE WHEN r.erased THEN k.unpriced ELSE n.unpriced END AS unpriced,
            CASE WHEN r.erased THEN k.cost ELSE n.cost END AS cost
        FROM n, r, campaign_counters k WHERE k.campaign_id = cid
    ), x AS (SELECT * FROM r, m),
    old AS (SELECT * FROM campaign_counters WHERE campaign_id = cid),
    u AS (
        UPDATE campaign_counters k SET
            recipients = x.recipients,
            r_pending = x.r_pending,
            r_queued = x.r_queued,
            r_skipped = x.r_skipped,
            r_cancelled = x.r_cancelled,
            r_retry = x.r_retry,
            o_pending = x.o_pending,
            o_sent = x.o_sent,
            o_delivered = x.o_delivered,
            o_read = x.o_read,
            o_failed = x.o_failed,
            o_unknown = x.o_unknown,
            o_blocked = x.o_blocked,
            o_cancelled = x.o_cancelled,
            sent = x.sent,
            delivered = x.delivered,
            read = x.read,
            rejected = x.rejected,
            replied = x.replied,
            positive = x.positive,
            negative = x.negative,
            neutral = x.neutral,
            opted_out = x.opted_out,
            m_pending = x.m_pending,
            m_sending = x.m_sending,
            m_unknown = x.m_unknown,
            m_sent = x.m_sent,
            m_delivered = x.m_delivered,
            m_read = x.m_read,
            m_failed = x.m_failed,
            m_held = x.m_held,
            m_cancelled = x.m_cancelled,
            m_deferred = x.m_deferred,
            m_skipped = x.m_skipped,
            err_131048 = x.err_131048,
            err_131049 = x.err_131049,
            err_131050 = x.err_131050,
            priced = x.priced,
            unpriced = x.unpriced,
            cost = x.cost,
            reconciled_at = now(), updated_at = now()
        FROM x, old
        WHERE k.campaign_id = cid
        RETURNING (old.recipients IS DISTINCT FROM x.recipients
            OR old.r_pending IS DISTINCT FROM x.r_pending
            OR old.r_queued IS DISTINCT FROM x.r_queued
            OR old.r_skipped IS DISTINCT FROM x.r_skipped
            OR old.r_cancelled IS DISTINCT FROM x.r_cancelled
            OR old.r_retry IS DISTINCT FROM x.r_retry
            OR old.o_pending IS DISTINCT FROM x.o_pending
            OR old.o_sent IS DISTINCT FROM x.o_sent
            OR old.o_delivered IS DISTINCT FROM x.o_delivered
            OR old.o_read IS DISTINCT FROM x.o_read
            OR old.o_failed IS DISTINCT FROM x.o_failed
            OR old.o_unknown IS DISTINCT FROM x.o_unknown
            OR old.o_blocked IS DISTINCT FROM x.o_blocked
            OR old.o_cancelled IS DISTINCT FROM x.o_cancelled
            OR old.sent IS DISTINCT FROM x.sent
            OR old.delivered IS DISTINCT FROM x.delivered
            OR old.read IS DISTINCT FROM x.read
            OR old.rejected IS DISTINCT FROM x.rejected
            OR old.replied IS DISTINCT FROM x.replied
            OR old.positive IS DISTINCT FROM x.positive
            OR old.negative IS DISTINCT FROM x.negative
            OR old.neutral IS DISTINCT FROM x.neutral
            OR old.opted_out IS DISTINCT FROM x.opted_out
            OR old.m_pending IS DISTINCT FROM x.m_pending
            OR old.m_sending IS DISTINCT FROM x.m_sending
            OR old.m_unknown IS DISTINCT FROM x.m_unknown
            OR old.m_sent IS DISTINCT FROM x.m_sent
            OR old.m_delivered IS DISTINCT FROM x.m_delivered
            OR old.m_read IS DISTINCT FROM x.m_read
            OR old.m_failed IS DISTINCT FROM x.m_failed
            OR old.m_held IS DISTINCT FROM x.m_held
            OR old.m_cancelled IS DISTINCT FROM x.m_cancelled
            OR old.m_deferred IS DISTINCT FROM x.m_deferred
            OR old.m_skipped IS DISTINCT FROM x.m_skipped
            OR old.err_131048 IS DISTINCT FROM x.err_131048
            OR old.err_131049 IS DISTINCT FROM x.err_131049
            OR old.err_131050 IS DISTINCT FROM x.err_131050
            OR old.priced IS DISTINCT FROM x.priced
            OR old.unpriced IS DISTINCT FROM x.unpriced
            OR old.cost IS DISTINCT FROM x.cost) AS d
    )
    SELECT coalesce(bool_or(d), false) INTO drifted FROM u;
    RETURN drifted;
END;
$function$;
-- +goose StatementEnd

-- +goose Down
DROP TRIGGER IF EXISTS erased_opt_out_phone ON contacts;
DROP TRIGGER IF EXISTS erased_opt_out_new ON contacts;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS contact_erased_opt_out();
-- campaign_counters_recompute stays: it works the same without erasures.
-- Down migrations intentionally drop what Up created. The numbers do not
-- come back.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS erased_opt_outs;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS erased_phone_digest(uuid, text);
