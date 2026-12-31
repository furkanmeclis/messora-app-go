package privacy

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The erasure of a company's data, on the system pool (it crosses the
// global tables: accounts, routing). Both kinds close the workspace.
//
// Deletion removes every row of every table with a tenant_id except the
// kept ones (retained); anonymization masks personal data in place and
// removes what only holds personal data, keeping the rows statistics are
// made of. Both keep the invoices, proformas and payments with personal
// contact details masked, the data requests with their timeline and the
// audit entries of the data requests. Accounts that belong to no other
// company are anonymized (a person's account is global).

// retained are the tables a deletion keeps: money (tax retention), the
// contracts accepted with the orders (docs/BILLING.md) and the
// record of the request itself.
var retained = []string{
	"tenants", "data_requests", "data_request_events",
	"subscriptions", "proformas", "invoices", "billing_payments", "billing_account_entries", "billing_events",
	"billing_profiles", "card_payments", "card_refunds", "message_wallets", "message_wallet_entries", "ai_credit_lots",
	"bank_transfers", "paytr_callbacks", "platform_audit_logs", "contract_acceptances",
}

// Retained returns the tables a deletion keeps (tests).
func Retained() []string { return slices.Clone(retained) }

// AnonymizedTables returns the tables an anonymization masks or empties
// (tests).
func AnonymizedTables() []string {
	out := slices.Clone(personalTables)
	for _, q := range anonymizeStatements {
		if f := strings.Fields(q); len(f) > 1 && f[0] == "UPDATE" {
			out = append(out, f[1])
		}
	}
	return out
}

// keepAudit keeps the audit entries of the data requests.
const keepAudit = ` AND action NOT LIKE 'data\_request.%'`

// personalTables only hold personal data or access to the workspace: an
// anonymization removes their rows.
var personalTables = []string{
	"contact_notes", "contact_field_sources", "meta_user_preferences", "contact_quota_members",
	"webhook_events", "coexistence_events", "coexistence_imports", "coexistence_forgotten", "webhook_forget", "outgoing_webhook_events", "webhook_deliveries", "idempotency_keys", "outbox_events",
	"user_invitations", "user_sessions", "mobile_devices", "mobile_refresh_tokens", "push_subscriptions",
	"oauth_codes", "oauth_tokens", "oauth_grants", "api_keys", "notification_receipts", "notification_preferences",
	"notifications", "assistant_files", "assistant_messages", "assistant_threads", "contact_imports", "campaign_exports", "campaign_comparison_exports", "contact_exports",
	"media_asset_uses", "media_asset_meta", "media_assets", "media_folders", "media_files", "link_previews", "whatsapp_account_events",
	"password_reset_tokens", "email_verification_tokens", "tenant_attribution", "audit_logs",
	"meta_routes", "meta_webhook_keys", "support_access_grants",
	// The ClickFix connections (docs/CLICKFIX.md).
	"clickfix_requests", "clickfix_numbers", "clickfix_connections",
	// A provider's opt-out list: recipients' numbers (or contacts) only.
	"partner_opt_outs", "partner_contact_opt_outs",
	// The team's word on texts of a customer, by a digest of the text.
	"auto_reply_corrections",
	// Replies of the AI that wait to be sent.
	"ai_held_replies",
	// What the AI asked the team about a customer, with its proposals.
	"team_questions",
	// What Ora does by itself for a member, remembers of them and was open for
	// them, and its texts for the AI profiles (from customers' conversations).
	"assistant_routine_runs", "assistant_routines", "assistant_greeted", "assistant_memories", "assistant_member_settings", "ai_profile_suggestions",
	// What members asked each other through Ora.
	"colleague_questions", "colleague_question_refusals",
	// The reviews of the team's answers, and who was told of them.
	"answer_reviews", "answer_review_notices",
	// What customers asked and the AI could not answer, with the team's
	// answers that wait (docs/KNOWLEDGE.md §11).
	"knowledge_questions", "knowledge_topics",
	// What erased contacts had refused, by a digest of their number.
	"erased_opt_outs",
	// The stores of the extensions (docs/COMMERCE.md): the products and
	// orders go with their connection.
	"store_shipments", "store_order_lines", "store_orders", "store_customers", "store_variants", "store_products", "stores",
	// Keys to other services: AI providers, webhook receivers, the Meta
	// webhook and what extensions connect to (with what those sent).
	"ai_providers", "webhook_endpoints", "meta_connections", "extension_credentials", "extension_deliveries", "extension_records",
	"extension_connections",
	// What an extension copied of a customer's record, its work with it and
	// the people of the other system (docs/EXTENSIONS.md §13.8).
	"extension_operations", "extension_contacts", "extension_options", "extension_people",
	// İYS: the integrator credentials, the numbers' cached İYS status and
	// the opt-out reports (phone numbers).
	"iys_settings", "iys_statuses", "iys_reports",
	// Card tokens: nothing is charged any more.
	"saved_cards",
	// The phones, WhatsApp user ids and usernames of the contacts.
	"contact_identities",
	// Contacts as they were before a merge or a number change.
	"contact_merge_snapshots",
	// Department routing and transfers of a conversation, with the
	// transferrer's free-text note.
	"conversation_transfers",
	// Ticket notes are free text about the customer; ticket events carry
	// old and new subjects.
	"ticket_notes", "ticket_events",
	// The permissions to publish a member's words (a published text stays
	// on the platform's list until it is off the website) and how often
	// members opened which module.
	"feedback_publications", "member_module_usage",
	// Last: the search queue the statements above filled (the company's
	// documents are purged instead).
	"search_outbox",
}

// anonymizeStatements mask personal data in place ($1 is the company).
var anonymizeStatements = []string{
	// Contacts: a placeholder number in the unassigned +999 range (unique
	// per company), no name, e-mail, fields or free text.
	`UPDATE contacts c SET phone_e164 = '+999' || lpad(x.n::text, 11, '0'), wa_id = NULL, name = '', profile_name = '', address_book_name = '',
		email = NULL, var1 = NULL, var2 = NULL, var3 = NULL, var4 = NULL, var5 = NULL, attributes = '{}'::jsonb,
		opt_out_reason = NULL, marketing_consent_reason = NULL, service_consent_reason = NULL, profile_progress = NULL, updated_at = now()
	 FROM (SELECT id, row_number() OVER (ORDER BY id) AS n FROM contacts WHERE tenant_id = $1) x
	 WHERE c.id = x.id AND c.tenant_id = $1`,
	// Recipients: a placeholder each (unique per campaign; a merged contact
	// can be in one twice, a deleted one is in it without a contact), after
	// the contacts' so none is mistaken for another contact.
	`UPDATE campaign_recipients r SET phone_e164 = '+999' || lpad(x.n::text, 11, '0'), reply_payload = NULL
	 FROM (SELECT id, row_number() OVER (ORDER BY id) + (SELECT count(*) FROM contacts WHERE tenant_id = $1) AS n
		FROM campaign_recipients WHERE tenant_id = $1) x
	 WHERE r.id = x.id AND r.tenant_id = $1`,
	`UPDATE campaign_reply_classifications SET reason = CASE WHEN reason IS NULL THEN NULL ELSE '' END WHERE tenant_id = $1`,
	// Which messages were automatic stays, for the campaigns' figures; the
	// words found and the text's digest go, and nothing is started any more.
	`UPDATE auto_reply_checks SET phrase = NULL, text_hash = '', held = false, due_at = NULL WHERE tenant_id = $1`,
	`UPDATE consent_events SET note = CASE WHEN note IS NULL THEN NULL ELSE '' END WHERE tenant_id = $1`,
	// Messages keep their type, direction, status, times and cost.
	`UPDATE messages SET body = '', payload = '{}'::jsonb, wamid = NULL, reply_to_wamid = NULL, template_snapshot = NULL,
		error_title = NULL, sender_id = NULL, sender_name = NULL WHERE tenant_id = $1`,
	// Ad referrals keep which ad brought somebody; the click and what the ad
	// showed and said go.
	`UPDATE contact_referrals SET source_url = '', headline = '', body = '', image_url = '', video_url = '', thumbnail_url = '',
		ctwa_clid = '', welcome_text = '' WHERE tenant_id = $1`,
	`UPDATE conversation_notes SET body = '' WHERE tenant_id = $1`,
	// Tickets keep their number, status, priority, department and times.
	`UPDATE tickets SET subject = 'Anonymized', updated_at = now() WHERE tenant_id = $1`,
	`UPDATE conversation_handoffs SET reason_detail = '', summary = '', detected_need = '', suggested_next_action = '',
		collected_fields = '{}'::jsonb WHERE tenant_id = $1`,
	`UPDATE conversation_ai_drafts SET body = '' WHERE tenant_id = $1`,
	`UPDATE conversation_activity SET data = '{}'::jsonb WHERE tenant_id = $1`,
	`UPDATE automation_runs SET event = '{}'::jsonb, vars = '{}'::jsonb WHERE tenant_id = $1`,
	`UPDATE automation_run_steps SET detail = '{}'::jsonb WHERE tenant_id = $1`,
	`UPDATE support_tickets SET subject = 'Anonymized', description = '', context = '{}'::jsonb, rating_comment = '',
		requester_email = NULL, requester_name = NULL WHERE tenant_id = $1`,
	`UPDATE support_messages SET body = '', body_html = NULL WHERE tenant_id = $1`,
	`UPDATE feedback_items SET message = '', page_url = '', context = '{}'::jsonb WHERE tenant_id = $1`,
	// The feedback forms keep their scores, for the averages per module.
	`UPDATE feedback_responses SET answers = '[]'::jsonb, tags = '{}' WHERE tenant_id = $1`,
	// WhatsApp accounts stay for the messages sent with them, without the
	// token and app secret of the company's own Meta app.
	`UPDATE whatsapp_accounts SET access_token_enc = ''::bytea, app_secret_enc = NULL, status = 'disabled',
		disconnect_reason = NULL, disconnected_at = NULL, token_error_at = NULL, updated_at = now() WHERE tenant_id = $1`,
	// WhatsApp signups: a failed or replaced one keeps its sealed token, and
	// every one its sealed PIN. None goes on.
	`UPDATE meta_onboardings SET business_token_enc = NULL, pin_enc = ''::bytea, sync_until = NULL,
		status = CASE WHEN status IN ('running', 'failed') THEN 'cancelled' ELSE status END, updated_at = now() WHERE tenant_id = $1`,
	// A provider's sub-customers keep their key, names and credits; their
	// contact details and the provider's own data go.
	`UPDATE partner_customers SET contact_name = NULL, contact_email = NULL, contact_phone = NULL, metadata = '{}'::jsonb,
		updated_at = now() WHERE tenant_id = $1`,
	// Their sends keep customer, credits and template; the recipient
	// becomes the contact's placeholder number.
	`UPDATE partner_messages pm SET recipient = c.phone_e164 FROM contacts c WHERE c.id = pm.contact_id AND pm.tenant_id = $1`,
}

// billingStatements keep the money records with the personal contact
// details masked; the legal billing identity stays on the issued
// documents (tax retention).
var billingStatements = []string{
	`UPDATE billing_profiles SET email = 'anonymized@invalid', phone = '',
		title = CASE WHEN kind = 'individual' THEN 'Anonymized' ELSE title END,
		address = CASE WHEN kind = 'individual' THEN 'Anonymized' ELSE address END, updated_by = NULL, updated_at = now()
	 WHERE tenant_id = $1`,
	`UPDATE proformas SET buyer = buyer || '{"email": "", "phone": ""}'::jsonb WHERE tenant_id = $1 AND jsonb_typeof(buyer) = 'object'`,
	`UPDATE contract_acceptances SET user_id = NULL, user_email = 'anonymized@invalid',
		order_summary = jsonb_set(order_summary, '{buyer}', (order_summary->'buyer') || '{"email": "", "phone": ""}'::jsonb)
	 WHERE tenant_id = $1 AND jsonb_typeof(order_summary->'buyer') = 'object'`,
	`UPDATE invoices SET buyer = buyer || '{"email": "", "phone": ""}'::jsonb WHERE tenant_id = $1 AND jsonb_typeof(buyer) = 'object'`,
}

// invitedStatements clear what another company's rows keep about this one
// (the referral programme: the invited company's sign-up address and
// e-mail domain, kept on the inviting company's referral).
var invitedStatements = []string{
	`UPDATE referrals SET signup_ip = NULL, email_domain = '', updated_at = now() WHERE referee_tenant_id = $1`,
	// The provider programme application that opened or enabled the
	// workspace (a platform record): the applicant's personal details.
	`UPDATE partner_applications SET contact_name = 'Anonymized', email = 'erased-' || id::text || '@invalid.messora', phone = '-',
		use_case = 'Anonymized', submitted_ip = NULL, submitted_user_agent = '', attribution = '{}'::jsonb, updated_at = now()
	 WHERE tenant_id = $1`,
}

// erase anonymizes or deletes r's company.
func (s *Service) erase(ctx context.Context, r db.DataRequest) error {
	tid := r.TenantID
	// Messora's own WhatsApp connections leave the company's accounts
	// first (best effort: the routes are removed below either way).
	if s.o.Disconnect != nil {
		if err := s.o.Disconnect(tenant.WithID(ctx, tid)); err != nil {
			s.o.Logger.WarnContext(ctx, "disconnect whatsapp before erasure", "tenant_id", tid, "err", err)
		}
	}
	sctx := tenant.System(ctx)
	var keep []string
	rows, err := s.sys.Query(sctx, `SELECT pdf_key FROM invoices WHERE tenant_id = $1 AND pdf_key IS NOT NULL`, tid)
	if err != nil {
		return err
	}
	if keep, err = pgx.CollectRows(rows, pgx.RowTo[string]); err != nil {
		return err
	}
	tx, err := s.sys.Begin(sctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(sctx) }()
	rows, err = tx.Query(sctx, `SELECT m.user_id FROM tenant_memberships m JOIN users u ON u.id = m.user_id
		WHERE m.tenant_id = $1 AND NOT u.is_platform_admin
		  AND NOT EXISTS (SELECT 1 FROM tenant_memberships o WHERE o.user_id = m.user_id AND o.tenant_id <> $1)`, tid)
	if err != nil {
		return err
	}
	sole, err := pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	if err != nil {
		return err
	}
	if r.Kind == KindDelete {
		if err := deleteTenantRows(sctx, tx, tid); err != nil {
			return err
		}
	} else {
		for _, q := range anonymizeStatements {
			if _, err := tx.Exec(sctx, q, tid); err != nil {
				return fmt.Errorf("anonymize: %w", err)
			}
		}
		if err := deleteTables(sctx, tx, tid, personalTables); err != nil {
			return err
		}
	}
	for _, q := range billingStatements {
		if _, err := tx.Exec(sctx, q, tid); err != nil {
			return fmt.Errorf("billing: %w", err)
		}
	}
	for _, q := range invitedStatements {
		if _, err := tx.Exec(sctx, q, tid); err != nil {
			return fmt.Errorf("referrals: %w", err)
		}
	}
	var revoke func(ctx context.Context)
	if s.o.Revocations != nil && len(sole) > 0 {
		if revoke, err = s.o.Revocations(ctx, sole); err != nil {
			return fmt.Errorf("sign-in authorizations: %w", err)
		}
	}
	if err := anonymizeAccounts(sctx, tx, sole); err != nil {
		return err
	}
	// Other requests of the company end with it: open ones are cancelled,
	// ready exports expire (their files go below).
	if _, err := tx.Exec(sctx, `WITH changed AS (
			UPDATE data_requests SET status = CASE WHEN status = 'ready' THEN 'expired' ELSE 'cancelled' END,
				file_key = NULL, password_enc = NULL, cancelled_at = CASE WHEN status = 'ready' THEN cancelled_at ELSE now() END,
				updated_at = now()
			WHERE tenant_id = $1 AND id <> $2 AND status IN ('pending_approval', 'queued', 'cooling_off', 'ready')
			RETURNING id, status)
		INSERT INTO data_request_events (tenant_id, request_id, event, actor_kind, note)
		SELECT $1, id, status, 'system', 'The company''s data was erased.' FROM changed`, tid, r.ID); err != nil {
		return fmt.Errorf("other requests: %w", err)
	}
	if _, err := tx.Exec(sctx, `UPDATE tenants SET status = 'deleted', deleted_at = now(), updated_at = now() WHERE id = $1`, tid); err != nil {
		return err
	}
	if err := tx.Commit(sctx); err != nil {
		return err
	}
	if revoke != nil {
		revoke(ctx)
	}
	if s.o.Invalidate != nil {
		s.o.Invalidate()
	}
	// Files after the rows: a failure here fails the request, and running
	// it again removes what is left.
	tctx := tenant.WithID(ctx, tid)
	if err := purgeFiles(tctx, s.o.Private, tid.String(), keep); err != nil {
		return fmt.Errorf("files: %w", err)
	}
	if r.Kind == KindDelete {
		if err := purgeFiles(tctx, s.o.Public, tid.String(), nil); err != nil {
			return fmt.Errorf("public files: %w", err)
		}
	}
	if s.o.Search != nil {
		if err := s.o.Search.PurgeTenant(ctx, tid, false); err != nil {
			// The search upkeep purges closed companies too.
			s.o.Logger.WarnContext(ctx, "purge search documents", "tenant_id", tid, "err", err)
		}
	}
	return nil
}

// anonymizeAccounts masks the accounts that belong to no other company:
// they can no longer sign in, and nothing names the person.
func anonymizeAccounts(ctx context.Context, tx pgx.Tx, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	for _, q := range []string{
		`UPDATE users SET email = 'erased-' || id::text || '@invalid.messora', name = 'Anonymized', password_hash = '!erased',
			totp_secret_enc = NULL, totp_confirmed_at = NULL, status = 'disabled', email_verified_at = NULL, last_login_at = NULL,
			failed_logins = 0, locked_until = NULL, updated_at = now()
		 WHERE id = ANY($1)`,
		`DELETE FROM user_identities WHERE user_id = ANY($1)`,
		`DELETE FROM webauthn_credentials WHERE user_id = ANY($1)`,
		`DELETE FROM recognized_devices WHERE user_id = ANY($1)`,
		`DELETE FROM user_recovery_codes WHERE user_id = ANY($1)`,
		`DELETE FROM user_sessions WHERE user_id = ANY($1)`,
		`DELETE FROM feedback_preferences WHERE user_id = ANY($1)`,
	} {
		if _, err := tx.Exec(ctx, q, ids); err != nil {
			return fmt.Errorf("accounts: %w", err)
		}
	}
	return nil
}

// deleteTenantRows deletes the company's rows of every table with a
// tenant_id except the retained ones.
func deleteTenantRows(ctx context.Context, tx pgx.Tx, tid uuid.UUID) error {
	rows, err := tx.Query(ctx, `SELECT c.relname FROM pg_class c
		JOIN pg_namespace n ON n.oid = c.relnamespace
		JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
		WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition
		ORDER BY c.relname`)
	if err != nil {
		return err
	}
	tables, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return err
	}
	tables = slices.DeleteFunc(tables, func(t string) bool { return slices.Contains(retained, t) })
	return deleteTables(ctx, tx, tid, tables)
}

// deleteTables deletes the company's rows of tables (deleteWhere).
func deleteTables(ctx context.Context, tx pgx.Tx, tid uuid.UUID, tables []string) error {
	return deleteWhere(ctx, tx, tables, func(t string) string {
		if t == "audit_logs" {
			return "tenant_id = $1" + keepAudit
		}
		return "tenant_id = $1"
	}, tid)
}

// purgeFiles deletes every stored object of the company except keep.
func purgeFiles(ctx context.Context, st storage.Store, tenantID string, keep []string) error {
	if st == nil {
		return nil
	}
	var keys []string
	err := storage.List(ctx, st, storage.TenantPrefix(tenantID), func(in storage.Info) error {
		if !slices.Contains(keep, in.Key) {
			keys = append(keys, in.Key)
		}
		return nil
	})
	if errors.Is(err, storage.ErrListUnsupported) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, k := range keys {
		if err := st.Delete(ctx, k); err != nil {
			return err
		}
	}
	return nil
}
