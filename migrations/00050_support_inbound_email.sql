-- +goose Up
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1min';
-- Phase 18 P15 — inbound e-mail into the platform support inbox
-- (docs/SUPPORT.md "Inbound e-mail").
--
-- Mail to merhaba@, kvkk@ … <base> reaches Messora through Resend's
-- receiving webhook and becomes a support ticket of the platform inbox.
-- The sender is anyone with an e-mail address, not necessarily a member
-- of a workspace, so such a ticket has no company: tenant_id is NULL and
-- only the platform role sees it (tenant_isolation compares with the
-- request's company, which a NULL never equals). When the sender is a
-- Messora user the ticket links to the person and, when there is exactly
-- one, their workspace (linked_*), without becoming that workspace's
-- ticket: a KVKK request is never shown to the requester's colleagues.

-- squawk-ignore ban-drop-not-null
ALTER TABLE support_tickets ALTER COLUMN tenant_id DROP NOT NULL;
-- squawk-ignore ban-drop-not-null
ALTER TABLE support_messages ALTER COLUMN tenant_id DROP NOT NULL;
-- squawk-ignore ban-drop-not-null
ALTER TABLE support_attachments ALTER COLUMN tenant_id DROP NOT NULL;

-- squawk-ignore ban-drop-constraint
ALTER TABLE support_tickets DROP CONSTRAINT support_tickets_source_check;
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_source_check
    CHECK (source IN ('panel', 'feedback', 'email')) NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE support_tickets VALIDATE CONSTRAINT support_tickets_source_check;
-- Only an e-mail ticket may be without a company.
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_tenant_or_email
    CHECK (tenant_id IS NOT NULL OR source = 'email') NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE support_tickets VALIDATE CONSTRAINT support_tickets_tenant_or_email;

ALTER TABLE support_tickets
    -- The external requester (e-mail tickets): the sender's address,
    -- display name and language (replies and their signature).
    ADD COLUMN requester_email text CHECK (length(requester_email) <= 254),
    ADD COLUMN requester_name text CHECK (length(requester_name) <= 200),
    ADD COLUMN requester_locale text CHECK (requester_locale IN ('tr', 'en')),
    -- The address the mail came to (kvkk@messora.tech): replies go out
    -- from it.
    ADD COLUMN inbound_address text CHECK (length(inbound_address) <= 254),
    ADD COLUMN linked_user_id uuid,
    ADD COLUMN linked_tenant_id uuid,
    -- When the "about to lapse" alert of the resolution target went out.
    ADD COLUMN sla_alerted_at timestamptz;

-- New, empty columns: nothing to check before the keys hold.
-- squawk-ignore adding-foreign-key-constraint,constraint-missing-not-valid
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_linked_user_fkey
    FOREIGN KEY (linked_user_id) REFERENCES users (id) ON DELETE SET NULL;
-- squawk-ignore adding-foreign-key-constraint,constraint-missing-not-valid
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_linked_tenant_fkey
    FOREIGN KEY (linked_tenant_id) REFERENCES tenants (id) ON DELETE SET NULL;

ALTER TABLE support_messages
    -- An e-mail message (inbound or a support reply sent by e-mail): its
    -- Message-ID, sender and recipients, the sanitized HTML of an inbound
    -- message (shown in the admin panel), the authentication results.
    ADD COLUMN email_message_id text CHECK (length(email_message_id) <= 998),
    ADD COLUMN email_meta jsonb,
    ADD COLUMN body_html text CHECK (length(body_html) <= 500000);

-- Without a company the composite (tenant_id, ticket_id) keys check
-- nothing (MATCH SIMPLE): plain keys on the ticket keep the thread whole.
ALTER TABLE support_messages ADD CONSTRAINT support_messages_ticket_id_fkey
    FOREIGN KEY (ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE support_messages VALIDATE CONSTRAINT support_messages_ticket_id_fkey;
ALTER TABLE support_attachments ADD CONSTRAINT support_attachments_ticket_id_fkey
    FOREIGN KEY (ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE support_attachments VALIDATE CONSTRAINT support_attachments_ticket_id_fkey;
ALTER TABLE support_attachments ADD CONSTRAINT support_attachments_message_id_fkey
    FOREIGN KEY (message_id) REFERENCES support_messages (id) ON DELETE CASCADE NOT VALID;
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE support_attachments VALIDATE CONSTRAINT support_attachments_message_id_fkey;

-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_messages_email_id_idx ON support_messages (email_message_id) WHERE email_message_id IS NOT NULL;
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_tickets_requester_idx ON support_tickets (lower(requester_email)) WHERE requester_email IS NOT NULL;

-- Every inbound e-mail Resend announced, once (its email id): what became
-- of it. Idempotency of the webhook, the per-sender rate limit and the
-- admin panel's "recent inbound mail" list. A platform table.
CREATE TABLE support_inbound_emails (
    email_id    text PRIMARY KEY CHECK (length(email_id) BETWEEN 1 AND 100),
    from_email  text NOT NULL DEFAULT '' CHECK (length(from_email) <= 254),
    to_address  text NOT NULL DEFAULT '' CHECK (length(to_address) <= 254),
    subject     text NOT NULL DEFAULT '' CHECK (length(subject) <= 300),
    -- processing: being handled; ticket: a new ticket; reply: appended to
    -- a ticket; dropped: auto-reply, bounce, spam, rate limit, too large;
    -- failed: an error (Resend's retry handles it again).
    status      text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ticket', 'reply', 'dropped', 'failed')),
    reason      text NOT NULL DEFAULT '' CHECK (length(reason) <= 300),
    ticket_id   uuid REFERENCES support_tickets (id) ON DELETE SET NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_inbound_emails_sender_idx ON support_inbound_emails (lower(from_email), received_at DESC);
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX support_inbound_emails_received_idx ON support_inbound_emails (received_at DESC);

REVOKE ALL ON support_inbound_emails FROM messora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON support_inbound_emails TO messora_platform;

-- +goose Down
-- Down migrations intentionally drop what Up created.
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS support_inbound_emails;
DELETE FROM support_attachments WHERE tenant_id IS NULL;
DELETE FROM support_messages WHERE tenant_id IS NULL;
DELETE FROM support_tickets WHERE tenant_id IS NULL;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS support_tickets_requester_idx;
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS support_messages_email_id_idx;
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_attachments DROP CONSTRAINT IF EXISTS support_attachments_message_id_fkey;
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_attachments DROP CONSTRAINT IF EXISTS support_attachments_ticket_id_fkey;
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_messages DROP CONSTRAINT IF EXISTS support_messages_ticket_id_fkey;
-- squawk-ignore ban-drop-column
ALTER TABLE support_messages DROP COLUMN IF EXISTS body_html;
-- squawk-ignore ban-drop-column
ALTER TABLE support_messages DROP COLUMN IF EXISTS email_meta;
-- squawk-ignore ban-drop-column
ALTER TABLE support_messages DROP COLUMN IF EXISTS email_message_id;
-- squawk-ignore ban-drop-column
ALTER TABLE support_tickets DROP COLUMN IF EXISTS sla_alerted_at;
-- squawk-ignore ban-drop-column
ALTER TABLE support_tickets DROP COLUMN IF EXISTS linked_tenant_id;
-- squawk-ignore ban-drop-column
ALTER TABLE support_tickets DROP COLUMN IF EXISTS linked_user_id;
-- squawk-ignore ban-drop-column
ALTER TABLE support_tickets DROP COLUMN IF EXISTS inbound_address;
-- squawk-ignore ban-drop-column
ALTER TABLE support_tickets DROP COLUMN IF EXISTS requester_locale;
-- squawk-ignore ban-drop-column
ALTER TABLE support_tickets DROP COLUMN IF EXISTS requester_name;
-- squawk-ignore ban-drop-column
ALTER TABLE support_tickets DROP COLUMN IF EXISTS requester_email;
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_tickets DROP CONSTRAINT IF EXISTS support_tickets_tenant_or_email;
-- squawk-ignore ban-drop-constraint
ALTER TABLE support_tickets DROP CONSTRAINT support_tickets_source_check;
UPDATE support_tickets SET source = 'panel' WHERE source = 'email';
-- squawk-ignore constraint-missing-not-valid
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_source_check CHECK (source IN ('panel', 'feedback'));
-- squawk-ignore adding-not-nullable-field
ALTER TABLE support_attachments ALTER COLUMN tenant_id SET NOT NULL;
-- squawk-ignore adding-not-nullable-field
ALTER TABLE support_messages ALTER COLUMN tenant_id SET NOT NULL;
-- squawk-ignore adding-not-nullable-field
ALTER TABLE support_tickets ALTER COLUMN tenant_id SET NOT NULL;
