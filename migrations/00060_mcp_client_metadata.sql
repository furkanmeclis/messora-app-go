-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- MCP Client ID Metadata Documents (docs/MCP.md "Client ID metadata
-- documents"): a client may use an https URL as its client_id instead of
-- registering; the URL serves its metadata. Grants reference
-- oauth_clients, so such a client gets a row like a registered one, with
-- the URL as client_id, refreshed whenever the document is fetched again.
-- Registered clients keep their generated mcp_ IDs, so the two never meet.

-- A URL is longer than a generated ID (the server accepts up to 500
-- characters, like a redirect address).
-- squawk-ignore ban-drop-constraint
ALTER TABLE oauth_clients DROP CONSTRAINT oauth_clients_client_id_check;
ALTER TABLE oauth_clients ADD CONSTRAINT oauth_clients_client_id_check
    CHECK (length(client_id) BETWEEN 8 AND 500) NOT VALID;
-- The client registry is small: validated at once.
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE oauth_clients VALIDATE CONSTRAINT oauth_clients_client_id_check;

-- A metadata document client is always public: it has no secret and
-- authenticates with PKCE alone.
ALTER TABLE oauth_clients ADD CONSTRAINT oauth_clients_metadata_public_check
    CHECK (client_id NOT LIKE 'https://%' OR (auth_method = 'none' AND secret_hash IS NULL)) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE oauth_clients VALIDATE CONSTRAINT oauth_clients_metadata_public_check;

-- When the document was last fetched (NULL: a registered client).
ALTER TABLE oauth_clients ADD COLUMN metadata_fetched_at timestamptz;

-- +goose Down
-- The URL clients go with their connections (grants cascade): their IDs
-- do not fit the old column.
DELETE FROM oauth_clients WHERE client_id LIKE 'https://%';
-- squawk-ignore ban-drop-column
ALTER TABLE oauth_clients DROP COLUMN IF EXISTS metadata_fetched_at;
-- squawk-ignore ban-drop-constraint
ALTER TABLE oauth_clients DROP CONSTRAINT IF EXISTS oauth_clients_metadata_public_check;
-- squawk-ignore ban-drop-constraint
ALTER TABLE oauth_clients DROP CONSTRAINT IF EXISTS oauth_clients_client_id_check;
ALTER TABLE oauth_clients ADD CONSTRAINT oauth_clients_client_id_check
    CHECK (length(client_id) BETWEEN 8 AND 100) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE oauth_clients VALIDATE CONSTRAINT oauth_clients_client_id_check;
