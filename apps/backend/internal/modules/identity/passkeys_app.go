package identity

import (
	"context"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/go-webauthn/webauthn/webauthn"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Passkeys in the mobile app (docs/SIGN_IN.md) ───────────────────────────
//
// The RP ID is the panel's, so one passkey works in both; the ceremonies
// are the app's own, bound to its platform, and accept only what a native
// app sends as its origin: the RP ID's https origin on iOS, the hash of the
// signing certificate on Android.

const (
	platformIOS     = "ios"
	platformAndroid = "android"

	apkKeyHash         = "android:apk-key-hash:"
	defaultAndroidApp  = "tech.messora.app"
	relationPasskeys   = "delegate_permission/common.get_login_creds"
	associationTimeout = 10 * time.Second
	maxAssociationFile = 128 << 10
)

// AppIdentity is what the stores and the signing keys call the app: the
// values behind the association files of the panel and the website.
type AppIdentity struct {
	// AppleIDs are <team ID>.<bundle ID>.
	AppleIDs       []string
	AndroidPackage string
	// AndroidCerts are SHA-256 fingerprints, upper-case hex joined by colons.
	AndroidCerts []string
}

var (
	appleAppID     = regexp.MustCompile(`^[A-Z0-9]{10}\.[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$`)
	androidPackage = regexp.MustCompile(`^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$`)
)

// ParseAppIdentity reads MOBILE_APPLE_APP_IDS, MOBILE_ANDROID_PACKAGE and
// MOBILE_ANDROID_CERT_SHA256 as the panel does (apps/web/src/lib/app-links.ts):
// lists separated by commas or spaces, invalid entries dropped.
func ParseAppIdentity(appleIDs, pkg, certs string) AppIdentity {
	list := func(v string) []string {
		return strings.FieldsFunc(v, func(r rune) bool { return r == ',' || r == ' ' || r == '\n' || r == '\t' || r == '\r' })
	}
	out := AppIdentity{AndroidPackage: strings.TrimSpace(pkg)}
	if out.AndroidPackage == "" {
		out.AndroidPackage = defaultAndroidApp
	}
	for _, id := range list(appleIDs) {
		if appleAppID.MatchString(id) && !slices.Contains(out.AppleIDs, id) {
			out.AppleIDs = append(out.AppleIDs, id)
		}
	}
	if !androidPackage.MatchString(out.AndroidPackage) {
		return out
	}
	for _, c := range list(certs) {
		b, err := hex.DecodeString(strings.ReplaceAll(c, ":", ""))
		if err != nil || len(b) != 32 {
			continue
		}
		parts := make([]string, len(b))
		for i, x := range b {
			parts[i] = fmt.Sprintf("%02X", x)
		}
		if fp := strings.Join(parts, ":"); !slices.Contains(out.AndroidCerts, fp) {
			out.AndroidCerts = append(out.AndroidCerts, fp)
		}
	}
	return out
}

// androidOrigins are the origins Android apps signed with the certificates
// send.
func (a AppIdentity) androidOrigins() []string {
	out := make([]string, 0, len(a.AndroidCerts))
	for _, c := range a.AndroidCerts {
		b, _ := hex.DecodeString(strings.ReplaceAll(c, ":", ""))
		out = append(out, apkKeyHash+base64.RawURLEncoding.EncodeToString(b))
	}
	return out
}

// party is the relying party of one ceremony: the library's configuration,
// what the ceremony is bound to, and its kinds in Redis.
type party struct {
	wa              *webauthn.WebAuthn
	origin          string
	login, register string
	// origins, if set, are the only ones accepted (the app's ceremonies).
	origins []string
}

func (p party) accepts(origin string) bool {
	return p.origins == nil || slices.Contains(p.origins, origin)
}

func (s *Service) webParty(ctx context.Context) (party, error) {
	wa, err := s.relyingParty(ctx)
	if err != nil {
		return party{}, err
	}
	return party{wa: wa, origin: wa.Config.RPOrigins[0], login: "login", register: "register"}, nil
}

// AppPasskeys reports whether the app may offer passkeys at this address:
// switched on, configured for both platforms, and under the base domain.
func (s *Service) AppPasskeys(ctx context.Context) bool {
	if !s.PasskeyHost(ctx) || len(s.o.App.AppleIDs) == 0 || len(s.o.App.AndroidCerts) == 0 {
		return false
	}
	p, err := s.signInPolicy(ctx)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "read the sign-in settings", "err", err)
	}
	return err == nil && p.AppPasskeys
}

func (s *Service) appParty(ctx context.Context, platform string) (party, error) {
	if !s.AppPasskeys(ctx) {
		return party{}, errPasskeysUnavailable
	}
	out := party{origin: "app:" + platform, login: "app-login", register: "app-register"}
	// The library wants a web origin next to Android's; accepts leaves
	// only the platform's own.
	web, opaque := "https://"+s.o.Hosts.Base, []string(nil)
	switch platform {
	case platformIOS:
		out.origins = []string{web}
	case platformAndroid:
		opaque = s.o.App.androidOrigins()
		out.origins = opaque
	default:
		return party{}, errPasskeysUnavailable
	}
	var err error
	out.wa, err = newRelyingParty(s.o.Hosts.Base, []string{web}, opaque)
	return out, err
}

// partyOf is the relying party of a signed-in person's session: the app's
// for a mobile session, else the web's.
func (s *Service) partyOf(ctx context.Context, p *principal.Principal) (party, error) {
	if !p.Mobile() {
		return s.webParty(ctx)
	}
	d, err := s.q.GetMobileDevice(ctx, p.DeviceID)
	if err != nil {
		return party{}, errInvalidSession
	}
	return s.appParty(ctx, d.Platform)
}

// StartMobilePasskeyLogin begins a passkey sign-in in the app.
func (s *Service) StartMobilePasskeyLogin(ctx context.Context, platform string) (api.PasskeyOptions, error) {
	rp, err := s.appParty(ctx, platform)
	if err != nil {
		return api.PasskeyOptions{}, err
	}
	return s.startPasskeyLogin(ctx, rp)
}

// MobilePasskeyLogin signs the app in with a passkey, which is both factors.
func (s *Service) MobilePasskeyLogin(ctx context.Context, req api.MobilePasskeyLoginRequest) (api.MobileSession, error) {
	dev := deviceFrom(req.Device)
	rp, err := s.appParty(ctx, dev.Platform)
	if err != nil {
		return api.MobileSession{}, err
	}
	u, row, err := s.verifyPasskeyLogin(ctx, rp, req.CeremonyToken, req.Credential)
	if err != nil {
		return api.MobileSession{}, err
	}
	res, err := s.mobileSignIn(ctx, u, req.Workspace, dev, mobilePasskey)
	if err != nil {
		return api.MobileSession{}, err
	}
	s.recordPasskeyUse(tenant.Enter(ctx, res.Session.Workspace.Id), u, row)
	return *res.Session, nil
}

// ── The association files ──────────────────────────────────────────────────

// SetAssociationClient replaces the HTTP client that reads the association
// files (tests).
func (s *Service) SetAssociationClient(c *http.Client) { s.association = c }

// checkAppAssociation fails unless the base domain serves both association
// files, as Apple and Google fetch them, with this server's values.
func (s *Service) checkAppAssociation(ctx context.Context) error {
	refuse := func(format string, args ...any) error {
		return apperr.Validation("app_passkeys", fmt.Sprintf(format, args...))
	}
	base, app := s.o.Hosts.Base, s.o.App
	switch {
	case base == "":
		return refuse("Passkeys need TENANT_BASE_DOMAIN.")
	case len(app.AppleIDs) == 0:
		return refuse("Set MOBILE_APPLE_APP_IDS on the server first.")
	case len(app.AndroidCerts) == 0:
		return refuse("Set MOBILE_ANDROID_CERT_SHA256 on the server first.")
	}
	ctx, cancel := context.WithTimeout(ctx, associationTimeout)
	defer cancel()

	appleURL := "https://" + base + "/.well-known/apple-app-site-association"
	var apple struct {
		WebCredentials struct {
			Apps []string `json:"apps"`
		} `json:"webcredentials"`
	}
	if err := s.readAssociation(ctx, appleURL, &apple); err != nil {
		return refuse("%s: %s", appleURL, err)
	}
	for _, id := range app.AppleIDs {
		if !slices.Contains(apple.WebCredentials.Apps, id) {
			return refuse("%s does not list %s under webcredentials.", appleURL, id)
		}
	}
	androidURL := "https://" + base + "/.well-known/assetlinks.json"
	var statements []struct {
		Relation []string `json:"relation"`
		Target   struct {
			Package string   `json:"package_name"`
			Certs   []string `json:"sha256_cert_fingerprints"`
		} `json:"target"`
	}
	if err := s.readAssociation(ctx, androidURL, &statements); err != nil {
		return refuse("%s: %s", androidURL, err)
	}
	var certs []string
	for _, st := range statements {
		if st.Target.Package == app.AndroidPackage && slices.Contains(st.Relation, relationPasskeys) {
			certs = append(certs, st.Target.Certs...)
		}
	}
	for _, c := range app.AndroidCerts {
		if !slices.Contains(certs, c) {
			return refuse("%s does not allow passkeys for every signing certificate of %s.", androidURL, app.AndroidPackage)
		}
	}
	return nil
}

func (s *Service) readAssociation(ctx context.Context, url string, v any) error {
	client := http.Client{Timeout: associationTimeout}
	if s.association != nil {
		client = *s.association
	}
	client.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	res, err := client.Do(req)
	if err != nil {
		s.o.Logger.InfoContext(ctx, "read an app association file", "url", url, "err", err)
		return errors.New("the file cannot be reached")
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("the answer is %d instead of 200", res.StatusCode)
	}
	if t, _, _ := mime.ParseMediaType(res.Header.Get("Content-Type")); t != "application/json" {
		return errors.New("the content type is not application/json")
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, maxAssociationFile)).Decode(v); err != nil {
		return errors.New("the file is not valid JSON")
	}
	return nil
}
