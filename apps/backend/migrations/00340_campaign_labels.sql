-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Labels of campaigns, the comparison of campaigns and its exports
-- (docs/CAMPAIGN_ANALYTICS.md "Labels", "Comparison"). A label may belong to
-- a group: only a name on the label ("Price"), no record of its own. Labels
-- never change what a campaign sends.
CREATE TABLE campaign_labels (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    color      text NOT NULL DEFAULT 'gray' CHECK (color ~ '^[a-z]{3,12}$'),
    group_name text NOT NULL DEFAULT '' CHECK (length(group_name) <= 40),
    created_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id)
);
-- One label per name, whatever its case and accents.
-- squawk-ignore require-concurrent-index-creation
CREATE UNIQUE INDEX campaign_labels_name_key ON campaign_labels (tenant_id, fold_text(name));

CREATE TABLE campaign_label_links (
    tenant_id   uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    campaign_id uuid NOT NULL,
    label_id    uuid NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, campaign_id, label_id),
    FOREIGN KEY (tenant_id, campaign_id) REFERENCES campaigns (tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, label_id) REFERENCES campaign_labels (tenant_id, id) ON DELETE CASCADE
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_label_links_label_idx ON campaign_label_links (tenant_id, label_id, campaign_id);

-- What came of a campaign within a time after its start (window_hours, 0:
-- until now), summed from its recipients when somebody first looks and kept
-- until its counters change: source_at is campaign_counters.updated_at as it
-- was read together with the recipients.
CREATE TABLE campaign_result_stats (
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    campaign_id  uuid NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    window_hours integer NOT NULL CHECK (window_hours BETWEEN 0 AND 720),
    source_at    timestamptz NOT NULL,
    stats        jsonb NOT NULL,
    computed_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, campaign_id, window_hours),
    FOREIGN KEY (tenant_id, campaign_id) REFERENCES campaigns (tenant_id, id) ON DELETE CASCADE
);

-- The files of a comparison or of one campaign's analysis. content is the
-- comparison as the member saw it (totals only, no recipient), so the file
-- says the same; it is emptied when the file is written.
CREATE TABLE campaign_comparison_exports (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id    uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    format       text NOT NULL CHECK (format IN ('csv', 'xlsx', 'pdf')),
    selection    jsonb NOT NULL,
    content      jsonb,
    locale       text NOT NULL CHECK (length(locale) BETWEEN 2 AND 10),
    timezone     text NOT NULL CHECK (length(timezone) BETWEEN 1 AND 64),
    status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed', 'expired')),
    file_key     text CHECK (length(file_key) <= 300),
    filename     text,
    size_bytes   bigint,
    error        text,
    requested_by uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    finished_at  timestamptz,
    expires_at   timestamptz
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_comparison_exports_member_idx ON campaign_comparison_exports (tenant_id, requested_by, id DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX campaign_comparison_exports_open_idx ON campaign_comparison_exports (tenant_id, created_at)
    WHERE status IN ('queued', 'running', 'done');

ALTER TABLE campaign_labels ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_labels FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_labels USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE campaign_label_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_label_links FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_label_links USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE campaign_result_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_result_stats FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_result_stats USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());
ALTER TABLE campaign_comparison_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_comparison_exports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON campaign_comparison_exports USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- The search finds campaigns by their labels.
CREATE TRIGGER search_ins AFTER INSERT ON campaign_label_links REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('campaign', 'campaign_id');
CREATE TRIGGER search_del AFTER DELETE ON campaign_label_links REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue('campaign', 'campaign_id');
-- +goose StatementBegin
CREATE FUNCTION search_queue_campaign_label() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO search_outbox (tenant_id, entity, entity_id)
    SELECT DISTINCT l.tenant_id, 'campaign', l.campaign_id
    FROM new_rows n JOIN old_rows o ON o.id = n.id
    JOIN campaign_label_links l ON l.tenant_id = n.tenant_id AND l.label_id = n.id
    WHERE o.name IS DISTINCT FROM n.name OR o.group_name IS DISTINCT FROM n.group_name
    ON CONFLICT (tenant_id, entity, entity_id) DO UPDATE SET queued_at = now();
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER search_upd AFTER UPDATE ON campaign_labels REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT
    EXECUTE FUNCTION search_queue_campaign_label();

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS campaign_comparison_exports;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS campaign_result_stats;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS campaign_label_links;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS campaign_labels;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS search_queue_campaign_label();
