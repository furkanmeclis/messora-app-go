-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- The routing chain of Departments mode (departments spec D4–D6, D21):
-- the methods in their order and the number and tag rules (a campaign's
-- reply department is on campaigns, 00181).
CREATE TABLE department_routing_methods (
    tenant_id  uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    method     text NOT NULL CHECK (method IN ('number', 'tag', 'ai', 'external')),
    -- squawk-ignore prefer-bigint-over-int
    position   integer NOT NULL CHECK (position BETWEEN 0 AND 10),
    enabled    boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, method)
);
ALTER TABLE department_routing_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_routing_methods FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON department_routing_methods USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- A number's conversations go to a department.
CREATE TABLE department_number_rules (
    tenant_id       uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    phone_number_id uuid NOT NULL,
    department_id   uuid NOT NULL,
    PRIMARY KEY (tenant_id, phone_number_id),
    CONSTRAINT department_number_rules_phone_number_id_fkey FOREIGN KEY (tenant_id, phone_number_id)
        REFERENCES phone_numbers (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT department_number_rules_department_id_fkey FOREIGN KEY (tenant_id, department_id)
        REFERENCES departments (tenant_id, id) ON DELETE CASCADE
);
ALTER TABLE department_number_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_number_rules FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON department_number_rules USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- A contact with a tag goes to a department (the first rule by position).
CREATE TABLE department_tag_rules (
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    tag_id        uuid NOT NULL,
    department_id uuid NOT NULL,
    -- squawk-ignore prefer-bigint-over-int
    position      integer NOT NULL CHECK (position >= 0),
    PRIMARY KEY (tenant_id, tag_id),
    CONSTRAINT department_tag_rules_tag_id_fkey FOREIGN KEY (tenant_id, tag_id)
        REFERENCES tags (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT department_tag_rules_department_id_fkey FOREIGN KEY (tenant_id, department_id)
        REFERENCES departments (tenant_id, id) ON DELETE CASCADE
);
ALTER TABLE department_tag_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_tag_rules FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON department_tag_rules USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS department_tag_rules;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS department_number_rules;
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS department_routing_methods;
