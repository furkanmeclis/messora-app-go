package templates

import "time"

// The provider programme (internal/modules/partners): the applicant hears
// that the application was received, approved or rejected; the platform
// admins that a new one waits for them.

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

// PartnerApplicationReviewData tells the platform admins that a provider
// application waits for them.
type PartnerApplicationReviewData struct {
	Common
	Reference   string
	Company     string
	Applicant   string // "Name <e-mail>"
	Volume      string // the expected monthly messages (PartnerExpectedVolume)
	UseCase     string
	SubmittedAt time.Time
	ReviewURL   string // the admin panel's providers page
}

func (PartnerApplicationReviewData) kind() Kind { return PartnerApplicationReview }

func (d PartnerApplicationReviewData) validate(v *validator) {
	v.str("Reference", d.Reference)
	v.str("Company", d.Company)
	v.str("Applicant", d.Applicant)
	switch d.Volume {
	case "lt_10k", "10k_50k", "50k_250k", "250k_1m", "gt_1m":
	default:
		v.fail("Volume is unknown")
	}
	v.time("SubmittedAt", d.SubmittedAt)
	v.url("ReviewURL", d.ReviewURL, true)
}
