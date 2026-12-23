// Package iysfake is a fake of the three İYS APIs Messora speaks (İleti
// Merkezi, NetGSM, direct İYS) for tests, in the shapes recorded in
// testdata/ from the providers' documentation (docs/IYS.md §3).
package iysfake

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
)

// Credentials the fake accepts.
const (
	IletiKey    = "im-key"
	IletiHash   = "im-hash"
	NetgsmUser  = "8501234567"
	NetgsmPass  = "netgsm-pass" //nolint:gosec // test fixture, not a credential
	DirectUser  = "iys-user"
	DirectPass  = "iys-pass"
	DirectToken = "fake-access-token"
)

// Server is the fake.
type Server struct {
	*httptest.Server

	mu sync.Mutex
	// Statuses: phone → ONAY or RET (missing: no record).
	statuses map[string]string
	// Down answers 503 to everything; RateLimited 429.
	down, rateLimited bool
	requests          map[string]int
	// Reported are the consent changes received, in order.
	reported []map[string]any
}

// New starts the fake.
func New() *Server {
	s := &Server{statuses: map[string]string{}, requests: map[string]int{}}
	s.Server = httptest.NewServer(http.HandlerFunc(s.serve))
	return s
}

// SetStatus sets a number's İYS status ("" removes its record).
func (s *Server) SetStatus(phone, status string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if status == "" {
		delete(s.statuses, phone)
		return
	}
	s.statuses[phone] = status
}

// SetDown makes every request fail with 503 (or recover).
func (s *Server) SetDown(down bool) { s.mu.Lock(); s.down = down; s.mu.Unlock() }

// SetRateLimited makes every request answer 429 Retry-After: 7.
func (s *Server) SetRateLimited(on bool) { s.mu.Lock(); s.rateLimited = on; s.mu.Unlock() }

// Requests counts the requests to a path.
func (s *Server) Requests(path string) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.requests[path]
}

// Total counts every request.
func (s *Server) Total() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	n := 0
	for _, v := range s.requests {
		n += v
	}
	return n
}

// Reported returns the consent changes received.
func (s *Server) Reported() []map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]map[string]any(nil), s.reported...)
}

func write(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) serve(w http.ResponseWriter, r *http.Request) {
	path := r.URL.Path
	s.mu.Lock()
	s.requests[path]++
	down, limited := s.down, s.rateLimited
	s.mu.Unlock()
	if down {
		write(w, http.StatusServiceUnavailable, map[string]any{"error": "down"})
		return
	}
	if limited {
		w.Header().Set("Retry-After", "7")
		write(w, http.StatusTooManyRequests, map[string]any{"error": "slow down"})
		return
	}
	var body map[string]any
	_ = json.NewDecoder(r.Body).Decode(&body)
	switch {
	case strings.HasPrefix(path, "/v1/consent/"):
		s.iletiMerkezi(w, path, body)
	case strings.HasPrefix(path, "/iys/"):
		s.netgsm(w, path, body)
	case path == "/oauth2/token" || strings.HasPrefix(path, "/sps/"):
		s.direct(w, r, path, body)
	default:
		write(w, http.StatusNotFound, map[string]any{"error": "not found"})
	}
}

func obj(v any) map[string]any { m, _ := v.(map[string]any); return m }
func str(v any) string         { s, _ := v.(string); return s }

func (s *Server) status(phone string) (string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	st, ok := s.statuses[phone]
	return st, ok
}

func (s *Server) record(item map[string]any) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.reported = append(s.reported, item)
	if p, st := str(item["recipient"]), str(item["status"]); p != "" && st != "" {
		s.statuses[p] = st
	}
}

func (s *Server) iletiMerkezi(w http.ResponseWriter, path string, body map[string]any) {
	req := obj(body["request"])
	auth := obj(req["authentication"])
	if str(auth["key"]) != IletiKey || str(auth["hash"]) != IletiHash {
		write(w, http.StatusOK, map[string]any{"response": map[string]any{"status": map[string]any{"code": 401, "message": "Üyelik bilgileri hatalı"}}})
		return
	}
	c := obj(req["consent"])
	switch path {
	case "/v1/consent/show/json":
		st, ok := s.status(str(c["recipient"]))
		if !ok {
			write(w, http.StatusOK, map[string]any{"response": map[string]any{"status": map[string]any{"code": 422, "message": "İstekte gönderilen bazı değerler doğrulanamadı"}}})
			return
		}
		write(w, http.StatusOK, map[string]any{"response": map[string]any{
			"status":  map[string]any{"code": 200, "message": "İşlem başarılı"},
			"consent": map[string]any{"brandCode": c["brandCode"], "recipient": c["recipient"], "recipientType": c["recipientType"], "type": c["type"], "status": st, "source": "HS_WEB", "consentDate": "2026-04-30 09:15:42"},
		}})
	case "/v1/consent/create/json":
		list, _ := c["list"].([]any)
		if len(list) > 5000 {
			write(w, http.StatusOK, map[string]any{"response": map[string]any{"status": map[string]any{"code": 475, "message": "too many"}}})
			return
		}
		for _, it := range list {
			s.record(obj(it))
		}
		write(w, http.StatusOK, map[string]any{"response": map[string]any{"status": map[string]any{"code": 200, "message": "İşlem başarılı"}}})
	default:
		write(w, http.StatusNotFound, nil)
	}
}

func (s *Server) netgsm(w http.ResponseWriter, path string, body map[string]any) {
	h := obj(body["header"])
	if str(h["username"]) != NetgsmUser || str(h["password"]) != NetgsmPass {
		write(w, http.StatusOK, map[string]any{"code": "30", "error": "Geçersiz kullanıcı adı, şifre"})
		return
	}
	data, _ := obj(body["body"])["data"].([]any)
	switch path {
	case "/iys/search":
		if len(data) == 0 {
			write(w, http.StatusOK, map[string]any{"code": "40", "error": "eksik parametre"})
			return
		}
		it := obj(data[0])
		st, ok := s.status(str(it["recipient"]))
		if !ok {
			write(w, http.StatusOK, map[string]any{"code": "50", "error": "Kayıt bulunamadi."})
			return
		}
		write(w, http.StatusOK, map[string]any{"code": "0", "error": "false", "query": map[string]any{
			"consentDate": "2020-11-06 11:22:34", "source": "HS_FIZIKSEL_ORTAM", "recipient": it["recipient"],
			"recipientType": it["recipientType"], "type": it["type"], "status": st}})
	case "/iys/add":
		for _, it := range data {
			s.record(obj(it))
		}
		write(w, http.StatusOK, map[string]any{"code": "0", "error": "false", "uid": "73113cb9-dff0-415b-9491-000000000000"})
	default:
		write(w, http.StatusNotFound, nil)
	}
}

func (s *Server) direct(w http.ResponseWriter, r *http.Request, path string, body map[string]any) {
	if path == "/oauth2/token" {
		if str(body["username"]) != DirectUser || str(body["password"]) != DirectPass || str(body["grant_type"]) != "password" {
			write(w, http.StatusUnauthorized, map[string]any{"error": "invalid_grant"})
			return
		}
		write(w, http.StatusOK, map[string]any{"access_token": DirectToken, "token_type": "bearer", "expires_in": 7200})
		return
	}
	if r.Header.Get("Authorization") != "Bearer "+DirectToken {
		write(w, http.StatusUnauthorized, map[string]any{"error": "unauthorized"})
		return
	}
	switch {
	case strings.HasSuffix(path, "/consents/status"):
		st, ok := s.status(str(body["recipient"]))
		if !ok {
			write(w, http.StatusNotFound, map[string]any{"errors": []any{map[string]any{"code": "H174", "message": "Kayıt bulunamadı"}}})
			return
		}
		write(w, http.StatusOK, map[string]any{"recipient": body["recipient"], "recipientType": body["recipientType"], "type": body["type"], "status": st})
	case strings.HasSuffix(path, "/consents"):
		s.record(body)
		write(w, http.StatusOK, map[string]any{"transactionId": "00000000-0000-0000-0000-000000000000", "creationDate": "2026-04-30 09:15:42"})
	default:
		write(w, http.StatusNotFound, nil)
	}
}
