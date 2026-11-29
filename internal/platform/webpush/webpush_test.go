package webpush

import (
	"context"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"math/big"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func mustB64(t *testing.T, s string) []byte {
	t.Helper()
	b, err := unb64(s)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

// TestEncryptRFC8291Vector reproduces the example of RFC 8291 Appendix A
// octet for octet.
func TestEncryptRFC8291Vector(t *testing.T) {
	plaintext := mustB64(t, "V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24")
	as, err := ecdh.P256().NewPrivateKey(mustB64(t, "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"))
	if err != nil {
		t.Fatal(err)
	}
	if b64(as.PublicKey().Bytes()) != "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8" {
		t.Fatal("as_public mismatch")
	}
	uaPublic := mustB64(t, "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4")
	auth := mustB64(t, "BTBZMqHH6r4Tts7J_aSIgg")
	salt := mustB64(t, "DGv6ra1nlYgDCS1FRnbzlw")
	got, err := encrypt(plaintext, uaPublic, auth, as, salt)
	if err != nil {
		t.Fatal(err)
	}
	header := "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"
	ciphertext := "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ"
	want := append(mustB64(t, header), mustB64(t, ciphertext)...)
	if b64(got) != b64(want) {
		t.Fatalf("message\n got %s\nwant %s", b64(got), b64(want))
	}
	// And back with the user agent's private key.
	ua, err := ecdh.P256().NewPrivateKey(mustB64(t, "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94"))
	if err != nil {
		t.Fatal(err)
	}
	plain, err := Decrypt(got, ua, auth)
	if err != nil || string(plain) != "When I grow up, I want to be a watermelon" {
		t.Fatalf("decrypt %q %v", plain, err)
	}
}

func TestKeys(t *testing.T) {
	k, err := GenerateKeys()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := ParseKeys(k); err != nil {
		t.Fatal(err)
	}
	other, _ := GenerateKeys()
	if _, err := ParseKeys(Keys{Public: other.Public, Private: k.Private}); err == nil {
		t.Fatal("mismatched pair accepted")
	}
	if len(mustB64(t, k.Public)) != 65 || len(mustB64(t, k.Private)) != 32 {
		t.Fatal("key lengths")
	}
}

// fakeService is a push service that checks the VAPID header and decrypts
// what it receives.
type fakeService struct {
	ua     *ecdh.PrivateKey
	auth   []byte
	pub    string
	status int
	got    [][]byte
	hdr    http.Header
	t      *testing.T
}

func (f *fakeService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	f.hdr = r.Header.Clone()
	authz := r.Header.Get("Authorization")
	tok, k, ok := strings.Cut(strings.TrimPrefix(authz, "vapid t="), ", k=")
	if !ok || k != f.pub {
		f.t.Errorf("authorization %q", authz)
	}
	parts := strings.Split(tok, ".")
	if len(parts) != 3 {
		f.t.Fatalf("jwt %q", tok)
	}
	raw, _ := base64.RawURLEncoding.DecodeString(parts[1])
	var claims map[string]any
	_ = json.Unmarshal(raw, &claims)
	if claims["aud"] != "http://"+r.Host || claims["sub"] != "mailto:ops@example.com" {
		f.t.Errorf("claims %v", claims)
	}
	pubRaw := mustB64(f.t, f.pub)
	key, err := ecdsa.ParseUncompressedPublicKey(elliptic.P256(), pubRaw)
	if err != nil {
		f.t.Fatal(err)
	}
	sig, _ := base64.RawURLEncoding.DecodeString(parts[2])
	sum := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	if !ecdsa.Verify(key, sum[:], new(big.Int).SetBytes(sig[:32]), new(big.Int).SetBytes(sig[32:])) {
		f.t.Error("vapid signature does not verify")
	}
	plain, err := Decrypt(body, f.ua, f.auth)
	if err != nil {
		f.t.Errorf("decrypt: %v", err)
	}
	f.got = append(f.got, plain)
	w.WriteHeader(f.status)
}

func TestSend(t *testing.T) {
	keys, _ := GenerateKeys()
	ua, _ := ecdh.P256().GenerateKey(rand.Reader)
	auth := make([]byte, 16)
	_, _ = rand.Read(auth)
	f := &fakeService{ua: ua, auth: auth, pub: keys.Public, status: http.StatusCreated, t: t}
	srv := httptest.NewServer(f)
	defer srv.Close()
	s, err := NewSender(keys, "mailto:ops@example.com", srv.Client())
	if err != nil {
		t.Fatal(err)
	}
	sub := Subscription{Endpoint: srv.URL + "/push/abc", P256dh: b64(ua.PublicKey().Bytes()), Auth: b64(auth) + "=="}
	if err := s.Send(context.Background(), sub, []byte(`{"title":"Merhaba"}`), Options{Urgency: "high", Topic: "c1"}); err != nil {
		t.Fatal(err)
	}
	if len(f.got) != 1 || string(f.got[0]) != `{"title":"Merhaba"}` {
		t.Fatalf("received %q", f.got)
	}
	if f.hdr.Get("Content-Encoding") != "aes128gcm" || f.hdr.Get("TTL") != "43200" || f.hdr.Get("Urgency") != "high" || f.hdr.Get("Topic") != "c1" {
		t.Fatalf("headers %v", f.hdr)
	}
	f.status = http.StatusGone
	if err := s.Send(context.Background(), sub, []byte("x"), Options{}); !errors.Is(err, ErrGone) {
		t.Fatalf("gone: %v", err)
	}
	f.status = http.StatusTooManyRequests
	var se *StatusError
	if err := s.Send(context.Background(), sub, []byte("x"), Options{}); !errors.As(err, &se) || se.Status != 429 {
		t.Fatalf("429: %v", err)
	}
	if err := s.Send(context.Background(), sub, make([]byte, MaxPayload+1), Options{}); !errors.Is(err, ErrPayloadTooLarge) {
		t.Fatalf("large: %v", err)
	}
	if err := s.Send(context.Background(), Subscription{Endpoint: "ftp://x", P256dh: sub.P256dh, Auth: sub.Auth}, []byte("x"), Options{}); !errors.Is(err, ErrInvalidSubscription) {
		t.Fatalf("invalid: %v", err)
	}
	if _, err := NewSender(keys, "ops@example.com", srv.Client()); err == nil {
		t.Fatal("subject without scheme accepted")
	}
}
