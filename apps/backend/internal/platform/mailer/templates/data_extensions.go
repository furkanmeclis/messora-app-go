package templates

import "time"

// ExtensionPauseNotice tells a workspace's owners, before it happens, that
// extensions they use will pause (billing, docs/BILLING.md "Extensions"):
// the plan they move to does not include them, or the time a plan change
// gave them to keep them ends. Written in every panel language.
const ExtensionPauseNotice Kind = "extension_pause_notice"

// ExtensionPauseNoticeData is the payload of ExtensionPauseNotice.
type ExtensionPauseNoticeData struct {
	Common
	// Extensions are the names of the extensions that pause.
	Extensions []string
	// PauseAt is when they pause.
	PauseAt time.Time
	// Plan is the name of the plan the workspace moves to; empty when the
	// workspace's own plan stopped including them (the kept time ends).
	Plan string
	// ExtensionsURL opens the panel's extensions page.
	ExtensionsURL string
}

func (ExtensionPauseNoticeData) kind() Kind { return ExtensionPauseNotice }

func (d ExtensionPauseNoticeData) validate(v *validator) {
	if len(d.Extensions) == 0 {
		v.missing("Extensions")
	}
	for _, e := range d.Extensions {
		v.str("Extensions[]", e)
	}
	v.time("PauseAt", d.PauseAt)
	v.url("ExtensionsURL", d.ExtensionsURL, true)
}
