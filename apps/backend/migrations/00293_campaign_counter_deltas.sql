-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Campaign counters without a row everybody waits for
-- (docs/CAMPAIGN_ANALYTICS.md "Counters").
--
-- The triggers updated the campaign's one campaign_counters row, so every
-- transaction that touched a recipient or a message held that row until it
-- committed. The dispatcher holds the campaign and then needed the counters;
-- a status webhook held the counters and then needed the campaign (its
-- progress): a deadlock, which drew in every send that queued for the row.
--
-- Now a change appends its difference here and waits for nobody.
-- campaign_counter_totals adds the differences to the row, so it is exact at
-- any moment; campaign_counters_fold moves them into the row every minute.
--
-- Nothing existing is locked or rewritten: sends that run during the
-- migration finish with the old functions, and what they add to the row is
-- part of the total too.
--
-- No foreign keys, on purpose: a key to the campaign would lock the
-- campaign's row with every change, the wait this table removes. What a
-- deleted campaign leaves is dropped by the next fold.
CREATE TABLE campaign_counter_deltas (
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id(),
    campaign_id uuid NOT NULL,
    id          bigint GENERATED ALWAYS AS IDENTITY,
    created_at  timestamptz NOT NULL DEFAULT now(),
    -- The counters of campaign_counters; NULL: unchanged.
    recipients  bigint,
    r_pending   bigint,
    r_queued    bigint,
    r_skipped   bigint,
    r_cancelled bigint,
    r_retry     bigint,
    o_pending   bigint,
    o_sent      bigint,
    o_delivered bigint,
    o_read      bigint,
    o_failed    bigint,
    o_unknown   bigint,
    o_blocked   bigint,
    o_cancelled bigint,
    sent        bigint,
    delivered   bigint,
    read        bigint,
    rejected    bigint,
    replied     bigint,
    positive    bigint,
    negative    bigint,
    neutral     bigint,
    opted_out   bigint,
    m_pending   bigint,
    m_sending   bigint,
    m_unknown   bigint,
    m_sent      bigint,
    m_delivered bigint,
    m_read      bigint,
    m_failed    bigint,
    m_held      bigint,
    m_cancelled bigint,
    m_deferred  bigint,
    m_skipped   bigint,
    err_131048  bigint,
    err_131049  bigint,
    err_131050  bigint,
    priced      bigint,
    unpriced    bigint,
    cost        numeric(16, 6),
    PRIMARY KEY (campaign_id, id)
) WITH (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.05);
ALTER TABLE campaign_counter_deltas ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_counter_deltas FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_counter_deltas USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- A campaign's counters as they are now. Read this, not campaign_counters.
CREATE VIEW campaign_counter_totals WITH (security_invoker = true) AS
SELECT k.tenant_id, k.campaign_id,
    (k.recipients + coalesce(d.recipients, 0))::bigint AS recipients,
    (k.r_pending + coalesce(d.r_pending, 0))::bigint AS r_pending,
    (k.r_queued + coalesce(d.r_queued, 0))::bigint AS r_queued,
    (k.r_skipped + coalesce(d.r_skipped, 0))::bigint AS r_skipped,
    (k.r_cancelled + coalesce(d.r_cancelled, 0))::bigint AS r_cancelled,
    (k.r_retry + coalesce(d.r_retry, 0))::bigint AS r_retry,
    (k.o_pending + coalesce(d.o_pending, 0))::bigint AS o_pending,
    (k.o_sent + coalesce(d.o_sent, 0))::bigint AS o_sent,
    (k.o_delivered + coalesce(d.o_delivered, 0))::bigint AS o_delivered,
    (k.o_read + coalesce(d.o_read, 0))::bigint AS o_read,
    (k.o_failed + coalesce(d.o_failed, 0))::bigint AS o_failed,
    (k.o_unknown + coalesce(d.o_unknown, 0))::bigint AS o_unknown,
    (k.o_blocked + coalesce(d.o_blocked, 0))::bigint AS o_blocked,
    (k.o_cancelled + coalesce(d.o_cancelled, 0))::bigint AS o_cancelled,
    (k.sent + coalesce(d.sent, 0))::bigint AS sent,
    (k.delivered + coalesce(d.delivered, 0))::bigint AS delivered,
    (k.read + coalesce(d.read, 0))::bigint AS read,
    (k.rejected + coalesce(d.rejected, 0))::bigint AS rejected,
    (k.replied + coalesce(d.replied, 0))::bigint AS replied,
    (k.positive + coalesce(d.positive, 0))::bigint AS positive,
    (k.negative + coalesce(d.negative, 0))::bigint AS negative,
    (k.neutral + coalesce(d.neutral, 0))::bigint AS neutral,
    (k.opted_out + coalesce(d.opted_out, 0))::bigint AS opted_out,
    (k.m_pending + coalesce(d.m_pending, 0))::bigint AS m_pending,
    (k.m_sending + coalesce(d.m_sending, 0))::bigint AS m_sending,
    (k.m_unknown + coalesce(d.m_unknown, 0))::bigint AS m_unknown,
    (k.m_sent + coalesce(d.m_sent, 0))::bigint AS m_sent,
    (k.m_delivered + coalesce(d.m_delivered, 0))::bigint AS m_delivered,
    (k.m_read + coalesce(d.m_read, 0))::bigint AS m_read,
    (k.m_failed + coalesce(d.m_failed, 0))::bigint AS m_failed,
    (k.m_held + coalesce(d.m_held, 0))::bigint AS m_held,
    (k.m_cancelled + coalesce(d.m_cancelled, 0))::bigint AS m_cancelled,
    (k.m_deferred + coalesce(d.m_deferred, 0))::bigint AS m_deferred,
    (k.m_skipped + coalesce(d.m_skipped, 0))::bigint AS m_skipped,
    (k.err_131048 + coalesce(d.err_131048, 0))::bigint AS err_131048,
    (k.err_131049 + coalesce(d.err_131049, 0))::bigint AS err_131049,
    (k.err_131050 + coalesce(d.err_131050, 0))::bigint AS err_131050,
    (k.priced + coalesce(d.priced, 0))::bigint AS priced,
    (k.unpriced + coalesce(d.unpriced, 0))::bigint AS unpriced,
    (k.cost + coalesce(d.cost, 0))::numeric(16, 6) AS cost,
    k.reconciled_at,
    greatest(k.updated_at, d.updated_at)::timestamptz AS updated_at
FROM campaign_counters k
LEFT JOIN LATERAL (
    SELECT max(created_at) AS updated_at,
        sum(recipients) AS recipients,
        sum(r_pending) AS r_pending,
        sum(r_queued) AS r_queued,
        sum(r_skipped) AS r_skipped,
        sum(r_cancelled) AS r_cancelled,
        sum(r_retry) AS r_retry,
        sum(o_pending) AS o_pending,
        sum(o_sent) AS o_sent,
        sum(o_delivered) AS o_delivered,
        sum(o_read) AS o_read,
        sum(o_failed) AS o_failed,
        sum(o_unknown) AS o_unknown,
        sum(o_blocked) AS o_blocked,
        sum(o_cancelled) AS o_cancelled,
        sum(sent) AS sent,
        sum(delivered) AS delivered,
        sum(read) AS read,
        sum(rejected) AS rejected,
        sum(replied) AS replied,
        sum(positive) AS positive,
        sum(negative) AS negative,
        sum(neutral) AS neutral,
        sum(opted_out) AS opted_out,
        sum(m_pending) AS m_pending,
        sum(m_sending) AS m_sending,
        sum(m_unknown) AS m_unknown,
        sum(m_sent) AS m_sent,
        sum(m_delivered) AS m_delivered,
        sum(m_read) AS m_read,
        sum(m_failed) AS m_failed,
        sum(m_held) AS m_held,
        sum(m_cancelled) AS m_cancelled,
        sum(m_deferred) AS m_deferred,
        sum(m_skipped) AS m_skipped,
        sum(err_131048) AS err_131048,
        sum(err_131049) AS err_131049,
        sum(err_131050) AS err_131050,
        sum(priced) AS priced,
        sum(unpriced) AS unpriced,
        sum(cost) AS cost
    FROM campaign_counter_deltas WHERE campaign_id = k.campaign_id
) d ON true;

-- The difference a change makes to a count; NULL when it makes none.
-- +goose StatementBegin
CREATE FUNCTION campaign_ctr_n(now_cond boolean, before_cond boolean)
RETURNS bigint LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT nullif(coalesce(now_cond::int, 0) - coalesce(before_cond::int, 0), 0)::bigint
$$;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION campaign_recipient_counters() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    n_out text := campaign_recipient_outcome(NEW.state, NEW.msg_status);
    o_out text;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        o_out := campaign_recipient_outcome(OLD.state, OLD.msg_status);
    END IF;
    INSERT INTO campaign_counter_deltas (tenant_id, campaign_id,
        recipients, r_pending, r_queued, r_skipped, r_cancelled, r_retry, o_pending, o_sent, o_delivered,
        o_read, o_failed, o_unknown, o_blocked, o_cancelled, sent, delivered, read, rejected, replied,
        positive, negative, neutral, opted_out)
    VALUES (NEW.tenant_id, NEW.campaign_id,
        CASE WHEN TG_OP = 'INSERT' THEN 1 END,
        campaign_ctr_n(NEW.state = 'pending', OLD.state = 'pending'),
        campaign_ctr_n(NEW.state = 'queued', OLD.state = 'queued'),
        campaign_ctr_n(NEW.state = 'skipped', OLD.state = 'skipped'),
        campaign_ctr_n(NEW.state = 'cancelled', OLD.state = 'cancelled'),
        campaign_ctr_n(NEW.state = 'retry', OLD.state = 'retry'),
        campaign_ctr_n(n_out = 'pending', o_out = 'pending'),
        campaign_ctr_n(n_out = 'sent', o_out = 'sent'),
        campaign_ctr_n(n_out = 'delivered', o_out = 'delivered'),
        campaign_ctr_n(n_out = 'read', o_out = 'read'),
        campaign_ctr_n(n_out = 'failed', o_out = 'failed'),
        campaign_ctr_n(n_out = 'unknown', o_out = 'unknown'),
        campaign_ctr_n(n_out = 'blocked', o_out = 'blocked'),
        campaign_ctr_n(n_out = 'cancelled', o_out = 'cancelled'),
        campaign_ctr_n(NEW.sent_at IS NOT NULL, OLD.sent_at IS NOT NULL),
        campaign_ctr_n(NEW.delivered_at IS NOT NULL, OLD.delivered_at IS NOT NULL),
        campaign_ctr_n(NEW.read_at IS NOT NULL, OLD.read_at IS NOT NULL),
        campaign_ctr_n(NEW.msg_status = 'failed' AND NEW.error_code ~ '^[0-9]+$', OLD.msg_status = 'failed' AND OLD.error_code ~ '^[0-9]+$'),
        campaign_ctr_n(NEW.replied_at IS NOT NULL, OLD.replied_at IS NOT NULL),
        campaign_ctr_n(NEW.reaction = 'positive', OLD.reaction = 'positive'),
        campaign_ctr_n(NEW.reaction = 'negative', OLD.reaction = 'negative'),
        campaign_ctr_n(NEW.reaction = 'neutral', OLD.reaction = 'neutral'),
        campaign_ctr_n(NEW.opted_out_at IS NOT NULL, OLD.opted_out_at IS NOT NULL));
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION campaign_message_counters() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- The recipient row mirrors its current message.
        UPDATE campaign_recipients SET
            msg_status    = NEW.status,
            attempted_at  = coalesce(attempted_at, CASE WHEN NEW.status IN ('sent', 'delivered', 'read', 'failed', 'deferred', 'unknown') THEN now() END),
            sent_at       = coalesce(sent_at, NEW.sent_at),
            delivered_at  = coalesce(delivered_at, NEW.delivered_at),
            read_at       = coalesce(read_at, NEW.read_at),
            failed_at     = CASE WHEN NEW.status = 'failed' THEN coalesce(NEW.failed_at, now()) END,
            error_code    = NEW.error_code,
            failure_class = NEW.failure_class,
            cost_amount   = CASE WHEN NEW.cost_amount IS NULL AND OLD.cost_amount IS NULL THEN cost_amount
                                 ELSE coalesce(cost_amount, 0) + coalesce(NEW.cost_amount, 0) - coalesce(OLD.cost_amount, 0) END,
            cost_currency = coalesce(NEW.cost_currency, cost_currency)
        WHERE message_id = NEW.id AND campaign_id = NEW.campaign_id;
    END IF;
    INSERT INTO campaign_counter_deltas (tenant_id, campaign_id,
        m_pending, m_sending, m_unknown, m_sent, m_delivered, m_read, m_failed, m_held, m_cancelled,
        m_deferred, m_skipped, err_131048, err_131049, err_131050, priced, unpriced, cost)
    VALUES (NEW.tenant_id, NEW.campaign_id,
        campaign_ctr_n(NEW.status = 'pending', OLD.status = 'pending'),
        campaign_ctr_n(NEW.status = 'sending', OLD.status = 'sending'),
        campaign_ctr_n(NEW.status = 'unknown', OLD.status = 'unknown'),
        campaign_ctr_n(NEW.status = 'sent', OLD.status = 'sent'),
        campaign_ctr_n(NEW.status = 'delivered', OLD.status = 'delivered'),
        campaign_ctr_n(NEW.status = 'read', OLD.status = 'read'),
        campaign_ctr_n(NEW.status = 'failed', OLD.status = 'failed'),
        campaign_ctr_n(NEW.status = 'held', OLD.status = 'held'),
        campaign_ctr_n(NEW.status = 'cancelled', OLD.status = 'cancelled'),
        campaign_ctr_n(NEW.status = 'deferred', OLD.status = 'deferred'),
        campaign_ctr_n(NEW.status = 'skipped', OLD.status = 'skipped'),
        campaign_ctr_n(NEW.error_code = '131048', OLD.error_code = '131048'),
        campaign_ctr_n(NEW.error_code = '131049', OLD.error_code = '131049'),
        campaign_ctr_n(NEW.error_code = '131050', OLD.error_code = '131050'),
        campaign_ctr_n(NEW.cost_amount IS NOT NULL, OLD.cost_amount IS NOT NULL),
        campaign_ctr_n(NEW.pricing_type = 'regular' AND NEW.cost_amount IS NULL, OLD.pricing_type = 'regular' AND OLD.cost_amount IS NULL),
        nullif(coalesce(NEW.cost_amount, 0) - coalesce(OLD.cost_amount, 0), 0));
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

-- Moves the differences of one campaign into its row. Whoever folds or
-- recomputes locks the row first, so a difference is counted once; it does
-- not wait: when somebody is at it already, there is nothing left to do.
-- +goose StatementBegin
CREATE FUNCTION campaign_counters_fold(cid uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM campaign_counters WHERE campaign_id = cid FOR UPDATE SKIP LOCKED;
    IF NOT FOUND THEN
        -- Deleted with the campaign (a missing row of a campaign that is
        -- there is counted again from its recipients: counters()).
        DELETE FROM campaign_counter_deltas d WHERE d.campaign_id = cid
            AND NOT EXISTS (SELECT 1 FROM campaign_counters k WHERE k.campaign_id = cid);
        RETURN;
    END IF;
    WITH gone AS (
        DELETE FROM campaign_counter_deltas WHERE campaign_id = cid RETURNING *
    ), s AS (
        SELECT count(*) AS n, max(created_at) AS last_at,
        sum(recipients) AS recipients,
        sum(r_pending) AS r_pending,
        sum(r_queued) AS r_queued,
        sum(r_skipped) AS r_skipped,
        sum(r_cancelled) AS r_cancelled,
        sum(r_retry) AS r_retry,
        sum(o_pending) AS o_pending,
        sum(o_sent) AS o_sent,
        sum(o_delivered) AS o_delivered,
        sum(o_read) AS o_read,
        sum(o_failed) AS o_failed,
        sum(o_unknown) AS o_unknown,
        sum(o_blocked) AS o_blocked,
        sum(o_cancelled) AS o_cancelled,
        sum(sent) AS sent,
        sum(delivered) AS delivered,
        sum(read) AS read,
        sum(rejected) AS rejected,
        sum(replied) AS replied,
        sum(positive) AS positive,
        sum(negative) AS negative,
        sum(neutral) AS neutral,
        sum(opted_out) AS opted_out,
        sum(m_pending) AS m_pending,
        sum(m_sending) AS m_sending,
        sum(m_unknown) AS m_unknown,
        sum(m_sent) AS m_sent,
        sum(m_delivered) AS m_delivered,
        sum(m_read) AS m_read,
        sum(m_failed) AS m_failed,
        sum(m_held) AS m_held,
        sum(m_cancelled) AS m_cancelled,
        sum(m_deferred) AS m_deferred,
        sum(m_skipped) AS m_skipped,
        sum(err_131048) AS err_131048,
        sum(err_131049) AS err_131049,
        sum(err_131050) AS err_131050,
        sum(priced) AS priced,
        sum(unpriced) AS unpriced,
        sum(cost) AS cost
        FROM gone
    )
    UPDATE campaign_counters k SET
        recipients = k.recipients + coalesce(s.recipients, 0),
        r_pending = k.r_pending + coalesce(s.r_pending, 0),
        r_queued = k.r_queued + coalesce(s.r_queued, 0),
        r_skipped = k.r_skipped + coalesce(s.r_skipped, 0),
        r_cancelled = k.r_cancelled + coalesce(s.r_cancelled, 0),
        r_retry = k.r_retry + coalesce(s.r_retry, 0),
        o_pending = k.o_pending + coalesce(s.o_pending, 0),
        o_sent = k.o_sent + coalesce(s.o_sent, 0),
        o_delivered = k.o_delivered + coalesce(s.o_delivered, 0),
        o_read = k.o_read + coalesce(s.o_read, 0),
        o_failed = k.o_failed + coalesce(s.o_failed, 0),
        o_unknown = k.o_unknown + coalesce(s.o_unknown, 0),
        o_blocked = k.o_blocked + coalesce(s.o_blocked, 0),
        o_cancelled = k.o_cancelled + coalesce(s.o_cancelled, 0),
        sent = k.sent + coalesce(s.sent, 0),
        delivered = k.delivered + coalesce(s.delivered, 0),
        read = k.read + coalesce(s.read, 0),
        rejected = k.rejected + coalesce(s.rejected, 0),
        replied = k.replied + coalesce(s.replied, 0),
        positive = k.positive + coalesce(s.positive, 0),
        negative = k.negative + coalesce(s.negative, 0),
        neutral = k.neutral + coalesce(s.neutral, 0),
        opted_out = k.opted_out + coalesce(s.opted_out, 0),
        m_pending = k.m_pending + coalesce(s.m_pending, 0),
        m_sending = k.m_sending + coalesce(s.m_sending, 0),
        m_unknown = k.m_unknown + coalesce(s.m_unknown, 0),
        m_sent = k.m_sent + coalesce(s.m_sent, 0),
        m_delivered = k.m_delivered + coalesce(s.m_delivered, 0),
        m_read = k.m_read + coalesce(s.m_read, 0),
        m_failed = k.m_failed + coalesce(s.m_failed, 0),
        m_held = k.m_held + coalesce(s.m_held, 0),
        m_cancelled = k.m_cancelled + coalesce(s.m_cancelled, 0),
        m_deferred = k.m_deferred + coalesce(s.m_deferred, 0),
        m_skipped = k.m_skipped + coalesce(s.m_skipped, 0),
        err_131048 = k.err_131048 + coalesce(s.err_131048, 0),
        err_131049 = k.err_131049 + coalesce(s.err_131049, 0),
        err_131050 = k.err_131050 + coalesce(s.err_131050, 0),
        priced = k.priced + coalesce(s.priced, 0),
        unpriced = k.unpriced + coalesce(s.unpriced, 0),
        cost = k.cost + coalesce(s.cost, 0),
        updated_at = greatest(k.updated_at, s.last_at)
    FROM s WHERE k.campaign_id = cid AND s.n > 0;
END;
$$;
-- +goose StatementEnd

-- As before (00279), counting the differences as part of the row, which
-- they leave in the same statement.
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
        FROM n, r, campaign_counter_totals k WHERE k.campaign_id = cid
    ), x AS (SELECT * FROM r, m),
    old AS (SELECT * FROM campaign_counter_totals WHERE campaign_id = cid),
    -- Counted above: this statement sees the same rows and the same changes.
    gone AS (DELETE FROM campaign_counter_deltas WHERE campaign_id = cid),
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
SET LOCAL lock_timeout = '5s';
LOCK TABLE campaign_counter_deltas IN ACCESS EXCLUSIVE MODE;
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION campaign_recipient_counters() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    n_out text := campaign_recipient_outcome(NEW.state, NEW.msg_status);
    o_out text;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        o_out := campaign_recipient_outcome(OLD.state, OLD.msg_status);
    END IF;
    UPDATE campaign_counters SET
        recipients = recipients + (TG_OP = 'INSERT')::int,
        r_pending = r_pending + campaign_ctr_d(NEW.state = 'pending', OLD.state = 'pending'),
        r_queued = r_queued + campaign_ctr_d(NEW.state = 'queued', OLD.state = 'queued'),
        r_skipped = r_skipped + campaign_ctr_d(NEW.state = 'skipped', OLD.state = 'skipped'),
        r_cancelled = r_cancelled + campaign_ctr_d(NEW.state = 'cancelled', OLD.state = 'cancelled'),
        r_retry = r_retry + campaign_ctr_d(NEW.state = 'retry', OLD.state = 'retry'),
        o_pending = o_pending + campaign_ctr_d(n_out = 'pending', o_out = 'pending'),
        o_sent = o_sent + campaign_ctr_d(n_out = 'sent', o_out = 'sent'),
        o_delivered = o_delivered + campaign_ctr_d(n_out = 'delivered', o_out = 'delivered'),
        o_read = o_read + campaign_ctr_d(n_out = 'read', o_out = 'read'),
        o_failed = o_failed + campaign_ctr_d(n_out = 'failed', o_out = 'failed'),
        o_unknown = o_unknown + campaign_ctr_d(n_out = 'unknown', o_out = 'unknown'),
        o_blocked = o_blocked + campaign_ctr_d(n_out = 'blocked', o_out = 'blocked'),
        o_cancelled = o_cancelled + campaign_ctr_d(n_out = 'cancelled', o_out = 'cancelled'),
        sent = sent + campaign_ctr_d(NEW.sent_at IS NOT NULL, OLD.sent_at IS NOT NULL),
        delivered = delivered + campaign_ctr_d(NEW.delivered_at IS NOT NULL, OLD.delivered_at IS NOT NULL),
        read = read + campaign_ctr_d(NEW.read_at IS NOT NULL, OLD.read_at IS NOT NULL),
        rejected = rejected + campaign_ctr_d(NEW.msg_status = 'failed' AND NEW.error_code ~ '^[0-9]+$', OLD.msg_status = 'failed' AND OLD.error_code ~ '^[0-9]+$'),
        replied = replied + campaign_ctr_d(NEW.replied_at IS NOT NULL, OLD.replied_at IS NOT NULL),
        positive = positive + campaign_ctr_d(NEW.reaction = 'positive', OLD.reaction = 'positive'),
        negative = negative + campaign_ctr_d(NEW.reaction = 'negative', OLD.reaction = 'negative'),
        neutral = neutral + campaign_ctr_d(NEW.reaction = 'neutral', OLD.reaction = 'neutral'),
        opted_out = opted_out + campaign_ctr_d(NEW.opted_out_at IS NOT NULL, OLD.opted_out_at IS NOT NULL),
        updated_at = now()
    WHERE campaign_id = NEW.campaign_id;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION campaign_message_counters() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- The recipient row mirrors its current message.
        UPDATE campaign_recipients SET
            msg_status    = NEW.status,
            attempted_at  = coalesce(attempted_at, CASE WHEN NEW.status IN ('sent', 'delivered', 'read', 'failed', 'deferred', 'unknown') THEN now() END),
            sent_at       = coalesce(sent_at, NEW.sent_at),
            delivered_at  = coalesce(delivered_at, NEW.delivered_at),
            read_at       = coalesce(read_at, NEW.read_at),
            failed_at     = CASE WHEN NEW.status = 'failed' THEN coalesce(NEW.failed_at, now()) END,
            error_code    = NEW.error_code,
            failure_class = NEW.failure_class,
            cost_amount   = CASE WHEN NEW.cost_amount IS NULL AND OLD.cost_amount IS NULL THEN cost_amount
                                 ELSE coalesce(cost_amount, 0) + coalesce(NEW.cost_amount, 0) - coalesce(OLD.cost_amount, 0) END,
            cost_currency = coalesce(NEW.cost_currency, cost_currency)
        WHERE message_id = NEW.id AND campaign_id = NEW.campaign_id;
    END IF;
    UPDATE campaign_counters SET
        m_pending = m_pending + campaign_ctr_d(NEW.status = 'pending', OLD.status = 'pending'),
        m_sending = m_sending + campaign_ctr_d(NEW.status = 'sending', OLD.status = 'sending'),
        m_unknown = m_unknown + campaign_ctr_d(NEW.status = 'unknown', OLD.status = 'unknown'),
        m_sent = m_sent + campaign_ctr_d(NEW.status = 'sent', OLD.status = 'sent'),
        m_delivered = m_delivered + campaign_ctr_d(NEW.status = 'delivered', OLD.status = 'delivered'),
        m_read = m_read + campaign_ctr_d(NEW.status = 'read', OLD.status = 'read'),
        m_failed = m_failed + campaign_ctr_d(NEW.status = 'failed', OLD.status = 'failed'),
        m_held = m_held + campaign_ctr_d(NEW.status = 'held', OLD.status = 'held'),
        m_cancelled = m_cancelled + campaign_ctr_d(NEW.status = 'cancelled', OLD.status = 'cancelled'),
        m_deferred = m_deferred + campaign_ctr_d(NEW.status = 'deferred', OLD.status = 'deferred'),
        m_skipped = m_skipped + campaign_ctr_d(NEW.status = 'skipped', OLD.status = 'skipped'),
        err_131048 = err_131048 + campaign_ctr_d(NEW.error_code = '131048', OLD.error_code = '131048'),
        err_131049 = err_131049 + campaign_ctr_d(NEW.error_code = '131049', OLD.error_code = '131049'),
        err_131050 = err_131050 + campaign_ctr_d(NEW.error_code = '131050', OLD.error_code = '131050'),
        priced = priced + campaign_ctr_d(NEW.cost_amount IS NOT NULL, OLD.cost_amount IS NOT NULL),
        unpriced = unpriced + campaign_ctr_d(NEW.pricing_type = 'regular' AND NEW.cost_amount IS NULL, OLD.pricing_type = 'regular' AND OLD.cost_amount IS NULL),
        cost = cost + coalesce(NEW.cost_amount, 0) - coalesce(OLD.cost_amount, 0),
        updated_at = now()
    WHERE campaign_id = NEW.campaign_id;
    RETURN NULL;
END;
$$;
-- +goose StatementEnd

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

-- The row takes what is not folded yet. The owner role may not be a
-- superuser: the tables are opened for it in this transaction.
ALTER TABLE campaign_counters NO FORCE ROW LEVEL SECURITY;
ALTER TABLE campaign_counter_deltas NO FORCE ROW LEVEL SECURITY;
UPDATE campaign_counters k SET
        recipients = k.recipients + coalesce(s.recipients, 0),
        r_pending = k.r_pending + coalesce(s.r_pending, 0),
        r_queued = k.r_queued + coalesce(s.r_queued, 0),
        r_skipped = k.r_skipped + coalesce(s.r_skipped, 0),
        r_cancelled = k.r_cancelled + coalesce(s.r_cancelled, 0),
        r_retry = k.r_retry + coalesce(s.r_retry, 0),
        o_pending = k.o_pending + coalesce(s.o_pending, 0),
        o_sent = k.o_sent + coalesce(s.o_sent, 0),
        o_delivered = k.o_delivered + coalesce(s.o_delivered, 0),
        o_read = k.o_read + coalesce(s.o_read, 0),
        o_failed = k.o_failed + coalesce(s.o_failed, 0),
        o_unknown = k.o_unknown + coalesce(s.o_unknown, 0),
        o_blocked = k.o_blocked + coalesce(s.o_blocked, 0),
        o_cancelled = k.o_cancelled + coalesce(s.o_cancelled, 0),
        sent = k.sent + coalesce(s.sent, 0),
        delivered = k.delivered + coalesce(s.delivered, 0),
        read = k.read + coalesce(s.read, 0),
        rejected = k.rejected + coalesce(s.rejected, 0),
        replied = k.replied + coalesce(s.replied, 0),
        positive = k.positive + coalesce(s.positive, 0),
        negative = k.negative + coalesce(s.negative, 0),
        neutral = k.neutral + coalesce(s.neutral, 0),
        opted_out = k.opted_out + coalesce(s.opted_out, 0),
        m_pending = k.m_pending + coalesce(s.m_pending, 0),
        m_sending = k.m_sending + coalesce(s.m_sending, 0),
        m_unknown = k.m_unknown + coalesce(s.m_unknown, 0),
        m_sent = k.m_sent + coalesce(s.m_sent, 0),
        m_delivered = k.m_delivered + coalesce(s.m_delivered, 0),
        m_read = k.m_read + coalesce(s.m_read, 0),
        m_failed = k.m_failed + coalesce(s.m_failed, 0),
        m_held = k.m_held + coalesce(s.m_held, 0),
        m_cancelled = k.m_cancelled + coalesce(s.m_cancelled, 0),
        m_deferred = k.m_deferred + coalesce(s.m_deferred, 0),
        m_skipped = k.m_skipped + coalesce(s.m_skipped, 0),
        err_131048 = k.err_131048 + coalesce(s.err_131048, 0),
        err_131049 = k.err_131049 + coalesce(s.err_131049, 0),
        err_131050 = k.err_131050 + coalesce(s.err_131050, 0),
        priced = k.priced + coalesce(s.priced, 0),
        unpriced = k.unpriced + coalesce(s.unpriced, 0),
        cost = k.cost + coalesce(s.cost, 0)
FROM (SELECT campaign_id,
        sum(recipients) AS recipients,
        sum(r_pending) AS r_pending,
        sum(r_queued) AS r_queued,
        sum(r_skipped) AS r_skipped,
        sum(r_cancelled) AS r_cancelled,
        sum(r_retry) AS r_retry,
        sum(o_pending) AS o_pending,
        sum(o_sent) AS o_sent,
        sum(o_delivered) AS o_delivered,
        sum(o_read) AS o_read,
        sum(o_failed) AS o_failed,
        sum(o_unknown) AS o_unknown,
        sum(o_blocked) AS o_blocked,
        sum(o_cancelled) AS o_cancelled,
        sum(sent) AS sent,
        sum(delivered) AS delivered,
        sum(read) AS read,
        sum(rejected) AS rejected,
        sum(replied) AS replied,
        sum(positive) AS positive,
        sum(negative) AS negative,
        sum(neutral) AS neutral,
        sum(opted_out) AS opted_out,
        sum(m_pending) AS m_pending,
        sum(m_sending) AS m_sending,
        sum(m_unknown) AS m_unknown,
        sum(m_sent) AS m_sent,
        sum(m_delivered) AS m_delivered,
        sum(m_read) AS m_read,
        sum(m_failed) AS m_failed,
        sum(m_held) AS m_held,
        sum(m_cancelled) AS m_cancelled,
        sum(m_deferred) AS m_deferred,
        sum(m_skipped) AS m_skipped,
        sum(err_131048) AS err_131048,
        sum(err_131049) AS err_131049,
        sum(err_131050) AS err_131050,
        sum(priced) AS priced,
        sum(unpriced) AS unpriced,
        sum(cost) AS cost
    FROM campaign_counter_deltas GROUP BY campaign_id) s
WHERE k.campaign_id = s.campaign_id;
ALTER TABLE campaign_counters FORCE ROW LEVEL SECURITY;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS campaign_counters_fold(uuid);
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS campaign_ctr_n(boolean, boolean);
-- squawk-ignore ban-drop-view
DROP VIEW IF EXISTS campaign_counter_totals;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS campaign_counter_deltas;
