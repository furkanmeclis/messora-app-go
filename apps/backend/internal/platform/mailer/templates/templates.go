// Package templates renders Messora's branded transactional e-mails.
//
// Every kind has a subject, a preheader, a plain-text body and an HTML body
// in every language of the panel (Locales); mail that only the platform's
// team gets is in Turkish and English. Copy lives in embedded template files
// (files/<locale>/<kind>.txt and .html); the shared design system (header,
// hero, button, cards, notices, footer) lives in files/layout.* and
// files/partials.html (see docs/EMAIL.md). HTML uses inline
// styles and table layout only, so it survives clients that strip <style>.
//
// Data is typed per kind (VerifyEmailData, InvoiceIssuedData, ...). Render
// validates the required fields and that every link is an absolute https
// URL; html/template escapes all user-supplied values.
package templates

import (
	"bytes"
	"embed"
	"errors"
	"fmt"
	htmltemplate "html/template"
	"regexp"
	"slices"
	"strings"
	"sync"
	texttemplate "text/template"

	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
)

//go:embed files
var files embed.FS

// Kind identifies a transactional e-mail.
type Kind string

// The transactional e-mails.
const (
	VerifyEmail           Kind = "verify_email"
	PasswordReset         Kind = "password_reset"
	PasswordChanged       Kind = "password_changed"
	Invitation            Kind = "invitation"
	Welcome               Kind = "welcome"
	LoginAlert            Kind = "login_alert"
	TwoFactorCode         Kind = "two_factor_code"
	EmailChangeConfirm    Kind = "email_change_confirm"
	InvoiceIssued         Kind = "invoice_issued"
	PaymentReminder       Kind = "payment_reminder"
	PaymentReceived       Kind = "payment_received"
	SubscriptionSuspended Kind = "subscription_suspended"
	CreditLow             Kind = "credit_low"
	WebhookDisabled       Kind = "webhook_disabled"
	// PlanChangeRequest tells the platform admins about a workspace's
	// request for another plan.
	PlanChangeRequest Kind = "plan_change_request"
	// ChannelAttention tells owners and admins that a WhatsApp account
	// needs attention (token or Meta problem).
	ChannelAttention Kind = "channel_attention"
	// CardPaymentFailed tells the workspace an automatic card renewal
	// charge failed.
	CardPaymentFailed Kind = "card_payment_failed"
	// SMTPTest is the test message of an SMTP server.
	SMTPTest Kind = "smtp_test"
	// SupportTicketReceived confirms a new support ticket to the person
	// who opened it.
	SupportTicketReceived Kind = "support_ticket_received"
	// SupportReply tells a ticket's creator that the support team replied
	// or changed the ticket's status.
	SupportReply Kind = "support_reply"
	// SupportNewTicket tells the platform's support team about a new (or
	// high-priority) ticket.
	SupportNewTicket Kind = "support_new_ticket"
	// SupportEmailReply is the support team's reply to the sender of an
	// e-mail ticket; SupportEmailReceived confirms such a
	// ticket to its sender.
	SupportEmailReply    Kind = "support_email_reply"
	SupportEmailReceived Kind = "support_email_received"
	// Notification is one notification e-mailed at once
	// (internal/modules/notify): what happened and a button to it.
	Notification Kind = "notification"
	// NotificationDigest gathers a person's notifications of the last
	// hour or day into one e-mail.
	NotificationDigest Kind = "notification_digest"
	// OpsAlert tells the alert recipients that something of the
	// installation needs attention; OpsRecovered that it
	// recovered.
	OpsAlert     Kind = "ops_alert"
	OpsRecovered Kind = "ops_recovered"
	// DataRequestUpdate tells the requester what happened to a company
	// data request (export, anonymization, deletion);
	// DataRequestReview asks the platform admins to approve one.
	DataRequestUpdate Kind = "data_request_update"
	DataRequestReview Kind = "data_request_review"
	// AccountDeletionUpdate tells a person what happened to the deletion
	// of their own account (scheduled, cancelled, completed).
	AccountDeletionUpdate Kind = "account_deletion_update"
	// ReferralUpdate tells a workspace's owners that a company it invited
	// signed up, or that a referral reward was granted.
	ReferralUpdate Kind = "referral_update"
	// PartnerApplicationUpdate tells a provider programme applicant that
	// the application was received, approved or rejected.
	PartnerApplicationUpdate Kind = "partner_application_update"
)

// kinds lists every kind in a stable order (preview gallery, tests).
var kinds = []Kind{
	VerifyEmail, PasswordReset, PasswordChanged, Invitation, Welcome,
	LoginAlert, TwoFactorCode, EmailChangeConfirm, InvoiceIssued,
	PaymentReminder, PaymentReceived, SubscriptionSuspended, CreditLow,
	WebhookDisabled, PlanChangeRequest, ChannelAttention, SMTPTest,
	SupportTicketReceived, SupportReply, SupportNewTicket, SupportEmailReply, SupportEmailReceived,
	WebhookDisabled, PlanChangeRequest, ChannelAttention, SMTPTest, CardPaymentFailed,
	OpsAlert, OpsRecovered, Notification, NotificationDigest,
	DataRequestUpdate, DataRequestReview, ReferralUpdate,
	PartnerApplicationUpdate, AccountDeletionUpdate, ExtensionPauseNotice,
	AccountSecurity, SubscriptionCancelled, ContractAccepted, WorkspaceDeletion,
}

// unsubscribable kinds are notifications the recipient may opt out of; only
// these may carry an UnsubscribeURL (security and billing mail may not).
var unsubscribable = map[Kind]bool{CreditLow: true, Notification: true, NotificationDigest: true}

// Kinds returns every kind in a stable order.
func Kinds() []Kind { return append([]Kind(nil), kinds...) }

// Locales are the panel's languages; anything else falls back to English.
var Locales = []string{"tr", "en", "de", "fr", "it", "es"}

// internalLocales are the languages of the mail that only the platform's
// own team gets (internal).
var internalLocales = []string{"tr", "en"}

var internal = map[Kind]bool{PlanChangeRequest: true, DataRequestReview: true, SupportNewTicket: true,
	OpsAlert: true, OpsRecovered: true}

// LocalesOf are the locales kind exists in.
func LocalesOf(kind Kind) []string {
	if internal[kind] {
		return internalLocales
	}
	return Locales
}

// Locale normalises a locale or Accept-Language style tag ("tr-TR",
// "tr_TR", "TR") to a supported locale, falling back to "en".
func Locale(tag string) string {
	tag = strings.ToLower(strings.TrimSpace(tag))
	if i := strings.IndexAny(tag, "-_,;"); i >= 0 {
		tag = tag[:i]
	}
	if slices.Contains(Locales, tag) {
		return tag
	}
	return "en"
}

// localeFor is the locale kind is written in for a reader of tag.
func localeFor(kind Kind, tag string) string {
	if l := Locale(tag); slices.Contains(LocalesOf(kind), l) {
		return l
	}
	return "en"
}

// ErrInvalidData wraps every validation failure.
var ErrInvalidData = errors.New("mail template: invalid data")

// Brand is the platform identity shown in every e-mail.
type Brand struct {
	ProductName    string // "Messora"
	CompanyName    string // legal name in the footer
	CompanyAddress string // optional postal address in the footer
	WebsiteURL     string // https
	SupportURL     string // https; the support page
	// HelpURL (https) is the footer's help link, the help center; empty
	// means SupportURL. A messora.tech address is shown in the e-mail's
	// language (siteLink).
	HelpURL string
	// AssetBaseURL (https) serves the logo images used in every header:
	// email/logo-light@2x.png and email/logo-dark@2x.png (the horizontal
	// lockup, 1020x212, shown at 150x31). Empty means DefaultAssetBaseURL.
	AssetBaseURL string
}

// DefaultAssetBaseURL serves the e-mail logos (the marketing site).
const DefaultAssetBaseURL = "https://messora.tech"

// DefaultBrand is the Messora platform brand. CompanyName is a placeholder
// until the legal entity is configured (platform settings).
func DefaultBrand() Brand {
	return Brand{
		ProductName:  "Messora",
		CompanyName:  "Messora",
		WebsiteURL:   "https://messora.tech",
		SupportURL:   "https://messora.tech/contact",
		HelpURL:      "https://messora.tech/help",
		AssetBaseURL: DefaultAssetBaseURL,
	}
}

// Renderer renders e-mails for one brand. It is safe for concurrent use.
type Renderer struct {
	brand     Brand
	allowHTTP bool
	text      map[string]*texttemplate.Template
	html      map[string]*htmltemplate.Template
}

// New parses every template for brand.
func New(brand Brand) (*Renderer, error) {
	if brand.ProductName == "" {
		brand.ProductName = "Messora"
	}
	if brand.CompanyName == "" {
		brand.CompanyName = brand.ProductName
	}
	var v validator
	v.url("Brand.WebsiteURL", brand.WebsiteURL, true)
	v.url("Brand.SupportURL", brand.SupportURL, true)
	v.url("Brand.HelpURL", brand.HelpURL, false)
	if brand.AssetBaseURL == "" {
		brand.AssetBaseURL = DefaultAssetBaseURL
	}
	v.url("Brand.AssetBaseURL", brand.AssetBaseURL, true)
	if err := v.err("brand"); err != nil {
		return nil, err
	}
	brand.AssetBaseURL = strings.TrimRight(brand.AssetBaseURL, "/")
	r := &Renderer{brand: brand, text: map[string]*texttemplate.Template{}, html: map[string]*htmltemplate.Template{}}
	for _, k := range kinds {
		for _, loc := range LocalesOf(k) {
			fm := funcs(loc)
			key := loc + "/" + string(k)
			tt, err := texttemplate.New("").Funcs(texttemplate.FuncMap(fm)).
				ParseFS(files, "files/layout.txt", "files/"+key+".txt")
			if err != nil {
				return nil, fmt.Errorf("mail template %s (text): %w", key, err)
			}
			ht, err := htmltemplate.New("").Funcs(htmltemplate.FuncMap(fm)).
				ParseFS(files, "files/layout.html", "files/partials.html", "files/"+key+".html")
			if err != nil {
				return nil, fmt.Errorf("mail template %s (html): %w", key, err)
			}
			for _, name := range []string{"subject", "preheader", "title", "reason", "content"} {
				if tt.Lookup(name) == nil {
					return nil, fmt.Errorf("mail template %s.txt: missing {{define %q}}", key, name)
				}
			}
			if ht.Lookup("content") == nil {
				return nil, fmt.Errorf("mail template %s.html: missing {{define \"content\"}}", key)
			}
			r.text[key], r.html[key] = tt, ht
		}
	}
	return r, nil
}

// AllowHTTP returns a renderer that also accepts plain http links. Only for
// development and test stacks that run without TLS (PUBLIC_APP_URL on
// http://); production e-mail links are always https.
func (r *Renderer) AllowHTTP() *Renderer {
	c := *r
	c.allowHTTP = true
	return &c
}

// Brand returns the renderer's brand.
func (r *Renderer) Brand() Brand { return r.brand }

// WithBrand returns a renderer with another brand (the platform admin's
// branding settings) and the same parsed templates. Empty fields keep the
// current brand's values (HelpURL and CompanyAddress are taken as given);
// the URLs must be https.
func (r *Renderer) WithBrand(b Brand) (*Renderer, error) {
	cur := r.brand
	set := func(dst *string, v string) {
		if v = strings.TrimSpace(v); v != "" {
			*dst = v
		}
	}
	set(&cur.ProductName, b.ProductName)
	set(&cur.CompanyName, b.CompanyName)
	cur.CompanyAddress = strings.TrimSpace(b.CompanyAddress)
	set(&cur.WebsiteURL, b.WebsiteURL)
	set(&cur.SupportURL, b.SupportURL)
	// The admin's help center, or none (the footer then links the support
	// page): a white-label brand never links Messora's help center.
	cur.HelpURL = strings.TrimSpace(b.HelpURL)
	set(&cur.AssetBaseURL, b.AssetBaseURL)
	var v validator
	v.url("Brand.WebsiteURL", cur.WebsiteURL, true)
	v.url("Brand.SupportURL", cur.SupportURL, true)
	v.url("Brand.HelpURL", cur.HelpURL, false)
	v.url("Brand.AssetBaseURL", cur.AssetBaseURL, true)
	if err := v.err("brand"); err != nil {
		return nil, err
	}
	cur.AssetBaseURL = strings.TrimRight(cur.AssetBaseURL, "/")
	c := *r
	c.brand = cur
	return &c, nil
}

var (
	defaultOnce     sync.Once
	defaultRenderer *Renderer
	errDefault      error
)

// Default returns the renderer for DefaultBrand.
func Default() (*Renderer, error) {
	defaultOnce.Do(func() { defaultRenderer, errDefault = New(DefaultBrand()) })
	return defaultRenderer, errDefault
}

// Render renders kind with the default brand.
func Render(kind Kind, locale string, data Data) (subject, text, html string, err error) {
	r, err := Default()
	if err != nil {
		return "", "", "", err
	}
	return r.Render(kind, locale, data)
}

// view is what every template sees.
type view struct {
	Brand     Brand
	L         chrome
	Locale    string
	Kind      Kind
	C         Common
	D         Data
	Subject   string
	Preheader string
	Title     string // the hero title (text template "title")
	Eyebrow   string // the category label above the title
	Reason    string
	// Greet writes the greeting; a person's own reply (support_email_reply)
	// greets in its text.
	Greet     bool
	LogoLight string // Messora lockup for light backgrounds
	LogoDark  string // the same lockup for dark mode
	// The footer's links in the e-mail's language.
	HelpURL    string
	WebsiteURL string
}

// siteURL is the marketing site: Turkish at the root, the other languages
// under /<locale>. Its help center and blog exist in Turkish and English only.
const siteURL = "https://messora.tech"

// siteLink is u in the e-mail's language when it is a page of the marketing
// site; any other address, or one that names a language already, is kept.
func siteLink(u, locale string) string {
	path, ok := strings.CutPrefix(u, siteURL)
	if !ok || locale == "tr" || path != "" && path[0] != '/' {
		return u
	}
	first, _, _ := strings.Cut(strings.TrimPrefix(path, "/"), "/")
	if slices.Contains(Locales, first) {
		return u
	}
	if first == "help" || first == "blog" {
		locale = "en"
	}
	if path == "/" {
		path = ""
	}
	return siteURL + "/" + locale + path
}

// helpLink is the footer's help link: the help center, or the support page
// without one.
func helpLink(b Brand, locale string) string {
	u := b.HelpURL
	if u == "" {
		u = b.SupportURL
	}
	return siteLink(u, locale)
}

// Email is one rendered e-mail.
type Email struct {
	Subject   string
	Preheader string // inbox preview line, already part of HTML
	Text      string
	HTML      string
	// ListUnsubscribe is the opt-out URL for the List-Unsubscribe header
	// (empty for mail that cannot be unsubscribed from).
	ListUnsubscribe string
}

// Render renders kind in locale (falling back to English) with data, which
// must be the kind's data type (e.g. VerifyEmailData for VerifyEmail).
func (r *Renderer) Render(kind Kind, locale string, data Data) (subject, text, html string, err error) {
	e, err := r.Email(kind, locale, data)
	return e.Subject, e.Text, e.HTML, err
}

// Email is Render with the preheader and unsubscribe URL as well.
func (r *Renderer) Email(kind Kind, locale string, data Data) (Email, error) {
	if data == nil {
		return Email{}, fmt.Errorf("%w: %s: no data", ErrInvalidData, kind)
	}
	if data.kind() != kind {
		return Email{}, fmt.Errorf("%w: %s: got data for %s", ErrInvalidData, kind, data.kind())
	}
	c := data.common()
	v := validator{allowHTTP: r.allowHTTP}
	c.validateCommon(&v, unsubscribable[kind])
	data.validate(&v)
	if err := v.err(string(kind)); err != nil {
		return Email{}, err
	}
	locale = localeFor(kind, locale)
	key := locale + "/" + string(kind)
	tt, ht := r.text[key], r.html[key]
	vw := view{Brand: r.brand, L: chromes[locale], Locale: locale, Kind: kind, C: c, D: data}
	vw.Eyebrow = vw.L.Category[categories[kind]]
	vw.Greet = kind != SupportEmailReply
	vw.LogoLight = r.brand.AssetBaseURL + "/email/logo-light@2x.png"
	vw.LogoDark = r.brand.AssetBaseURL + "/email/logo-dark@2x.png"
	vw.HelpURL = helpLink(r.brand, locale)
	vw.WebsiteURL = siteLink(r.brand.WebsiteURL, locale)
	exec := func(name string) (string, error) {
		var b bytes.Buffer
		if err := tt.ExecuteTemplate(&b, name, vw); err != nil {
			return "", fmt.Errorf("mail template %s: %s: %w", key, name, err)
		}
		return oneLine(b.String()), nil
	}
	var err error
	if vw.Subject, err = exec("subject"); err != nil {
		return Email{}, err
	}
	if vw.Preheader, err = exec("preheader"); err != nil {
		return Email{}, err
	}
	if vw.Title, err = exec("title"); err != nil {
		return Email{}, err
	}
	if vw.Reason, err = exec("reason"); err != nil {
		return Email{}, err
	}
	var tb, hb bytes.Buffer
	if err := tt.ExecuteTemplate(&tb, "layout", vw); err != nil {
		return Email{}, fmt.Errorf("mail template %s: text: %w", key, err)
	}
	if err := ht.ExecuteTemplate(&hb, "layout", vw); err != nil {
		return Email{}, fmt.Errorf("mail template %s: html: %w", key, err)
	}
	return Email{
		Subject: vw.Subject, Preheader: vw.Preheader,
		Text: tidyText(tb.String()), HTML: tidyHTML(hb.String()),
		ListUnsubscribe: c.UnsubscribeURL,
	}, nil
}

// Message renders kind and wraps it as a multipart mailer.Message for to.
func (r *Renderer) Message(to string, kind Kind, locale string, data Data) (mailer.Message, error) {
	e, err := r.Email(kind, locale, data)
	if err != nil {
		return mailer.Message{}, err
	}
	return mailer.Message{
		To: to, Subject: e.Subject, Body: e.Text, HTML: e.HTML,
		ListUnsubscribe: e.ListUnsubscribe,
	}, nil
}

var (
	spaces     = regexp.MustCompile(`\s+`)
	blankLines = regexp.MustCompile(`\n{3,}`)
	trailingWS = regexp.MustCompile(`[ \t]+\n`)
	htmlGaps   = regexp.MustCompile(`>\s*\n\s*<`)
)

func oneLine(s string) string { return strings.TrimSpace(spaces.ReplaceAllString(s, " ")) }

// tidyText trims trailing blanks and collapses runs of empty lines left by
// template actions.
func tidyText(s string) string {
	s = trailingWS.ReplaceAllString(s, "\n")
	s = blankLines.ReplaceAllString(s, "\n\n")
	return strings.TrimSpace(s) + "\n"
}

// tidyHTML drops the indentation between tags (smaller messages, and Gmail
// clips anything above ~102 KB). Only whitespace containing a newline that sits
// between two tags is removed, so text content keeps its spaces.
func tidyHTML(s string) string {
	return strings.TrimSpace(htmlGaps.ReplaceAllString(s, "><")) + "\n"
}
