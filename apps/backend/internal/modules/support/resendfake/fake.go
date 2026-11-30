// Package resendfake is a stand-in for Resend's receiving API in the E2E
// stack (`messora fake-meta`, Phase 18 P15): a test stores an e-mail with
// POST /resend-fake/emails, then posts the signed email.received webhook
// to Messora, which reads the e-mail back from here as from Resend.
package resendfake

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Email is a stored e-mail: Resend's fields plus the attachments' content.
type Email struct {
	ID          string            `json:"id"`
	From        string            `json:"from"`
	To          []string          `json:"to"`
	Subject     string            `json:"subject"`
	Text        string            `json:"text"`
	HTML        string            `json:"html"`
	MessageID   string            `json:"message_id"`
	Headers     map[string]string `json:"headers"`
	Attachments []struct {
		Filename    string `json:"filename"`
		ContentType string `json:"content_type"`
		Content     string `json:"content"` // base64
	} `json:"attachments"`
}

// Fake serves the receiving API; Base is its address as Messora reaches it
// (the attachments' download links).
type Fake struct {
	Base string

	mu     sync.Mutex
	emails map[string]Email
}

// New returns a fake reached at base.
func New(base string) *Fake {
	return &Fake{Base: strings.TrimRight(base, "/"), emails: map[string]Email{}}
}

// Handler serves /resend-fake/* and /emails/receiving/*.
func (f *Fake) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/resend-fake/emails":
			var e Email
			if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 30<<20)).Decode(&e); err != nil || e.ID == "" {
				http.Error(w, "bad e-mail", http.StatusBadRequest)
				return
			}
			f.mu.Lock()
			f.emails[e.ID] = e
			f.mu.Unlock()
			w.WriteHeader(http.StatusCreated)
		case strings.HasPrefix(r.URL.Path, "/resend-fake/files/"):
			id, n, _ := strings.Cut(strings.TrimPrefix(r.URL.Path, "/resend-fake/files/"), "/")
			f.mu.Lock()
			e, ok := f.emails[id]
			f.mu.Unlock()
			for i, a := range e.Attachments {
				if ok && n == strconv.Itoa(i) {
					raw, _ := base64.StdEncoding.DecodeString(a.Content)
					_, _ = w.Write(raw)
					return
				}
			}
			http.NotFound(w, r)
		case strings.HasPrefix(r.URL.Path, "/emails/receiving/"):
			if !strings.HasPrefix(r.Header.Get("Authorization"), "Bearer re_") {
				http.Error(w, `{"message":"unauthorized"}`, http.StatusUnauthorized)
				return
			}
			id, sub, _ := strings.Cut(strings.TrimPrefix(r.URL.Path, "/emails/receiving/"), "/")
			f.mu.Lock()
			e, ok := f.emails[id]
			f.mu.Unlock()
			if !ok {
				http.Error(w, `{"message":"not found"}`, http.StatusNotFound)
				return
			}
			atts := []map[string]any{}
			for i, a := range e.Attachments {
				raw, _ := base64.StdEncoding.DecodeString(a.Content)
				atts = append(atts, map[string]any{"id": id + "-" + strconv.Itoa(i), "filename": a.Filename, "content_type": a.ContentType,
					"content_disposition": "attachment", "content_id": nil, "size": len(raw),
					"download_url": f.Base + "/resend-fake/files/" + id + "/" + strconv.Itoa(i), "expires_at": time.Now().Add(time.Hour)})
			}
			w.Header().Set("Content-Type", "application/json")
			if sub == "attachments" {
				_ = json.NewEncoder(w).Encode(map[string]any{"object": "list", "has_more": false, "data": atts})
				return
			}
			h := map[string]string{"from": e.From}
			for k, v := range e.Headers {
				h[strings.ToLower(k)] = v
			}
			var html, text any
			if e.HTML != "" {
				html = e.HTML
			}
			if e.Text != "" {
				text = e.Text
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"object": "email", "id": e.ID, "to": e.To, "from": e.From,
				"created_at": time.Now(), "subject": e.Subject, "html": html, "html_format": "data_uri", "text": text,
				"headers": h, "bcc": []string{}, "cc": []string{}, "reply_to": []string{}, "received_for": e.To,
				"authentication": map[string]string{"spf": "pass", "dkim": "pass", "dmarc": "pass"},
				"message_id":     e.MessageID, "attachments": atts})
		default:
			http.NotFound(w, r)
		}
	})
}
