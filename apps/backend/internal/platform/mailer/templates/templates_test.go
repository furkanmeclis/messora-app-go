package templates

import (
	"bytes"
	"errors"
	"flag"
	"net/mail"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"
)

var update = flag.Bool("update", false, "rewrite the golden files in testdata/")

func renderer(t *testing.T) *Renderer {
	t.Helper()
	r, err := New(DefaultBrand())
	if err != nil {
		t.Fatal(err)
	}
	return r
}

// TestGolden pins subject, preheader and text body of every kind × locale.
// Regenerate with: go test ./internal/platform/mailer/templates -update
func TestGolden(t *testing.T) {
	r := renderer(t)
	for _, k := range Kinds() {
		for _, loc := range LocalesOf(k) {
			t.Run(string(k)+"."+loc, func(t *testing.T) {
				e, err := r.Email(k, loc, Sample(k, loc))
				if err != nil {
					t.Fatal(err)
				}
				checkHTML(t, e.HTML, e.Subject, e.Preheader)
				got := "Subject: " + e.Subject + "\nPreheader: " + e.Preheader + "\n\n" + e.Text
				path := filepath.Join("testdata", string(k)+"."+loc+".golden")
				if *update {
					if err := os.MkdirAll("testdata", 0o750); err != nil {
						t.Fatal(err)
					}
					if err := os.WriteFile(path, []byte(got), 0o600); err != nil {
						t.Fatal(err)
					}
					return
				}
				want, err := os.ReadFile(path)
				if err != nil {
					t.Fatalf("%v (run with -update to create)", err)
				}
				if got != string(want) {
					t.Errorf("%s is stale (run with -update after reviewing):\n--- got\n%s\n--- want\n%s", path, got, want)
				}
			})
		}
	}
}

var (
	reTag   = regexp.MustCompile(`(?is)<(a|img|link|script|iframe|form|object|embed)\b[^>]*>`)
	reHref  = regexp.MustCompile(`(?i)\bhref="([^"]*)"`)
	reAlt   = regexp.MustCompile(`(?i)\balt="[^"]+"`)
	reTable = regexp.MustCompile(`<table[^>]*>`)
)

// checkHTML enforces the e-mail client rules from docs/EMAIL.md.
func checkHTML(t *testing.T, html, subject, preheader string) {
	t.Helper()
	if preheader == "" || !strings.Contains(html, `<div style="display:none;`) {
		t.Error("preheader missing")
	}
	if len(html) > 100*1024 {
		t.Errorf("html is %d bytes; Gmail clips above ~102 KB", len(html))
	}
	lower := strings.ToLower(html)
	for _, bad := range []string{"@import", "<link", "<script", "javascript:", "http://", "<svg", "zgotmpl"} {
		if strings.Contains(lower, bad) {
			t.Errorf("html contains %q", bad)
		}
	}
	for _, must := range []string{`<meta name="color-scheme" content="light dark">`, "prefers-color-scheme: dark", `role="presentation"`, "max-width:600px"} {
		if !strings.Contains(html, must) {
			t.Errorf("html lacks %q", must)
		}
	}
	if !strings.Contains(html, "<title>") || !strings.Contains(html, "<html lang=") {
		t.Error("title and lang required")
	}
	if subject == "" {
		t.Error("empty subject")
	}
	links := 0
	for _, tag := range reTag.FindAllStringSubmatch(html, -1) {
		switch strings.ToLower(tag[1]) {
		case "a":
			links++
			h := reHref.FindStringSubmatch(tag[0])
			if h == nil || !strings.HasPrefix(h[1], "https://") {
				t.Errorf("link without https href: %s", tag[0])
			}
		case "img":
			if !reAlt.MatchString(tag[0]) {
				t.Errorf("img without alt: %s", tag[0])
			}
		default:
			t.Errorf("forbidden tag: %s", tag[0])
		}
	}
	if links == 0 {
		t.Error("no links (support link at least)")
	}
	for _, tbl := range reTable.FindAllString(html, -1) {
		if !strings.Contains(tbl, `role="presentation"`) {
			t.Errorf("layout table without role=presentation: %s", tbl)
		}
	}
	checkDarkMode(t, html)
}

var (
	reStyled   = regexp.MustCompile(`<[a-zA-Z0-9]+\b[^>]*\bstyle="([^"]*)"[^>]*>`)
	reColor    = regexp.MustCompile(`(?:^|;)\s*(?:background-)?color:`)
	reBgcolor  = regexp.MustCompile(`\bbgcolor="`)
	reThemeCls = regexp.MustCompile(`\bclass="[^"]*\bm-[a-z]+`)
)

// checkDarkMode: Apple Mail and Outlook.com darken the white card but keep
// inline text colours, so every element that sets a colour inline must be
// re-themed by a class in the dark-mode block.
func checkDarkMode(t *testing.T, html string) {
	t.Helper()
	for _, must := range []string{
		"@media (prefers-color-scheme: dark)",
		`<meta name="supported-color-schemes" content="light dark">`,
		"[data-ogsc] .m-text", "[data-ogsb] .m-card",
		"a[x-apple-data-detectors]",
	} {
		if !strings.Contains(html, must) {
			t.Errorf("dark mode / auto-link handling lacks %q", must)
		}
	}
	for _, cls := range []string{".m-bg", ".m-card", ".m-text", ".m-muted", ".m-box", ".m-note", ".m-link", ".m-btn", ".m-mint", ".m-logo-dark"} {
		if !strings.Contains(html, "  "+cls) && !strings.Contains(html, ", "+cls) {
			t.Errorf("dark theme has no rule for %s", cls)
		}
	}
	tags := reStyled.FindAllStringSubmatch(html, -1)
	if len(tags) == 0 {
		t.Fatal("no styled elements found")
	}
	for _, m := range tags {
		if (reColor.MatchString(m[1]) || reBgcolor.MatchString(m[0])) && !reThemeCls.MatchString(m[0]) {
			t.Errorf("inline colour without a theming class: %.160s", m[0])
		}
	}
}

// Every kind has a subject of its own in each of its languages (no copy of
// the English one), and only the platform team's mail stays Turkish and
// English.
func TestEveryKindInItsLocales(t *testing.T) {
	r := renderer(t)
	for _, k := range Kinds() {
		subjects := map[string]string{}
		for _, loc := range LocalesOf(k) {
			e, err := r.Email(k, loc, Sample(k, "en"))
			if err != nil {
				t.Fatalf("%s/%s: %v", loc, k, err)
			}
			if !strings.Contains(e.HTML, `<html lang="`+loc+`"`) {
				t.Errorf("%s/%s: wrong language attribute", loc, k)
			}
			// A notification and a reply have the subject of what they are about.
			if other, ok := subjects[e.Subject]; ok && k != Notification && k != SupportEmailReply {
				t.Errorf("%s: %s and %s subjects are identical (%q)", k, loc, other, e.Subject)
			}
			subjects[e.Subject] = loc
			if loc == "en" {
				continue
			}
			for _, left := range []string{"You're", "you're", "Your ", "Questions?", " the ", "Hi Ayşe"} {
				if text := strings.ReplaceAll(e.Text, Sample(SupportReply, "en").(SupportReplyData).Excerpt, ""); k != SupportEmailReply && strings.Contains(text, left) && k != SupportNewTicket && k != DataRequestReview {
					t.Errorf("%s/%s: %q is left in English", loc, k, left)
				}
			}
		}
	}
	for _, k := range Kinds() {
		if n := len(LocalesOf(k)); internal[k] != (n == 2) || !internal[k] && n != 6 {
			t.Errorf("%s: %d languages", k, n)
		}
	}
}

func TestLocaleFallback(t *testing.T) {
	for in, want := range map[string]string{"tr": "tr", "tr-TR": "tr", "TR_tr": "tr", "tr,en;q=0.8": "tr", "en-GB": "en",
		"de": "de", "de-AT": "de", "fr_FR": "fr", "IT": "it", "es-419": "es", "ja": "en", "": "en"} {
		if got := Locale(in); got != want {
			t.Errorf("Locale(%q) = %q, want %q", in, got, want)
		}
	}
	r := renderer(t)
	// An unknown language, and mail that the platform's team gets, fall back.
	for k, tag := range map[Kind]string{Welcome: "ja", OpsAlert: "de-DE"} {
		en, _, _, _ := r.Render(k, "en", Sample(k, "en"))
		got, _, _, err := r.Render(k, tag, Sample(k, "en"))
		if err != nil || got != en {
			t.Errorf("%s in %s must fall back to en: %q %v", k, tag, got, err)
		}
	}
}

// The invitation says what a built-in role may do, and nothing about a
// custom one.
func TestInvitationRole(t *testing.T) {
	r := renderer(t)
	for _, loc := range Locales {
		seen := map[string]bool{}
		for _, role := range []string{"owner", "admin", "manager", "agent", ""} {
			d := Sample(Invitation, loc).(InvitationData)
			d.RoleKey = role
			e, err := r.Email(Invitation, loc, d)
			if err != nil {
				t.Fatal(err)
			}
			if seen[e.Text] {
				t.Errorf("%s: %q reads like another role", loc, role)
			}
			seen[e.Text] = true
		}
	}
}

func TestMissingFields(t *testing.T) {
	r := renderer(t)
	cases := []struct {
		kind Kind
		data Data
		want []string
	}{
		{VerifyEmail, VerifyEmailData{}, []string{"missing VerifyURL", "missing ExpiresIn"}},
		{PasswordReset, PasswordResetData{ResetURL: "http://insecure.example.com/r", ExpiresIn: time.Hour}, []string{"ResetURL must be an absolute https URL"}},
		{PasswordChanged, PasswordChangedData{}, []string{"missing ChangedAt", "missing SecureURL"}},
		{Invitation, InvitationData{AcceptURL: "/relative", ExpiresIn: time.Hour}, []string{"missing InviterName", "missing WorkspaceName", "missing Role", "AcceptURL must be an absolute https URL"}},
		{Welcome, WelcomeData{DashboardURL: "https://a.example.com"}, []string{"missing ConnectWhatsAppURL", "missing ImportContactsURL", "missing NewCampaignURL"}},
		{LoginAlert, LoginAlertData{At: time.Now(), SecureURL: "javascript:alert(1)"}, []string{"missing IP", "SecureURL must be an absolute https URL"}},
		{TwoFactorCode, TwoFactorCodeData{Code: " "}, []string{"missing Code", "missing ExpiresIn", "missing At", "missing SecureURL"}},
		{EmailChangeConfirm, EmailChangeConfirmData{}, []string{"missing NewEmail", "missing ConfirmURL"}},
		{InvoiceIssued, InvoiceIssuedData{InvoiceNo: "1", Amount: Money{Minor: 100, Currency: "try"}, Bank: &BankTransfer{}}, []string{"Amount.Currency", "missing DueDate", "missing Bank.IBAN", "missing Bank.Reference", "missing InvoiceURL"}},
		{PaymentReminder, PaymentReminderData{InvoiceNo: "1", Amount: Money{Minor: 1, Currency: "TRY"}, DueDate: time.Now(), Overdue: true, PayURL: "https://a.example.com"}, []string{"missing GraceEndsAt"}},
		{PaymentReceived, PaymentReceivedData{}, []string{"missing InvoiceNo", "missing Amount.Minor", "missing PaidAt"}},
		{SubscriptionSuspended, SubscriptionSuspendedData{}, []string{"missing SuspendedAt", "missing BillingURL"}},
		{CreditLow, CreditLowData{CreditType: "sms", Balance: -1}, []string{"CreditType", "Balance", "missing Threshold", "missing TopUpURL"}},
		{ChannelAttention, ChannelAttentionData{ManageURL: "http://a.example.com"}, []string{"missing AccountName", "missing Reason", "ManageURL must be an absolute https URL"}},
		{SMTPTest, SMTPTestData{SettingsURL: "/settings/email"}, []string{"missing SentAt", "SettingsURL must be an absolute https URL"}},
		{ExtensionPauseNotice, ExtensionPauseNoticeData{}, []string{"missing Extensions", "missing PauseAt", "missing ExtensionsURL"}},
		// Security mail must never carry an unsubscribe link.
		{TwoFactorCode, TwoFactorCodeData{Common: Common{UnsubscribeURL: "https://a.example.com/u"}, Code: "1", ExpiresIn: time.Minute}, []string{"UnsubscribeURL is not allowed"}},
		{Welcome, func() Data {
			d := Sample(Welcome, "en").(WelcomeData)
			d.TenantLogoURL = "http://cdn.example.com/logo.png"
			return d
		}(), []string{"TenantLogoURL must be an absolute https URL", "missing TenantName"}},
	}
	for _, c := range cases {
		_, _, _, err := r.Render(c.kind, "tr", c.data)
		if !errors.Is(err, ErrInvalidData) {
			t.Errorf("%s: want ErrInvalidData, got %v", c.kind, err)
			continue
		}
		for _, w := range c.want {
			if !strings.Contains(err.Error(), w) {
				t.Errorf("%s: error %q lacks %q", c.kind, err, w)
			}
		}
	}
	if _, _, _, err := r.Render(VerifyEmail, "tr", Sample(Welcome, "tr")); !errors.Is(err, ErrInvalidData) {
		t.Errorf("mismatched data type accepted: %v", err)
	}
	if _, _, _, err := r.Render(VerifyEmail, "tr", nil); !errors.Is(err, ErrInvalidData) {
		t.Errorf("nil data accepted: %v", err)
	}
}

func TestEscapesUserData(t *testing.T) {
	r := renderer(t)
	d := Sample(Invitation, "tr").(InvitationData)
	d.Name = `<script>alert("x")</script>`
	d.InviterName = `Mehmet <img src=x onerror=alert(1)>`
	d.TenantName = `Acme" onmouseover="x`
	_, text, html, err := r.Render(Invitation, "tr", d)
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"<script>", "<img src=x", `" onmouseover="`} {
		if strings.Contains(html, bad) {
			t.Errorf("unescaped %q in html", bad)
		}
	}
	if !strings.Contains(html, "&lt;script&gt;") {
		t.Error("name not escaped as text")
	}
	if !strings.Contains(text, `<script>alert("x")</script>`) {
		t.Error("text part must carry the raw value (it is plain text)")
	}
}

func TestTenantBrandingAndLogo(t *testing.T) {
	r := renderer(t)
	const light = `<img src="https://messora.tech/email/logo-light@2x.png" width="150" height="31" alt="Messora" border="0" class="m-logo-light"`
	const dark = `src="https://messora.tech/email/logo-dark@2x.png" width="150" height="31" alt="Messora"`
	_, text, html, _ := r.Render(Invitation, "tr", Sample(Invitation, "tr"))
	if !strings.Contains(html, ">Acme Gıda</td>") || !strings.Contains(html, light) || !strings.HasPrefix(text, "Messora · Acme Gıda\n") {
		t.Error("tenant header missing")
	}
	_, text, html, _ = r.Render(VerifyEmail, "tr", Sample(VerifyEmail, "tr"))
	if !strings.Contains(html, light) || !strings.Contains(html, dark) || !strings.Contains(html, `class="m-logo-dark" style="display:none;mso-hide:all;`) || !strings.HasPrefix(text, "Messora\n") {
		t.Error("platform mail must show the Messora logo, light by default with the dark one hidden")
	}
	d := Sample(Invitation, "en").(InvitationData)
	d.TenantLogoURL = "https://cdn.example.com/acme.png"
	_, _, html, _ = r.Render(Invitation, "en", d)
	if !strings.Contains(html, `src="https://cdn.example.com/acme.png"`) || !strings.Contains(html, `alt="Acme Gıda"`) {
		t.Error("tenant logo missing")
	}

	b := DefaultBrand()
	b.AssetBaseURL = "https://assets.messora.tech/"
	rb, err := New(b)
	if err != nil {
		t.Fatal(err)
	}
	_, _, html, _ = rb.Render(VerifyEmail, "en", Sample(VerifyEmail, "en"))
	if !strings.Contains(html, `src="https://assets.messora.tech/email/logo-light@2x.png"`) || !strings.Contains(html, `src="https://assets.messora.tech/email/logo-dark@2x.png"`) {
		t.Error("logo from AssetBaseURL missing")
	}
	b.AssetBaseURL = ""
	if rb, err = New(b); err != nil || rb.brand.AssetBaseURL != DefaultAssetBaseURL {
		t.Errorf("an empty AssetBaseURL must default to %s: %v", DefaultAssetBaseURL, err)
	}
	b.AssetBaseURL = "http://assets.example.com"
	if _, err := New(b); err == nil {
		t.Error("http asset base accepted")
	}
}

func TestUnsubscribeOnlyWhereRelevant(t *testing.T) {
	r := renderer(t)
	m, err := r.Message("Ayşe <ayse@example.com>", CreditLow, "tr", Sample(CreditLow, "tr"))
	if err != nil {
		t.Fatal(err)
	}
	if m.ListUnsubscribe == "" || !strings.Contains(m.HTML, "Bu bildirimleri kapat") || !strings.Contains(m.Body, "Bu bildirimleri kapat:") {
		t.Error("credit_low must carry the unsubscribe link and header")
	}
	if m.To != "Ayşe <ayse@example.com>" || m.Subject == "" || m.Body == "" {
		t.Errorf("message: %+v", m)
	}
	m, _ = r.Message("a@example.com", PasswordReset, "tr", Sample(PasswordReset, "tr"))
	if m.ListUnsubscribe != "" || strings.Contains(m.HTML, "Bu bildirimleri kapat") {
		t.Error("security mail must not offer unsubscribe")
	}
}

func TestFormatting(t *testing.T) {
	tr, en := funcs("tr"), funcs("en")
	dur := func(f map[string]any, d time.Duration) string { return f["dur"].(func(time.Duration) string)(d) }
	money := func(f map[string]any, m Money) string { return f["money"].(func(Money) string)(m) }
	span := func(f map[string]any, a, b time.Time) string {
		return f["span"].(func(time.Time, time.Time) string)(a, b)
	}
	date := func(loc string, d time.Time) string { return funcs(loc)["date"].(func(time.Time) string)(d) }
	day := func(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }
	for _, c := range []struct{ got, want string }{
		{dur(tr, 30*time.Minute), "30 dakika"},
		{dur(tr, 90*time.Minute), "1 saat 30 dakika"},
		{dur(en, 90*time.Minute), "1 hour and 30 minutes"},
		{dur(en, time.Hour), "1 hour"},
		{dur(en, 7*24*time.Hour), "7 days"},
		{dur(tr, 48*time.Hour), "2 gün"},
		{money(tr, Money{Minor: 123456789, Currency: "TRY"}), "1.234.567,89 ₺"},
		{money(en, Money{Minor: 123456789, Currency: "TRY"}), "₺1,234,567.89"},
		{money(en, Money{Minor: 5, Currency: "CHF"}), "0.05 CHF"},
		{tr["num"].(func(int64) string)(12500), "12.500"},
		{span(tr, day(2026, 12, 1), day(2026, 12, 31)), "1 – 31 Aralık 2026"},
		{span(en, day(2026, 11, 15), day(2026, 12, 14)), "15 November – 14 December 2026"},
		{span(en, day(2026, 12, 15), day(2027, 1, 14)), "15 December 2026 – 14 January 2027"},
		{span(tr, time.Time{}, day(2026, 1, 1)), ""},
		{tr["method"].(func(string) string)(MethodBankTransfer), "Havale / EFT"},
		{en["method"].(func(string) string)(MethodBankTransfer), "Bank transfer"},
		{en["method"].(func(string) string)("Card"), "Card"},
		{tr["iban"].(func(string) string)("tr33 0006 1005 1978 6457 8413 26"), "TR33 0006 1005 1978 6457 8413 26"},
		{dur(funcs("de"), 90*time.Minute), "1 Stunde und 30 Minuten"},
		{dur(funcs("es"), 24*time.Hour), "1 día"},
		{date("de", day(2026, 3, 2)), "2. März 2026"},
		{date("fr", day(2026, 8, 1)), "1er août 2026"},
		{date("fr", day(2026, 8, 2)), "2 août 2026"},
		{date("es", day(2026, 1, 2)), "2 de enero de 2026"},
		{funcs("it")["il"].(func(time.Time) string)(day(2026, 12, 8)), "l’8 dicembre 2026"},
		{funcs("it")["il"].(func(time.Time) string)(day(2026, 12, 9)), "il 9 dicembre 2026"},
		{span(funcs("de"), day(2026, 12, 1), day(2026, 12, 31)), "1. – 31. Dezember 2026"},
		{span(funcs("es"), day(2026, 11, 15), day(2026, 12, 14)), "15 de noviembre – 14 de diciembre de 2026"},
		{money(funcs("de"), Money{Minor: 125000, Currency: "EUR"}), "1.250,00 €"},
		{money(funcs("fr"), Money{Minor: 125000, Currency: "EUR"}), "1\u00a0250,00 €"},
		{money(funcs("es"), Money{Minor: 125000, Currency: "EUR"}), "1250,00 €"},
		{funcs("es")["num"].(func(int64) string)(12500), "12.500"},
		{funcs("de")["method"].(func(string) string)(MethodBankTransfer), "Überweisung"},
		{funcs("de")["datetime"].(func(time.Time) string)(time.Date(2026, 2, 1, 9, 5, 0, 0, time.UTC)), "1. Februar 2026 um 09:05 (UTC+00:00)"},
		{tr["datetime"].(func(time.Time) string)(time.Date(2026, 2, 1, 9, 5, 0, 0, time.FixedZone("", 3*3600))), "1 Şubat 2026, 09:05 (UTC+03:00)"},
	} {
		if c.got != c.want {
			t.Errorf("got %q, want %q", c.got, c.want)
		}
	}
}

// The rendered subject and bodies survive the real MIME encoder; this lives
// here (not in mailer) because it exercises actual template output.
func TestRenderedMessageAddresses(t *testing.T) {
	r := renderer(t)
	for _, k := range Kinds() {
		m, err := r.Message("Ayşe Yılmaz <ayse@example.com>", k, "tr", Sample(k, "tr"))
		if err != nil {
			t.Fatal(err)
		}
		if _, err := mail.ParseAddress(m.To); err != nil {
			t.Fatal(err)
		}
		if strings.ContainsAny(m.Subject, "\r\n") || !bytes.Contains([]byte(m.HTML), []byte("<!DOCTYPE html>")) {
			t.Errorf("%s: bad message", k)
		}
	}
}

// Development stacks run on http: AllowHTTP accepts http links there, the
// default renderer never does, and other schemes stay refused.
func TestAllowHTTPForDevelopmentStacks(t *testing.T) {
	r := renderer(t)
	data := PasswordResetData{ResetURL: "http://acme.messora.localhost:8090/reset-password?token=x", ExpiresIn: time.Hour}
	if _, err := r.Email(PasswordReset, "en", data); err == nil {
		t.Fatal("default renderer accepted an http link")
	}
	e, err := r.AllowHTTP().Email(PasswordReset, "en", data)
	if err != nil || !strings.Contains(e.Text, data.ResetURL) {
		t.Fatalf("AllowHTTP: %v", err)
	}
	data.ResetURL = "javascript:alert(1)"
	if _, err := r.AllowHTTP().Email(PasswordReset, "en", data); err == nil {
		t.Fatal("AllowHTTP accepted a javascript: link")
	}
	if _, err := r.Email(PasswordReset, "en", PasswordResetData{ResetURL: "https://a.example.com/r", ExpiresIn: time.Hour}); err != nil {
		t.Fatalf("the original renderer changed: %v", err)
	}
}

// Sign-up verification works by link alone: without a code the e-mail
// shows no code and its preheader mentions none.
func TestVerifyEmailWithoutCode(t *testing.T) {
	r := renderer(t)
	for _, loc := range Locales {
		m, err := r.Email(VerifyEmail, loc, VerifyEmailData{Common: Common{Name: "Ada"}, VerifyURL: "https://acme.messora.tech/verify-email?token=msv_x", ExpiresIn: 24 * time.Hour})
		if err != nil {
			t.Fatal(err)
		}
		if p := strings.ToLower(m.Preheader); strings.Contains(p, "kod") || strings.Contains(p, "code") || strings.Contains(p, "codice") || strings.Contains(p, "código") {
			t.Errorf("%s preheader mentions a code: %q", loc, m.Preheader)
		}
		if !strings.Contains(m.HTML, "verify-email?token=msv_x") || !strings.Contains(m.Text, "verify-email?token=msv_x") {
			t.Errorf("%s: link missing", loc)
		}
	}
}

// The login_alert notice also tells about a new way to sign in (a passkey
// or a linked account).
func TestLoginAlertForAddedSignInMethod(t *testing.T) {
	r := renderer(t)
	for loc, want := range map[string][2]string{
		"en": {"A new sign-in method was added to your account", "Sign-in method"},
		"tr": {"Hesabınıza yeni bir giriş yöntemi eklendi", "Giriş yöntemi"},
		"de": {"Ihrem Konto wurde eine neue Anmeldemethode hinzugefügt", "Anmeldemethode"},
	} {
		d := Sample(LoginAlert, loc).(LoginAlertData)
		d.Added = "Passkey · MacBook"
		e, err := r.Email(LoginAlert, loc, d)
		if err != nil {
			t.Fatal(err)
		}
		checkHTML(t, e.HTML, e.Subject, e.Preheader)
		if e.Subject != want[0] || !strings.Contains(e.Text, want[1]) || !strings.Contains(e.HTML, "Passkey · MacBook") {
			t.Errorf("%s: subject %q, text %q", loc, e.Subject, e.Text)
		}
	}
}

// TestPresetsAreThemed: every style preset that sets a colour carries a
// theming class, so the dark theme reaches it.
func TestPresetsAreThemed(t *testing.T) {
	for name, p := range presets {
		if reColor.MatchString(p.style) && !strings.Contains(" "+p.class, " m-") {
			t.Errorf("preset %q sets a colour but has no m-* class", name)
		}
	}
}

func TestEveryKindHasACategory(t *testing.T) {
	for _, k := range Kinds() {
		for _, loc := range LocalesOf(k) {
			if chromes[loc].Category[categories[k]] == "" {
				t.Errorf("%s: no eyebrow in %s", k, loc)
			}
		}
	}
}

var reOwnMarkup = regexp.MustCompile(`(?i)\bstyle=|\bclass=|\bbgcolor=|<table|<td|<a\s|<img|<h[1-6]|<div|<span|\{\{\s*css\b`)

// TestKindFilesUseOnlyPartials: a kind's HTML is built from the shared
// partials and {{ui}} paragraphs only; the header, hero and footer come
// from the layout, so no kind can drift from the system.
func TestKindFilesUseOnlyPartials(t *testing.T) {
	for _, k := range Kinds() {
		for _, loc := range LocalesOf(k) {
			name := "files/" + loc + "/" + string(k) + ".html"
			b, err := files.ReadFile(name)
			if err != nil {
				t.Fatal(err)
			}
			s := string(b)
			if m := reOwnMarkup.FindString(s); m != "" {
				t.Errorf("%s: own markup %q; use a partial or a {{ui}} preset", name, m)
			}
			for _, d := range []string{"layout", "header", "lockup", "hero", "footer", "button", "card", "notice"} {
				if strings.Contains(s, `define "`+d+`"`) {
					t.Errorf("%s overrides the shared partial %q", name, d)
				}
			}
		}
	}
}

// TestSharedChrome: every rendered e-mail has the shared header (Messora
// lockup), one hero title, the footer and, where it has an action, the
// Outlook-safe primary button.
func TestSharedChrome(t *testing.T) {
	r := renderer(t)
	for _, k := range Kinds() {
		for _, loc := range LocalesOf(k) {
			e, err := r.Email(k, loc, Sample(k, loc))
			if err != nil {
				t.Fatal(err)
			}
			must := []string{`class="m-header"`, `alt="Messora" border="0" class="m-logo-light"`, `class="m-logo-dark"`, `class="m-footer m-muted"`, `<h1 class="m-text"`}
			// A code, or mail to someone outside Messora (answered by e-mail): no action.
			if k != TwoFactorCode && k != SupportEmailReply && k != SupportEmailReceived {
				must = append(must, "<!--[if mso]><v:roundrect", `class="m-btn m-btn-a"`, "<!--<![endif]-->")
			}
			for _, m := range must {
				if !strings.Contains(e.HTML, m) {
					t.Errorf("%s.%s lacks %q", k, loc, m)
				}
			}
			if n := strings.Count(e.HTML, "<h1"); n != 1 {
				t.Errorf("%s.%s: %d titles, want 1", k, loc, n)
			}
		}
	}
}

// The platform admin's branding reaches every e-mail without
// parsing the templates again; empty fields keep the built-in values.
func TestWithBrand(t *testing.T) {
	r := renderer(t)
	b, err := r.WithBrand(Brand{ProductName: "Acme Mesaj", CompanyName: "Acme Ltd", SupportURL: "https://acme.example.com/help"})
	if err != nil {
		t.Fatal(err)
	}
	e, err := b.Email(PasswordReset, "en", PasswordResetData{ResetURL: "https://a.example.com/r", ExpiresIn: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Acme Ltd", "https://acme.example.com/help", r.Brand().WebsiteURL} {
		if !strings.Contains(e.Text, want) {
			t.Errorf("text lacks %q", want)
		}
	}
	if r.Brand().CompanyName == "Acme Ltd" {
		t.Error("the original renderer changed")
	}
	if _, err := r.WithBrand(Brand{SupportURL: "http://insecure.example.com"}); err == nil {
		t.Error("an http support link was accepted")
	}
	if _, err := r.WithBrand(Brand{HelpURL: "http://insecure.example.com"}); err == nil {
		t.Error("an http help link was accepted")
	}
}

// The footer links the help center in the e-mail's language;
// without one it links the support page.
func TestFooterHelpLink(t *testing.T) {
	r := renderer(t)
	data := PasswordResetData{ResetURL: "https://a.example.com/r", ExpiresIn: time.Hour}
	for loc, want := range map[string]string{"tr": "https://messora.tech/help", "en": "https://messora.tech/en/help", "de": "https://messora.tech/en/help"} {
		e, err := r.Email(PasswordReset, loc, data)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(e.Text, want) || !strings.Contains(e.HTML, `href="`+want+`"`) {
			t.Errorf("%s: footer lacks %s", loc, want)
		}
	}
	// Without a help center the support page, which every language has.
	for u, want := range map[string]string{
		"https://messora.tech":             "https://messora.tech/de",
		"https://messora.tech/contact":     "https://messora.tech/de/contact",
		"https://messora.tech/en/contact":  "https://messora.tech/en/contact",
		"https://messora.tech.example.com": "https://messora.tech.example.com",
		"https://acme.example.com/help":    "https://acme.example.com/help",
	} {
		if got := siteLink(u, "de"); got != want {
			t.Errorf("siteLink(%q) = %q, want %q", u, got, want)
		}
	}
	b, err := r.WithBrand(Brand{ProductName: "Acme", SupportURL: "https://acme.example.com/contact"})
	if err != nil {
		t.Fatal(err)
	}
	e, err := b.Email(PasswordReset, "en", data)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(e.Text, "messora.tech/en/help") || !strings.Contains(e.Text, "https://acme.example.com/contact") {
		t.Errorf("a brand without a help center: %s", e.Text)
	}
}

// The extension pause notice is written in the six panel languages, with
// the plan change and the kept time's end.
func TestExtensionPauseInSixLanguages(t *testing.T) {
	r := renderer(t)
	d := Sample(ExtensionPauseNotice, "en").(ExtensionPauseNoticeData)
	grace := d
	grace.Plan = ""
	for _, loc := range Locales {
		for _, data := range []ExtensionPauseNoticeData{d, grace} {
			e, err := r.Email(ExtensionPauseNotice, loc, data)
			if err != nil {
				t.Fatalf("%s: %v", loc, err)
			}
			checkHTML(t, e.HTML, e.Subject, e.Preheader)
			if !strings.Contains(e.HTML, `lang="`+loc+`"`) || !strings.Contains(e.Text, "Public API") || !strings.Contains(e.Text, "Webhooks") {
				t.Errorf("%s: %q", loc, e.Text)
			}
			if loc != "en" && strings.Contains(e.Text, "You're receiving") {
				t.Errorf("%s: left in English", loc)
			}
			if (data.Plan != "") != strings.Contains(e.Text, "Starter") {
				t.Errorf("%s: plan %q", loc, data.Plan)
			}
		}
	}
}
