-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- Department notes (departments-notes, spec D15): a note's audience is
-- the company or one department; mentions of a department (@code) are
-- recorded for conversations and tickets. Uninstalling keeps them.
ALTER TABLE conversation_notes ADD COLUMN audience text NOT NULL DEFAULT 'company';
ALTER TABLE conversation_notes ADD CONSTRAINT conversation_notes_audience_check CHECK (audience IN ('company', 'department')) NOT VALID;
-- The department of an audience=department note (no foreign key: an
-- archived or deleted department leaves the note readable).
ALTER TABLE conversation_notes ADD COLUMN department_id uuid;

CREATE TABLE note_mentions (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    tenant_id     uuid NOT NULL DEFAULT app_tenant_id() REFERENCES tenants (id) ON DELETE CASCADE,
    note_kind     text NOT NULL CHECK (note_kind IN ('conversation', 'ticket')),
    note_id       uuid NOT NULL,
    user_id       uuid,
    department_id uuid,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CHECK (user_id IS NOT NULL OR department_id IS NOT NULL)
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX note_mentions_note_idx ON note_mentions (tenant_id, note_kind, note_id);
ALTER TABLE note_mentions ENABLE ROW LEVEL SECURITY;
ALTER TABLE note_mentions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON note_mentions USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id());

-- +goose Down
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS note_mentions;
-- squawk-ignore ban-drop-column
ALTER TABLE conversation_notes DROP COLUMN IF EXISTS department_id;
-- squawk-ignore ban-drop-column
ALTER TABLE conversation_notes DROP COLUMN IF EXISTS audience;
