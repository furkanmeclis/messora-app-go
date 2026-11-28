-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';

-- What a template message showed the customer, captured when it is queued
-- (docs/WHATSAPP.md, "Şablon mesajlarının görünümü"): the template's
-- identity and its components with every parameter resolved (header text
-- or media, body, footer, buttons with their final values, carousel cards,
-- the limited-time offer's end, the one-time code). It does not depend on
-- the template staying unchanged. NULL for other types and for template
-- messages queued before this migration, which the inbox rebuilds from the
-- current definition. Covered by the messages table's tenant_isolation
-- policy (migration 00028) like every other column.
ALTER TABLE messages ADD COLUMN template_snapshot jsonb;

-- +goose Down
-- squawk-ignore ban-drop-column
ALTER TABLE messages DROP COLUMN IF EXISTS template_snapshot;
