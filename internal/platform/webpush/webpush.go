// Package webpush sends Web Push messages (RFC 8030) with an encrypted
// payload (RFC 8291, aes128gcm content coding of RFC 8188) and VAPID
// application server identification (RFC 8292). It has no state: the
// caller keeps the subscriptions and the VAPID key pair.
//
// Push service endpoints come from browsers, so requests go through an
// SSRF-safe client (internal/platform/safehttp): https only, public
// addresses only, no redirects.
package webpush

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/hkdf"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// recordSize is the aes128gcm record size: one record carries the whole
// payload (MaxPayload), padded with the 0x02 delimiter.
const recordSize = 4096

// MaxPayload is the largest plaintext one message carries (4096 octets of
// record minus the 16-octet tag and the delimiter, minus room for the
// 86-octet header push services count too).
const MaxPayload = 3800

// Errors.
var (
	// ErrGone is returned when the push service says the subscription no
	// longer exists (404, 410): the caller deletes it.
	ErrGone = errors.New("webpush: subscription gone")
	// ErrPayloadTooLarge is returned for a payload over MaxPayload.
	ErrPayloadTooLarge = errors.New("webpush: payload too large")
	// ErrInvalidSubscription is returned for malformed keys or endpoints.
	ErrInvalidSubscription = errors.New("webpush: invalid subscription")
)

// Subscription is what PushManager.subscribe() returns in the browser:
// the push service endpoint and the user agent's keys (base64url).
type Subscription struct {
	Endpoint string
	P256dh   string
	Auth     string
}

// Keys is a VAPID key pair: the uncompressed P-256 public point and the
// 32-octet private scalar, both base64url without padding. The public key
// is the applicationServerKey the browser subscribes with.
type Keys struct {
	Public  string `json:"public_key"`
	Private string `json:"private_key"`
}

// GenerateKeys creates a VAPID key pair.
func GenerateKeys() (Keys, error) {
	k, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		return Keys{}, err
	}
	return Keys{Public: b64(k.PublicKey().Bytes()), Private: b64(k.Bytes())}, nil
}

// ParseKeys checks a key pair and returns the private key.
func ParseKeys(k Keys) (*ecdh.PrivateKey, error) {
	raw, err := unb64(k.Private)
	if err != nil {
		return nil, fmt.Errorf("webpush: private key: %w", err)
	}
	priv, err := ecdh.P256().NewPrivateKey(raw)
	if err != nil {
		return nil, fmt.Errorf("webpush: private key: %w", err)
	}
	if b64(priv.PublicKey().Bytes()) != strings.TrimRight(k.Public, "=") {
		return nil, errors.New("webpush: public key does not match the private key")
	}
	return priv, nil
}

func b64(b []byte) string { return base64.RawURLEncoding.EncodeToString(b) }

// unb64 accepts base64url with or without padding (browsers differ).
func unb64(s string) ([]byte, error) {
	return base64.RawURLEncoding.DecodeString(strings.TrimRight(s, "="))
}

// Encrypt encrypts plaintext for the user agent with a fresh ephemeral key
// and salt (RFC 8291). The result is the aes128gcm body: header (salt,
// record size, sender public key) followed by one record.
func Encrypt(plaintext []byte, uaPublic, authSecret []byte) ([]byte, error) {
	as, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		return nil, err
	}
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return nil, err
	}
	return encrypt(plaintext, uaPublic, authSecret, as, salt)
}

// encrypt is Encrypt with a given application server key and salt (the
// RFC 8291 test vector).
func encrypt(plaintext, uaPublic, authSecret []byte, as *ecdh.PrivateKey, salt []byte) ([]byte, error) {
	if len(plaintext) > MaxPayload {
		return nil, ErrPayloadTooLarge
	}
	if len(authSecret) != 16 || len(salt) != 16 {
		return nil, ErrInvalidSubscription
	}
	ua, err := ecdh.P256().NewPublicKey(uaPublic)
	if err != nil {
		return nil, ErrInvalidSubscription
	}
	shared, err := as.ECDH(ua)
	if err != nil {
		return nil, ErrInvalidSubscription
	}
	asPublic := as.PublicKey().Bytes()
	// key_info = "WebPush: info" || 0x00 || ua_public || as_public
	keyInfo := append(append([]byte("WebPush: info\x00"), uaPublic...), asPublic...)
	ikm, err := hkdf.Key(sha256.New, shared, authSecret, string(keyInfo), 32)
	if err != nil {
		return nil, err
	}
	cek, err := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: aes128gcm\x00", 16)
	if err != nil {
		return nil, err
	}
	nonce, err := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: nonce\x00", 12)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(cek)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	// The last (only) record ends with the 0x02 delimiter, no padding.
	record := append(append([]byte{}, plaintext...), 0x02)
	var out bytes.Buffer
	out.Write(salt)
	_ = binary.Write(&out, binary.BigEndian, uint32(recordSize))
	out.WriteByte(byte(len(asPublic))) //nolint:gosec // a P-256 public key is 65 octets
	out.Write(asPublic)
	out.Write(gcm.Seal(nil, nonce, record, nil))
	return out.Bytes(), nil
}

// vapidToken signs the VAPID JWT (ES256) for the endpoint's origin.
func vapidToken(endpoint *url.URL, subject string, priv *ecdh.PrivateKey, exp time.Time) (string, error) {
	header := b64([]byte(`{"typ":"JWT","alg":"ES256"}`))
	claims, err := json.Marshal(map[string]any{
		"aud": endpoint.Scheme + "://" + endpoint.Host,
		"exp": exp.Unix(),
		"sub": subject,
	})
	if err != nil {
		return "", err
	}
	signing := header + "." + b64(claims)
	key, err := ecdsaKey(priv)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256([]byte(signing))
	r, s, err := ecdsa.Sign(rand.Reader, key, sum[:])
	if err != nil {
		return "", err
	}
	// JWS ES256: r || s, each 32 octets.
	sig := make([]byte, 64)
	r.FillBytes(sig[:32])
	s.FillBytes(sig[32:])
	return signing + "." + b64(sig), nil
}

// ecdsaKey converts the ECDH key into the ECDSA key of the same scalar.
func ecdsaKey(priv *ecdh.PrivateKey) (*ecdsa.PrivateKey, error) {
	return ecdsa.ParseRawPrivateKey(elliptic.P256(), priv.Bytes())
}

// Options are the per-message push headers.
type Options struct {
	// TTL is how long the push service keeps an undelivered message
	// (default 12 hours).
	TTL time.Duration
	// Urgency is very-low, low, normal (default) or high.
	Urgency string
	// Topic replaces an undelivered message with the same topic (at most
	// 32 base64url characters).
	Topic string
}

// Sender sends messages with one VAPID identity.
type Sender struct {
	keys    Keys
	priv    *ecdh.PrivateKey
	subject string
	http    *http.Client
	now     func() time.Time
}

// NewSender returns a sender. subject is the contact the push services
// may use ("mailto:…" or an https URL); client must be SSRF-safe.
func NewSender(keys Keys, subject string, client *http.Client) (*Sender, error) {
	priv, err := ParseKeys(keys)
	if err != nil {
		return nil, err
	}
	if !strings.HasPrefix(subject, "mailto:") && !strings.HasPrefix(subject, "https://") {
		return nil, errors.New("webpush: subject must be a mailto: or https: URL")
	}
	return &Sender{keys: keys, priv: priv, subject: subject, http: client, now: time.Now}, nil
}

// PublicKey is the applicationServerKey of this sender.
func (s *Sender) PublicKey() string { return s.keys.Public }

// Send encrypts payload for sub and posts it to its push service. It
// returns ErrGone when the subscription has expired or was removed, and
// an error with the status for other refusals.
func (s *Sender) Send(ctx context.Context, sub Subscription, payload []byte, o Options) error {
	endpoint, err := url.Parse(sub.Endpoint)
	if err != nil || endpoint.Host == "" || (endpoint.Scheme != "https" && endpoint.Scheme != "http") {
		return ErrInvalidSubscription
	}
	uaPublic, err := unb64(sub.P256dh)
	if err != nil {
		return ErrInvalidSubscription
	}
	auth, err := unb64(sub.Auth)
	if err != nil {
		return ErrInvalidSubscription
	}
	body, err := Encrypt(payload, uaPublic, auth)
	if err != nil {
		return err
	}
	tok, err := vapidToken(endpoint, s.subject, s.priv, s.now().Add(12*time.Hour))
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, sub.Endpoint, bytes.NewReader(body))
	if err != nil {
		return ErrInvalidSubscription
	}
	ttl := o.TTL
	if ttl <= 0 {
		ttl = 12 * time.Hour
	}
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("Content-Encoding", "aes128gcm")
	req.Header.Set("TTL", strconv.Itoa(int(ttl.Seconds())))
	req.Header.Set("Authorization", "vapid t="+tok+", k="+s.keys.Public)
	if o.Urgency != "" {
		req.Header.Set("Urgency", o.Urgency)
	}
	if o.Topic != "" {
		req.Header.Set("Topic", o.Topic)
	}
	res, err := s.http.Do(req)
	if err != nil {
		return fmt.Errorf("webpush: %w", err)
	}
	defer res.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 4096))
	switch {
	case res.StatusCode == http.StatusNotFound || res.StatusCode == http.StatusGone:
		return ErrGone
	case res.StatusCode >= 200 && res.StatusCode < 300:
		return nil
	default:
		return &StatusError{Status: res.StatusCode}
	}
}

// StatusError is a refusal by the push service other than ErrGone.
type StatusError struct{ Status int }

func (e *StatusError) Error() string {
	return fmt.Sprintf("webpush: push service answered %d", e.Status)
}

// Decrypt reverses Encrypt with the user agent's private key and auth
// secret. Fake push services in tests use it to read what was sent.
func Decrypt(body []byte, uaPrivate *ecdh.PrivateKey, authSecret []byte) ([]byte, error) {
	if len(body) < 21 {
		return nil, errors.New("webpush: short body")
	}
	salt := body[:16]
	idlen := int(body[20])
	if len(body) < 21+idlen {
		return nil, errors.New("webpush: short header")
	}
	asPublic := body[21 : 21+idlen]
	as, err := ecdh.P256().NewPublicKey(asPublic)
	if err != nil {
		return nil, err
	}
	shared, err := uaPrivate.ECDH(as)
	if err != nil {
		return nil, err
	}
	uaPublic := uaPrivate.PublicKey().Bytes()
	keyInfo := append(append([]byte("WebPush: info\x00"), uaPublic...), asPublic...)
	ikm, err := hkdf.Key(sha256.New, shared, authSecret, string(keyInfo), 32)
	if err != nil {
		return nil, err
	}
	cek, _ := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: aes128gcm\x00", 16)
	nonce, _ := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: nonce\x00", 12)
	block, err := aes.NewCipher(cek)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	plain, err := gcm.Open(nil, nonce, body[21+idlen:], nil)
	if err != nil {
		return nil, err
	}
	i := bytes.LastIndexByte(plain, 0x02)
	if i < 0 {
		return nil, errors.New("webpush: no delimiter")
	}
	return plain[:i], nil
}
