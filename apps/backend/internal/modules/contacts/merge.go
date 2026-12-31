package contacts

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Why two contacts were merged (audit entry, "reason").
const (
	// MergeSamePayload: one WhatsApp payload named identities of both.
	MergeSamePayload = "same_payload"
	// MergeReview: a team member merged a "may be the same person" item.
	MergeReview = "review"
	// MergeManual: a team member chose both contacts.
	MergeManual = "manual"
)

// Reasons of a review item (contact_identity_conflicts.reason).
const (
	ConflictNumberChange     = "number_change"
	ConflictIdentityConflict = "identity_conflict"
)

// IdentityLockKey is the advisory lock key of one identity, the same key
// the webhook takes for the person (contact_identity_lock).
func IdentityLockKey(kind, value, portfolio string) string {
	if kind == "bsuid" || kind == "parent_bsuid" {
		return kind + ":" + portfolio + ":" + value
	}
	return kind + ":" + value
}

// mergeRepoints moves what refers to the dropped contact (other than its
// conversations, folded separately, and its review items) onto the kept
// one: $1 keep, $2 drop. Rows of a table with one row per contact and key
// are copied with ON CONFLICT DO NOTHING (the kept contact's row wins) and
// the dropped contact's copies go with it. Every table with a foreign key
// to contacts, or a contact_id column, must be listed here or in
// mergeOwnHandling (TestMergeHandlesEveryContactReference). The ids of
// moved rows are returned and kept in contact_merge_moves.
var mergeRepoints = []struct{ table, sql string }{
	{"contact_identities", `UPDATE contact_identities SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"contact_tags", `INSERT INTO contact_tags (tenant_id, contact_id, tag_id, created_at)
		SELECT tenant_id, $1, tag_id, created_at FROM contact_tags WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"auto_reply_tags", `INSERT INTO auto_reply_tags (tenant_id, contact_id, tag_id, created_at)
		SELECT p.tenant_id, $1, p.tag_id, p.created_at FROM auto_reply_tags p
		JOIN contact_tags t ON t.contact_id = $1 AND t.tag_id = p.tag_id AND t.created_at = (
			SELECT d.created_at FROM contact_tags d WHERE d.contact_id = p.contact_id AND d.tag_id = p.tag_id)
		WHERE p.contact_id = $2 ON CONFLICT DO NOTHING`},
	{"auto_reply_checks", `UPDATE auto_reply_checks SET contact_id = $1 WHERE contact_id = $2 RETURNING message_id`},
	{"auto_reply_corrections", `INSERT INTO auto_reply_corrections (tenant_id, contact_id, text_hash, automatic, created_by, updated_at)
		SELECT tenant_id, $1, text_hash, automatic, created_by, updated_at FROM auto_reply_corrections WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"contact_group_members", `INSERT INTO contact_group_members (tenant_id, group_id, contact_id, added_at)
		SELECT tenant_id, group_id, $1, added_at FROM contact_group_members WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"contact_notes", `UPDATE contact_notes SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"consent_events", `UPDATE consent_events SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"contact_field_sources", `INSERT INTO contact_field_sources (tenant_id, contact_id, field, source, verified, collected_at, ai_usage_id, conversation_id, verified_by, verified_at)
		SELECT tenant_id, $1, field, source, verified, collected_at, ai_usage_id, conversation_id, verified_by, verified_at
		FROM contact_field_sources WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"ai_usage", `UPDATE ai_usage SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"automation_runs", `UPDATE automation_runs SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"campaign_recipients", `UPDATE campaign_recipients SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"campaign_tests", `UPDATE campaign_tests SET sample_contact_id = $1 WHERE sample_contact_id = $2 RETURNING message_id`},
	{"campaign_reply_classifications", `UPDATE campaign_reply_classifications d SET contact_id = $1 WHERE d.contact_id = $2
		AND NOT EXISTS (SELECT 1 FROM campaign_reply_classifications k WHERE k.contact_id = $1 AND k.campaign_id = d.campaign_id) RETURNING d.id`},
	{"portfolio_reach", `INSERT INTO portfolio_reach (tenant_id, account_id, contact_id, last_at)
		SELECT tenant_id, account_id, $1, last_at FROM portfolio_reach WHERE contact_id = $2
		ON CONFLICT (account_id, contact_id) DO UPDATE SET last_at = greatest(portfolio_reach.last_at, EXCLUDED.last_at)`},
	{"partner_messages", `UPDATE partner_messages SET contact_id = $1 WHERE contact_id = $2 RETURNING message_id`},
	{"partner_contact_opt_outs", `INSERT INTO partner_contact_opt_outs (tenant_id, contact_id, reason, created_at)
		SELECT tenant_id, $1, reason, created_at FROM partner_contact_opt_outs WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"contact_referrals", `UPDATE contact_referrals SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"messages", `UPDATE messages SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	// İYS reports keep their phone number; the kept contact owns them.
	{"iys_reports", `UPDATE iys_reports SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"contact_merge_snapshots", `UPDATE contact_merge_snapshots SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	{"conversation_transfers", `UPDATE conversation_transfers SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	// Tickets (departments-tickets) belong to the kept contact.
	{"tickets", `UPDATE tickets SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	// Customers of the workspace's stores (docs/COMMERCE.md).
	{"store_customers", `UPDATE store_customers SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	// Records of connected systems (docs/EXTENSIONS.md §13.8): the kept
	// contact's copy wins; work in progress goes on for it.
	{"extension_contacts", `INSERT INTO extension_contacts (tenant_id, connection_id, contact_id, external_id, external_url, person_id, ambiguous, card, synced_at)
		SELECT tenant_id, connection_id, $1, external_id, external_url, person_id, ambiguous, card, synced_at FROM extension_contacts
		WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"extension_operations", `UPDATE extension_operations SET contact_id = $1 WHERE contact_id = $2 RETURNING id`},
	// Whether an event reaches a ClickFix connection depends on the contact
	// (docs/CLICKFIX.md); older ones have been delivered or given up.
	{"outgoing_webhook_events", `UPDATE outgoing_webhook_events SET contact_id = $1
		WHERE contact_id = $2 AND created_at > now() - interval '7 days' RETURNING id`},
	// Exports of one person's data. An open one stays behind (and fails)
	// when the kept contact has its own: one at a time per person.
	{"contact_exports", `UPDATE contact_exports d SET contact_id = $1 WHERE d.contact_id = $2
		AND (d.status NOT IN ('queued', 'running') OR NOT EXISTS (SELECT 1 FROM contact_exports k
			WHERE k.contact_id = $1 AND k.status IN ('queued', 'running'))) RETURNING d.id`},
}

// mergeOwnHandling are the tables that refer to contacts and are merged by
// their own step: conversations are folded, review items re-pointed.
var mergeOwnHandling = []string{"conversations", "contact_identity_conflicts"}

// conversationRepoints moves what refers to a folded conversation onto
// the kept one: $1 keep, $2 drop. Every table with a foreign key to
// conversations must be listed (TestMergeHandlesEveryContactReference).
// The ids of moved rows are kept in contact_merge_moves.
var conversationRepoints = []struct{ table, id string }{
	{"knowledge_citations", ""}, // no id: one row per answer and document
	{"knowledge_questions", "id"},
	{"ai_usage", "id"}, {"automation_runs", "id"}, {"campaign_reply_classifications", "id"},
	{"contact_field_sources", ""}, // no id: one row per contact and field
	{"conversation_activity", "id"}, {"conversation_ai_drafts", "id"}, {"conversation_events", "id"},
	{"conversation_handoffs", "id"}, {"conversation_notes", "id"},
	{"conversation_transfers", "id"}, {"conversation_access_grants", "id"}, {"tickets", "id"},
	{"no_reply_items", "id"}, {"team_questions", "id"}, {"colleague_questions", "id"},
	{"answer_reviews", "id"},
	{"deferred_inbound_messages", ""}, // no id: keyed by message
	{"ai_held_replies", ""},           // no id: keyed by message
}

// MergeHandledTables lists the tables a merge moves off the dropped
// contact, and ConversationFoldTables those it moves off a folded
// conversation (for the coverage test).
func MergeHandledTables() []string {
	out := append([]string(nil), mergeOwnHandling...)
	for _, r := range mergeRepoints {
		out = append(out, r.table)
	}
	return out
}

// ConversationFoldTables lists the tables moved off a folded conversation.
func ConversationFoldTables() []string {
	out := make([]string, len(conversationRepoints))
	for i, r := range conversationRepoints {
		out[i] = r.table
	}
	return out
}

// MergeSamePerson merges two contacts one WhatsApp payload named together
// and returns the one that is left. Contacts that cannot be one person
// are never merged: both have a phone, the pair has a review item (open, or
// dismissed as different people), or they have different user ids in one
// business portfolio. Then merged is false and the caller decides what the
// payload means (a number change, or ReviewIdentities). explainedIDs are
// user ids of b whose difference the payload itself explains.
func (s *Service) MergeSamePerson(ctx context.Context, tx pgx.Tx, tenantID, a, b uuid.UUID, explainedIDs ...string) (keep uuid.UUID, merged bool, err error) {
	q := db.New(tx)
	if err := sameTenant(ctx, q, tenantID); err != nil {
		return uuid.Nil, false, err
	}
	// Locked before they are compared, so the answer still holds when the
	// merge runs.
	if err := lockPeople(ctx, q, a, b); err != nil {
		return uuid.Nil, false, err
	}
	if explainedIDs == nil {
		explainedIDs = []string{}
	}
	no, err := q.ContactsContradict(ctx, db.ContactsContradictParams{ContactA: a, ContactB: b, ExplainedIds: explainedIDs})
	if err != nil || no {
		return uuid.Nil, false, err
	}
	ca, err := q.GetContact(ctx, a)
	if err != nil {
		return uuid.Nil, false, err
	}
	cb, err := q.GetContact(ctx, b)
	if err != nil {
		return uuid.Nil, false, err
	}
	keep, drop := PickKeep(ca, cb)
	return keep, true, s.Merge(ctx, tx, tenantID, keep, drop, MergeSamePayload)
}

// ReviewIdentities asks the team whether two contacts WhatsApp named
// together, and which cannot be merged on its word, are one person. A pair
// that is being reviewed, or was dismissed, is not asked about again.
func (s *Service) ReviewIdentities(ctx context.Context, tx pgx.Tx, tenantID, a, b uuid.UUID) error {
	q := db.New(tx)
	if err := sameTenant(ctx, q, tenantID); err != nil {
		return err
	}
	return q.CreateContactIdentityConflict(ctx, db.CreateContactIdentityConflictParams{ContactA: a, ContactB: b, Reason: ConflictIdentityConflict})
}

// PickKeep says which of two contacts of one person survives a merge: the
// one with a phone, else (both or neither) the older one.
func PickKeep(a, b db.Contact) (keep, drop uuid.UUID) {
	switch {
	case a.Phone() != "" && b.Phone() == "":
		return a.ID, b.ID
	case b.Phone() != "" && a.Phone() == "":
		return b.ID, a.ID
	case b.CreatedAt.Before(a.CreatedAt):
		return b.ID, a.ID
	}
	return a.ID, b.ID
}

// Merge folds contact drop into keep inside the caller's transaction (the
// person's advisory locks are taken here, in a fixed order): identities,
// messages, conversations (two on the same number become one), tags,
// groups, notes, consent history and everything else that refers to drop
// move to keep, then drop is deleted. Fields: a name the team set wins
// over a profile name; on any other conflict the phone contact's value
// wins; consent is the most restrictive of the two (an opt-out or a
// WhatsApp Stop survives, nothing is re-subscribed). The audit entry
// contact.merged has ids and field names only. Under its merge_id,
// contact_merge_snapshots keeps both contacts and every folded conversation
// as they were (until the kept contact is deleted) and contact_merge_moves
// the ids of the rows that moved: enough to undo the merge by hand.
func (s *Service) Merge(ctx context.Context, tx pgx.Tx, tenantID, keep, drop uuid.UUID, reason string) error {
	if keep == drop {
		return apperr.Validation("contact_id", "A contact cannot be merged with itself.")
	}
	q := db.New(tx)
	if err := sameTenant(ctx, q, tenantID); err != nil {
		return err
	}
	if err := lockPeople(ctx, q, keep, drop); err != nil {
		return err
	}
	rows, err := q.LockContactsForMerge(ctx, []uuid.UUID{keep, drop})
	if err != nil {
		return err
	}
	if len(rows) != 2 {
		return apperr.NotFound("Contact not found.")
	}
	k, d := rows[0], rows[1]
	if k.ID != keep {
		k, d = d, k
	}
	// One of them in the trash (WhatsApp named both): the person is here.
	if k.InTrash() != d.InTrash() {
		if _, err := Restore(ctx, q, []uuid.UUID{keep, drop}); err != nil {
			return err
		}
	}
	keptBefore, err := q.ContactSnapshot(ctx, keep)
	if err != nil {
		return err
	}
	dropped, err := q.ContactSnapshot(ctx, drop)
	if err != nil {
		return err
	}
	droppedIDs, err := q.ListContactIdentities(ctx, drop)
	if err != nil {
		return err
	}
	tags, err := q.ContactTags(ctx, drop)
	if err != nil {
		return err
	}
	groups, err := q.ContactGroupIDs(ctx, drop)
	if err != nil {
		return err
	}
	merged, conflicts := mergeFields(k, d)

	// The phone moves with the contact that keeps it: drop lets go first
	// (one phone per company).
	if d.PhoneE164 != nil {
		if err := q.ClearContactPhone(ctx, drop); err != nil {
			return err
		}
	}
	mergeID, err := uuid.NewV7()
	if err != nil {
		return err
	}
	for _, r := range mergeRepoints {
		if err := repoint(ctx, tx, q, mergeID, r.table, r.sql, keep, drop); err != nil {
			return err
		}
	}
	// One person gets a campaign once.
	skipped, err := q.SkipRepeatedCampaignRecipients(ctx, keep)
	if err != nil {
		return err
	}
	folded, moved, err := mergeConversations(ctx, tx, q, mergeID, keep, drop)
	if err != nil {
		return err
	}
	if err := q.RepointContactIdentityConflicts(ctx, db.RepointContactIdentityConflictsParams{KeepID: keep, DropID: drop}); err != nil {
		return err
	}
	// A phone the kept contact does not take stays one of its identities.
	if d.PhoneE164 != nil && merged.Phone() != d.Phone() {
		if err := addPhoneIdentity(ctx, q, keep, d.Phone()); err != nil {
			return err
		}
	}
	if _, err := q.DeleteContact(ctx, drop); err != nil {
		return err
	}
	if err := q.UpdateMergedContact(ctx, updateParams(merged)); err != nil {
		return err
	}
	if merged.Phone() != k.Phone() {
		if err := q.SetContactPhone(ctx, db.SetContactPhoneParams{ID: keep, PhoneE164: merged.PhoneE164, WaID: merged.WaID}); err != nil {
			return err
		}
	}
	if merged.PhoneE164 != nil {
		if err := q.ClaimPhoneIdentity(ctx, db.ClaimPhoneIdentityParams{ContactID: keep, Value: merged.Phone()}); err != nil {
			return err
		}
	}
	tagIDs := make([]uuid.UUID, len(tags))
	for i, t := range tags {
		tagIDs[i] = t.ID
	}
	ids := make([]map[string]any, len(droppedIDs))
	for i, id := range droppedIDs {
		ids[i] = map[string]any{"kind": id.Kind, "value": id.Value, "business_portfolio_id": id.BusinessPortfolioID}
	}
	if err := recordSnapshot(ctx, q, keep, "merge", &mergeID, map[string]any{
		"dropped_contact":      json.RawMessage(dropped),
		"kept_contact_before":  json.RawMessage(keptBefore),
		"dropped_identities":   ids,
		"conflicting_values":   conflicts,
		"folded_conversations": folded,
	}); err != nil {
		return err
	}
	foldedIDs := make([]map[string]uuid.UUID, len(folded))
	for i, c := range folded {
		foldedIDs[i] = map[string]uuid.UUID{"kept": c.Kept, "dropped": c.Dropped}
	}
	if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactUpdated, keep); err != nil {
		return err
	}
	return audit.Record(ctx, q, audit.Entry{Action: "contact.merged", EntityType: "contact", EntityID: &keep, Changes: map[string]any{
		"reason":                 reason,
		"merge_id":               mergeID,
		"dropped_contact_id":     drop,
		"dropped_tag_ids":        tagIDs,
		"dropped_group_ids":      groups,
		"conflicting_fields":     conflictingFields(conflicts),
		"folded_conversations":   foldedIDs,
		"moved_conversation_ids": moved,
		"skipped_recipient_ids":  skipped,
	}})
}

// recordSnapshot keeps the personal values a merge or number change
// replaced with the surviving contact.
func recordSnapshot(ctx context.Context, q *db.Queries, contact uuid.UUID, kind string, mergeID *uuid.UUID, data map[string]any) error {
	raw, err := json.Marshal(data)
	if err != nil {
		return err
	}
	return q.RecordContactMergeSnapshot(ctx, db.RecordContactMergeSnapshotParams{ContactID: contact, Kind: kind, MergeID: mergeID, Data: raw})
}

// conflictingFields names the fields of mergeFields' conflicts, custom
// attributes as attributes.<key>.
func conflictingFields(conflicts map[string]any) []string {
	out := []string{}
	for field, v := range conflicts {
		attrs, ok := v.(map[string]any)
		if !ok {
			out = append(out, field)
			continue
		}
		for key := range attrs {
			out = append(out, field+"."+key)
		}
	}
	sort.Strings(out)
	return out
}

// ChangePhone moves a contact to a new number (the person changed number)
// inside the caller's transaction; the old number stays an identity of
// the contact, so a message from it still finds them. When another
// contact has the new number, it is not merged: its stale phone is
// cleared, both are kept and a "may be the same person" item is created.
// The moving contact inherits that contact's opt-outs and WhatsApp Stop:
// whoever has the number now, it was told to stay quiet. The audit entry
// contact.phone_changed names no number: the old and new one are in
// contact_merge_snapshots.
func (s *Service) ChangePhone(ctx context.Context, tx pgx.Tx, tenantID, contactID uuid.UUID, newPhone string) error {
	e, err := s.LocalPhone(ctx, newPhone)
	if err != nil {
		return err
	}
	q := db.New(tx)
	if err := sameTenant(ctx, q, tenantID); err != nil {
		return err
	}
	// The advisory locks first (as the webhooks take them), then the row.
	c, err := q.GetContact(ctx, contactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Contact not found.")
	}
	if err != nil {
		return err
	}
	keys := []string{"contact:" + contactID.String(), IdentityLockKey("phone", e, "")}
	if c.PhoneE164 != nil {
		keys = append(keys, IdentityLockKey("phone", c.Phone(), ""))
	}
	if err := lockKeys(ctx, q, keys); err != nil {
		return err
	}
	if c, err = q.LockContact(ctx, contactID); err != nil {
		return err
	}
	if c.Phone() == e {
		return q.ClaimPhoneIdentity(ctx, db.ClaimPhoneIdentityParams{ContactID: contactID, Value: e})
	}
	changes := map[string]any{"changed_fields": []string{"phone"}}
	var previous *db.Contact
	other, err := q.GetContactByPhone(ctx, e)
	switch {
	case err == nil:
		changes["previous_contact_id"] = other.ID
		if err := q.ClearContactPhone(ctx, other.ID); err != nil {
			return err
		}
		// Read again now that the row is locked: an opt-out may have been
		// saved since.
		if other, err = q.LockContact(ctx, other.ID); err != nil {
			return err
		}
		previous = &other
		if err := q.CreateContactIdentityConflict(ctx, db.CreateContactIdentityConflictParams{
			ContactA: contactID, ContactB: other.ID, Reason: ConflictNumberChange}); err != nil {
			return err
		}
		s.log.InfoContext(ctx, "number change onto another contact's phone: stale phone cleared, review item created",
			"contact_id", contactID, "other_contact_id", other.ID)
	case !errors.Is(err, pgx.ErrNoRows):
		return err
	}
	wa := strings.TrimPrefix(e, "+")
	if err := q.SetContactPhone(ctx, db.SetContactPhoneParams{ID: contactID, PhoneE164: &e, WaID: &wa}); err != nil {
		return err
	}
	if err := q.ClaimPhoneIdentity(ctx, db.ClaimPhoneIdentityParams{ContactID: contactID, Value: e}); err != nil {
		return err
	}
	if c.PhoneE164 != nil {
		if err := addPhoneIdentity(ctx, q, contactID, c.Phone()); err != nil {
			return err
		}
	}
	if previous != nil {
		if err := consent.InheritRefusals(ctx, tx, q, contactID, *previous); err != nil {
			return err
		}
		if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactUpdated, previous.ID); err != nil {
			return err
		}
	}
	if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactUpdated, contactID); err != nil {
		return err
	}
	if err := recordSnapshot(ctx, q, contactID, "phone_change", nil, map[string]any{"phone_before": c.PhoneE164, "phone_after": e}); err != nil {
		return err
	}
	return audit.Record(ctx, q, audit.Entry{Action: "contact.phone_changed", EntityType: "contact", EntityID: &contactID, Changes: changes})
}

// correctPhone replaces a contact's number typed wrong. A contact nobody
// wrote with never had the old one: it is dropped. Otherwise the change is
// a number change (ChangePhone). A number another contact has is refused:
// the team merges the two instead.
func (s *Service) correctPhone(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, phone string) error {
	c, err := q.GetContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Contact not found.")
	}
	if err != nil || c.Phone() == phone {
		return err
	}
	keys := []string{"contact:" + id.String(), IdentityLockKey("phone", phone, "")}
	if c.PhoneE164 != nil {
		keys = append(keys, IdentityLockKey("phone", c.Phone(), ""))
	}
	if err := lockKeys(ctx, q, keys); err != nil {
		return err
	}
	if _, err := q.GetContactByPhone(ctx, phone); err == nil {
		return errContactExists
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if err := CheckTrash(ctx, q, phone); err != nil {
		return err
	}
	written, err := q.ContactHasMessages(ctx, db.ContactHasMessagesParams{ContactID: id})
	if err != nil {
		return err
	}
	if written {
		return s.ChangePhone(ctx, tx, c.TenantID, id, phone)
	}
	// The phone trigger replaces the contact's phone identity; WhatsApp
	// tells its own id of the number with the first message.
	if err := q.SetContactPhone(ctx, db.SetContactPhoneParams{ID: id, PhoneE164: &phone}); err != nil {
		return err
	}
	if err := q.ClaimPhoneIdentity(ctx, db.ClaimPhoneIdentityParams{ContactID: id, Value: phone}); err != nil {
		return err
	}
	return audit.Record(ctx, q, audit.Entry{Action: "contact.phone_changed", EntityType: "contact", EntityID: &id,
		Changes: map[string]any{"changed_fields": []string{"phone"}}})
}

// addPhoneIdentity keeps a phone as an identity of contact; one another
// contact already holds stays there.
func addPhoneIdentity(ctx context.Context, q *db.Queries, contact uuid.UUID, phone string) error {
	_, err := q.AddContactIdentity(ctx, db.AddContactIdentityParams{ContactID: contact, Kind: "phone", Value: phone})
	return err
}

// sameTenant refuses to work in a transaction of another company.
func sameTenant(ctx context.Context, q *db.Queries, tenantID uuid.UUID) error {
	ok, err := q.CurrentTenantIs(ctx, tenantID)
	if err != nil {
		return err
	}
	if !ok {
		return errors.New("contacts: the transaction is not the tenant's")
	}
	return nil
}

// lockPeople takes the advisory locks of every identity of both contacts
// (the keys the webhooks lock on), plus each contact's own, sorted so two
// merges never wait on each other in opposite order.
func lockPeople(ctx context.Context, q *db.Queries, ids ...uuid.UUID) error {
	keys := []string{}
	for _, id := range ids {
		keys = append(keys, "contact:"+id.String())
		rows, err := q.ListContactIdentities(ctx, id)
		if err != nil {
			return err
		}
		for _, r := range rows {
			pf := ""
			if r.BusinessPortfolioID != nil {
				pf = *r.BusinessPortfolioID
			}
			keys = append(keys, IdentityLockKey(r.Kind, r.Value, pf))
		}
	}
	return lockKeys(ctx, q, keys)
}

// LockPerson takes the locks a webhook about the contact takes, before any
// row of theirs.
func LockPerson(ctx context.Context, q *db.Queries, contact uuid.UUID) error {
	return lockPeople(ctx, q, contact)
}

func lockKeys(ctx context.Context, q *db.Queries, keys []string) error {
	sort.Strings(keys)
	prev := ""
	for _, k := range keys {
		if k == prev {
			continue
		}
		prev = k
		if err := q.LockContactIdentity(ctx, k); err != nil {
			return err
		}
	}
	return nil
}

// repoint runs one re-pointing statement ($1 keep, $2 drop) and records the
// ids of the rows it moved.
func repoint(ctx context.Context, tx pgx.Tx, q *db.Queries, mergeID uuid.UUID, table, sql string, keep, drop uuid.UUID) error {
	rows, err := tx.Query(ctx, sql, keep, drop)
	if err != nil {
		return fmt.Errorf("merge %s: %w", table, err)
	}
	var ids []uuid.UUID
	if strings.Contains(sql, " RETURNING ") {
		ids, err = pgx.CollectRows(rows, pgx.RowTo[uuid.UUID])
	} else {
		rows.Close()
		err = rows.Err()
	}
	if err != nil {
		return fmt.Errorf("merge %s: %w", table, err)
	}
	if len(ids) == 0 {
		return nil
	}
	return q.RecordContactMergeMove(ctx, db.RecordContactMergeMoveParams{MergeID: mergeID, FromID: drop, TableName: table, RowIds: ids})
}

// foldedConversation is a conversation that became part of another, with
// both as they were (contact_merge_snapshots).
type foldedConversation struct {
	Kept         uuid.UUID       `json:"kept"`
	Dropped      uuid.UUID       `json:"dropped"`
	KeptBefore   json.RawMessage `json:"kept_before"`
	Conversation json.RawMessage `json:"dropped_conversation"`
}

// mergeConversations moves drop's conversations to keep; one on a number
// keep already talks on is folded into keep's. Open panels are told.
func mergeConversations(ctx context.Context, tx pgx.Tx, q *db.Queries, mergeID, keep, drop uuid.UUID) (folded []foldedConversation, moved []uuid.UUID, err error) {
	kept, err := q.ContactConversationsForUpdate(ctx, keep)
	if err != nil {
		return nil, nil, err
	}
	byNumber := map[uuid.UUID]db.Conversation{}
	for _, c := range kept {
		byNumber[c.PhoneNumberID] = c
	}
	dropped, err := q.ContactConversationsForUpdate(ctx, drop)
	if err != nil {
		return nil, nil, err
	}
	folded, moved = []foldedConversation{}, []uuid.UUID{}
	for _, dc := range dropped {
		kc, ok := byNumber[dc.PhoneNumberID]
		if !ok {
			if err := q.MoveConversationToContact(ctx, db.MoveConversationToContactParams{ID: dc.ID, ContactID: keep}); err != nil {
				return nil, nil, err
			}
			moved = append(moved, dc.ID)
			if err := announceConversation(ctx, tx, q, dc); err != nil {
				return nil, nil, err
			}
			continue
		}
		f := foldedConversation{Kept: kc.ID, Dropped: dc.ID}
		if f.KeptBefore, err = q.ConversationSnapshot(ctx, kc.ID); err != nil {
			return nil, nil, err
		}
		if f.Conversation, err = q.ConversationSnapshot(ctx, dc.ID); err != nil {
			return nil, nil, err
		}
		if err := q.CancelFoldedTeamQuestion(ctx, db.CancelFoldedTeamQuestionParams{Dropped: dc.ID, Kept: kc.ID}); err != nil {
			return nil, nil, err
		}
		for _, r := range conversationRepoints {
			sql := "UPDATE " + r.table + " SET conversation_id = $1 WHERE conversation_id = $2"
			if r.table == "knowledge_questions" {
				// A question both have stays once; the other goes with its conversation.
				sql += " AND norm NOT IN (SELECT norm FROM knowledge_questions WHERE conversation_id = $1)"
			}
			if r.id != "" {
				sql += " RETURNING " + r.id
			}
			if err := repoint(ctx, tx, q, mergeID, r.table, sql, kc.ID, dc.ID); err != nil {
				return nil, nil, err
			}
		}
		if err := q.FoldConversation(ctx, db.FoldConversationParams{KeepID: kc.ID, DropID: dc.ID}); err != nil {
			return nil, nil, err
		}
		if err := q.DeleteConversation(ctx, dc.ID); err != nil {
			return nil, nil, err
		}
		if err := announceConversation(ctx, tx, q, kc); err != nil {
			return nil, nil, err
		}
		folded = append(folded, f)
	}
	return folded, moved, nil
}

// announceConversation tells open panels what became of a conversation.
func announceConversation(ctx context.Context, tx pgx.Tx, q *db.Queries, before db.Conversation) error {
	after, err := q.GetConversation(ctx, before.ID)
	if err != nil {
		return err
	}
	return realtime.PublishConversationChange(ctx, tx, before, after)
}

// consentRank orders consent statuses from least to most restrictive.
func consentRank(s string) int {
	switch consent.Status(s) {
	case consent.OptedOut:
		return 4
	case consent.OptOutRequested:
		return 3
	case consent.Unknown:
		return 2
	}
	return 1 // opted in, resubscribed
}

// stricterConsent reports whether status a replaces b in a merge. "Off"
// because the person was only imported from a phone is nobody's decision:
// it gives way to anything the other contact was asked, and only an
// unknown consent gives way to it.
func stricterConsent(a string, aSource *string, b string, bSource *string) bool {
	imported := func(s *string) bool { return s != nil && *s == consent.SourceImportedFromPhone }
	ia, ib := imported(aSource), imported(bSource)
	switch {
	case ia && !ib:
		return consent.Status(b) == consent.Unknown
	case ib && !ia:
		return consent.Status(a) != consent.Unknown
	}
	if consent.Status(a) == consent.OptedOut && consent.Status(b) == consent.OptedOut {
		return aSource != nil && bSource == nil // the one that says where it came from
	}
	return consentRank(a) > consentRank(b)
}

// settledConsent is c with the consent it really has in its columns
// (consent.StateOf): a row with only the legacy flag is opted out of both
// categories, since then and for that reason.
func settledConsent(c db.Contact) db.Contact {
	st := consent.StateOf(c)
	if string(st.Marketing.Status) != c.MarketingConsent {
		c.MarketingConsent, c.MarketingConsentAt, c.MarketingConsentSource = string(st.Marketing.Status), st.Marketing.UpdatedAt, nil
		c.MarketingConsentReason = c.OptOutReason
	}
	if string(st.Service.Status) != c.ServiceConsent {
		c.ServiceConsent, c.ServiceConsentAt, c.ServiceConsentSource = string(st.Service.Status), st.Service.UpdatedAt, nil
		c.ServiceConsentReason = c.OptOutReason
	}
	return c
}

// mergedOptOut is opted_out_at (and its reason) of the merged consent m: set
// exactly when both categories are opted out, whichever side each is from.
func mergedOptOut(k, d, m db.Contact, marketingOfD, serviceOfD bool) (*time.Time, *string) {
	if consent.Status(m.MarketingConsent) != consent.OptedOut || consent.Status(m.ServiceConsent) != consent.OptedOut {
		return nil, nil
	}
	if marketingOfD == serviceOfD {
		from := k
		if marketingOfD {
			from = d
		}
		if from.OptedOutAt != nil {
			return from.OptedOutAt, from.OptOutReason
		}
	}
	// One category from each side: together that is everything, since the
	// later of the two.
	at := later(m.MarketingConsentAt, m.ServiceConsentAt)
	if at == nil {
		return ptrTo(time.Now()), m.MarketingConsentReason
	}
	if at == m.MarketingConsentAt {
		return at, m.MarketingConsentReason
	}
	return at, m.ServiceConsentReason
}

// mergeFields is the kept contact's row after the merge, and the values of
// the losing side that conflicted (field → value, for the snapshot).
func mergeFields(k, d db.Contact) (db.Contact, map[string]any) {
	k, d = settledConsent(k), settledConsent(d)
	m := k
	conflicts := map[string]any{}
	// win is the phone contact (keep when both or neither has a phone).
	win, lose := k, d
	if k.PhoneE164 == nil && d.PhoneE164 != nil {
		win, lose = d, k
	}
	pick := func(field string, w, l *string) *string {
		switch {
		case w == nil || *w == "":
			return l
		case l != nil && *l != "" && *l != *w:
			conflicts[field] = *l
		}
		return w
	}

	// A name the team set wins over profile names.
	switch {
	case win.Name != "" && lose.Name != "":
		m.Name = win.Name
		if lose.Name != win.Name {
			conflicts["name"] = lose.Name
		}
	case win.Name != "":
		m.Name = win.Name
	default:
		m.Name = lose.Name
	}
	m.ProfileName = win.ProfileName
	if m.ProfileName == "" {
		m.ProfileName = lose.ProfileName
	}
	m.AddressBookName, m.AddressBookAt = win.AddressBookName, win.AddressBookAt
	if m.AddressBookName == "" {
		m.AddressBookName, m.AddressBookAt = lose.AddressBookName, lose.AddressBookAt
	}
	m.Counted = k.Counted || d.Counted
	// "The contacts this import added" can be deleted together: a contact
	// that took in someone from elsewhere is no longer only the import's.
	if k.ImportID != nil && (d.ImportID == nil || *d.ImportID != *k.ImportID) {
		m.ImportID = nil
	}
	m.Email = pick("email", win.Email, lose.Email)
	m.Var1 = pick("var1", win.Var1, lose.Var1)
	m.Var2 = pick("var2", win.Var2, lose.Var2)
	m.Var3 = pick("var3", win.Var3, lose.Var3)
	m.Var4 = pick("var4", win.Var4, lose.Var4)
	m.Var5 = pick("var5", win.Var5, lose.Var5)
	m.ContactType = pick("contact_type", win.ContactType, lose.ContactType)
	m.ProfileStatus = pick("profile_status", win.ProfileStatus, lose.ProfileStatus)
	m.ProfileProgress = win.ProfileProgress
	if len(m.ProfileProgress) == 0 {
		m.ProfileProgress = lose.ProfileProgress
	}
	m.Attributes = mergeAttributes(win.Attributes, lose.Attributes, conflicts)

	// The phone and what Meta said about delivering to it follow the phone
	// contact.
	m.PhoneE164, m.WaID = win.PhoneE164, win.WaID
	m.UndeliverableAt, m.UndeliverableCode = win.UndeliverableAt, win.UndeliverableCode

	m.LastInboundAt = later(k.LastInboundAt, d.LastInboundAt)
	m.AutomationsMutedUntil = later(k.AutomationsMutedUntil, d.AutomationsMutedUntil)
	m.CreatedByInboundAt = earlier(k.CreatedByInboundAt, d.CreatedByInboundAt)
	if d.CreatedAt.Before(k.CreatedAt) {
		m.CreatedAt = d.CreatedAt
	}
	m.AiDisabled = k.AiDisabled || d.AiDisabled

	// Consent: the most restrictive of the two, with its time and source.
	marketingOfD := stricterConsent(d.MarketingConsent, d.MarketingConsentSource, k.MarketingConsent, k.MarketingConsentSource)
	if marketingOfD {
		m.MarketingConsent, m.MarketingConsentAt, m.MarketingConsentSource, m.MarketingConsentReason =
			d.MarketingConsent, d.MarketingConsentAt, d.MarketingConsentSource, d.MarketingConsentReason
	}
	serviceOfD := stricterConsent(d.ServiceConsent, d.ServiceConsentSource, k.ServiceConsent, k.ServiceConsentSource)
	if serviceOfD {
		m.ServiceConsent, m.ServiceConsentAt, m.ServiceConsentSource, m.ServiceConsentReason =
			d.ServiceConsent, d.ServiceConsentAt, d.ServiceConsentSource, d.ServiceConsentReason
	}
	m.OptedOutAt, m.OptOutReason = mergedOptOut(k, d, m, marketingOfD, serviceOfD)
	m.MetaMarketingStoppedAt = later(k.MetaMarketingStoppedAt, d.MetaMarketingStoppedAt)
	return m, conflicts
}

// mergeAttributes unites two attribute maps; win's value stays on a
// conflict and lose's is recorded.
func mergeAttributes(win, lose []byte, conflicts map[string]any) []byte {
	w, l := map[string]any{}, map[string]any{}
	_ = json.Unmarshal(win, &w)
	_ = json.Unmarshal(lose, &l)
	lost := map[string]any{}
	for key, v := range l {
		cur, ok := w[key]
		if !ok {
			w[key] = v
			continue
		}
		if fmt.Sprint(cur) != fmt.Sprint(v) {
			lost[key] = v
		}
	}
	if len(lost) > 0 {
		conflicts["attributes"] = lost
	}
	out, _ := json.Marshal(w)
	return out
}

func later(a, b *time.Time) *time.Time {
	if a == nil || (b != nil && b.After(*a)) {
		return b
	}
	return a
}

func earlier(a, b *time.Time) *time.Time {
	if a == nil || (b != nil && b.Before(*a)) {
		return b
	}
	return a
}

func updateParams(m db.Contact) db.UpdateMergedContactParams {
	return db.UpdateMergedContactParams{ID: m.ID, Name: m.Name, ProfileName: m.ProfileName, Email: m.Email,
		AddressBookName: m.AddressBookName, AddressBookAt: m.AddressBookAt, Counted: m.Counted, ImportID: m.ImportID,
		Var1: m.Var1, Var2: m.Var2, Var3: m.Var3, Var4: m.Var4, Var5: m.Var5, Attributes: m.Attributes, ContactType: m.ContactType,
		LastInboundAt: m.LastInboundAt, AutomationsMutedUntil: m.AutomationsMutedUntil,
		OptedOutAt: m.OptedOutAt, OptOutReason: m.OptOutReason,
		MarketingConsent: m.MarketingConsent, MarketingConsentAt: m.MarketingConsentAt,
		MarketingConsentSource: m.MarketingConsentSource, MarketingConsentReason: m.MarketingConsentReason,
		ServiceConsent: m.ServiceConsent, ServiceConsentAt: m.ServiceConsentAt,
		ServiceConsentSource: m.ServiceConsentSource, ServiceConsentReason: m.ServiceConsentReason,
		MetaMarketingStoppedAt: m.MetaMarketingStoppedAt, UndeliverableAt: m.UndeliverableAt, UndeliverableCode: m.UndeliverableCode,
		AiDisabled: m.AiDisabled, CreatedByInboundAt: m.CreatedByInboundAt, ProfileStatus: m.ProfileStatus,
		ProfileProgress: m.ProfileProgress, CreatedAt: m.CreatedAt}
}

// ── "May be the same person" review items ─────────────────────────────────────

// IdentityConflicts lists the open review items, newest first.
func (s *Service) IdentityConflicts(ctx context.Context, limit int32) ([]db.ListOpenContactIdentityConflictsRow, error) {
	return s.q.ListOpenContactIdentityConflicts(ctx, limit)
}

// MergeIdentityConflict merges the two contacts of an open review item
// (the contact with a phone, else the older one, is kept) and returns the
// kept contact. The item goes with the dropped contact; the audit entry
// contact.merged records the merge.
func (s *Service) MergeIdentityConflict(ctx context.Context, id uuid.UUID) (uuid.UUID, error) {
	var keep uuid.UUID
	merge := func(tx pgx.Tx, q *db.Queries) error {
		x, err := q.GetContactIdentityConflict(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && x.ResolvedAt != nil) {
			return apperr.NotFound("Review item not found.")
		}
		if err != nil {
			return err
		}
		// The people first, then rows: the order of the webhooks.
		if err := lockPeople(ctx, q, x.ContactA, x.ContactB); err != nil {
			return err
		}
		if x, err = q.LockOpenContactIdentityConflict(ctx, id); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Review item not found.")
		} else if err != nil {
			return err
		}
		a, err := q.GetContact(ctx, x.ContactA)
		if err != nil {
			return err
		}
		b, err := q.GetContact(ctx, x.ContactB)
		if err != nil {
			return err
		}
		var drop uuid.UUID
		keep, drop = PickKeep(a, b)
		return s.Merge(ctx, tx, x.TenantID, keep, drop, MergeReview)
	}
	err := s.retryDeadlock(ctx, merge)
	return keep, err
}

// MergeContacts folds contact drop into keep because a team member said
// they are one person.
func (s *Service) MergeContacts(ctx context.Context, keep, drop uuid.UUID) error {
	return s.retryDeadlock(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.GetContact(ctx, keep)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Contact not found.")
		}
		if err != nil {
			return err
		}
		return s.Merge(ctx, tx, c.TenantID, keep, drop, MergeManual)
	})
}

// retryDeadlock runs a merge. A webhook holds one key of a person before it
// knows the others, so a deadlock stays possible: run again, as the
// webhooks do.
func (s *Service) retryDeadlock(ctx context.Context, merge func(pgx.Tx, *db.Queries) error) error {
	return database.RetryDeadlock(ctx, s.log, "merge contacts", func() error { return s.txx(ctx, merge) })
}

// DismissIdentityConflict closes an open review item: the two contacts
// are different people and stay apart.
func (s *Service) DismissIdentityConflict(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(q *db.Queries) error {
		x, err := q.LockOpenContactIdentityConflict(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Review item not found.")
		}
		if err != nil {
			return err
		}
		if err := q.ResolveContactIdentityConflict(ctx, db.ResolveContactIdentityConflictParams{ID: id,
			Resolution: ptrTo("dismissed"), ResolvedBy: actorID(ctx)}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.conflict_dismissed", EntityType: "contact", EntityID: &x.ContactA,
			Changes: map[string]any{"review_item_id": id, "contact_a": x.ContactA, "contact_b": x.ContactB, "reason": x.Reason}})
	})
}

func ptrTo[T any](v T) *T { return &v }

// actorID is the signed-in member, for resolved_by (nil for API keys and
// the system).
func actorID(ctx context.Context) *uuid.UUID {
	if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser {
		id := p.ID
		return &id
	}
	return nil
}
