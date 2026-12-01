package templates

// The provider programme (internal/modules/partners): the applicant hears
// that the application was received, approved or rejected.

// Stages of PartnerApplicationUpdateData.
const (
	PartnerApplicationReceived = "received"
	PartnerApplicationApproved = "approved"
	PartnerApplicationRejected = "rejected"
)

// PartnerApplicationUpdateData is the payload of the applicant's e-mail.
type PartnerApplicationUpdateData struct {
	Common
	Stage     string
	Reference string // PA-…
	Company   string
	// Reason is the rejection's reason (rejected).
	Reason string
	// Invited says the applicant gets a separate invitation to the new
	// workspace (approved, new workspace); otherwise WorkspaceURL opens
	// the workspace that was enabled (approved, existing workspace).
	Invited      bool
	WorkspaceURL string
	// DocsURL is the Partner API's documentation (approved, optional).
	DocsURL string
}

func (PartnerApplicationUpdateData) kind() Kind { return PartnerApplicationUpdate }

func (d PartnerApplicationUpdateData) validate(v *validator) {
	v.str("Reference", d.Reference)
	v.str("Company", d.Company)
	switch d.Stage {
	case PartnerApplicationReceived:
	case PartnerApplicationApproved:
		v.url("WorkspaceURL", d.WorkspaceURL, false)
		v.url("DocsURL", d.DocsURL, false)
	case PartnerApplicationRejected:
		v.str("Reason", d.Reason)
	default:
		v.fail("Stage is unknown")
	}
}
