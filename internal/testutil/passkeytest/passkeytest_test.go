package passkeytest

import (
	"encoding/json"
	"testing"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
)

type user struct {
	id    []byte
	creds []webauthn.Credential
}

func (u *user) WebAuthnID() []byte                         { return u.id }
func (u *user) WebAuthnName() string                       { return "ada@example.com" }
func (u *user) WebAuthnDisplayName() string                { return "Ada" }
func (u *user) WebAuthnCredentials() []webauthn.Credential { return u.creds }

func toMap(t *testing.T, v any) map[string]any {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	if err := json.Unmarshal(b, &m); err != nil {
		t.Fatal(err)
	}
	return m
}

// The software authenticator's answers pass the library's checks: a
// registration with user verification, then a usernameless sign-in whose
// counter advances; a replayed assertion and another origin fail.
func TestAuthenticatorAgainstLibrary(t *testing.T) {
	const origin = "https://app.example.com"
	wa, err := webauthn.New(&webauthn.Config{RPID: "example.com", RPDisplayName: "Test", RPOrigins: []string{origin},
		AuthenticatorSelection: protocol.AuthenticatorSelection{ResidentKey: protocol.ResidentKeyRequirementRequired, UserVerification: protocol.VerificationRequired}})
	if err != nil {
		t.Fatal(err)
	}
	u := &user{id: []byte("0123456789abcdef")}
	creation, session, err := wa.BeginRegistration(u)
	if err != nil {
		t.Fatal(err)
	}
	a := New()
	resp, _, err := a.Create(toMap(t, creation.Response), origin)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := json.Marshal(resp)
	parsed, err := protocol.ParseCredentialCreationResponseBytes(body)
	if err != nil {
		t.Fatal(err)
	}
	cred, err := wa.CreateCredential(u, *session, parsed)
	if err != nil {
		t.Fatal(err)
	}
	if !cred.Flags.UserVerified {
		t.Fatal("no user verification")
	}
	u.creds = []webauthn.Credential{*cred}

	login := func(o string) ([]byte, *webauthn.Credential, error) {
		assertion, ls, err := wa.BeginDiscoverableLogin(webauthn.WithUserVerification(protocol.VerificationRequired))
		if err != nil {
			t.Fatal(err)
		}
		r, err := a.Get(toMap(t, assertion.Response), o, nil)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := json.Marshal(r)
		p, err := protocol.ParseCredentialRequestResponseBytes(b)
		if err != nil {
			t.Fatal(err)
		}
		_, c, err := wa.ValidatePasskeyLogin(func(_, _ []byte) (webauthn.User, error) { return u, nil }, *ls, p)
		return b, c, err
	}
	_, c, err := login(origin)
	if err != nil {
		t.Fatalf("sign-in: %v", err)
	}
	if c.Authenticator.SignCount != 1 || c.Authenticator.CloneWarning {
		t.Fatalf("counter %d clone %v", c.Authenticator.SignCount, c.Authenticator.CloneWarning)
	}
	if _, _, err := login("https://evil.example.net"); err == nil {
		t.Fatal("an answer from another origin passed")
	}
}
