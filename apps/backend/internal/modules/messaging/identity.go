package messaging

import (
	"context"
	"errors"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Identity kinds of contact_identities.
const (
	identityPhone       = "phone"
	identityBSUID       = "bsuid"
	identityParentBSUID = "parent_bsuid"
	identityUsername    = "username"
)

// bsuidFormat is Meta's business-scoped user id: country code, "ENT." for
// a parent id, then the id. The database refuses anything else.
var bsuidFormat = regexp.MustCompile(`^[A-Z]{2}\.(?:ENT\.)?[A-Za-z0-9]{1,128}$`)

// maxUsername is the longest identity value the database accepts.
const maxUsername = 200

// validBSUID returns v when it has Meta's shape; a malformed id is logged
// and ignored (the message is still matched by its other identities).
func (s *Service) validBSUID(ctx context.Context, kind, v string) string {
	if v == "" || bsuidFormat.MatchString(v) {
		return v
	}
	s.log.WarnContext(ctx, "malformed WhatsApp user id ignored", "kind", kind, "length", len(v))
	return ""
}

// cleanUsername strips the "@" and drops a value the database would refuse.
func cleanUsername(v string) string {
	v = strings.TrimPrefix(strings.TrimSpace(v), "@")
	if len(v) > maxUsername {
		return ""
	}
	return v
}

// lockKey is the advisory lock that serialises one person's webhooks: the
// most stable identity WhatsApp gave (parent BSUID, BSUID, phone, username).
func lockKey(portfolio, e164, bsuid, parentBSUID, username string) string {
	// The keys are the contacts service's, which a merge locks too.
	switch {
	case parentBSUID != "":
		return contacts.IdentityLockKey(identityParentBSUID, parentBSUID, portfolio)
	case bsuid != "":
		return contacts.IdentityLockKey(identityBSUID, bsuid, portfolio)
	case e164 != "":
		return contacts.IdentityLockKey(identityPhone, e164, "")
	case username != "":
		return contacts.IdentityLockKey(identityUsername, username, "")
	}
	return ""
}

// ContactMerger merges two contacts that are one person, moves a contact
// to a new number, and asks the team about two contacts that may be one
// person, inside the webhook's transaction (the contacts service).
type ContactMerger interface {
	// MergeSamePerson refuses (merged false) contacts that cannot be one
	// person; explainedIDs are user ids of b the payload explains.
	MergeSamePerson(ctx context.Context, tx pgx.Tx, tenantID, a, b uuid.UUID, explainedIDs ...string) (keep uuid.UUID, merged bool, err error)
	ChangePhone(ctx context.Context, tx pgx.Tx, tenantID, contact uuid.UUID, newPhone string) error
	ReviewIdentities(ctx context.Context, tx pgx.Tx, tenantID, a, b uuid.UUID) error
}

// SetContactMerger installs the contacts service that merges contacts and
// changes their number (nil: conflicts are only logged, phones are set
// directly).
func (s *Service) SetContactMerger(m ContactMerger) { s.merger = m }

// resolveContact finds or creates the contact a WhatsApp payload names,
// inside the webhook's transaction. portfolio is the business portfolio
// of the receiving account ("" when unknown: BSUIDs are then ignored, as
// they cannot be stored). phone is the raw wa_id/from. The contact is found
// by phone and BSUID (matchContact); a username alone is used only when
// nothing else is known. Identities the payload names are recorded on the
// contact; when one belongs to another contact, the two are merged unless
// they cannot be one person (addIdentity).
// It returns uuid.Nil when the payload names nobody usable.
func (s *Service) resolveContact(ctx context.Context, tx pgx.Tx, portfolio string, phone, bsuid, parentBSUID, username, profileName string) (uuid.UUID, error) {
	q := db.New(tx)
	var e164 string
	if phone != "" {
		if p, ok := NormalizePhone(phone); ok {
			e164 = p
		}
	}
	bsuid = s.validBSUID(ctx, identityBSUID, bsuid)
	parentBSUID = s.validBSUID(ctx, identityParentBSUID, parentBSUID)
	if portfolio == "" {
		bsuid, parentBSUID = "", ""
	}
	username = cleanUsername(username)
	key := lockKey(portfolio, e164, bsuid, parentBSUID, username)
	if key == "" {
		return uuid.Nil, nil
	}
	if err := q.LockContactIdentity(ctx, key); err != nil {
		return uuid.Nil, err
	}
	pf := &portfolio

	contact, onPhone, err := s.matchContact(ctx, tx, portfolio, e164, phone, bsuid, parentBSUID)
	if err != nil {
		return uuid.Nil, err
	}
	switch {
	case e164 != "" && (contact == uuid.Nil || onPhone):
		// The phone contact, or a new one; its profile is refreshed.
		c, err := q.UpsertInboundContact(ctx, db.UpsertInboundContactParams{PhoneE164: e164, WaID: &phone, ProfileName: profileName})
		if err != nil {
			return uuid.Nil, err
		}
		if contact == uuid.Nil {
			if err := q.ClaimPhoneIdentity(ctx, db.ClaimPhoneIdentityParams{ContactID: c.ID, Value: e164}); err != nil {
				return uuid.Nil, err
			}
		}
		contact, onPhone = c.ID, true
	case contact == uuid.Nil && bsuid == "" && parentBSUID == "":
		// Only a username: the one way to find this person again.
		id, err := q.FindContactByIdentity(ctx, db.FindContactByIdentityParams{Kind: identityUsername, Value: username})
		if err == nil {
			contact = id
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, err
		}
	}
	if contact == uuid.Nil {
		// A person WhatsApp names without a phone: a contact with no phone,
		// created with its first identity (the defaults of any new inbound
		// contact, consent included).
		p := db.CreateContactWithIdentityParams{ProfileName: profileName, Kind: identityBSUID, Value: bsuid, BusinessPortfolioID: pf}
		switch {
		case bsuid == "" && parentBSUID != "":
			p.Kind, p.Value = identityParentBSUID, parentBSUID
		case bsuid == "":
			p.Kind, p.Value, p.BusinessPortfolioID = identityUsername, username, nil
		}
		if contact, err = q.CreateContactWithIdentity(ctx, p); err != nil {
			return uuid.Nil, err
		}
	} else if !onPhone {
		if err := q.RefreshInboundContactProfile(ctx, db.RefreshInboundContactProfileParams{ID: contact, ProfileName: profileName}); err != nil {
			return uuid.Nil, err
		}
	}
	ids := []db.AddContactIdentityParams{
		{Kind: identityBSUID, Value: bsuid, BusinessPortfolioID: pf},
		{Kind: identityParentBSUID, Value: parentBSUID, BusinessPortfolioID: pf},
		{Kind: identityUsername, Value: username},
	}
	for _, id := range ids {
		if contact, err = s.addIdentity(ctx, tx, contact, id, named{}); err != nil {
			return uuid.Nil, err
		}
	}
	return contact, nil
}

// matchContact finds the contact of the phone and the user ids one payload
// names (the caller holds the person's lock and has checked the values).
// onPhone: the phone is the contact's own. uuid.Nil: nobody has them yet.
//
//   - Only the phone's contact, or only the user id's: that one. A phone
//     the contact moved away from still finds them, unless the payload's
//     user id is unknown and the contact has another: the number was given
//     to a stranger.
//   - The user id's contact with a phone nobody has now: they get it
//     (first seen, or they changed number; the old one stays an identity).
//   - Two contacts: one person, merged, unless they cannot be (both have a
//     phone, different user ids, a review item): then the person with the
//     user id moved to this number (changePhone, with a review item).
func (s *Service) matchContact(ctx context.Context, tx pgx.Tx, portfolio, e164, waID, bsuid, parentBSUID string) (contact uuid.UUID, onPhone bool, err error) {
	q := db.New(tx)
	byID, err := s.findByUserID(ctx, q, portfolio, bsuid, parentBSUID)
	if err != nil || e164 == "" {
		return byID, false, err
	}
	pc, onPhone, err := contactForPhone(ctx, q, e164)
	if err != nil {
		return uuid.Nil, false, err
	}
	if byID == uuid.Nil {
		if pc != uuid.Nil && !onPhone && (bsuid != "" || parentBSUID != "") {
			other, err := q.ContactHasOtherUserID(ctx, db.ContactHasOtherUserIDParams{ContactID: pc, BusinessPortfolioID: portfolio, Bsuid: bsuid, ParentBsuid: parentBSUID})
			if err != nil || other {
				return uuid.Nil, false, err
			}
		}
		return pc, onPhone, nil
	}
	if byID == pc {
		return pc, onPhone, nil
	}
	if pc != uuid.Nil && onPhone {
		if s.merger == nil {
			s.warnNotMerged(ctx, pc, byID, identityBSUID)
			return pc, true, nil
		}
		keep, merged, err := s.merge(ctx, tx, pc, byID, identityBSUID)
		if err != nil || merged {
			return keep, true, err // the phone's contact is the one kept
		}
	}
	return byID, true, s.changePhone(ctx, tx, byID, e164, waID)
}

// contactForPhone is the contact whose phone is e164 (onPhone), else the
// contact that had it before a number change (the phone is still one of
// its identities), else uuid.Nil.
func contactForPhone(ctx context.Context, q *db.Queries, e164 string) (uuid.UUID, bool, error) {
	c, err := q.GetContactByPhone(ctx, e164)
	if err == nil {
		return c.ID, true, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, false, err
	}
	id, err := q.FindContactByPhoneIdentity(ctx, e164)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, false, nil
	}
	return id, false, err
}

// findByUserID is the contact of a BSUID, else of its parent, in the
// portfolio (uuid.Nil: none).
func (s *Service) findByUserID(ctx context.Context, q *db.Queries, portfolio, bsuid, parentBSUID string) (uuid.UUID, error) {
	for _, id := range []struct{ kind, value string }{{identityBSUID, bsuid}, {identityParentBSUID, parentBSUID}} {
		if id.value == "" {
			continue
		}
		c, err := q.FindContactByIdentity(ctx, db.FindContactByIdentityParams{Kind: id.kind, Value: id.value, BusinessPortfolioID: &portfolio})
		if err == nil {
			return c, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, err
		}
	}
	return uuid.Nil, nil
}

// named is what else a payload says about the person whose identities are
// recorded, for when one belongs to a contact that cannot be merged.
type named struct {
	// phone (E.164) the payload names for that person: its owner moved
	// there. at, when set, is when that was true: older than the owner's
	// last message, it no longer moves them.
	phone string
	at    time.Time
	// explained are new user ids of a person whose old ones are known
	// (user_changed_user_id): no sign of two people.
	explained []string
}

// addIdentity records an identity of contact (an empty value is skipped).
// One that already belongs to another contact means the payload named one
// person by two of our contacts: they are merged, unless they cannot be one
// person. Then a username, which can be given up and taken by someone
// else, moves to contact; for a user id, its owner moved to the phone the
// payload names (a number change), else the team is asked (a review item)
// and nothing moves. It returns the contact of the person: contact, the
// one left after a merge, or the owner that changed number.
func (s *Service) addIdentity(ctx context.Context, tx pgx.Tx, contact uuid.UUID, id db.AddContactIdentityParams, n named) (uuid.UUID, error) {
	if id.Value == "" {
		return contact, nil
	}
	q := db.New(tx)
	id.ContactID = contact
	owner, err := q.AddContactIdentity(ctx, id)
	if err != nil {
		return uuid.Nil, err
	}
	if owner == contact {
		return contact, nil
	}
	if s.merger == nil {
		s.warnNotMerged(ctx, contact, owner, id.Kind)
		return contact, nil
	}
	o, err := q.GetContact(ctx, owner)
	if err != nil {
		return uuid.Nil, err
	}
	// A username proves little: its owner is the same person only when
	// nothing better is known about them.
	if id.Kind != identityUsername || o.PhoneE164 == nil {
		keep, merged, err := s.merge(ctx, tx, contact, owner, id.Kind, n.explained...)
		if err != nil || merged {
			return keep, err
		}
	}
	switch {
	case id.Kind == identityUsername:
		return contact, q.MoveUsernameIdentity(ctx, db.MoveUsernameIdentityParams{ContactID: contact, Value: id.Value})
	case n.phone != "" && o.Phone() != n.phone && (n.at.IsZero() || o.LastInboundAt == nil || !n.at.Before(*o.LastInboundAt)):
		return owner, s.changePhone(ctx, tx, owner, n.phone, strings.TrimPrefix(n.phone, "+"))
	}
	s.log.InfoContext(ctx, "WhatsApp named two contacts that cannot be one person; left for review",
		"contact_id", contact, "other_contact_id", owner, "kind", id.Kind)
	return contact, s.merger.ReviewIdentities(ctx, tx, tenant.ID(ctx), contact, owner)
}

// changePhone moves a contact to the phone WhatsApp reported for it (the
// contacts service keeps the old phone as an identity, and clears a stale
// copy of the new one on another contact with a review item).
//
// The caller holds the person's BSUID lock, which does not cover the phone:
// a webhook of the same number without a BSUID (locked on the phone) may
// create that phone's contact at the same time. The write then fails on
// the unique phone index (23505), the whole webhook event rolls back and
// is retried, and the retry finds the phone contact.
func (s *Service) changePhone(ctx context.Context, tx pgx.Tx, contact uuid.UUID, e164, waID string) error {
	if s.merger != nil {
		return s.merger.ChangePhone(ctx, tx, tenant.ID(ctx), contact, e164)
	}
	q := db.New(tx)
	c, err := q.GetContact(ctx, contact)
	if err != nil {
		return err
	}
	old := c.Phone()
	if old == e164 {
		return nil
	}
	var wa *string
	if waID != "" {
		wa = &waID
	}
	if err := q.SetContactPhoneFromWhatsApp(ctx, db.SetContactPhoneFromWhatsAppParams{ID: contact, PhoneE164: e164, WaID: wa}); err != nil {
		return err
	}
	if old == "" {
		return nil
	}
	_, err = q.AddContactIdentity(ctx, db.AddContactIdentityParams{ContactID: contact, Kind: identityPhone, Value: old})
	return err
}

// merge merges two contacts one payload named for one person, at once, in
// the webhook's transaction; merged is false when they cannot be.
func (s *Service) merge(ctx context.Context, tx pgx.Tx, a, b uuid.UUID, kind string, explained ...string) (keep uuid.UUID, merged bool, err error) {
	keep, merged, err = s.merger.MergeSamePerson(ctx, tx, tenant.ID(ctx), a, b, explained...)
	if err == nil && merged {
		s.log.InfoContext(ctx, "WhatsApp named two contacts in one payload; merged", "contact_id", a, "other_contact_id", b, "kept_contact_id", keep, "kind", kind)
	}
	return keep, merged, err
}

func (s *Service) warnNotMerged(ctx context.Context, a, b uuid.UUID, kind string) {
	s.log.WarnContext(ctx, "WhatsApp named two contacts in one payload; left as they are", "contact_id", a, "other_contact_id", b, "kind", kind)
}

// senderOf is the contacts[] entry of a message's sender: the one with its
// phone or user id, else the only one.
func senderOf(m *whatsapp.InboundMessage, contacts []whatsapp.Contact) whatsapp.Contact {
	for _, c := range contacts {
		if (m.From != "" && c.WaID == m.From) || (m.FromUserID != "" && c.UserID == m.FromUserID) {
			return c
		}
	}
	if len(contacts) == 1 {
		return contacts[0]
	}
	return whatsapp.Contact{}
}

// systemIdentityChange applies the system messages that change who a
// customer is, before the message itself is matched: user_changed_user_id
// adds the new ids to the contact of the previous ones (the old ids keep
// resolving), user_changed_number moves the contact to the new number (the
// old one stays an identity; another contact with the new number loses it
// and a review item is created). It returns the phone to match the message
// by ("" for the sender's own).
func (s *Service) systemIdentityChange(ctx context.Context, tx pgx.Tx, portfolio string, m *whatsapp.InboundMessage) (string, error) {
	q := db.New(tx)
	sys := m.System
	if m.Type != "system" || sys == nil {
		return "", nil
	}
	switch sys.Type {
	case "user_changed_user_id":
		if portfolio == "" {
			return "", nil
		}
		prev := s.validBSUID(ctx, identityBSUID, sys.PreviousUserID)
		prevParent := s.validBSUID(ctx, identityParentBSUID, sys.PreviousParentUserID)
		key := lockKey(portfolio, "", prev, prevParent, "")
		if key == "" {
			return "", nil
		}
		if err := q.LockContactIdentity(ctx, key); err != nil {
			return "", err
		}
		contact, err := s.findByUserID(ctx, q, portfolio, prev, prevParent)
		if err != nil || contact == uuid.Nil {
			return "", err
		}
		pf := &portfolio
		bsuid, parent := s.validBSUID(ctx, identityBSUID, sys.UserID), s.validBSUID(ctx, identityParentBSUID, sys.ParentUserID)
		n := named{explained: []string{bsuid, parent}}
		if p, ok := NormalizePhone(m.From); ok {
			n.phone = p
		}
		for _, id := range []db.AddContactIdentityParams{
			{Kind: identityBSUID, Value: bsuid, BusinessPortfolioID: pf},
			{Kind: identityParentBSUID, Value: parent, BusinessPortfolioID: pf},
		} {
			if contact, err = s.addIdentity(ctx, tx, contact, id, n); err != nil {
				return "", err
			}
		}
	case "user_changed_number":
		oldPhone, ok1 := NormalizePhone(m.From)
		newPhone, ok2 := NormalizePhone(sys.WaID)
		if m.From == "" || sys.WaID == "" || !ok1 || !ok2 || oldPhone == newPhone {
			return "", nil
		}
		// In a fixed order, so two people swapping numbers do not deadlock.
		keys := []string{contacts.IdentityLockKey(identityPhone, oldPhone, ""), contacts.IdentityLockKey(identityPhone, newPhone, "")}
		slices.Sort(keys)
		for _, k := range keys {
			if err := q.LockContactIdentity(ctx, k); err != nil {
				return "", err
			}
		}
		c, err := q.GetContactByPhone(ctx, oldPhone)
		if errors.Is(err, pgx.ErrNoRows) {
			return sys.WaID, nil // unknown so far: the new number is who they are
		}
		if err != nil {
			return "", err
		}
		if err := s.changePhone(ctx, tx, c.ID, newPhone, sys.WaID); err != nil {
			return "", err
		}
		return sys.WaID, nil
	}
	return "", nil
}

// recordRecipientIDs keeps the BSUIDs a status names for its recipient as
// identities of the message's contact, and returns the message's contact
// afterwards (a merge may have dropped the one it had). A status can come
// long after the message: when the recipient's phone is no longer the
// contact's and went to someone else, or the contact has other user ids,
// the ids are somebody else's and are left alone.
func (s *Service) recordRecipientIDs(ctx context.Context, tx pgx.Tx, portfolio string, msg db.Message, st *whatsapp.Status) (uuid.UUID, error) {
	contact := msg.ContactID
	if portfolio == "" || (st.RecipientUserID == "" && st.RecipientParentUserID == "") {
		return contact, nil
	}
	q := db.New(tx)
	n := named{at: st.Time()}
	if p, ok := NormalizePhone(st.RecipientID); ok && st.RecipientID != "" {
		c, err := q.GetContactByPhone(ctx, p)
		switch {
		case err == nil && c.ID != contact:
			return contact, nil
		case err == nil:
			n.phone = p
		case !errors.Is(err, pgx.ErrNoRows):
			return uuid.Nil, err
		default:
			other, err := q.ContactHasOtherUserID(ctx, db.ContactHasOtherUserIDParams{ContactID: contact, BusinessPortfolioID: portfolio,
				Bsuid: st.RecipientUserID, ParentBsuid: st.RecipientParentUserID})
			if err != nil || other {
				return contact, err
			}
		}
	}
	after, err := s.recordUserIDs(ctx, tx, portfolio, contact, st.RecipientUserID, st.RecipientParentUserID, n)
	if err != nil || after == contact {
		return contact, err
	}
	// Merged (the message moved with its contact), or the ids' owner took
	// over the phone (the message stays where it was sent).
	m, err := q.GetMessage(ctx, msg.ID)
	return m.ContactID, err
}

// recordUserIDs keeps a BSUID and its parent, which Meta reported next to
// an already matched contact, as identities of that contact (under the
// person's lock; malformed ids and an unknown portfolio are skipped). One
// of another contact is handled by addIdentity, whose contact is returned.
func (s *Service) recordUserIDs(ctx context.Context, tx pgx.Tx, portfolio string, contact uuid.UUID, userID, parentUserID string, n named) (uuid.UUID, error) {
	bsuid := s.validBSUID(ctx, identityBSUID, userID)
	parent := s.validBSUID(ctx, identityParentBSUID, parentUserID)
	key := lockKey(portfolio, "", bsuid, parent, "")
	if key == "" {
		return contact, nil
	}
	if err := db.New(tx).LockContactIdentity(ctx, key); err != nil {
		return uuid.Nil, err
	}
	pf := &portfolio
	for _, id := range []db.AddContactIdentityParams{
		{Kind: identityBSUID, Value: bsuid, BusinessPortfolioID: pf},
		{Kind: identityParentBSUID, Value: parent, BusinessPortfolioID: pf},
	} {
		var err error
		if contact, err = s.addIdentity(ctx, tx, contact, id, n); err != nil {
			return uuid.Nil, err
		}
	}
	return contact, nil
}
