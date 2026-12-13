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
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Why two contacts were merged (audit entry, "reason").
const (
	// MergeSamePayload: one WhatsApp payload named identities of both.
	MergeSamePayload = "same_payload"
	// MergeReview: a team member merged a "may be the same person" item.
	MergeReview = "review"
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
// mergeOwnHandling (TestMergeHandlesEveryContactReference).
var mergeRepoints = []struct{ table, sql string }{
	{"contact_identities", `UPDATE contact_identities SET contact_id = $1 WHERE contact_id = $2`},
	{"contact_tags", `INSERT INTO contact_tags (tenant_id, contact_id, tag_id, created_at)
		SELECT tenant_id, $1, tag_id, created_at FROM contact_tags WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"contact_group_members", `INSERT INTO contact_group_members (tenant_id, group_id, contact_id, added_at)
		SELECT tenant_id, group_id, $1, added_at FROM contact_group_members WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"contact_notes", `UPDATE contact_notes SET contact_id = $1 WHERE contact_id = $2`},
	{"consent_events", `UPDATE consent_events SET contact_id = $1 WHERE contact_id = $2`},
	{"contact_field_sources", `INSERT INTO contact_field_sources (tenant_id, contact_id, field, source, verified, collected_at, ai_usage_id, conversation_id, verified_by, verified_at)
		SELECT tenant_id, $1, field, source, verified, collected_at, ai_usage_id, conversation_id, verified_by, verified_at
		FROM contact_field_sources WHERE contact_id = $2 ON CONFLICT DO NOTHING`},
	{"ai_usage", `UPDATE ai_usage SET contact_id = $1 WHERE contact_id = $2`},
	{"automation_runs", `UPDATE automation_runs SET contact_id = $1 WHERE contact_id = $2`},
	{"campaign_recipients", `UPDATE campaign_recipients SET contact_id = $1 WHERE contact_id = $2`},
	{"campaign_reply_classifications", `UPDATE campaign_reply_classifications d SET contact_id = $1 WHERE d.contact_id = $2
		AND NOT EXISTS (SELECT 1 FROM campaign_reply_classifications k WHERE k.contact_id = $1 AND k.campaign_id = d.campaign_id)`},
	{"portfolio_reach", `INSERT INTO portfolio_reach (tenant_id, account_id, contact_id, last_at)
		SELECT tenant_id, account_id, $1, last_at FROM portfolio_reach WHERE contact_id = $2
		ON CONFLICT (account_id, contact_id) DO UPDATE SET last_at = greatest(portfolio_reach.last_at, EXCLUDED.last_at)`},
	{"partner_messages", `UPDATE partner_messages SET contact_id = $1 WHERE contact_id = $2`},
	{"messages", `UPDATE messages SET contact_id = $1 WHERE contact_id = $2`},
}

// mergeOwnHandling are the tables that refer to contacts and are merged by
// their own step: conversations are folded, review items re-pointed.
var mergeOwnHandling = []string{"conversations", "contact_identity_conflicts"}

// conversationRepoints moves what refers to a folded conversation onto
// the kept one: $1 keep, $2 drop. Every table with a foreign key to
// conversations must be listed (TestMergeHandlesEveryContactReference).
var conversationRepoints = []string{
	"ai_usage", "automation_runs", "campaign_reply_classifications", "contact_field_sources",
	"conversation_activity", "conversation_ai_drafts", "conversation_events", "conversation_handoffs", "conversation_notes",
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

// ConversationFoldTables: see MergeHandledTables.
func ConversationFoldTables() []string { return append([]string(nil), conversationRepoints...) }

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
// contact.merged keeps both rows as they were, enough to restore drop.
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
	for _, r := range mergeRepoints {
		if _, err := tx.Exec(ctx, r.sql, keep, drop); err != nil {
			return fmt.Errorf("merge %s: %w", r.table, err)
		}
	}
	folded, moved, err := mergeConversations(ctx, tx, q, keep, drop)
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
	if err := webhooks.ContactChanged(ctx, tx, webhooks.TypeContactUpdated, keep); err != nil {
		return err
	}
	return audit.Record(ctx, q, audit.Entry{Action: "contact.merged", EntityType: "contact", EntityID: &keep, Changes: map[string]any{
		"reason":                 reason,
		"dropped_contact_id":     drop,
		"dropped_contact":        json.RawMessage(dropped),
		"kept_contact_before":    json.RawMessage(keptBefore),
		"dropped_identities":     ids,
		"dropped_tag_ids":        tagIDs,
		"dropped_group_ids":      groups,
		"conflicting_values":     conflicts,
		"folded_conversations":   folded,
		"moved_conversation_ids": moved,
	}})
}

// ChangePhone moves a contact to a new number (the person changed number)
// inside the caller's transaction; the old number stays an identity of
// the contact, so a message from it still finds them. When another
// contact has the new number, it is not merged: its stale phone is
// cleared, both are kept and a "may be the same person" item is created.
func (s *Service) ChangePhone(ctx context.Context, tx pgx.Tx, tenantID, contactID uuid.UUID, newPhone string) error {
	e, ok := NormalizePhone(newPhone)
	if !ok {
		return apperr.Validation("phone", "Phone number is not valid.")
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
	other, err := q.GetContactByPhone(ctx, e)
	switch {
	case err == nil && other.ID != contactID:
		if err := q.ClearContactPhone(ctx, other.ID); err != nil {
			return err
		}
		if err := q.CreateContactIdentityConflict(ctx, db.CreateContactIdentityConflictParams{
			ContactA: contactID, ContactB: other.ID, Reason: ConflictNumberChange}); err != nil {
			return err
		}
		s.log.InfoContext(ctx, "number change onto another contact's phone: stale phone cleared, review item created",
			"contact_id", contactID, "other_contact_id", other.ID)
	case err != nil && !errors.Is(err, pgx.ErrNoRows):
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
		return addPhoneIdentity(ctx, q, contactID, c.Phone())
	}
	return nil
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

// mergeConversations moves drop's conversations to keep; one on a number
// keep already talks on is folded into keep's.
func mergeConversations(ctx context.Context, tx pgx.Tx, q *db.Queries, keep, drop uuid.UUID) (folded []map[string]uuid.UUID, moved []uuid.UUID, err error) {
	kept, err := q.ContactConversationsForUpdate(ctx, keep)
	if err != nil {
		return nil, nil, err
	}
	byNumber := map[uuid.UUID]uuid.UUID{}
	for _, c := range kept {
		byNumber[c.PhoneNumberID] = c.ID
	}
	dropped, err := q.ContactConversationsForUpdate(ctx, drop)
	if err != nil {
		return nil, nil, err
	}
	folded, moved = []map[string]uuid.UUID{}, []uuid.UUID{}
	for _, dc := range dropped {
		kc, ok := byNumber[dc.PhoneNumberID]
		if !ok {
			if err := q.MoveConversationToContact(ctx, db.MoveConversationToContactParams{ID: dc.ID, ContactID: keep}); err != nil {
				return nil, nil, err
			}
			moved = append(moved, dc.ID)
			continue
		}
		for _, table := range conversationRepoints {
			if _, err := tx.Exec(ctx, "UPDATE "+table+" SET conversation_id = $1 WHERE conversation_id = $2", kc, dc.ID); err != nil {
				return nil, nil, fmt.Errorf("fold %s: %w", table, err)
			}
		}
		if err := q.FoldConversation(ctx, db.FoldConversationParams{KeepID: kc, DropID: dc.ID}); err != nil {
			return nil, nil, err
		}
		if err := q.DeleteConversation(ctx, dc.ID); err != nil {
			return nil, nil, err
		}
		folded = append(folded, map[string]uuid.UUID{"kept": kc, "dropped": dc.ID})
	}
	return folded, moved, nil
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

// mergeFields is the kept contact's row after the merge, and the values of
// the losing side that conflicted (field → value, for the audit entry).
func mergeFields(k, d db.Contact) (db.Contact, map[string]any) {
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
	if consentRank(d.MarketingConsent) > consentRank(k.MarketingConsent) {
		m.MarketingConsent, m.MarketingConsentAt, m.MarketingConsentSource, m.MarketingConsentReason =
			d.MarketingConsent, d.MarketingConsentAt, d.MarketingConsentSource, d.MarketingConsentReason
	}
	if consentRank(d.ServiceConsent) > consentRank(k.ServiceConsent) {
		m.ServiceConsent, m.ServiceConsentAt, m.ServiceConsentSource, m.ServiceConsentReason =
			d.ServiceConsent, d.ServiceConsentAt, d.ServiceConsentSource, d.ServiceConsentReason
	}
	if m.OptedOutAt == nil && d.OptedOutAt != nil {
		m.OptedOutAt, m.OptOutReason = d.OptedOutAt, d.OptOutReason
	}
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
	err := s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		x, err := q.LockOpenContactIdentityConflict(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Review item not found.")
		}
		if err != nil {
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
	})
	return keep, err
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
