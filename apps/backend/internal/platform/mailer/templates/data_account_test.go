package templates

import (
	"strings"
	"testing"
	"time"
)

// Every stage of an account deletion renders in both languages; only the
// scheduled one needs a sign-in link, and the completed one has none.
func TestAccountDeletionStages(t *testing.T) {
	r := renderer(t)
	at := time.Date(2026, 12, 8, 10, 0, 0, 0, time.UTC)
	base := AccountDeletionUpdateData{Common: Common{Name: "Ayşe"}, RequestedAt: at, ScheduledFor: at.AddDate(0, 0, 30),
		DeletedWorkspaces: "Acme Gıda", SignInURL: "https://app.messora.tech/login"}
	subjects := map[string]bool{}
	for _, stage := range []string{AccountDeletionScheduled, AccountDeletionCancelled, AccountDeletionCompleted} {
		for _, loc := range Locales {
			d := base
			d.Stage = stage
			if stage == AccountDeletionCompleted {
				d.SignInURL = ""
			}
			e, err := r.Email(AccountDeletionUpdate, loc, d)
			if err != nil {
				t.Fatalf("%s %s: %v", stage, loc, err)
			}
			checkHTML(t, e.HTML, e.Subject, e.Preheader)
			if subjects[e.Subject] {
				t.Errorf("%s %s: subject %q repeats", stage, loc, e.Subject)
			}
			subjects[e.Subject] = true
			if stage == AccountDeletionScheduled && !strings.Contains(e.Text, "https://app.messora.tech/login") {
				t.Errorf("%s %s: no sign-in link", stage, loc)
			}
		}
	}
	d := base
	d.Stage = AccountDeletionScheduled
	d.SignInURL = ""
	if _, err := r.Email(AccountDeletionUpdate, "en", d); err == nil || !strings.Contains(err.Error(), "SignInURL") {
		t.Fatalf("scheduled without a link: %v", err)
	}
	d.Stage, d.SignInURL = AccountDeletionCompleted, "https://app.messora.tech/login"
	if _, err := r.Email(AccountDeletionUpdate, "en", d); err == nil {
		t.Fatal("completed with a link")
	}
	d.Stage = "unknown"
	if _, err := r.Email(AccountDeletionUpdate, "en", d); err == nil {
		t.Fatal("unknown stage rendered")
	}
}
