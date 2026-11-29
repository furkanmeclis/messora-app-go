package mailer

import (
	"bytes"
	"encoding/base64"
	"io"
	"mime"
	"mime/multipart"
	"net/mail"
	"strings"
	"testing"
	"time"
)

// A support reply: from the address the customer wrote to (same domain),
// in the customer's thread, without Auto-Submitted, with a file.
func TestPersonalReplyThreadAndAttachment(t *testing.T) {
	s := testSMTP(t)
	to, _ := mail.ParseAddress("ayse@example.com")
	m := Message{To: to.String(), Subject: "Re: KVKK [MSR-T-000124]", Body: "Merhaba", HTML: "<p>Merhaba</p>",
		FromAddress: "Messora Destek <kvkk@messora.tech>", MessageID: "msr-t-000124.abc@messora.tech",
		InReplyTo: "<x1@mail.example.com>", References: []string{"<x0@mail.example.com>", "x1@mail.example.com"},
		Personal: true, Attachments: []Attachment{{Filename: "kişisel-veriler.pdf", ContentType: "application/pdf", Data: []byte("%PDF-1.7 test")}}}
	raw, err := s.render(to, m, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if got := s.envelopeFrom(m); got != "kvkk@messora.tech" {
		t.Errorf("envelope from %q", got)
	}
	msg, _ := parse(t, raw)
	h := msg.Header
	if from, _ := mail.ParseAddress(h.Get("From")); from == nil || from.Address != "kvkk@messora.tech" || from.Name != "Messora Destek" {
		t.Errorf("from: %q", h.Get("From"))
	}
	if h.Get("Message-Id") != "<msr-t-000124.abc@messora.tech>" || h.Get("In-Reply-To") != "<x1@mail.example.com>" {
		t.Errorf("ids: %q %q", h.Get("Message-Id"), h.Get("In-Reply-To"))
	}
	if refs := strings.Fields(h.Get("References")); len(refs) != 2 || refs[1] != "<x1@mail.example.com>" {
		t.Errorf("references: %q", h.Get("References"))
	}
	if h.Get("Auto-Submitted") != "" {
		t.Error("a person's reply must not be auto-submitted")
	}
	mt, params, err := mime.ParseMediaType(h.Get("Content-Type"))
	if err != nil || mt != "multipart/mixed" {
		t.Fatalf("content type %q", h.Get("Content-Type"))
	}
	r := multipart.NewReader(msg.Body, params["boundary"])
	var kinds []string
	for {
		p, err := r.NextPart()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		kinds = append(kinds, p.Header.Get("Content-Type"))
		if strings.HasPrefix(p.Header.Get("Content-Type"), "application/pdf") {
			b, _ := io.ReadAll(base64.NewDecoder(base64.StdEncoding, p))
			if !bytes.Equal(b, []byte("%PDF-1.7 test")) {
				t.Errorf("attachment body %q", b)
			}
			if p.FileName() != "kişisel-veriler.pdf" {
				t.Errorf("file name %q", p.FileName())
			}
		}
	}
	if len(kinds) != 2 || !strings.HasPrefix(kinds[0], "multipart/alternative") {
		t.Errorf("parts %v", kinds)
	}
}

// Another domain is never the From (SPF/DKIM): it becomes the Reply-To.
func TestFromAddressOnAnotherDomain(t *testing.T) {
	s := testSMTP(t)
	to, _ := mail.ParseAddress("ayse@example.com")
	m := Message{To: to.String(), Subject: "x", Body: "x", FromAddress: "kvkk@other.example"}
	raw, err := s.render(to, m, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	msg, _ := parse(t, raw)
	if from, _ := mail.ParseAddress(msg.Header.Get("From")); from.Address != "no-reply@messora.tech" {
		t.Errorf("from %q", msg.Header.Get("From"))
	}
	if rt, _ := mail.ParseAddress(msg.Header.Get("Reply-To")); rt == nil || rt.Address != "kvkk@other.example" {
		t.Errorf("reply-to %q", msg.Header.Get("Reply-To"))
	}
	if msg.Header.Get("Auto-Submitted") != "auto-generated" {
		t.Error("automatic mail keeps Auto-Submitted")
	}
	if s.envelopeFrom(m) != "no-reply@messora.tech" {
		t.Error("envelope from must stay the sender's")
	}
	for _, bad := range []Message{{MessageID: "a\r\nBcc: x@y"}, {References: []string{"a b"}}, {FromAddress: "a@b\r\n"}} {
		bad.To, bad.Subject, bad.Body = to.String(), "x", "x"
		if _, err := s.render(to, bad, time.Now()); err == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
}
