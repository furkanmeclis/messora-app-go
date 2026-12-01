package templates

import (
	"strings"
	"testing"
	"time"
)

// Every stage of the provider application e-mail renders in both
// languages with the reference; a rejection carries its reason, an
// approval into an existing workspace its link.
func TestPartnerApplicationUpdate(t *testing.T) {
	r := renderer(t)
	ws := "https://app.messora.tech/w/easytrade"
	cases := []PartnerApplicationUpdateData{
		{Stage: PartnerApplicationReceived},
		{Stage: PartnerApplicationApproved, Invited: true, DocsURL: "https://docs.messora.tech"},
		{Stage: PartnerApplicationApproved, WorkspaceURL: ws},
		{Stage: PartnerApplicationRejected, Reason: "Ticari unvan doğrulanamadı"},
	}
	for _, d := range cases {
		d.Common, d.Reference, d.Company = Common{Name: "Ayşe"}, "PA-7K2M9QXD", "EasyTrade"
		for _, loc := range Locales {
			e, err := r.Email(PartnerApplicationUpdate, loc, d)
			if err != nil {
				t.Fatalf("%s %s: %v", d.Stage, loc, err)
			}
			checkHTML(t, e.HTML, e.Subject, e.Preheader)
			if !strings.Contains(e.Text, d.Reference) {
				t.Errorf("%s %s: no reference", d.Stage, loc)
			}
			if d.Reason != "" && !strings.Contains(e.Text, d.Reason) {
				t.Errorf("%s %s: no reason", d.Stage, loc)
			}
			if d.WorkspaceURL != "" && (!strings.Contains(e.Text, ws) || !strings.Contains(e.HTML, ws)) {
				t.Errorf("%s %s: no workspace link", d.Stage, loc)
			}
		}
	}
	bad := []PartnerApplicationUpdateData{
		{Stage: PartnerApplicationReceived, Company: "EasyTrade"},
		{Stage: PartnerApplicationRejected, Reference: "PA-7K2M9QXD", Company: "EasyTrade"},
		{Stage: "teleported", Reference: "PA-7K2M9QXD", Company: "EasyTrade"},
	}
	for _, d := range bad {
		if _, err := r.Email(PartnerApplicationUpdate, "en", d); err == nil {
			t.Errorf("%+v accepted", d)
		}
	}
}

func TestPartnerApplicationReview(t *testing.T) {
	r := renderer(t)
	d := PartnerApplicationReviewData{Common: Common{Name: "Deniz"}, Reference: "PA-7K2M9QXD", Company: "EasyTrade",
		Applicant: "Ayşe <ayse@easytrade.com.tr>", Volume: "gt_1m", UseCase: "Reminders", SubmittedAt: time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC),
		ReviewURL: "https://admin.messora.tech/providers"}
	want := map[string]string{"tr": "1.000.000'dan fazla", "en": "Over 1,000,000"}
	for _, loc := range Locales {
		e, err := r.Email(PartnerApplicationReview, loc, d)
		if err != nil {
			t.Fatal(err)
		}
		checkHTML(t, e.HTML, e.Subject, e.Preheader)
		if !strings.Contains(e.Text, want[loc]) || !strings.Contains(e.Text, d.ReviewURL) {
			t.Errorf("%s:\n%s", loc, e.Text)
		}
	}
	d.Volume = "lots"
	if _, err := r.Email(PartnerApplicationReview, "en", d); err == nil {
		t.Error("unknown volume accepted")
	}
}
