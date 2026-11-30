package templates

import "time"

// Company data requests (internal/modules/privacy): what happened to a
// request, e-mailed to the person who made it. No e-mail ever carries an
// export's password or file; they are in the panel only.

// Stages of DataRequestUpdateData.
const (
	DataRequestReceived   = "received"     // waits for the platform's approval
	DataRequestApproved   = "approved"     // an export that starts now
	DataRequestRejected   = "rejected"     // with the platform's reason
	DataRequestReady      = "export_ready" // the export can be downloaded
	DataRequestCoolingOff = "cooling_off"  // approved, cancellable until RunAfter
	DataRequestCancelled  = "cancelled"
	DataRequestCompleted  = "completed" // anonymized or deleted
	DataRequestFailed     = "failed"
)

// Kinds of a data request.
const (
	DataExport    = "export"
	DataAnonymize = "anonymize"
	DataDelete    = "delete"
)

// DataRequestUpdateData is the payload of a data request's update.
type DataRequestUpdateData struct {
	Common
	// Stage is one of the DataRequest* stages.
	Stage string
	// Kind is DataExport, DataAnonymize or DataDelete.
	Kind        string
	RequestedAt time.Time
	// DueAt is the legal answer deadline (received).
	DueAt time.Time
	// RunAfter is the end of the cooling-off period (cooling_off).
	RunAfter time.Time
	// ExpiresAt is the end of the export's download link (export_ready).
	ExpiresAt time.Time
	// Reason is the platform's reason (rejected) or note (optional).
	Reason string
	// PanelURL opens the workspace's data requests page; empty once the
	// workspace's data is gone (completed anonymization or deletion).
	PanelURL string
}

func (DataRequestUpdateData) kind() Kind { return DataRequestUpdate }

func (d DataRequestUpdateData) validate(v *validator) {
	switch d.Kind {
	case DataExport, DataAnonymize, DataDelete:
	default:
		v.fail("Kind must be export, anonymize or delete")
	}
	v.time("RequestedAt", d.RequestedAt)
	panel := true
	switch d.Stage {
	case DataRequestReceived:
		v.time("DueAt", d.DueAt)
	case DataRequestApproved, DataRequestCancelled, DataRequestFailed:
	case DataRequestRejected:
		v.str("Reason", d.Reason)
	case DataRequestReady:
		v.time("ExpiresAt", d.ExpiresAt)
	case DataRequestCoolingOff:
		v.time("RunAfter", d.RunAfter)
	case DataRequestCompleted:
		panel = d.Kind == DataExport
	default:
		v.fail("Stage is unknown")
	}
	v.url("PanelURL", d.PanelURL, panel)
}

// DataRequestReviewData tells the platform admins that a company's data
// request waits for their approval.
type DataRequestReviewData struct {
	Common
	Workspace   string
	Kind        string // DataExport, DataAnonymize or DataDelete
	RequestedBy string // "Name <e-mail>"
	RequestedAt time.Time
	DueAt       time.Time
	Note        string // optional
	ReviewURL   string // the admin panel's data requests page
}

func (DataRequestReviewData) kind() Kind { return DataRequestReview }

func (d DataRequestReviewData) validate(v *validator) {
	v.str("Workspace", d.Workspace)
	switch d.Kind {
	case DataExport, DataAnonymize, DataDelete:
	default:
		v.fail("Kind must be export, anonymize or delete")
	}
	v.str("RequestedBy", d.RequestedBy)
	v.time("RequestedAt", d.RequestedAt)
	v.time("DueAt", d.DueAt)
	v.url("ReviewURL", d.ReviewURL, true)
}
