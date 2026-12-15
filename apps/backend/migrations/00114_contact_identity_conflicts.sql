-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- "May be the same person" review items: two contacts WhatsApp suggests
-- are one person, but not in a way we merge on our own (a number change
-- onto a phone another contact had). A team member merges them or
-- dismisses the item. A merge deletes the dropped contact and, with it,
-- its items (the merge is in the audit log).
CREATE TABLE contact_identity_conflicts (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_a   uuid NOT NULL,
    contact_b   uuid NOT NULL,
    reason      text NOT NULL CHECK (reason IN ('number_change', 'identity_conflict')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolution  text CHECK (resolution IN ('merged', 'dismissed')),
    resolved_by uuid REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT contact_identity_conflicts_pair CHECK (contact_a <> contact_b),
    CONSTRAINT contact_identity_conflicts_resolved CHECK ((resolved_at IS NULL) = (resolution IS NULL)),
    CONSTRAINT contact_identity_conflicts_a_fkey FOREIGN KEY (tenant_id, contact_a) REFERENCES contacts (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT contact_identity_conflicts_b_fkey FOREIGN KEY (tenant_id, contact_b) REFERENCES contacts (tenant_id, id) ON DELETE CASCADE
);
-- One open item per pair, whichever way round.
CREATE UNIQUE INDEX contact_identity_conflicts_open_key ON contact_identity_conflicts
    (tenant_id, least(contact_a, contact_b), greatest(contact_a, contact_b)) WHERE resolved_at IS NULL;
CREATE INDEX contact_identity_conflicts_open_idx ON contact_identity_conflicts (tenant_id, created_at) WHERE resolved_at IS NULL;
CREATE INDEX contact_identity_conflicts_a_idx ON contact_identity_conflicts (contact_a);
CREATE INDEX contact_identity_conflicts_b_idx ON contact_identity_conflicts (contact_b);

ALTER TABLE contact_identity_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_identity_conflicts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_identity_conflicts USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- What a merge moved, for undoing it by hand: the ids of the rows of each
-- table that went to the kept contact or conversation (ids only: a long
-- conversation has too many messages for an audit row). The audit entry
-- contact.merged names the merge_id.
CREATE TABLE contact_merge_moves (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    merge_id   uuid NOT NULL,
    from_id    uuid NOT NULL, -- the dropped contact, or a folded conversation
    table_name text NOT NULL,
    row_ids    uuid[] NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, merge_id, from_id, table_name)
);

ALTER TABLE contact_merge_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_merge_moves FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_merge_moves USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The personal values a merge or a number change replaced (the rows of
-- both contacts and their folded conversations as they were, the old and
-- new phone), for undoing it by hand. The audit log cannot be edited, so
-- its entries hold ids and field names only and the values are here: they
-- go with the surviving contact, and with a company's erasure.
CREATE TABLE contact_merge_snapshots (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    contact_id uuid NOT NULL, -- the surviving contact; a later merge moves the row on
    kind       text NOT NULL CHECK (kind IN ('merge', 'phone_change')),
    merge_id   uuid, -- of the audit entry and contact_merge_moves
    data       jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT contact_merge_snapshots_merge CHECK ((kind = 'merge') = (merge_id IS NOT NULL)),
    CONSTRAINT contact_merge_snapshots_contact_fkey FOREIGN KEY (tenant_id, contact_id) REFERENCES contacts (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX contact_merge_snapshots_contact_idx ON contact_merge_snapshots (contact_id);

ALTER TABLE contact_merge_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_merge_snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON contact_merge_snapshots USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- A recipient skipped because a merge left its contact in the campaign twice
-- (contact_merged) was reached by the other row: not an unreached one.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION campaign_recipient_class(state text, skip_reason text, msg_status text, failure_class text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE
        WHEN state = 'skipped' THEN CASE
            WHEN skip_reason IN ('contact_deleted', 'contact_merged') THEN NULL
            WHEN skip_reason = 'meta_marketing_stopped' THEN 'user_stopped_marketing'
            WHEN skip_reason = 'undeliverable' THEN 'undeliverable'
            WHEN skip_reason IN ('opted_out', 'opt_out_requested', 'consent_unknown', 'replied_after_opt_out') THEN 'blocked_by_consent'
            ELSE 'permanent' END
        WHEN state IN ('pending', 'cancelled') THEN 'never_sent'
        WHEN state = 'retry' THEN 'ecosystem_limit'
        WHEN msg_status IS NULL THEN 'never_sent'
        WHEN msg_status IN ('failed', 'skipped') THEN CASE
            WHEN failure_class = 'cancelled' THEN 'never_sent'
            ELSE coalesce(failure_class, 'rejected_by_meta') END
        WHEN msg_status IN ('cancelled', 'held', 'pending') THEN 'never_sent'
        WHEN msg_status = 'deferred' THEN 'ecosystem_limit'
        ELSE NULL
    END
$$;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION campaign_recipient_class(state text, skip_reason text, msg_status text, failure_class text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT CASE
        WHEN state = 'skipped' THEN CASE
            WHEN skip_reason = 'contact_deleted' THEN NULL
            WHEN skip_reason = 'meta_marketing_stopped' THEN 'user_stopped_marketing'
            WHEN skip_reason = 'undeliverable' THEN 'undeliverable'
            WHEN skip_reason IN ('opted_out', 'opt_out_requested', 'consent_unknown', 'replied_after_opt_out') THEN 'blocked_by_consent'
            ELSE 'permanent' END
        WHEN state IN ('pending', 'cancelled') THEN 'never_sent'
        WHEN state = 'retry' THEN 'ecosystem_limit'
        WHEN msg_status IS NULL THEN 'never_sent'
        WHEN msg_status IN ('failed', 'skipped') THEN CASE
            WHEN failure_class = 'cancelled' THEN 'never_sent'
            ELSE coalesce(failure_class, 'rejected_by_meta') END
        WHEN msg_status IN ('cancelled', 'held', 'pending') THEN 'never_sent'
        WHEN msg_status = 'deferred' THEN 'ecosystem_limit'
        ELSE NULL
    END
$$;
-- +goose StatementEnd
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_merge_snapshots;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_merge_moves;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS contact_identity_conflicts;
