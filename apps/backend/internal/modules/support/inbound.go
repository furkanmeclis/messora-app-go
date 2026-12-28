package support

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Inbound e-mail (docs/SUPPORT.md "Inbound e-mail"): Resend
// receives the mail of the base domain (MX → Resend) and posts
// email.received to InboundPath on the webhook host. Each e-mail becomes
// a ticket of the platform's support inbox, or a reply on the ticket whose
// thread it answers. There are no mailboxes: merhaba@, kvkk@ … are only
// addresses mapped to support categories in the settings.

// InboundPath is Resend's webhook address (hooks.<base>).
const InboundPath = "/webhooks/resend/inbound"

// InboundEvents are the webhook events to select in Resend.
var InboundEvents = []string{"email.received"}

// secretsKey is the platform setting of the sealed Resend secrets.
const secretsKey = "support_inbound_secrets"

const (
	adSigning = "platform:support.inbound.signing_secret"
	adAPIKey  = "platform:support.inbound.api_key"
)

// storedSecrets are the sealed Resend webhook signing secret and API key.
type storedSecrets struct {
	SigningSecret []byte `json:"signing_secret,omitempty"`
	APIKey        []byte `json:"api_key,omitempty"`
}

// Sealer seals and opens secrets with associated data (crypto.Sealer).
type Sealer interface {
	Seal(plaintext []byte, ad string) ([]byte, error)
	Open(data []byte, ad string) ([]byte, error)
}

func (s *Service) loadSecrets(ctx context.Context) (storedSecrets, error) {
	var v storedSecrets
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), secretsKey)
	if noRows(err) {
		return v, nil
	}
	if err != nil {
		return v, err
	}
	return v, json.Unmarshal(raw, &v)
}

func (s *Service) open(enc []byte, ad string) string {
	if len(enc) == 0 || s.o.Sealer == nil {
		return ""
	}
	b, err := s.o.Sealer.Open(enc, ad)
	if err != nil {
		return ""
	}
	return string(b)
}

// apiKey is the Resend API key: the one set for inbound e-mail, else the
// platform sender's password when it sends through smtp.resend.com.
func (s *Service) apiKey(ctx context.Context, sec storedSecrets) (string, api.SupportInboundStatusApiKeySource) {
	if k := s.open(sec.APIKey, adAPIKey); k != "" {
		return k, api.SupportInboundStatusApiKeySourceSettings
	}
	if s.o.ResendKey != nil {
		if k := s.o.ResendKey(ctx); k != "" {
			return k, api.SupportInboundStatusApiKeySourceSmtp
		}
	}
	return "", api.SupportInboundStatusApiKeySourceNone
}

// InboundStatus is the admin panel's inbound e-mail page.
func (s *Service) InboundStatus(ctx context.Context) (api.SupportInboundStatus, error) {
	if _, err := admin(ctx); err != nil {
		return api.SupportInboundStatus{}, err
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return api.SupportInboundStatus{}, err
	}
	sec, err := s.loadSecrets(ctx)
	if err != nil {
		return api.SupportInboundStatus{}, err
	}
	key, src := s.apiKey(ctx, sec)
	out := api.SupportInboundStatus{WebhookUrl: strings.TrimRight(s.o.HooksURL, "/") + InboundPath, Events: InboundEvents,
		SigningSecretSet: len(sec.SigningSecret) > 0, ApiKeySet: key != "", ApiKeySource: src, Domain: s.o.BaseDomain,
		Addresses: []string{}, Recent: []api.SupportInboundEmail{}}
	for _, a := range st.Inbound.Addresses {
		out.Addresses = append(out.Addresses, a.LocalPart+"@"+s.o.BaseDomain)
	}
	rows, err := s.q.ListSupportInboundEmails(pctx(ctx), 30)
	if err != nil {
		return out, err
	}
	for _, r := range rows {
		out.Recent = append(out.Recent, api.SupportInboundEmail{EmailId: r.EmailID, From: r.FromEmail, To: r.ToAddress,
			Subject: r.Subject, Status: api.SupportInboundEmailStatus(r.Status), Reason: r.Reason, TicketId: r.TicketID,
			ReceivedAt: r.ReceivedAt})
	}
	return out, nil
}

// SaveInboundSecrets sets or clears the signing secret and the API key.
func (s *Service) SaveInboundSecrets(ctx context.Context, in api.SupportInboundSecrets) (api.SupportInboundStatus, error) {
	if _, err := admin(ctx); err != nil {
		return api.SupportInboundStatus{}, err
	}
	if s.o.Sealer == nil {
		return api.SupportInboundStatus{}, apperr.Unavailable("SEALER_UNAVAILABLE", "Secrets cannot be stored.")
	}
	sec, err := s.loadSecrets(ctx)
	if err != nil {
		return api.SupportInboundStatus{}, err
	}
	changes := map[string]any{}
	set := func(field string, v *string, ad string, dst *[]byte, check func(string) bool, msg string) error {
		if v == nil {
			return nil
		}
		val := strings.TrimSpace(*v)
		changes[field] = map[bool]string{true: "removed", false: "set"}[val == ""]
		if val == "" {
			*dst = nil
			return nil
		}
		if !check(val) {
			return apperr.Validation(field, msg)
		}
		enc, err := s.o.Sealer.Seal([]byte(val), ad)
		if err != nil {
			return err
		}
		*dst = enc
		return nil
	}
	if err := set("signing_secret", in.SigningSecret, adSigning, &sec.SigningSecret, func(v string) bool {
		key, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(v, "whsec_"))
		return strings.HasPrefix(v, "whsec_") && err == nil && len(key) >= 16
	}, "Resend's signing secret starts with whsec_"); err != nil {
		return api.SupportInboundStatus{}, err
	}
	if err := set("api_key", in.ApiKey, adAPIKey, &sec.APIKey, func(v string) bool {
		return strings.HasPrefix(v, "re_") && !strings.ContainsAny(v, " \r\n")
	}, "A Resend API key starts with re_"); err != nil {
		return api.SupportInboundStatus{}, err
	}
	raw, _ := json.Marshal(sec) //nolint:gosec // G117: both values are sealed above
	c := pctx(ctx)
	if err := s.tx(c, func(q txq) error {
		if err := q.UpsertPlatformSetting(c, db.UpsertPlatformSettingParams{Key: secretsKey, Value: raw}); err != nil {
			return err
		}
		return audit.Record(c, q, audit.Entry{Action: "platform.support_inbound_update", EntityType: "platform_settings", Changes: changes})
	}); err != nil {
		return api.SupportInboundStatus{}, err
	}
	return s.InboundStatus(ctx)
}

// InboundHandler answers Resend's email.received webhook. It needs no
// session: the Svix signature with the stored secret authenticates it.
// 200 means "handled" (also a duplicate, a dropped mail or another event);
// 401 a bad or stale signature; 404 inbound e-mail off; 503 no secret;
// 500 an error Resend retries.
func (s *Service) InboundHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		reply := func(code int, status string) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(code)
			_, _ = fmt.Fprintf(w, `{"status":%q}`, status)
		}
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			reply(http.StatusMethodNotAllowed, "method_not_allowed")
			return
		}
		ctx := r.Context()
		st, err := s.Settings(ctx)
		if err != nil {
			reply(http.StatusInternalServerError, "error")
			return
		}
		if !st.Inbound.Enabled {
			reply(http.StatusNotFound, "disabled")
			return
		}
		sec, err := s.loadSecrets(ctx)
		if err != nil {
			reply(http.StatusInternalServerError, "error")
			return
		}
		secret := s.open(sec.SigningSecret, adSigning)
		if secret == "" {
			reply(http.StatusServiceUnavailable, "not_configured")
			return
		}
		body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
		if err != nil {
			reply(http.StatusBadRequest, "unreadable")
			return
		}
		if err := verifySvix(secret, r.Header.Get("svix-id"), r.Header.Get("svix-timestamp"), r.Header.Get("svix-signature"), body, s.now()); err != nil {
			s.o.Logger.WarnContext(ctx, "inbound e-mail webhook refused", "err", err)
			reply(http.StatusUnauthorized, "bad_signature")
			return
		}
		var ev receivedEvent
		if err := json.Unmarshal(body, &ev); err != nil {
			reply(http.StatusBadRequest, "bad_json")
			return
		}
		if ev.Type != "email.received" || ev.Data.EmailID == "" {
			reply(http.StatusOK, "ignored")
			return
		}
		status, err := s.receive(context.WithoutCancel(ctx), st, sec, ev)
		if err != nil {
			s.o.Logger.ErrorContext(ctx, "inbound e-mail", "email_id", logger.Safe(ev.Data.EmailID), "err", logger.SafeErr(err))
			reply(http.StatusInternalServerError, "error")
			return
		}
		reply(http.StatusOK, status)
	})
}

// outcome is what became of one inbound e-mail.
type outcome struct {
	status, reason string
	ticket         *uuid.UUID
	to             string
}

// receive claims an announced e-mail once and handles it. The status is
// the webhook's answer: duplicate, ticket, reply or dropped.
func (s *Service) receive(ctx context.Context, st api.SupportSettings, sec storedSecrets, ev receivedEvent) (string, error) {
	c := pctx(ctx)
	_, from := parseAddress(ev.Data.From)
	to := ""
	if len(ev.Data.To) > 0 {
		_, to = parseAddress(ev.Data.To[0])
	}
	_, err := s.q.InsertSupportInboundEmail(c, db.InsertSupportInboundEmailParams{EmailID: clip(ev.Data.EmailID, 100),
		FromEmail: clip(from, 254), ToAddress: clip(to, 254), Subject: clip(ev.Data.Subject, 300)})
	if errors.Is(err, pgx.ErrNoRows) {
		return "duplicate", nil
	}
	if err != nil {
		return "", err
	}
	out, err := s.handle(ctx, st, sec, ev)
	if err != nil {
		out = outcome{status: "failed", reason: clip(err.Error(), 300)}
	}
	if ferr := s.q.FinishSupportInboundEmail(c, db.FinishSupportInboundEmailParams{EmailID: ev.Data.EmailID, Status: out.status,
		Reason: out.reason, TicketID: out.ticket, ToAddress: clip(out.to, 254)}); ferr != nil && err == nil {
		err = ferr
	}
	return out.status, err
}

// inbound is a fetched e-mail on its way into the inbox.
type inbound struct {
	email      receivedEmail
	fromName   string
	from       string
	address    string // ours, lower case: kvkk@messora.tech
	mapping    api.SupportInboundAddress
	subject    string
	text, html string
	locale     string
	headers    map[string]string
	files      []fetched
	skipped    []map[string]string
}

type fetched struct {
	name, contentType, key string
	size                   int64
}

func dropped(reason string) outcome { return outcome{status: "dropped", reason: reason} }

// handle fetches the e-mail and turns it into a ticket or a reply.
func (s *Service) handle(ctx context.Context, st api.SupportSettings, sec storedSecrets, ev receivedEvent) (outcome, error) {
	key, _ := s.apiKey(ctx, sec)
	if key == "" {
		return outcome{}, errors.New("no Resend API key (support settings or the platform sender)")
	}
	rc := resendClient{base: s.o.ResendAPI, key: key, http: s.o.HTTPClient, allowHTTP: s.o.AllowHTTP}
	if rc.base == "" {
		rc.base = DefaultResendAPI
	}
	if rc.http == nil {
		rc.http = &http.Client{Timeout: 30 * time.Second}
	}
	e, err := rc.email(ctx, ev.Data.EmailID)
	if err != nil {
		return outcome{}, err
	}
	in := inbound{email: e, headers: map[string]string{}}
	for k, v := range e.Headers {
		in.headers[strings.ToLower(k)] = v
	}
	in.fromName, in.from = parseAddress(e.From)
	if f := in.headers["from"]; f != "" {
		if n, a := parseAddress(f); a == in.from && n != "" {
			in.fromName = n
		}
	}
	if in.from == "" {
		return dropped("no_sender"), nil
	}
	if why := autoReply(in.headers, e.From); why != "" {
		return dropped(why), nil
	}
	if spamVerdict(in.headers) {
		return dropped("spam"), nil
	}
	if a := e.Authentication; st.Inbound.DropFailedAuth && a != nil && strings.EqualFold(a.SPF, "fail") && strings.EqualFold(a.DMARC, "fail") {
		return dropped("spam_auth_failed"), nil
	}
	in.address, in.mapping = s.recipient(st, append(append(append([]string{}, e.To...), e.Cc...), e.ReceivedFor...))
	out := outcome{to: in.address}
	if s.ownAddress(st, in.from) {
		out.status, out.reason = "dropped", "loop"
		return out, nil
	}
	n, err := s.q.CountSupportInboundFromSender(pctx(ctx), db.CountSupportInboundFromSenderParams{FromEmail: in.from,
		Since: s.now().Add(-time.Hour)})
	if err != nil {
		return out, err
	}
	if n >= int64(st.Inbound.RateLimitPerHour) {
		out.status, out.reason = "dropped", "rate_limited"
		return out, nil
	}
	var total int64
	for _, a := range e.Attachments {
		total += a.Size
	}
	if total > st.Inbound.MaxTotalBytes {
		out.status, out.reason = "dropped", "too_large"
		return out, nil
	}
	in.subject = clip(strings.Join(strings.Fields(e.Subject), " "), 200)
	raw := ""
	if e.Text != nil {
		raw = *e.Text
	}
	if strings.TrimSpace(raw) == "" && e.HTML != nil {
		raw = htmlText(*e.HTML)
	}
	in.text = clip(stripQuoted(raw), 20000)
	if e.HTML != nil && strings.TrimSpace(*e.HTML) != "" {
		in.html = sanitizeHTML(*e.HTML)
	}
	in.locale = detectLocale(in.headers, in.subject+"\n"+in.text)

	// The thread: a reply to a ticket, or a new ticket.
	target, err := s.threadOf(ctx, in)
	if err != nil {
		return out, err
	}
	var company *uuid.UUID
	if target != nil {
		company = target.TenantID
	}
	if err := s.fetchFiles(ctx, rc, st, company, &in); err != nil {
		return out, err
	}
	if target != nil {
		id, err := s.appendEmail(ctx, *target, in)
		if err != nil {
			s.dropFiles(ctx, company, in.files)
			return out, err
		}
		out.status, out.ticket = "reply", &id
		return out, nil
	}
	t, err := s.createFromEmail(ctx, st, in)
	if err != nil {
		s.dropFiles(ctx, nil, in.files)
		return out, err
	}
	out.status, out.ticket = "ticket", &t.ID
	return out, nil
}

// recipient is the first of addrs that is one of ours (its mapping), else
// the first address on the base domain (the default category), else the
// first address.
func (s *Service) recipient(st api.SupportSettings, addrs []string) (string, api.SupportInboundAddress) {
	def := api.SupportInboundAddress{Category: st.Inbound.DefaultCategory, Priority: api.SupportPriorityNormal}
	var onDomain, first string
	for _, raw := range addrs {
		_, a := parseAddress(raw)
		if a == "" {
			continue
		}
		if first == "" {
			first = a
		}
		local, domain, _ := strings.Cut(a, "@")
		if !strings.EqualFold(domain, s.o.BaseDomain) {
			continue
		}
		local, _, _ = strings.Cut(local, "+") // kvkk+ref@ is kvkk@
		for _, m := range st.Inbound.Addresses {
			if m.LocalPart == local {
				return local + "@" + strings.ToLower(domain), m
			}
		}
		if onDomain == "" {
			onDomain = a
		}
	}
	if onDomain != "" {
		return onDomain, def
	}
	return first, def
}

// ownAddress reports mail from one of the inbound addresses (a loop).
func (s *Service) ownAddress(st api.SupportSettings, from string) bool {
	local, domain, _ := strings.Cut(from, "@")
	if !strings.EqualFold(domain, s.o.BaseDomain) {
		return false
	}
	return slices.ContainsFunc(st.Inbound.Addresses, func(a api.SupportInboundAddress) bool { return a.LocalPart == local })
}

var reTicketToken = regexp.MustCompile(`(?i)\bMSR-T-(\d{1,12})\b`)

// threadOf is the ticket an e-mail answers: one whose thread holds a
// Message-ID of In-Reply-To or References, else the ticket number in the
// subject when the sender is that ticket's requester (or its creator).
// A merged ticket leads to the one it was merged into.
func (s *Service) threadOf(ctx context.Context, in inbound) (*db.SupportTicket, error) {
	c := pctx(ctx)
	ids := messageIDs(in.headers["in-reply-to"] + " " + in.headers["references"])
	var t *db.SupportTicket
	if len(ids) > 0 {
		id, err := s.q.FindSupportTicketByEmailMessageID(c, ids)
		switch {
		case noRows(err):
		case err != nil:
			return nil, err
		default:
			row, err := s.q.GetSupportTicket(c, id)
			if err != nil {
				return nil, err
			}
			t = &row
		}
	}
	if t == nil {
		m := reTicketToken.FindStringSubmatch(in.email.Subject)
		if m == nil {
			return nil, nil
		}
		n, _ := strconv.ParseInt(m[1], 10, 64)
		row, err := s.q.GetSupportTicketByNumber(c, n)
		if noRows(err) {
			return nil, nil
		}
		if err != nil {
			return nil, err
		}
		if !s.senderOf(ctx, row, in.from) {
			return nil, nil // someone else quoting a number opens a ticket of their own
		}
		t = &row
	}
	if t.MergedInto != nil {
		row, err := s.q.GetSupportTicket(c, *t.MergedInto)
		if err == nil {
			t = &row
		}
	}
	return t, nil
}

// senderOf reports whether from is ticket t's requester or creator.
func (s *Service) senderOf(ctx context.Context, t db.SupportTicket, from string) bool {
	if strings.EqualFold(deref(t.RequesterEmail), from) {
		return true
	}
	for _, id := range []*uuid.UUID{t.CreatedBy, t.LinkedUserID} {
		if id == nil {
			continue
		}
		if u, err := s.q.GetUserByID(tenant.System(ctx), *id); err == nil && strings.EqualFold(u.Email, from) {
			return true
		}
	}
	return false
}

// fetchFiles downloads the e-mail's files and stores the allowed ones
// (the ticket upload rules: size, sniffed type, never HTML or SVG) for owner (the
// target ticket's company, nil for a new or e-mail ticket). Refused files
// are noted, not fatal; a download error is (Resend retries).
func (s *Service) fetchFiles(ctx context.Context, rc resendClient, st api.SupportSettings, company *uuid.UUID, in *inbound) error {
	if len(in.email.Attachments) == 0 {
		return nil
	}
	if s.o.Store == nil {
		in.skipped = append(in.skipped, map[string]string{"filename": "*", "reason": "storage_unavailable"})
		return nil
	}
	lim := st.Attachments
	for _, a := range in.email.Attachments {
		name := cleanFilename(a.Filename)
		inline := a.ContentDisposition != nil && strings.EqualFold(*a.ContentDisposition, "inline") && a.ContentID != nil
		if len(in.files) >= lim.MaxFiles {
			in.skipped = append(in.skipped, map[string]string{"filename": name, "reason": "too_many_files"})
			continue
		}
		if a.Size > lim.MaxBytes {
			in.skipped = append(in.skipped, map[string]string{"filename": name, "reason": "too_large"})
			continue
		}
		raw, err := rc.download(ctx, a, lim.MaxBytes)
		if errors.Is(err, errTooLarge) {
			in.skipped = append(in.skipped, map[string]string{"filename": name, "reason": "too_large"})
			continue
		}
		if err != nil {
			s.dropFiles(ctx, company, in.files)
			in.files = nil
			return err
		}
		ct, err := checkFile(raw, a.ContentType, lim)
		if err != nil {
			if !inline { // signature logos and the like are not worth a note
				in.skipped = append(in.skipped, map[string]string{"filename": name, "reason": "type_not_allowed"})
			}
			continue
		}
		key, err := storage.Key(owner(company), "support", storage.ExtFor(ct))
		if err != nil {
			return err
		}
		if err := s.o.Store.Put(storageCtx(ctx, company), key, bytes.NewReader(raw), int64(len(raw)), ct, storage.PutOptions{}); err != nil {
			s.dropFiles(ctx, company, in.files)
			in.files = nil
			return err
		}
		in.files = append(in.files, fetched{name: name, contentType: ct, key: key, size: int64(len(raw))})
	}
	return nil
}

// dropFiles removes stored files of an e-mail that was not recorded.
func (s *Service) dropFiles(ctx context.Context, company *uuid.UUID, files []fetched) {
	for _, f := range files {
		_ = s.o.Store.Delete(storageCtx(ctx, company), f.key)
	}
}

// emailMeta is a message's e-mail view (stored as SupportMessageEmail).
func emailMeta(in inbound) []byte {
	m := map[string]any{"direction": "in", "message_id": normID(in.email.MessageID), "from": in.email.From,
		"to": in.email.To, "cc": in.email.Cc, "subject": in.email.Subject, "has_html": in.html != ""}
	if a := in.email.Authentication; a != nil {
		m["authentication"] = map[string]string{"spf": a.SPF, "dkim": a.DKIM, "dmarc": a.DMARC}
	}
	if len(in.skipped) > 0 {
		m["skipped"] = in.skipped
	}
	raw, _ := json.Marshal(m)
	return raw
}

// insertFiles records the stored files of message m.
func insertFiles(ctx context.Context, q txq, t db.SupportTicket, m db.SupportMessage, author *uuid.UUID, files []fetched) error {
	for _, f := range files {
		if _, err := q.InsertSupportAttachmentFor(ctx, db.InsertSupportAttachmentForParams{TenantID: t.TenantID, TicketID: &t.ID,
			MessageID: &m.ID, StorageKey: f.key, Filename: f.name, ContentType: f.contentType, SizeBytes: f.size,
			UploaderKind: "customer", UploadedBy: author}); err != nil {
			return err
		}
	}
	return nil
}

// linkedUser is the Messora user with the sender's address and their most
// recently used workspace.
func (s *Service) linkedUser(ctx context.Context, email string) (user, company *uuid.UUID, locale string) {
	u, err := s.q.GetUserByEmail(tenant.System(ctx), email)
	if err != nil || u.Status != "active" {
		return nil, nil, ""
	}
	user, locale = &u.ID, u.Locale
	if ms, err := s.q.ListSignInMemberships(tenant.System(ctx), u.ID); err == nil && len(ms) > 0 {
		company = &ms[0].TenantID
	}
	return user, company, locale
}

// createFromEmail opens a ticket of the platform inbox for an e-mail.
func (s *Service) createFromEmail(ctx context.Context, st api.SupportSettings, in inbound) (db.SupportTicket, error) {
	cat := in.mapping.Category
	if _, ok := category(st, cat); !ok {
		cat = st.Inbound.DefaultCategory
	}
	priority := string(in.mapping.Priority)
	if priority == "" {
		priority = "normal"
	}
	subject := in.subject
	if len([]rune(subject)) < 1 {
		subject = map[string]string{"tr": "(konu yok)", "en": "(no subject)", "de": "(kein Betreff)", "fr": "(sans objet)", "it": "(nessun oggetto)",
			"es": "(sin asunto)"}[in.locale]
	}
	desc := in.text
	if desc == "" {
		desc = "—"
	}
	user, company, locale := s.linkedUser(ctx, in.from)
	if locale != "" {
		in.locale = templates.Locale(locale)
	}
	cctx, _ := json.Marshal(map[string]string{"channel": "email", "from": clip(in.email.From, 300), "to": in.address,
		"message_id": clip(normID(in.email.MessageID), 300), "language": in.locale})
	first, resolution := dueDates(st, cat, priority, s.now())
	var t db.SupportTicket
	err := s.tenantTx(ctx, nil, func(ctx context.Context, q txq) error {
		var err error
		t, err = q.InsertEmailSupportTicket(ctx, db.InsertEmailSupportTicketParams{Category: cat, Priority: priority,
			Subject: subject, Description: desc, Context: cctx, RequesterEmail: &in.from, RequesterName: ptr(clip(in.fromName, 200)),
			RequesterLocale: &in.locale, InboundAddress: &in.address, LinkedUserID: user, LinkedTenantID: company,
			FirstResponseDueAt: &first, ResolutionDueAt: &resolution})
		if err != nil {
			return err
		}
		// The e-mail itself: its Message-ID threads the replies, its HTML
		// is kept for viewing, its files are the ticket's.
		m, err := q.InsertEmailSupportMessage(ctx, db.InsertEmailSupportMessageParams{TicketID: t.ID, AuthorKind: "system",
			Event: ptr("email_received"), EmailMessageID: ptrOrNil(normID(in.email.MessageID)), EmailMeta: emailMeta(in),
			BodyHtml: ptrOrNil(in.html)})
		if err != nil {
			return err
		}
		if err := insertFiles(ctx, q, t, m, nil, in.files); err != nil {
			return err
		}
		if err := announce(ctx, q, nil, t.ID, true); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.support_email_ticket", EntityType: "support_ticket", EntityID: &t.ID,
			Changes: map[string]any{"number": Number(t.Number), "category": cat, "to": in.address}})
	})
	if err != nil {
		return t, err
	}
	s.afterEmailTicket(ctx, st, t, in)
	return t, nil
}

// appendEmail adds a reply e-mail to ticket t (an e-mail ticket or a
// company's): the customer's message, reopening a ticket that waited for
// the customer, was resolved or closed.
func (s *Service) appendEmail(ctx context.Context, t db.SupportTicket, in inbound) (uuid.UUID, error) {
	var author *uuid.UUID
	if t.CreatedBy != nil && s.senderOf(ctx, db.SupportTicket{CreatedBy: t.CreatedBy}, in.from) {
		author = t.CreatedBy
	} else if t.LinkedUserID != nil && s.senderOf(ctx, db.SupportTicket{LinkedUserID: t.LinkedUserID}, in.from) {
		author = t.LinkedUserID
	}
	body := in.text
	if body == "" {
		body = "—"
	}
	err := s.tenantTx(ctx, t.TenantID, func(ctx context.Context, q txq) error {
		cur, err := q.GetSupportTicketForUpdate(ctx, t.ID)
		if err != nil {
			return err
		}
		m, err := q.InsertEmailSupportMessage(ctx, db.InsertEmailSupportMessageParams{TenantID: cur.TenantID, TicketID: cur.ID,
			AuthorKind: "customer", AuthorID: author, Body: body, EmailMessageID: ptrOrNil(normID(in.email.MessageID)),
			EmailMeta: emailMeta(in), BodyHtml: ptrOrNil(in.html)})
		if err != nil {
			return err
		}
		if err := insertFiles(ctx, q, cur, m, author, in.files); err != nil {
			return err
		}
		if cur.Status != "open" {
			if err := statusChange(ctx, q, cur, "open", "customer", author); err != nil {
				return err
			}
		} else if err := q.TouchSupportTicket(ctx, cur.ID); err != nil {
			return err
		}
		if err := announce(ctx, q, cur.TenantID, cur.ID, true); err != nil {
			return err
		}
		return both(ctx, q, cur.TenantID, true, "support.ticket_email_reply", cur.ID, map[string]any{"from": in.from})
	})
	return t.ID, err
}

func ptrOrNil(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// afterEmailTicket tells the support team (per the notification setting)
// and confirms the ticket to its sender.
func (s *Service) afterEmailTicket(ctx context.Context, st api.SupportSettings, t db.SupportTicket, in inbound) {
	ctx = context.WithoutCancel(ctx)
	if s.o.Identity == nil {
		return
	}
	switch st.Notify.NewTickets {
	case api.SupportSettingsNotifyNewTicketsNone:
	case api.SupportSettingsNotifyNewTicketsHigh:
		if t.Priority == "high" {
			s.notifyTeam(ctx, st, t)
		}
	default:
		s.notifyTeam(ctx, st, t)
	}
	if !st.Inbound.Acknowledge {
		return
	}
	loc := deref(t.RequesterLocale)
	tg := target(st, t.Category, t.Priority)
	data := templates.SupportEmailReceivedData{Common: templates.Common{Name: firstName(deref(t.RequesterName))},
		TicketNumber: Number(t.Number), Subject: t.Subject, Category: categoryLabel(st, t.Category, loc),
		ResponseHours: tg.FirstResponseHours, Address: deref(t.InboundAddress)}
	if c, ok := category(st, t.Category); ok && c.ResolutionHours != nil && c.AlertBeforeHours != nil {
		data.ResolutionDays = *c.ResolutionHours / 24 // a category with a legal deadline (KVKK)
	}
	err := s.o.Identity.SendSupportEmail(ctx, *t.RequesterEmail, loc, templates.SupportEmailReceived, data,
		s.threading(ctx, t, newMessageID(t, domainOf(deref(t.InboundAddress)))))
	if err != nil {
		s.o.Logger.WarnContext(ctx, "acknowledge inbound e-mail", "ticket", Number(t.Number), "err", logger.SafeErr(err))
	}
}

// fromName is the display name of the support team's e-mail.
func fromName(locale string) string {
	switch templates.Locale(locale) {
	case "tr":
		return "Messora Destek"
	case "fr":
		return "Support Messora"
	case "it":
		return "Supporto Messora"
	case "es":
		return "Soporte de Messora"
	}
	return "Messora Support"
}

// newMessageID is a Message-ID for mail about ticket t on domain.
func newMessageID(t db.SupportTicket, domain string) string {
	if domain == "" {
		domain = "messora.invalid"
	}
	return "<" + strings.ToLower(Number(t.Number)) + "." + strings.ReplaceAll(uuid.NewString(), "-", "") + "@" + domain + ">"
}
