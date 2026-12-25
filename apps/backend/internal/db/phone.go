// Package db holds the sqlc-generated queries and a few helpers on their rows.
package db

// PhoneOrEmpty is a contact's phone number, "" for a contact WhatsApp only
// names by its user id or username (contacts.phone_e164 is NULL then).
func PhoneOrEmpty(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// Phone is the contact's phone number, "" when it has none.
func (c Contact) Phone() string { return PhoneOrEmpty(c.PhoneE164) }

// InTrash reports whether the contact is deleted and can still be restored
// (only seen by transactions that called ShowTrash).
func (c Contact) InTrash() bool { return c.DeletedAt != nil }
