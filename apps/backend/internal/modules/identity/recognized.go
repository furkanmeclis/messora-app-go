package identity

import (
	"bytes"
	"context"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ── Recognised devices (docs/SIGN_IN.md) ───────────────────────────────────
//
// A browser (its random cookie) or an app installation (its installation
// ID) where the account signed in with more than its password. There the
// password alone is enough; elsewhere a code is e-mailed while two-factor
// sign-in is off. The address a request comes from plays no part.

const (
	browserTokenPrefix = "msd_"
	recognizedTTL      = 180 * 24 * time.Hour

	deviceWeb    = "web"
	deviceMobile = "mobile"
)

// browser is the panel's device cookie of a request: the value the BFF sent
// and, once a sign-in made the browser recognised, the one it must store.
type browser struct{ token, issued string }

type browserKey struct{}

// withBrowser puts the request's device cookie ("" for none) in ctx.
func withBrowser(ctx context.Context, token string) (context.Context, *browser) {
	b := &browser{}
	if strings.HasPrefix(token, browserTokenPrefix) && len(token) <= 200 {
		b.token = token
	}
	return context.WithValue(ctx, browserKey{}, b), b
}

func browserOf(ctx context.Context) *browser {
	b, _ := ctx.Value(browserKey{}).(*browser)
	return b
}

// signInDevice is the device of a sign-in. The zero value is an unknown one:
// never recognised and never recorded.
type signInDevice struct {
	kind, label string
	hash        []byte
	browser     *browser
}

// webDevice is the browser of a panel request (zero without withBrowser).
func webDevice(ctx context.Context) signInDevice {
	b := browserOf(ctx)
	if b == nil {
		return signInDevice{}
	}
	d := signInDevice{kind: deviceWeb, label: clip(deviceOf(principal.Meta(ctx).UserAgent), 200), browser: b}
	if b.token != "" {
		d.hash = crypto.HashToken(b.token)
	}
	return d
}

func installationHash(id string) []byte { return crypto.HashToken("installation:" + id) }

// recognition is the app installation as a sign-in device.
func (d mobileDevice) recognition() signInDevice {
	return signInDevice{kind: deviceMobile, label: clip(d.label(), 200), hash: installationHash(d.InstallationID)}
}

// signInProof is what a sign-in showed, for the session it opens.
type signInProof struct {
	device signInDevice
	// proven: more than the password (a code, a passkey, Google or Apple,
	// an e-mailed link), which makes the device recognised.
	proven bool
	// check, if set, runs on the locked account before the session opens.
	check func(u db.User) error
	// note, if set, goes into the sign-in's audit entry.
	note string
	// on: the e-mail code is switched on (set by loadProof).
	on bool
}

// provenProof is a panel sign-in that showed more than the password.
func provenProof(ctx context.Context) signInProof {
	return signInProof{device: webDevice(ctx), proven: true}
}

// passwordProof is a sign-in with the password alone. The account, locked
// when the session opens, must still be the one that was checked.
func passwordProof(u db.User, d signInDevice) signInProof {
	was := accountFingerprint(u)
	return signInProof{device: d, check: func(now db.User) error {
		if now.TotpConfirmedAt != nil || !constantTimeEqual(was, accountFingerprint(now)) {
			return errInvalidCredentials
		}
		return nil
	}}
}

// loadProof completes a proof before the session's transaction. Recording
// devices never stands in the way of a sign-in that is allowed.
func (s *Service) loadProof(ctx context.Context, p signInProof) signInProof {
	if p.device.kind == "" {
		return p
	}
	pol, err := s.signInPolicy(ctx)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "read the sign-in settings", "err", err)
		return p
	}
	p.on = pol.EmailCode
	return p
}

// recognized reports whether the account's sign-ins on d need no code.
func (s *Service) recognized(ctx context.Context, userID uuid.UUID, d signInDevice) (bool, error) {
	if len(d.hash) == 0 {
		return false, nil
	}
	return s.q.IsRecognizedDevice(ctx, db.IsRecognizedDeviceParams{UserID: userID, Kind: d.kind, TokenHash: d.hash})
}

// recordDevice notes a sign-in's device: a proven one becomes recognised, a
// recognised one is used again. session is uuid.Nil without a session.
func (s *Service) recordDevice(ctx context.Context, q *db.Queries, userID uuid.UUID, p signInProof, session uuid.UUID) error {
	d := p.device
	if !p.on || d.kind == "" {
		return nil
	}
	// The session remembers its device: ending it in the list forgets the
	// device, however many sessions were opened there since.
	link := func(device uuid.UUID) error {
		if session == uuid.Nil {
			return nil
		}
		return q.SetSessionRecognizedDevice(ctx, db.SetSessionRecognizedDeviceParams{ID: session, UserID: userID, RecognizedDeviceID: &device})
	}
	expires := s.now().Add(recognizedTTL)
	if len(d.hash) > 0 {
		id, err := q.TouchRecognizedDevice(ctx, db.TouchRecognizedDeviceParams{UserID: userID, Kind: d.kind, TokenHash: d.hash,
			ExpiresAt: expires, Label: d.label})
		if err == nil {
			if d.browser != nil {
				d.browser.issued = d.browser.token // the cookie lasts as long again
			}
			return link(id)
		}
		if !isNoRows(err) {
			return err
		}
	}
	if !p.proven {
		return nil
	}
	if d.browser != nil {
		// Always a new value, never one the request brought along.
		token, err := crypto.NewToken(browserTokenPrefix)
		if err != nil {
			return err
		}
		hash := crypto.HashToken(token)
		if len(d.hash) > 0 {
			if err := q.RotateRecognizedDeviceToken(ctx, db.RotateRecognizedDeviceTokenParams{NewHash: hash, OldHash: d.hash}); err != nil {
				return err
			}
		}
		d.hash, d.browser.issued = hash, token
	}
	id, err := q.UpsertRecognizedDevice(ctx, db.UpsertRecognizedDeviceParams{UserID: userID, Kind: d.kind, TokenHash: d.hash,
		Label: d.label, ExpiresAt: expires})
	if err != nil {
		return err
	}
	return link(id)
}

// recognizeBrowser records the browser an e-mailed link of the account was
// followed in (address confirmation, password reset). Best effort.
func (s *Service) recognizeBrowser(ctx context.Context, userID uuid.UUID) {
	p := s.loadProof(ctx, provenProof(ctx))
	// Without a platform sender such links travel through the company's own
	// mail server.
	if !p.on || !s.mail.Enabled(tenant.System(ctx)) {
		return
	}
	if err := s.platformTx(ctx, func(q *db.Queries) error {
		return s.recordDevice(tenant.Platform(ctx), q, userID, p, uuid.Nil)
	}); err != nil {
		p.device.browser.issued = ""
		s.o.Logger.WarnContext(ctx, "record the recognised browser", "err", err)
	}
}

// forgetSessionDevice forgets the device a session was opened on.
func (s *Service) forgetSessionDevice(ctx context.Context, q *db.Queries, userID, session uuid.UUID) error {
	inst, err := q.InstallationOfSession(ctx, db.InstallationOfSessionParams{ID: session, UserID: userID})
	if err == nil {
		return s.forgetInstallation(ctx, q, userID, inst)
	}
	if !isNoRows(err) {
		return err
	}
	_, err = q.DeleteRecognizedDeviceOfSession(ctx, db.DeleteRecognizedDeviceOfSessionParams{UserID: userID, SessionID: session})
	return err
}

func (s *Service) forgetInstallation(ctx context.Context, q *db.Queries, userID uuid.UUID, installation string) error {
	_, err := q.DeleteRecognizedDeviceByToken(ctx, db.DeleteRecognizedDeviceByTokenParams{UserID: userID, Kind: deviceMobile, TokenHash: installationHash(installation)})
	return err
}

// ListRecognizedDevices returns the account's recognised devices.
func (s *Service) ListRecognizedDevices(ctx context.Context, p *principal.Principal) ([]api.RecognizedDevice, error) {
	out := []api.RecognizedDevice{}
	if p.Support != nil {
		return out, nil
	}
	rows, err := s.q.ListRecognizedDevices(ctx, p.ID)
	if err != nil {
		return nil, err
	}
	cur := webDevice(ctx)
	if p.Mobile() {
		d, err := s.q.GetMobileDevice(ctx, p.DeviceID)
		if err != nil {
			return nil, err
		}
		cur = signInDevice{kind: deviceMobile, hash: installationHash(d.InstallationID)}
	}
	for _, r := range rows {
		out = append(out, api.RecognizedDevice{Id: r.ID, Kind: api.RecognizedDeviceKind(r.Kind), Label: r.Label, CreatedAt: r.CreatedAt,
			LastUsedAt: r.LastUsedAt, ExpiresAt: r.ExpiresAt, Current: r.Kind == cur.kind && len(cur.hash) > 0 && bytes.Equal(r.TokenHash, cur.hash)})
	}
	return out, nil
}

// ForgetRecognizedDevice removes one of them; its sessions stay.
func (s *Service) ForgetRecognizedDevice(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	if p.Support != nil {
		return errSupportForbidden
	}
	return s.tx(ctx, func(q *db.Queries) error {
		n, err := q.DeleteRecognizedDevice(ctx, db.DeleteRecognizedDeviceParams{ID: id, UserID: p.ID})
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("Device not found")
		}
		return audit.Record(ctx, q, audit.Entry{Action: "user.recognized_device_forget", EntityType: "user", EntityID: uuidPtr(p.ID),
			Changes: map[string]any{"recognized_device_id": id}})
	})
}
