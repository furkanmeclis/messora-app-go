package messaging

import (
	"context"
	"errors"
	"regexp"
	"strings"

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

// ContactMerger merges two contacts that are one person and moves a
// contact to a new number, inside the webhook's transaction (the contacts
// service).
type ContactMerger interface {
	Merge(ctx context.Context, tx pgx.Tx, tenantID, keep, drop uuid.UUID, reason string) error
	ChangePhone(ctx context.Context, tx pgx.Tx, tenantID, contact uuid.UUID, newPhone string) error
}

// SetContactMerger installs the contacts service that merges contacts and
// changes their number (nil: conflicts are only logged, phones are set
// directly).
func (s *Service) SetContactMerger(m ContactMerger) { s.merger = m }

// resolveContact finds or creates the contact a WhatsApp payload names,
// inside the webhook's transaction. portfolio is the business portfolio
// of the receiving account ("" when unknown: BSUIDs are then ignored, as
// they cannot be stored). phone is the raw wa_id/from. The contact is found
// by BSUID (then parent BSUID) within the portfolio, and by phone through
// contacts.phone_e164 (else an old number the contact moved away from); a
// username alone is used only when nothing else is known. A BSUID contact
// seen with a phone for the first time (or a new one: the person changed
// number) gets it. Identities the payload names are recorded on the
// contact; when they belong to another contact, the two are one person
// and are merged (sameIdentities). The one exception is a BSUID whose
// contact has another phone arriving with a phone that a second contact
// has: a number change, which is never merged (a review item instead).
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

	byID, err := s.findByUserID(ctx, q, portfolio, bsuid, parentBSUID)
	if err != nil {
		return uuid.Nil, err
	}
	contact := uuid.Nil
	switch {
	case e164 != "":
		pc, onPhone, err := contactForPhone(ctx, q, e164)
		if err != nil {
			return uuid.Nil, err
		}
		switch {
		case byID == uuid.Nil || byID == pc:
		case pc == uuid.Nil || !onPhone:
			// The BSUID's contact gets the phone: first seen, or the person
			// moved to this number (the old one stays an identity).
			if err := s.changePhone(ctx, tx, byID, e164, phone); err != nil {
				return uuid.Nil, err
			}
			pc, onPhone = byID, true
		default:
			b, err := q.GetContact(ctx, byID)
			if err != nil {
				return uuid.Nil, err
			}
			if b.PhoneE164 != nil {
				// The person had another number and now writes from one that
				// another contact has: a number change, not a merge.
				if err := s.changePhone(ctx, tx, byID, e164, phone); err != nil {
					return uuid.Nil, err
				}
				pc = byID
			} else if pc, err = s.sameIdentities(ctx, tx, pc, byID, identityBSUID); err != nil {
				return uuid.Nil, err
			}
		}
		if pc != uuid.Nil && !onPhone {
			// Known by a number they had before a number change.
			contact = pc
			if err := q.RefreshInboundContactProfile(ctx, db.RefreshInboundContactProfileParams{ID: contact, ProfileName: profileName}); err != nil {
				return uuid.Nil, err
			}
			break
		}
		// The phone contact, or a new one; its profile is refreshed.
		c, err := q.UpsertInboundContact(ctx, db.UpsertInboundContactParams{PhoneE164: e164, WaID: &phone, ProfileName: profileName})
		if err != nil {
			return uuid.Nil, err
		}
		contact = c.ID
	case byID != uuid.Nil:
		contact = byID
	case bsuid == "" && parentBSUID == "":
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
	} else if e164 == "" {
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
		if contact, err = s.addIdentity(ctx, tx, contact, id); err != nil {
			return uuid.Nil, err
		}
	}
	return contact, nil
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

// addIdentity records an identity of contact (an empty value is skipped).
// One that already belongs to another contact means the payload named one
// person by two of our contacts: they are merged. It returns the contact
// that survives.
func (s *Service) addIdentity(ctx context.Context, tx pgx.Tx, contact uuid.UUID, id db.AddContactIdentityParams) (uuid.UUID, error) {
	if id.Value == "" {
		return contact, nil
	}
	id.ContactID = contact
	owner, err := db.New(tx).AddContactIdentity(ctx, id)
	if err != nil {
		return uuid.Nil, err
	}
	if owner != contact {
		return s.sameIdentities(ctx, tx, contact, owner, id.Kind)
	}
	return contact, nil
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

// sameIdentities is reached when one WhatsApp payload names two of our
// contacts (a phone and a BSUID, or a username, of each): they are one
// person and are merged at once, in the webhook's transaction. The contact
// with a phone survives, else the older one; the survivor is returned.
func (s *Service) sameIdentities(ctx context.Context, tx pgx.Tx, a, b uuid.UUID, kind string) (uuid.UUID, error) {
	if s.merger == nil {
		s.log.WarnContext(ctx, "WhatsApp named two contacts in one payload; left as they are",
			"contact_id", a, "other_contact_id", b, "kind", kind)
		return a, nil
	}
	q := db.New(tx)
	ca, err := q.GetContact(ctx, a)
	if err != nil {
		return uuid.Nil, err
	}
	cb, err := q.GetContact(ctx, b)
	if err != nil {
		return uuid.Nil, err
	}
	keep, drop := contacts.PickKeep(ca, cb)
	if err := s.merger.Merge(ctx, tx, tenant.ID(ctx), keep, drop, contacts.MergeSamePayload); err != nil {
		return uuid.Nil, err
	}
	s.log.InfoContext(ctx, "WhatsApp named two contacts in one payload; merged", "contact_id", keep, "merged_contact_id", drop, "kind", kind)
	return keep, nil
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
		for _, id := range []db.AddContactIdentityParams{
			{Kind: identityBSUID, Value: s.validBSUID(ctx, identityBSUID, sys.UserID), BusinessPortfolioID: pf},
			{Kind: identityParentBSUID, Value: s.validBSUID(ctx, identityParentBSUID, sys.ParentUserID), BusinessPortfolioID: pf},
		} {
			if contact, err = s.addIdentity(ctx, tx, contact, id); err != nil {
				return "", err
			}
		}
	case "user_changed_number":
		oldPhone, ok1 := NormalizePhone(m.From)
		newPhone, ok2 := NormalizePhone(sys.WaID)
		if m.From == "" || sys.WaID == "" || !ok1 || !ok2 || oldPhone == newPhone {
			return "", nil
		}
		for _, k := range []string{contacts.IdentityLockKey(identityPhone, oldPhone, ""), contacts.IdentityLockKey(identityPhone, newPhone, "")} {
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
// identities of the message's contact.
func (s *Service) recordRecipientIDs(ctx context.Context, tx pgx.Tx, portfolio string, contact uuid.UUID, st *whatsapp.Status) error {
	_, err := s.recordUserIDs(ctx, tx, portfolio, contact, st.RecipientUserID, st.RecipientParentUserID)
	return err
}

// recordUserIDs keeps a BSUID and its parent, which Meta reported next to
// an already matched contact, as identities of that contact (under the
// person's lock; malformed ids and an unknown portfolio are skipped). A
// BSUID of another contact merges the two; the surviving contact is
// returned.
func (s *Service) recordUserIDs(ctx context.Context, tx pgx.Tx, portfolio string, contact uuid.UUID, userID, parentUserID string) (uuid.UUID, error) {
	q := db.New(tx)
	if portfolio == "" || (userID == "" && parentUserID == "") {
		return contact, nil
	}
	bsuid := s.validBSUID(ctx, identityBSUID, userID)
	parent := s.validBSUID(ctx, identityParentBSUID, parentUserID)
	key := lockKey(portfolio, "", bsuid, parent, "")
	if key == "" {
		return contact, nil
	}
	if err := q.LockContactIdentity(ctx, key); err != nil {
		return uuid.Nil, err
	}
	pf := &portfolio
	for _, id := range []db.AddContactIdentityParams{
		{Kind: identityBSUID, Value: bsuid, BusinessPortfolioID: pf},
		{Kind: identityParentBSUID, Value: parent, BusinessPortfolioID: pf},
	} {
		var err error
		if contact, err = s.addIdentity(ctx, tx, contact, id); err != nil {
			return uuid.Nil, err
		}
	}
	return contact, nil
}
