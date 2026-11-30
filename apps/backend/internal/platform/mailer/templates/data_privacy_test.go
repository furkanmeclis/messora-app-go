package templates

import (
	"errors"
	"strings"
	"testing"
	"time"
)

// Every stage of a data request renders in both languages, and none of
// them can carry an export's password.
func TestDataRequestStages(t *testing.T) {
	r := renderer(t)
	at := time.Date(2026, 11, 30, 10, 0, 0, 0, time.UTC)
	base := DataRequestUpdateData{Common: Common{Name: "Ayşe", TenantName: "Acme"}, Kind: DataExport, RequestedAt: at,
		DueAt: at.AddDate(0, 0, 30), RunAfter: at.AddDate(0, 0, 30), ExpiresAt: at.AddDate(0, 0, 7), PanelURL: "https://acme.messora.tech/settings/privacy"}
	subjects := map[string]bool{}
	for _, stage := range []string{DataRequestReceived, DataRequestApproved, DataRequestRejected, DataRequestReady,
		DataRequestCoolingOff, DataRequestCancelled, DataRequestCompleted, DataRequestFailed} {
		for _, kind := range []string{DataExport, DataAnonymize, DataDelete} {
			for _, loc := range Locales {
				d := base
				d.Stage, d.Kind = stage, kind
				if stage == DataRequestRejected {
					d.Reason = "Ticari unvan doğrulanamadı"
				}
				e, err := r.Email(DataRequestUpdate, loc, d)
				if err != nil {
					t.Fatalf("%s %s %s: %v", stage, kind, loc, err)
				}
				checkHTML(t, e.HTML, e.Subject, e.Preheader)
				if strings.Contains(strings.ToLower(e.Text), "password:") || strings.Contains(e.Text, "şifre:") {
					t.Errorf("%s %s %s: mentions a password value", stage, kind, loc)
				}
				subjects[loc+stage+kind] = true
			}
		}
	}
	// A completed deletion needs no panel link (the workspace is gone);
	// any other stage does.
	d := base
	d.Stage, d.Kind, d.PanelURL = DataRequestCompleted, DataDelete, ""
	if _, err := r.Email(DataRequestUpdate, "tr", d); err != nil {
		t.Fatalf("completed deletion without a link: %v", err)
	}
	d.Stage = DataRequestCoolingOff
	if _, err := r.Email(DataRequestUpdate, "tr", d); !errors.Is(err, ErrInvalidData) {
		t.Fatalf("cooling-off without a link accepted: %v", err)
	}
	d = base
	d.Stage = DataRequestRejected
	if _, err := r.Email(DataRequestUpdate, "en", d); err == nil || !strings.Contains(err.Error(), "missing Reason") {
		t.Fatalf("rejection without a reason: %v", err)
	}
	d.Stage = "teleported"
	if _, err := r.Email(DataRequestUpdate, "en", d); err == nil {
		t.Fatal("unknown stage accepted")
	}
}
