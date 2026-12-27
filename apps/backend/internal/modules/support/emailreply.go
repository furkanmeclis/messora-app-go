package support

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The support team's e-mail: replies to the sender of an
// e-mail ticket go out from the address the mail came to, in the
// sender's thread, with the signature in the sender's language.

// inLanguage is the text for a reader of locale: in the asked language,
// else in English, else in Turkish.
func inLanguage(locale, tr, en string, more map[string]*string) string {
	loc := templates.Locale(locale)
	if v := strings.TrimSpace(deref(more[loc])); v != "" {
		return v
	}
	if v := strings.TrimSpace(en); loc != "tr" && v != "" {
		return v
	}
	if v := strings.TrimSpace(tr); v != "" {
		return v
	}
	return strings.TrimSpace(en)
}

// signatureFor is the signature for a reader of locale.
func signatureFor(st api.SupportSettings, locale string) string {
	g := st.Signature
	return inLanguage(locale, g.Tr, g.En, map[string]*string{"de": g.De, "fr": g.Fr, "it": g.It, "es": g.Es})
}

// threading edits a message about ticket t: from its inbound address,
// with id as the Message-ID, in reply to the thread's latest message.
func (s *Service) threading(ctx context.Context, t db.SupportTicket, id string) func(*mailer.Message) {
	refs, _ := s.q.ListSupportTicketEmailIDs(pctx(ctx), t.ID)
	if len(refs) > 20 {
		refs = append(refs[:1], refs[len(refs)-19:]...) // the first and the latest (RFC 5322 §3.6.4)
	}
	return func(m *mailer.Message) {
		if addr := deref(t.InboundAddress); addr != "" {
			m.FromAddress = fromName(deref(t.RequesterLocale)) + " <" + addr + ">"
			m.ReplyTo = addr
		}
		if id != "" {
			m.MessageID = id
		}
		if len(refs) > 0 {
			m.InReplyTo, m.References = refs[len(refs)-1], refs
		}
	}
}

// domainOf is the domain part of an address.
func domainOf(addr string) string {
	_, d, _ := strings.Cut(addr, "@")
	return strings.ToLower(d)
}

// emailReply sends the support reply m of ticket t to its requester and
// records the sent message's Message-ID (or, when it failed, an internal
// note that it did not go out).
func (s *Service) emailReply(ctx context.Context, t db.SupportTicket, m db.SupportMessage, agent string) {
	ctx = context.WithoutCancel(ctx)
	if s.o.Identity == nil || t.RequesterEmail == nil {
		return
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return
	}
	loc := deref(t.RequesterLocale)
	files, names := s.replyFiles(ctx, t, m.ID)
	id := newMessageID(t, domainOf(deref(t.InboundAddress)))
	data := templates.SupportEmailReplyData{Common: templates.Common{Name: firstName(deref(t.RequesterName))},
		TicketNumber: Number(t.Number), Subject: t.Subject, Agent: firstName(agent), Body: m.Body,
		Signature: signatureFor(st, loc), Address: deref(t.InboundAddress), Attachments: names}
	edit := s.threading(ctx, t, id)
	err = s.o.Identity.SendSupportEmail(ctx, *t.RequesterEmail, loc, templates.SupportEmailReply, data, func(msg *mailer.Message) {
		edit(msg)
		msg.Personal, msg.Attachments = true, files
	})
	c := pctx(ctx)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "send support e-mail reply", "ticket", Number(t.Number), "err", logger.SafeErr(err))
		raw, _ := json.Marshal(map[string]any{"message_id": m.ID, "error": clip(err.Error(), 300)})
		_ = s.tenantTx(ctx, t.TenantID, func(ctx context.Context, q txq) error {
			if _, err := q.InsertSupportMessage(ctx, db.InsertSupportMessageParams{TicketID: t.ID, AuthorKind: "system",
				Internal: true, Event: ptr("email_failed"), EventData: raw}); err != nil {
				return err
			}
			return announce(ctx, q, t.TenantID, t.ID, false)
		})
		return
	}
	meta, _ := json.Marshal(map[string]any{"direction": "out", "message_id": id, "from": deref(t.InboundAddress),
		"to": []string{*t.RequesterEmail}, "subject": "Re: " + t.Subject + " [" + Number(t.Number) + "]", "has_html": false})
	if err := s.q.SetSupportMessageEmailID(c, db.SetSupportMessageEmailIDParams{ID: m.ID, EmailMessageID: &id, EmailMeta: meta}); err != nil {
		s.o.Logger.WarnContext(ctx, "record support e-mail id", "err", err)
	}
}

// replyFiles are the files of reply message id as e-mail attachments (up
// to mailer.MaxAttachmentBytes together; the rest are named only).
func (s *Service) replyFiles(ctx context.Context, t db.SupportTicket, id uuid.UUID) ([]mailer.Attachment, []string) {
	atts, err := s.q.ListSupportAttachments(pctx(ctx), &t.ID)
	if err != nil || s.o.Store == nil {
		return nil, nil
	}
	var out []mailer.Attachment
	names := []string{}
	total := 0
	for _, a := range atts {
		if a.MessageID == nil || *a.MessageID != id {
			continue
		}
		names = append(names, a.Filename)
		if total+int(a.SizeBytes) > mailer.MaxAttachmentBytes {
			continue
		}
		r, _, err := s.o.Store.Get(storageCtx(ctx, a.TenantID), a.StorageKey)
		if err != nil {
			continue
		}
		raw, err := io.ReadAll(io.LimitReader(r, mailer.MaxAttachmentBytes))
		_ = r.Close()
		if err != nil {
			continue
		}
		total += len(raw)
		out = append(out, mailer.Attachment{Filename: a.Filename, ContentType: a.ContentType, Data: raw})
	}
	return out, names
}

// PreviewSignature renders a support reply e-mail with signature.
func (s *Service) PreviewSignature(ctx context.Context, in api.SupportSignaturePreviewRequest) (subject, html, text string, err error) {
	if _, err := admin(ctx); err != nil {
		return "", "", "", err
	}
	if s.o.Identity == nil {
		return "", "", "", apperr.Unavailable("MAIL_UNAVAILABLE", "E-mail is not available.")
	}
	loc := string(in.Locale)
	body := strings.TrimSpace(deref(in.Body))
	if body == "" {
		body = map[string]string{
			"de": "Guten Tag,\n\nvielen Dank für Ihre Anfrage. Hier sind die gewünschten Informationen:\n\n- Ihr Konto ist aktiv.\n- Ihre Rechnung wurde an Ihre E-Mail-Adresse gesendet.",
			"fr": "Bonjour,\n\nMerci pour votre demande. Voici les informations souhaitées :\n\n- Votre compte est actif.\n- Votre facture a été envoyée à votre adresse e-mail.",
			"it": "Buongiorno,\n\nGrazie per la Sua richiesta. Ecco le informazioni richieste:\n\n- Il Suo account è attivo.\n- La fattura è stata inviata al Suo indirizzo e-mail.",
			"es": "Hola:\n\nGracias por su solicitud. Aquí tiene la información que pidió:\n\n- Su cuenta está activa.\n- Su factura se ha enviado a su correo electrónico.",
			"tr": "Merhaba,\n\nTalebiniz için teşekkür ederiz. İstediğiniz bilgiler aşağıdadır:\n\n- Hesabınız etkin.\n- Faturanız e-postanıza gönderildi.",
			"en": "Hello,\n\nThank you for your request. Here is what you asked for:\n\n- Your account is active.\n- Your invoice was sent to your e-mail.",
		}[loc]
	}
	addr := "merhaba@" + s.o.BaseDomain
	if s.o.BaseDomain == "" {
		addr = "merhaba@messora.tech"
	}
	e, err := s.o.Identity.RenderSupportEmail(templates.SupportEmailReply, loc, templates.SupportEmailReplyData{
		Common: templates.Common{Name: map[string]string{"tr": "Ayşe", "en": "Jane", "de": "Anna", "fr": "Claire", "it": "Giulia", "es": "Lucía"}[loc]}, TicketNumber: Number(123),
		Subject: map[string]string{"tr": "Fatura bilgisi", "en": "Invoice details", "de": "Rechnungsdaten", "fr": "Détails de la facture", "it": "Dettagli della fattura", "es": "Datos de la factura"}[loc], Agent: "Deniz", Body: body,
		Signature: strings.TrimSpace(in.Signature), Address: addr})
	if err != nil {
		return "", "", "", apperr.Validation("signature", err.Error())
	}
	return e.Subject, e.HTML, e.Text, nil
}

// ServeMessageHTML answers with the sanitized original HTML of an inbound
// e-mail message, as a sandboxed document.
func (s *Service) ServeMessageHTML(w http.ResponseWriter, r *http.Request, id uuid.UUID) error {
	if _, err := admin(r.Context()); err != nil {
		return err
	}
	m, err := s.q.GetSupportMessage(pctx(r.Context()), id)
	if noRows(err) || (err == nil && m.BodyHtml == nil) {
		return apperr.NotFound("No HTML for this message.")
	}
	if err != nil {
		return err
	}
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Content-Security-Policy", "sandbox; default-src 'none'; img-src data: cid:; style-src 'unsafe-inline'")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Cache-Control", "private, no-store")
	h.Set("Referrer-Policy", "no-referrer")
	w.WriteHeader(http.StatusOK)
	_, _ = io.WriteString(w, *m.BodyHtml)
	return nil
}
