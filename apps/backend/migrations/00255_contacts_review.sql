-- +goose NO TRANSACTION
-- +goose Up
-- Every statement can run again: outside a transaction an interrupted run
-- starts over. The timeouts are reset before the index builds, which wait
-- for running transactions.
SET lock_timeout = '5s';
SET statement_timeout = '1min';

-- Text compared the way people type it: "izmir" finds İzmir, "dogan" finds
-- Doğan. Capitals and accents (written as one letter or with a combining
-- mark, which is dropped) do not matter. internal/shared/fold does the
-- same in Go.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION fold_text(s text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT replace(lower(translate(s,
        'İIıŞşĞğÜüÖöÇçÂâÎîÛûÉéÈèÊêËëÁáÀàÄäÃãÅåÑñÓóÒòÔôÕõÚúÙùÍíÌìÏïÝýÿ' || E'\u0300\u0301\u0302\u0303\u0306\u0307\u0308\u030A\u0327',
        'iiissgguuooccaaiiuueeeeeeeeaaaaaaaaaannoooooooouuuuiiiiiiyyy')), 'ß', 'ss')
$$;
-- +goose StatementEnd

-- The import that added a contact, for "the contacts of this import" (and
-- deleting them again). Null for every other contact, and once the import
-- itself is removed after its retention period.
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS import_id uuid;
RESET lock_timeout;
RESET statement_timeout;

-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contacts_import_idx;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE INDEX CONCURRENTLY contacts_import_idx ON contacts (tenant_id, import_id) WHERE import_id IS NOT NULL;

SET lock_timeout = '5s';
-- squawk-ignore ban-drop-constraint
ALTER TABLE contacts DROP CONSTRAINT IF EXISTS contacts_import_id_fkey;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contact_imports_tenant_id_id_key;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
CREATE UNIQUE INDEX CONCURRENTLY contact_imports_tenant_id_id_key ON contact_imports (tenant_id, id);
ALTER TABLE contacts ADD CONSTRAINT contacts_import_id_fkey FOREIGN KEY (tenant_id, import_id)
    REFERENCES contact_imports (tenant_id, id) ON DELETE SET NULL (import_id) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE contacts VALIDATE CONSTRAINT contacts_import_id_fkey;
RESET lock_timeout;

-- +goose Down
-- squawk-ignore ban-drop-constraint
ALTER TABLE contacts DROP CONSTRAINT IF EXISTS contacts_import_id_fkey;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contact_imports_tenant_id_id_key;
-- squawk-ignore ban-concurrent-index-creation-in-transaction
DROP INDEX CONCURRENTLY IF EXISTS contacts_import_idx;
-- squawk-ignore ban-drop-column
ALTER TABLE contacts DROP COLUMN IF EXISTS import_id;
-- squawk-ignore ban-drop-function
DROP FUNCTION IF EXISTS fold_text(text);
