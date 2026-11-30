package templates

import "time"

// NotificationItem is one notification as it appears in an e-mail. Title
// and Body are already in the recipient's language (the notification's own
// words, as in the panel).
type NotificationItem struct {
	Title string
	Body  string // optional
	// Count is how many events the notification gathers (shown above 1).
	Count int
	At    time.Time
	// URL opens the object in the panel (absolute https).
	URL string
}

// NotificationData is the payload for one notification e-mailed at once.
type NotificationData struct {
	Common
	Item NotificationItem
	// PreferencesURL opens the person's notification settings.
	PreferencesURL string
}

// NotificationDigestData is the payload for a digest of notifications.
type NotificationDigestData struct {
	Common
	// Daily is set for the daily digest (hourly otherwise).
	Daily bool
	Items []NotificationItem
	// More is how many further notifications the digest does not list.
	More int
	// InboxURL opens the notification center; PreferencesURL the
	// person's notification settings.
	InboxURL       string
	PreferencesURL string
}

func (NotificationData) kind() Kind       { return Notification }
func (NotificationDigestData) kind() Kind { return NotificationDigest }

func (it NotificationItem) check(v *validator, prefix string) {
	v.str(prefix+"Title", it.Title)
	v.time(prefix+"At", it.At)
	v.url(prefix+"URL", it.URL, true)
}

func (d NotificationData) validate(v *validator) {
	d.Item.check(v, "Item.")
	v.url("PreferencesURL", d.PreferencesURL, true)
}

func (d NotificationDigestData) validate(v *validator) {
	if len(d.Items) == 0 {
		v.missing("Items")
	}
	for _, it := range d.Items {
		it.check(v, "Items.")
	}
	if d.More < 0 {
		v.fail("More must not be negative")
	}
	v.url("InboxURL", d.InboxURL, true)
	v.url("PreferencesURL", d.PreferencesURL, true)
}
