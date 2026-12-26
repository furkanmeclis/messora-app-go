-- ── Tech Provider / Embedded Signup ────────────────────────────────────────

-- name: InsertTechProviderAccount :one
-- The account of an Embedded Signup; disabled until the onboarding finishes.
INSERT INTO whatsapp_accounts (id, name, waba_id, app_id, access_token_enc, connection_method, status, last_error, created_by, platform_managed)
VALUES (@id, @name, @waba_id, @app_id, @access_token_enc, 'tech_provider', 'disabled', @last_error, sqlc.narg(created_by), @platform_managed)
RETURNING *;

-- name: ConvertAccountToTechProvider :one
-- A disabled own-app account (its history is kept) switches to Messora's
-- app: Messora's app id, no app secret, the business token.
UPDATE whatsapp_accounts SET connection_method = 'tech_provider', app_id = @app_id, app_secret_enc = NULL,
    platform_managed = @platform_managed,
    access_token_enc = @access_token_enc, status = 'disabled', last_error = @last_error,
    disconnect_reason = NULL, disconnected_at = NULL, token_error_at = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: ConvertAccountToOwnApp :one
-- A disconnected Tech Provider account switches back to the company's own app.
UPDATE whatsapp_accounts SET connection_method = 'own_app', platform_managed = false, name = @name, app_id = @app_id, app_secret_enc = @app_secret_enc,
    access_token_enc = @access_token_enc, status = 'active', last_error = NULL, token_notified_at = NULL,
    disconnect_reason = NULL, disconnected_at = NULL, token_error_at = NULL, last_error_code = NULL, updated_at = now()
WHERE id = @id AND connection_method = 'tech_provider'
RETURNING *;

-- name: SetTechProviderAccountToken :one
UPDATE whatsapp_accounts SET access_token_enc = @access_token_enc, app_id = @app_id, platform_managed = @platform_managed, updated_at = now()
WHERE id = @id AND connection_method = 'tech_provider'
RETURNING *;

-- name: ActivateWhatsAppAccount :exec
UPDATE whatsapp_accounts SET status = 'active', last_error = NULL, token_notified_at = NULL,
    disconnect_reason = NULL, disconnected_at = NULL, token_error_at = NULL, last_error_code = NULL, updated_at = now()
WHERE id = @id;

-- name: DisableWhatsAppAccount :one
UPDATE whatsapp_accounts SET status = 'disabled', last_error = @reason,
    disconnect_reason = NULL, disconnected_at = NULL, token_error_at = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: CountLiveTechProviderAccounts :one
SELECT count(*) FROM whatsapp_accounts WHERE connection_method = 'tech_provider' AND status <> 'disabled';

-- name: InsertMetaOnboarding :one
-- A coexistence onboarding (kvkk_confirmed_by confirmed just now) may ask
-- for the syncs for a day. account_id is what an onboarding it replaces had
-- connected so far.
INSERT INTO meta_onboardings (id, waba_id, phone_number_id, business_id, name, business_token_enc, pin_enc, pin_generated, created_by,
                              coexistence, reconnect_account_id, kvkk_confirmed_at, kvkk_confirmed_by, account_id, sync_until, platform_managed,
                              takeover_confirmed_at)
VALUES (@id, @waba_id, @phone_number_id, sqlc.narg(business_id), @name, sqlc.narg(business_token_enc), @pin_enc, @pin_generated, sqlc.narg(created_by),
        @coexistence, sqlc.narg(reconnect_account_id), CASE WHEN @coexistence::boolean THEN now() END, sqlc.narg(kvkk_confirmed_by), sqlc.narg(account_id),
        CASE WHEN @coexistence::boolean THEN now() + interval '24 hours' END, @platform_managed,
        CASE WHEN @takeover_confirmed::boolean THEN now() END)
RETURNING *;

-- name: GetMetaOnboarding :one
SELECT * FROM meta_onboardings WHERE id = @id;

-- name: GetOpenMetaOnboardingByWABA :one
SELECT * FROM meta_onboardings WHERE waba_id = @waba_id AND status IN ('running', 'failed');

-- name: LastMetaOnboardingOfNumber :one
-- The last finished onboarding of a number: its PIN is the number's
-- two-step verification PIN, unless the company changed it at Meta. A
-- coexistence onboarding never registered one.
SELECT * FROM meta_onboardings WHERE phone_number_id = @phone_number_id AND status = 'completed' AND NOT coexistence
ORDER BY completed_at DESC LIMIT 1;

-- name: ListMetaOnboardings :many
-- The unfinished onboardings and the most recent finished ones.
SELECT * FROM meta_onboardings
WHERE status IN ('running', 'failed') OR created_at > now() - interval '30 days'
ORDER BY created_at DESC
LIMIT 20;

-- name: ClaimMetaOnboarding :one
-- Starts a retry: a failed onboarding, or a running one whose request died
-- (no progress for two minutes). Concurrent retries get no row.
UPDATE meta_onboardings SET status = 'running', attempts = attempts + 1, updated_at = now()
WHERE id = @id AND (status = 'failed' OR (status = 'running' AND updated_at < now() - interval '2 minutes'))
RETURNING *;

-- name: SetMetaOnboardingInput :one
-- A retry may bring a new code (a new business token) or a new PIN.
-- left_app_confirmed_by said that the number is no longer in the WhatsApp
-- Business app; that counts for the signup it was said about.
UPDATE meta_onboardings SET
    business_token_enc = CASE WHEN @reset_token::boolean THEN NULL ELSE business_token_enc END,
    step               = CASE WHEN @reset_token::boolean THEN 'exchange' ELSE step END,
    pin_enc            = coalesce(sqlc.narg(pin_enc), pin_enc),
    pin_generated      = CASE WHEN sqlc.narg(pin_enc)::bytea IS NULL THEN pin_generated ELSE false END,
    name               = coalesce(sqlc.narg(name), name),
    left_app_confirmed_at = CASE WHEN sqlc.narg(left_app_confirmed_by)::uuid IS NOT NULL THEN now() WHEN @reset_token::boolean THEN NULL ELSE left_app_confirmed_at END,
    left_app_confirmed_by = CASE WHEN sqlc.narg(left_app_confirmed_by)::uuid IS NOT NULL THEN sqlc.narg(left_app_confirmed_by)::uuid WHEN @reset_token::boolean THEN NULL ELSE left_app_confirmed_by END,
    takeover_confirmed_at = CASE WHEN @takeover_confirmed::boolean THEN now() ELSE takeover_confirmed_at END,
    updated_at         = now()
WHERE id = @id
RETURNING *;

-- name: AdvanceMetaOnboarding :one
UPDATE meta_onboardings SET step = @step,
    business_token_enc = coalesce(sqlc.narg(business_token_enc), business_token_enc),
    account_id         = coalesce(sqlc.narg(account_id), account_id),
    name               = coalesce(sqlc.narg(name), name),
    error_code = NULL, error_message = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: FailMetaOnboarding :one
UPDATE meta_onboardings SET status = 'failed', error_code = @error_code, error_message = @error_message, error_meta = sqlc.narg('error_meta')::jsonb, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: CompleteMetaOnboarding :one
-- Done: the business token now lives in the account. The PIN (the
-- number's two-step verification PIN) stays sealed for the owner to read.
UPDATE meta_onboardings SET status = 'completed', step = 'done', business_token_enc = NULL,
    error_code = NULL, error_message = NULL, completed_at = now(), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: CancelMetaOnboarding :one
UPDATE meta_onboardings SET status = 'cancelled', business_token_enc = NULL, sync_until = NULL, updated_at = now()
WHERE id = @id AND status IN ('running', 'failed')
RETURNING *;

-- name: ReplaceMetaOnboarding :one
-- A new signup of the WABA takes the place of an unfinished coexistence
-- one, unless that is being worked on. What Meta still has to be asked for
-- is asked with the token it keeps (ListOpenSMBSyncs), until a signup of
-- the WABA is completed or cancelled. An ordinary one that took a
-- coexistence one's place has nothing to keep.
UPDATE meta_onboardings SET status = 'cancelled', business_token_enc = CASE WHEN coexistence THEN business_token_enc END, updated_at = now()
WHERE id = @id AND (status = 'failed' OR (status = 'running' AND updated_at < now() - interval '2 minutes'))
RETURNING *;

-- name: GetReplacedOnboarding :one
-- A coexistence onboarding of the WABA that another signup replaced and
-- whose data may still arrive, one that has a token if there is any.
SELECT * FROM meta_onboardings WHERE waba_id = @waba_id AND status = 'cancelled' AND sync_until IS NOT NULL
ORDER BY (business_token_enc IS NULL), id DESC LIMIT 1;

-- name: ListOnboardingsHoldingData :many
-- The unfinished onboardings whose cancelling loses data for good: Meta
-- accepted a sync of theirs or of one they replaced, sends it once, and
-- only the onboarding keeps it arriving (the number is not connected with
-- coexistence).
SELECT o.id FROM meta_onboardings o
WHERE o.status IN ('running', 'failed') AND EXISTS (SELECT 1 FROM meta_onboardings x
    WHERE x.waba_id = o.waba_id AND x.coexistence AND (x.id = o.id OR (x.status = 'cancelled' AND x.sync_until IS NOT NULL))
      AND ((x.contacts_sync_requested_at IS NOT NULL AND NOT x.contacts_sync_elsewhere)
        OR (x.history_sync_requested_at IS NOT NULL AND NOT x.history_sync_elsewhere))
      AND NOT EXISTS (SELECT 1 FROM phone_numbers p JOIN whatsapp_accounts a ON a.id = p.account_id
                      WHERE p.phone_number_id = x.phone_number_id AND p.coexistence AND a.status <> 'disabled'));

-- name: ForgetReplacedOnboardings :exec
-- The WABA's replaced onboardings end like cancelled ones (phone_number_id
-- '' is every number): no token, and no syncs to wait for. One that never
-- learned its number ends with any of them.
UPDATE meta_onboardings SET business_token_enc = NULL, sync_until = NULL
WHERE waba_id = @waba_id AND (@phone_number_id::text IN ('', phone_number_id) OR phone_number_id = '')
  AND status = 'cancelled' AND sync_until IS NOT NULL;

-- name: EndReplacedOnboardings :execrows
-- A replaced onboarding ends by itself 8 days after its signup: Meta takes
-- its syncs for a day and delivers a webhook again for up to 7 days, so
-- nothing it asked for comes later.
UPDATE meta_onboardings SET business_token_enc = NULL, sync_until = NULL, updated_at = now()
WHERE status = 'cancelled' AND sync_until IS NOT NULL AND created_at < now() - interval '8 days';

-- name: DropReplacedTokens :execrows
-- The token of a replaced onboarding goes once it has nothing left to ask
-- for (both syncs accepted or given up, or it never got that far and Meta's
-- day is over) and no unfinished onboarding of the WABA is left whose
-- cancelling may need it to unsubscribe Messora's app.
UPDATE meta_onboardings o SET business_token_enc = NULL, updated_at = now()
WHERE o.status = 'cancelled' AND o.business_token_enc IS NOT NULL
  AND ((o.contacts_sync_requested_at IS NOT NULL AND o.history_sync_requested_at IS NOT NULL) OR o.sync_failed_at IS NOT NULL
       OR (o.sync_until < now() AND o.step NOT IN ('sync_contacts', 'sync_history', 'finish')))
  AND NOT EXISTS (SELECT 1 FROM meta_onboardings n WHERE n.waba_id = o.waba_id AND n.status IN ('running', 'failed'));

-- ── Numbers of Messora's own business (own_number.go) ─────────────────────

-- name: ListPlatformManagedAccountIDs :many
SELECT id FROM whatsapp_accounts WHERE platform_managed ORDER BY id;

-- name: LastPlatformManagedNumber :one
-- The number a platform admin connected the account with.
SELECT phone_number_id FROM meta_onboardings WHERE account_id = @account_id AND platform_managed
ORDER BY id DESC LIMIT 1;

-- name: PlatformManagedAccounts :many
-- Platform work: the accounts of every company that use the system user token.
SELECT id, tenant_id FROM whatsapp_accounts WHERE platform_managed AND status <> 'disabled' ORDER BY tenant_id, id;

-- name: PlatformAccountsByWABA :many
-- Platform work: which company has each of these WhatsApp Business Accounts.
SELECT a.waba_id, a.status, t.id AS tenant_id, t.slug, t.name FROM whatsapp_accounts a JOIN tenants t ON t.id = a.tenant_id
WHERE a.waba_id = ANY(@waba_ids::text[]);

-- name: PlatformNumbersByMetaID :many
-- Platform work: which company has each of these phone numbers.
SELECT p.phone_number_id, a.status, t.id AS tenant_id, t.slug, t.name FROM phone_numbers p
JOIN whatsapp_accounts a ON a.id = p.account_id JOIN tenants t ON t.id = p.tenant_id
WHERE p.phone_number_id = ANY(@phone_number_ids::text[]);

-- ── Coexistence (numbers that stay in the WhatsApp Business app) ──────────

-- name: SetMetaOnboardingNumber :one
-- The exchange step found out which number it was.
UPDATE meta_onboardings SET phone_number_id = @phone_number_id, updated_at = now() WHERE id = @id
RETURNING *;

-- name: ClaimSMBSync :one
-- Written before Meta is asked for the contacts or (history) the chat
-- history: at most one request at a time, five minutes apart, and the
-- history only after the contacts. In the last three hours Meta takes
-- requests the history no longer waits for contacts that keep failing. No
-- row: nothing to ask now.
UPDATE meta_onboardings SET
    contacts_sync_attempted_at = CASE WHEN @history::boolean THEN contacts_sync_attempted_at ELSE now() END,
    history_sync_attempted_at  = CASE WHEN @history::boolean THEN now() ELSE history_sync_attempted_at END,
    updated_at = now()
WHERE id = @id AND coexistence AND sync_failed_at IS NULL AND sync_until > now() AND CASE WHEN @history::boolean
    THEN (contacts_sync_requested_at IS NOT NULL OR sync_until < now() + interval '3 hours') AND history_sync_requested_at IS NULL
        AND (history_sync_attempted_at IS NULL OR history_sync_attempted_at < now() - interval '5 minutes')
    ELSE contacts_sync_requested_at IS NULL
        AND (contacts_sync_attempted_at IS NULL OR contacts_sync_attempted_at < now() - interval '5 minutes') END
RETURNING *;

-- name: FinishSMBSync :one
-- Meta accepted the request (request_id is NULL when its answer was lost),
-- or says that another app had made it (elsewhere).
UPDATE meta_onboardings SET
    contacts_sync_requested_at = CASE WHEN @history::boolean THEN contacts_sync_requested_at ELSE now() END,
    contacts_sync_request_id   = CASE WHEN @history::boolean THEN contacts_sync_request_id ELSE sqlc.narg(request_id) END,
    history_sync_requested_at  = CASE WHEN @history::boolean THEN now() ELSE history_sync_requested_at END,
    history_sync_request_id    = CASE WHEN @history::boolean THEN sqlc.narg(request_id) ELSE history_sync_request_id END,
    contacts_sync_elsewhere    = CASE WHEN @history::boolean THEN contacts_sync_elsewhere ELSE @elsewhere::boolean END,
    history_sync_elsewhere     = CASE WHEN @history::boolean THEN @elsewhere::boolean ELSE history_sync_elsewhere END,
    sync_error = NULL, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: SMBSyncAttempted :one
-- Whether Messora asked for this sync of the onboarding's number before and
-- the answer may have been lost; a history that was declined since is none
-- (CopySMBSyncs). Asked before the next attempt is stored.
SELECT EXISTS (SELECT 1 FROM meta_onboardings me JOIN meta_onboardings x ON x.phone_number_id = me.phone_number_id
    WHERE me.id = @id AND CASE WHEN @history::boolean
    THEN x.history_sync_attempted_at IS NOT NULL AND NOT x.history_sync_elsewhere
        AND NOT (me.coexistence AND EXISTS (SELECT 1 FROM coexistence_imports i WHERE i.phone_number_id = x.phone_number_id
            AND i.history = 'declined' AND i.finished_at < me.created_at AND x.history_sync_attempted_at <= i.finished_at))
    ELSE x.contacts_sync_attempted_at IS NOT NULL AND NOT x.contacts_sync_elsewhere END);

-- name: FailSMBSync :one
-- The request failed; closed: Meta takes no more of them.
UPDATE meta_onboardings SET sync_error = @sync_error,
    sync_until = CASE WHEN @closed::boolean THEN least(sync_until, now()) ELSE sync_until END, updated_at = now()
WHERE id = @id
RETURNING *;

-- name: CopySMBSyncs :one
-- What an earlier onboarding of the same number requested already: Meta
-- takes each request once per number. What another app requested is asked
-- again: the number may have been taken out of the app and added since. So
-- is a history the business had declined to share, by a coexistence
-- onboarding that began after that: signing up again is what Meta tells
-- them to do.
UPDATE meta_onboardings o SET
    contacts_sync_attempted_at = coalesce(o.contacts_sync_attempted_at, c.contacts_sync_attempted_at),
    contacts_sync_requested_at = coalesce(o.contacts_sync_requested_at, c.contacts_sync_requested_at),
    contacts_sync_request_id   = coalesce(o.contacts_sync_request_id, c.contacts_sync_request_id),
    history_sync_attempted_at  = coalesce(o.history_sync_attempted_at, h.history_sync_attempted_at),
    history_sync_requested_at  = coalesce(o.history_sync_requested_at, h.history_sync_requested_at),
    history_sync_request_id    = coalesce(o.history_sync_request_id, h.history_sync_request_id),
    updated_at = now()
FROM meta_onboardings me
    LEFT JOIN LATERAL (SELECT * FROM meta_onboardings x WHERE x.phone_number_id = me.phone_number_id AND x.id <> me.id
        AND x.contacts_sync_requested_at IS NOT NULL AND NOT x.contacts_sync_elsewhere ORDER BY x.contacts_sync_requested_at LIMIT 1) c ON true
    LEFT JOIN LATERAL (SELECT * FROM meta_onboardings x WHERE x.phone_number_id = me.phone_number_id AND x.id <> me.id
        AND x.history_sync_requested_at IS NOT NULL AND NOT x.history_sync_elsewhere
        AND NOT (me.coexistence AND EXISTS (SELECT 1 FROM coexistence_imports i WHERE i.phone_number_id = x.phone_number_id
            AND i.history = 'declined' AND i.finished_at < me.created_at AND x.history_sync_requested_at <= i.finished_at))
        ORDER BY x.history_sync_requested_at LIMIT 1) h ON true
WHERE o.id = @id AND me.id = o.id
RETURNING o.*;

-- name: ListOpenSMBSyncs :many
-- Numbers with a sync that was not accepted yet: connected ones, and those
-- whose onboarding got as far as the syncs and then failed, was replaced by
-- another signup (it keeps its token) or died (no progress for two
-- minutes). Only a later completed onboarding of the number takes over. One
-- that died is listed with both accepted too: it only has to be finished.
SELECT o.* FROM meta_onboardings o
WHERE o.coexistence
  AND (o.status = 'running' OR (o.sync_failed_at IS NULL AND (o.contacts_sync_requested_at IS NULL OR o.history_sync_requested_at IS NULL)))
  AND (o.status = 'completed'
       OR (o.step IN ('sync_contacts', 'sync_history', 'finish') AND o.business_token_enc IS NOT NULL
           AND (o.status IN ('failed', 'cancelled') OR (o.status = 'running' AND o.updated_at < now() - interval '2 minutes'))))
  AND NOT EXISTS (SELECT 1 FROM meta_onboardings n WHERE n.phone_number_id = o.phone_number_id
                  AND n.id > o.id AND n.status = 'completed')
ORDER BY o.id;

-- name: GiveUpSMBSync :execrows
UPDATE meta_onboardings SET sync_failed_at = now(), updated_at = now()
WHERE id = @id AND sync_failed_at IS NULL AND (contacts_sync_requested_at IS NULL OR history_sync_requested_at IS NULL);

-- name: MarkCoexistenceNumber :one
-- The number stays in the WhatsApp Business app; its throughput is fixed.
UPDATE phone_numbers SET coexistence = true, throughput_cap_mps = @throughput_cap_mps, updated_at = now()
WHERE phone_number_id = @phone_number_id AND account_id = @account_id
RETURNING id;

-- name: EndCoexistenceOfNumber :execrows
-- The number left the WhatsApp Business app and is an ordinary one.
UPDATE phone_numbers SET coexistence = false, throughput_cap_mps = NULL, is_on_biz_app = NULL, updated_at = now()
WHERE phone_number_id = @phone_number_id AND coexistence;

-- name: AccountHasCoexistenceNumber :one
-- phone_number_id '' is any number of the account.
SELECT EXISTS (SELECT 1 FROM phone_numbers WHERE account_id = @account_id AND coexistence
    AND @phone_number_id::text IN ('', phone_number_id));

-- name: GetCoexistenceOfNumber :one
SELECT coexistence FROM phone_numbers WHERE phone_number_id = @phone_number_id;

-- name: ListNumbersWithoutBizAppState :many
-- Coexistence numbers connected in the last quarter of an hour whose
-- is_on_biz_app Meta did not know yet. Later the hourly signal sync reads it.
SELECT p.id, p.phone_number_id, p.account_id FROM phone_numbers p
WHERE p.coexistence AND p.is_on_biz_app IS NULL
  AND EXISTS (SELECT 1 FROM meta_onboardings o WHERE o.phone_number_id = p.phone_number_id AND o.completed_at > now() - interval '15 minutes');

-- name: SetNumberOnBizApp :exec
UPDATE phone_numbers SET is_on_biz_app = @is_on_biz_app::boolean, updated_at = now() WHERE id = @id;

-- name: KeepsCoexistenceEvents :one
-- Whether what the WhatsApp Business app sends about this number is wanted:
-- it is connected with coexistence, or a coexistence onboarding of it (or
-- one of its WABA that does not know its number yet) is under way, done or
-- replaced by another signup (the events may come before it is finished),
-- and not cancelled by a person.
SELECT EXISTS (SELECT 1 FROM phone_numbers p WHERE p.phone_number_id = @phone_number_id AND p.coexistence
    UNION ALL SELECT 1 FROM meta_onboardings o WHERE o.waba_id = @waba_id AND o.coexistence
        AND o.phone_number_id IN ('', @phone_number_id) AND (o.status <> 'cancelled' OR o.sync_until IS NOT NULL));

-- name: ListCoexistenceAccounts :many
SELECT DISTINCT account_id FROM phone_numbers WHERE coexistence;
