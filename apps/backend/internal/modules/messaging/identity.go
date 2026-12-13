package messaging

import (
	"context"
	"errors"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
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
	switch {
	case parentBSUID != "":
		return identityParentBSUID + ":" + portfolio + ":" + parentBSUID
	case bsuid != "":
		return identityBSUID + ":" + portfolio + ":" + bsuid
	case e164 != "":
		return identityPhone + ":" + e164
	case username != "":
		return identityUsername + ":" + username
	}
	return ""
}

// resolveContact finds or creates the contact a WhatsApp payload names,
// inside the webhook's transaction (q). portfolio is the business portfolio
// of the receiving account ("" when unknown: BSUIDs are then ignored, as
// they cannot be stored). phone is the raw wa_id/from. The contact is found
// by BSUID (then parent BSUID) within the portfolio, and by phone through
// contacts.phone_e164; a username alone is used only when nothing else is
// known. A BSUID contact seen with a phone for the first time (or a new
// one) gets it; identities the payload names are recorded on the contact.
// When phone and BSUID name two different contacts, the phone contact is
// used and nothing is moved (see identitiesConflict). It returns uuid.Nil
// when the payload names nobody usable.
func (s *Service) resolveContact(ctx context.Context, q *db.Queries, portfolio string, phone, bsuid, parentBSUID, username, profileName string) (uuid.UUID, error) {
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
	contact, attach := uuid.Nil, true
	switch {
	case e164 != "":
		pc, err := q.GetContactByPhone(ctx, e164)
		phoneKnown := err == nil
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, err
		}
		switch {
		case byID != uuid.Nil && !phoneKnown:
			// The BSUID's contact gets the phone: first seen, or the person
			// moved to another number.
			if err := s.setContactPhone(ctx, q, byID, e164, phone); err != nil {
				return uuid.Nil, err
			}
		case byID != uuid.Nil && pc.ID != byID:
			if err := s.identitiesConflict(ctx, q, pc.ID, byID, identityBSUID); err != nil {
				return uuid.Nil, err
			}
			attach = false
		}
		// The phone contact (now including a BSUID contact that just got
		// it), or a new one; its profile is refreshed.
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
	if !attach {
		return contact, nil
	}
	ids := []db.AddContactIdentityParams{
		{Kind: identityBSUID, Value: bsuid, BusinessPortfolioID: pf},
		{Kind: identityParentBSUID, Value: parentBSUID, BusinessPortfolioID: pf},
		{Kind: identityUsername, Value: username},
	}
	for _, id := range ids {
		if err := s.addIdentity(ctx, q, contact, id); err != nil {
			return uuid.Nil, err
		}
	}
	return contact, nil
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
// One that already belongs to another contact stays there.
func (s *Service) addIdentity(ctx context.Context, q *db.Queries, contact uuid.UUID, id db.AddContactIdentityParams) error {
	if id.Value == "" {
		return nil
	}
	id.ContactID = contact
	owner, err := q.AddContactIdentity(ctx, id)
	if err != nil {
		return err
	}
	if owner != contact {
		return s.identitiesConflict(ctx, q, contact, owner, id.Kind)
	}
	return nil
}

// setContactPhone gives a contact the phone WhatsApp reported for it. A
// previous phone stays an identity of the contact (the phone trigger moves
// the identity with the column; the old one is added back).
//
// The caller holds the person's BSUID lock, which does not cover the phone:
// a webhook of the same number without a BSUID (locked on the phone) may
// create that phone's contact at the same time. The write then fails on
// the unique phone index (23505), the whole webhook event rolls back and
// is retried, and the retry finds the phone contact.
func (s *Service) setContactPhone(ctx context.Context, q *db.Queries, contact uuid.UUID, e164, waID string) error {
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
	return s.addIdentity(ctx, q, contact, db.AddContactIdentityParams{Kind: identityPhone, Value: old})
}

// identitiesConflict is reached when one WhatsApp payload names two of our
// contacts: keep is the contact the message (or identity) goes to, other
// already owns an identity of kind the payload gave. Nothing is moved:
// both contacts keep what they have. Deciding whether they are the same
// person, and merging them, happens here.
func (s *Service) identitiesConflict(ctx context.Context, _ *db.Queries, keep, other uuid.UUID, kind string) error {
	s.log.WarnContext(ctx, "WhatsApp named two contacts in one payload; left as they are",
		"contact_id", keep, "other_contact_id", other, "kind", kind)
	return nil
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
// old one stays an identity). It returns the phone to match the message
// by ("" for the sender's own).
func (s *Service) systemIdentityChange(ctx context.Context, q *db.Queries, portfolio string, m *whatsapp.InboundMessage) (string, error) {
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
			if err := s.addIdentity(ctx, q, contact, id); err != nil {
				return "", err
			}
		}
	case "user_changed_number":
		oldPhone, ok1 := NormalizePhone(m.From)
		newPhone, ok2 := NormalizePhone(sys.WaID)
		if m.From == "" || sys.WaID == "" || !ok1 || !ok2 || oldPhone == newPhone {
			return "", nil
		}
		for _, k := range []string{identityPhone + ":" + oldPhone, identityPhone + ":" + newPhone} {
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
		other, err := q.GetContactByPhone(ctx, newPhone)
		switch {
		case err == nil && other.ID != c.ID:
			// The new number is another contact's: left for the team.
			return "", s.identitiesConflict(ctx, q, c.ID, other.ID, identityPhone)
		case err != nil && !errors.Is(err, pgx.ErrNoRows):
			return "", err
		}
		if err := s.setContactPhone(ctx, q, c.ID, newPhone, sys.WaID); err != nil {
			return "", err
		}
		return sys.WaID, nil
	}
	return "", nil
}

// recordRecipientIDs keeps the BSUIDs a status names for its recipient as
// identities of the message's contact.
func (s *Service) recordRecipientIDs(ctx context.Context, q *db.Queries, portfolio string, contact uuid.UUID, st *whatsapp.Status) error {
	return s.recordUserIDs(ctx, q, portfolio, contact, st.RecipientUserID, st.RecipientParentUserID)
}

// recordUserIDs keeps a BSUID and its parent, which Meta reported next to
// an already matched contact, as identities of that contact (under the
// person's lock; malformed ids and an unknown portfolio are skipped).
func (s *Service) recordUserIDs(ctx context.Context, q *db.Queries, portfolio string, contact uuid.UUID, userID, parentUserID string) error {
	if portfolio == "" || (userID == "" && parentUserID == "") {
		return nil
	}
	bsuid := s.validBSUID(ctx, identityBSUID, userID)
	parent := s.validBSUID(ctx, identityParentBSUID, parentUserID)
	key := lockKey(portfolio, "", bsuid, parent, "")
	if key == "" {
		return nil
	}
	if err := q.LockContactIdentity(ctx, key); err != nil {
		return err
	}
	pf := &portfolio
	for _, id := range []db.AddContactIdentityParams{
		{Kind: identityBSUID, Value: bsuid, BusinessPortfolioID: pf},
		{Kind: identityParentBSUID, Value: parent, BusinessPortfolioID: pf},
	} {
		if err := s.addIdentity(ctx, q, contact, id); err != nil {
			return err
		}
	}
	return nil
}
