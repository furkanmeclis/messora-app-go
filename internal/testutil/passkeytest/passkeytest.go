// Package passkeytest is a software WebAuthn authenticator for tests: it
// answers the options Messora's API returns (PublicKeyCredential*OptionsJSON)
// the way a browser with a platform passkey would, with "none" attestation,
// ES256 keys, user presence and user verification.
package passkeytest

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"sync"

	"github.com/go-webauthn/webauthn/protocol/webauthncbor"
	"github.com/go-webauthn/webauthn/protocol/webauthncose"
)

var b64 = base64.RawURLEncoding

// Authenticator flags (WebAuthn §6.1).
const (
	flagUP = 0x01
	flagUV = 0x04
	flagAT = 0x40
)

// Credential is a passkey held by the authenticator.
type Credential struct {
	ID         []byte
	RPID       string
	UserHandle []byte
	key        *ecdsa.PrivateKey
	counter    uint32
}

// Authenticator holds passkeys (discoverable credentials).
type Authenticator struct {
	mu    sync.Mutex
	creds []*Credential
	// NoUV leaves out user verification (a security key without a PIN).
	NoUV bool
}

// New returns an empty authenticator.
func New() *Authenticator { return &Authenticator{} }

func str(m map[string]any, path ...string) string {
	var cur any = m
	for _, p := range path {
		mm, _ := cur.(map[string]any)
		cur = mm[p]
	}
	s, _ := cur.(string)
	return s
}

func (a *Authenticator) flags() byte {
	if a.NoUV {
		return flagUP
	}
	return flagUP | flagUV
}

// Create answers creation options at origin (navigator.credentials.create)
// and returns the credential's JSON (PublicKeyCredential.toJSON()).
func (a *Authenticator) Create(options map[string]any, origin string) (map[string]any, *Credential, error) {
	challenge, rpID := str(options, "challenge"), str(options, "rp", "id")
	user, err := b64.DecodeString(str(options, "user", "id"))
	if err != nil || challenge == "" || rpID == "" {
		return nil, nil, fmt.Errorf("passkeytest: bad creation options %v", options)
	}
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, nil, err
	}
	id := make([]byte, 32)
	_, _ = rand.Read(id)
	pub, err := key.PublicKey.ECDH()
	if err != nil {
		return nil, nil, err
	}
	raw := pub.Bytes() // 0x04 || X || Y
	cose, err := webauthncbor.Marshal(webauthncose.EC2PublicKeyData{
		PublicKeyData: webauthncose.PublicKeyData{KeyType: int64(webauthncose.EllipticKey), Algorithm: int64(webauthncose.AlgES256)},
		Curve:         1, XCoord: raw[1:33], YCoord: raw[33:65],
	})
	if err != nil {
		return nil, nil, err
	}
	cred := &Credential{ID: id, RPID: rpID, UserHandle: user, key: key}
	rpHash := sha256.Sum256([]byte(rpID))
	auth := append([]byte{}, rpHash[:]...)
	auth = append(auth, a.flags()|flagAT)
	auth = binary.BigEndian.AppendUint32(auth, 0)
	auth = append(auth, make([]byte, 16)...)                    // AAGUID
	auth = binary.BigEndian.AppendUint16(auth, uint16(len(id))) //nolint:gosec // 32 bytes
	auth = append(auth, id...)
	auth = append(auth, cose...)
	att, err := webauthncbor.Marshal(map[string]any{"fmt": "none", "attStmt": map[string]any{}, "authData": auth})
	if err != nil {
		return nil, nil, err
	}
	cd, _ := json.Marshal(map[string]any{"type": "webauthn.create", "challenge": challenge, "origin": origin, "crossOrigin": false})
	a.mu.Lock()
	a.creds = append(a.creds, cred)
	a.mu.Unlock()
	return map[string]any{
		"id": b64.EncodeToString(id), "rawId": b64.EncodeToString(id), "type": "public-key",
		"authenticatorAttachment": "platform", "clientExtensionResults": map[string]any{},
		"response": map[string]any{"clientDataJSON": b64.EncodeToString(cd), "attestationObject": b64.EncodeToString(att), "transports": []string{"internal"}},
	}, cred, nil
}

// Get answers request options at origin (navigator.credentials.get) with
// the first passkey for the options' RP ID (or cred, when given).
func (a *Authenticator) Get(options map[string]any, origin string, cred *Credential) (map[string]any, error) {
	challenge, rpID := str(options, "challenge"), str(options, "rpId")
	if cred == nil {
		a.mu.Lock()
		for _, c := range a.creds {
			if c.RPID == rpID {
				cred = c
				break
			}
		}
		a.mu.Unlock()
	}
	if cred == nil {
		return nil, errors.New("passkeytest: no passkey for " + rpID)
	}
	a.mu.Lock()
	cred.counter++
	n := cred.counter
	a.mu.Unlock()
	rpHash := sha256.Sum256([]byte(rpID))
	auth := append([]byte{}, rpHash[:]...)
	auth = append(auth, a.flags())
	auth = binary.BigEndian.AppendUint32(auth, n)
	cd, _ := json.Marshal(map[string]any{"type": "webauthn.get", "challenge": challenge, "origin": origin, "crossOrigin": false})
	cdHash := sha256.Sum256(cd)
	digest := sha256.Sum256(append(append([]byte{}, auth...), cdHash[:]...))
	sig, err := ecdsa.SignASN1(rand.Reader, cred.key, digest[:])
	if err != nil {
		return nil, err
	}
	return map[string]any{
		"id": b64.EncodeToString(cred.ID), "rawId": b64.EncodeToString(cred.ID), "type": "public-key",
		"authenticatorAttachment": "platform", "clientExtensionResults": map[string]any{},
		"response": map[string]any{"clientDataJSON": b64.EncodeToString(cd), "authenticatorData": b64.EncodeToString(auth),
			"signature": b64.EncodeToString(sig), "userHandle": b64.EncodeToString(cred.UserHandle)},
	}, nil
}
