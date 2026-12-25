package support

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func TestNumber(t *testing.T) {
	for n, want := range map[int64]string{1: "MSR-T-000001", 123: "MSR-T-000123", 1234567: "MSR-T-1234567"} {
		if got := Number(n); got != want {
			t.Errorf("Number(%d) = %s, want %s", n, got, want)
		}
	}
}

func TestDueDatesAndSLA(t *testing.T) {
	st := DefaultSettings()
	created := time.Date(2026, 11, 29, 9, 0, 0, 0, time.UTC)
	first, res := dueDates(st, "bug", "high", created)
	if !first.Equal(created.Add(4*time.Hour)) || !res.Equal(created.Add(24*time.Hour)) {
		t.Fatalf("high: %v %v", first, res)
	}
	first, res = dueDates(st, "bug", "low", created)
	if !first.Equal(created.Add(48*time.Hour)) || !res.Equal(created.Add(168*time.Hour)) {
		t.Fatalf("low: %v %v", first, res)
	}
	span := 4 * time.Hour
	due := created.Add(span)
	cases := []struct {
		name string
		done *time.Time
		now  time.Time
		want api.SupportSLAStateState
	}{
		{"running", nil, created.Add(time.Hour), api.SupportSLAStateStateRunning},
		{"due soon", nil, created.Add(3*time.Hour + 30*time.Minute), api.SupportSLAStateStateDueSoon},
		{"breached", nil, created.Add(5 * time.Hour), api.SupportSLAStateStateBreached},
		{"met", ptr(created.Add(2 * time.Hour)), created.Add(9 * time.Hour), api.SupportSLAStateStateMet},
		{"missed", ptr(created.Add(6 * time.Hour)), created.Add(9 * time.Hour), api.SupportSLAStateStateMissed},
	}
	for _, c := range cases {
		if got := slaState(&due, c.done, span, c.now).State; got != c.want {
			t.Errorf("%s: %s, want %s", c.name, got, c.want)
		}
	}
	if got := slaState(nil, nil, span, created).State; got != api.SupportSLAStateStateNone {
		t.Errorf("no due time: %s", got)
	}
	// A closed ticket meets the resolution timer at its closing time.
	closed := created.Add(2 * time.Hour)
	tk := db.SupportTicket{Priority: "high", FirstResponseDueAt: &due, ResolutionDueAt: ptr(created.Add(24 * time.Hour)), ClosedAt: &closed}
	if s := sla(st, tk, created.Add(48*time.Hour)); s.Resolution.State != api.SupportSLAStateStateMet || s.FirstResponse.State != api.SupportSLAStateStateBreached {
		t.Fatalf("sla of a closed ticket: %+v", s)
	}
}

func TestValidateSettings(t *testing.T) {
	ok := DefaultSettings()
	ok.Notify.Recipients = []api.Email{" Support@Messora.Tech ", "support@messora.tech"}
	ok.Attachments.AllowedTypes = []string{"IMAGE/*", "image/*", "application/pdf"}
	if err := validateSettings(&ok); err != nil {
		t.Fatal(err)
	}
	if len(ok.Notify.Recipients) != 1 || ok.Notify.Recipients[0] != "support@messora.tech" || len(ok.Attachments.AllowedTypes) != 2 {
		t.Fatalf("normalised: %v %v", ok.Notify.Recipients, ok.Attachments.AllowedTypes)
	}
	bad := []func(s *api.SupportSettings){
		func(s *api.SupportSettings) { s.Categories[1].Key = s.Categories[0].Key },
		func(s *api.SupportSettings) { s.Categories[0].Key = "Bad Key" },
		func(s *api.SupportSettings) { s.Categories[0].LabelEn = " " },
		func(s *api.SupportSettings) {
			for i := range s.Categories {
				s.Categories[i].Active = false
			}
		},
		func(s *api.SupportSettings) { s.Sla.High.ResolutionHours = 1 },
		func(s *api.SupportSettings) { s.AutoCloseDays = 91 },
		func(s *api.SupportSettings) { s.Attachments.MaxBytes = 30 << 20 },
		func(s *api.SupportSettings) { s.Attachments.AllowedTypes = []string{"image/svg+xml"} },
		func(s *api.SupportSettings) { s.Notify.NewTickets = "sometimes" },
		func(s *api.SupportSettings) { s.Notify.Recipients = []api.Email{"not an address"} },
	}
	for i, f := range bad {
		s := DefaultSettings()
		f(&s)
		if validateSettings(&s) == nil {
			t.Errorf("case %d accepted", i)
		}
	}
}

func TestAttachmentTypes(t *testing.T) {
	png := []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
	if got := detectType(png, "application/pdf"); got != "image/png" {
		t.Fatalf("sniffed type wins: %s", got)
	}
	if got := detectType([]byte("a,b\n1,2\n"), "text/csv"); got != "text/csv" {
		t.Fatalf("csv: %s", got)
	}
	if got := detectType([]byte("<html><script>alert(1)</script>"), "image/png"); got != "text/html" {
		t.Fatalf("html in disguise: %s", got)
	}
	list := []string{"image/*", "application/pdf"}
	for ct, want := range map[string]bool{"image/png": true, "image/webp": true, "application/pdf": true, "text/html": false,
		"image/svg+xml": false, "application/zip": false, "": false} {
		if allowedType(ct, list) != want {
			t.Errorf("allowedType(%q) != %v", ct, want)
		}
	}
	for in, want := range map[string]string{"../../etc/passwd": "passwd", `C:\Users\a\shot.png`: "shot.png", "": "file", "a\x00b\".txt": "ab.txt"} {
		if got := cleanFilename(in); got != want {
			t.Errorf("cleanFilename(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestBrowserOS(t *testing.T) {
	cases := map[string][2]string{
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36":                   {"Chrome 142", "macOS"},
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0":           {"Edge 142", "Windows"},
		"Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0":                                                                  {"Firefox 145", "Linux"},
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1": {"Safari 18", "iOS"},
		"": {"", ""},
	}
	for ua, want := range cases {
		b, o := browserOS(ua)
		if b != want[0] || o != want[1] {
			t.Errorf("%q → %q %q, want %v", ua, b, o, want)
		}
	}
}

func TestExcerpt(t *testing.T) {
	if got := excerpt("## Merhaba\n\n**Sorun** `çözüldü`.\r\n", 100); got != "Merhaba Sorun çözüldü." {
		t.Fatalf("excerpt: %q", got)
	}
	if got := excerpt("abcdefghij", 4); got != "abcd…" {
		t.Fatalf("clipped: %q", got)
	}
}

// An AI client (a connected app or the assistant) reads no member's e-mail
// in a ticket, and the support team's replies are Messora's; the panel's
// view is built before and keeps everything.
func TestTicketsForAIClients(t *testing.T) {
	mail := "ayse@example.com"
	agent := uuid.New()
	v := api.SupportTicket{CreatedBy: &api.SupportPerson{Id: uuid.New(), Name: "Ayşe", Email: &mail},
		Context: map[string]string{"user_email": mail, "browser": "Safari"}}
	panel := *v.CreatedBy
	hideFromAIClient(&v)
	if v.CreatedBy.Email != nil || v.Context["user_email"] != "" || v.Context["browser"] != "Safari" || v.CreatedBy.Name != "Ayşe" {
		t.Errorf("ticket: %+v %v", v.CreatedBy, v.Context)
	}
	if panel.Email == nil {
		t.Error("the panel's creator lost the e-mail")
	}
	msgs := []api.SupportMessage{
		{AuthorKind: api.SupportMessageAuthorKindSupport, Author: &api.SupportPerson{Id: agent, Name: "Destek Ali", Email: &mail}},
		{AuthorKind: api.SupportMessageAuthorKindCustomer, Author: &api.SupportPerson{Id: uuid.New(), Name: "Ayşe", Email: &mail}},
		{AuthorKind: api.SupportMessageAuthorKindSystem},
		{AuthorKind: api.SupportMessageAuthorKindSystem, Author: &api.SupportPerson{Id: agent, Name: "Destek Ali"}},
	}
	supportTeamForAIClient(msgs)
	if a := msgs[0].Author; a.Name != "Messora" || a.Id != uuid.Nil || a.Email != nil {
		t.Errorf("support reply: %+v", a)
	}
	if a := msgs[1].Author; a.Name != "Ayşe" || a.Email != nil {
		t.Errorf("member reply: %+v", a)
	}
	if msgs[2].Author != nil || msgs[3].Author != nil {
		t.Errorf("system: %+v %+v", msgs[2].Author, msgs[3].Author)
	}
	for _, p := range []*principal.Principal{{MCP: &principal.MCP{}}, {Assistant: &principal.Assistant{}}} {
		if !aiClient(p) {
			t.Errorf("not an AI client: %+v", p)
		}
	}
	if aiClient(&principal.Principal{}) {
		t.Error("the panel is an AI client")
	}
}

// A new priority moves the running timers only: one that was answered or
// missed keeps its due time.
func TestMovedDueDates(t *testing.T) {
	st := DefaultSettings()
	created := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	first, resolution := dueDates(st, "", "low", created)
	cur := db.SupportTicket{CreatedAt: created, FirstResponseDueAt: &first, ResolutionDueAt: &resolution}
	wantFirst, wantResolution := dueDates(st, "", "urgent", created)

	f, r := movedDueDates(st, "", "urgent", cur, created.Add(time.Minute))
	if !f.Equal(wantFirst) || !r.Equal(wantResolution) {
		t.Fatalf("running timers did not move: %v %v", f, r)
	}
	answered := created.Add(time.Minute)
	cur.FirstRespondedAt = &answered
	if f, _ = movedDueDates(st, "", "urgent", cur, created.Add(time.Hour)); !f.Equal(first) {
		t.Fatalf("an answered timer moved to %v", f)
	}
	if f, r = movedDueDates(st, "", "urgent", cur, resolution.Add(time.Hour)); !f.Equal(first) || !r.Equal(resolution) {
		t.Fatalf("missed timers moved: %v %v", f, r)
	}
}
