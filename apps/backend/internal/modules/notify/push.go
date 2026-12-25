package notify

import (
	"context"
	"crypto/ecdh"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/platform/webpush"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// SettingWebPush is the platform setting with the VAPID key pair.
const SettingWebPush = "web_push"

// webPushAD binds the sealed private key to its setting.
const webPushAD = "platform:web_push.vapid"

// pushCacheTTL is how long replicas keep the web push settings.
const pushCacheTTL = 30 * time.Second

// pushSettings is the stored document (the private key sealed).
type pushSettings struct {
	Enabled       bool   `json:"enabled"`
	Subject       string `json:"subject"`
	PublicKey     string `json:"public_key"`
	PrivateKeyEnc []byte `json:"private_key_enc,omitempty"`
}

func (p pushSettings) usable() bool {
	return p.Enabled && p.PublicKey != "" && len(p.PrivateKeyEnc) > 0
}

// loadPush reads the settings, cached for pushCacheTTL.
func (s *Service) loadPush(ctx context.Context) (pushSettings, error) {
	s.mu.Lock()
	if s.pushCache != nil && s.now().Sub(s.pushAt) < pushCacheTTL {
		v := *s.pushCache
		s.mu.Unlock()
		return v, nil
	}
	s.mu.Unlock()
	var out pushSettings
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), SettingWebPush)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
	case err != nil:
		return out, err
	default:
		if err := json.Unmarshal(raw, &out); err != nil {
			return out, fmt.Errorf("notify: corrupt web push settings: %w", err)
		}
	}
	s.mu.Lock()
	s.pushCache, s.pushAt = &out, s.now()
	s.mu.Unlock()
	return out, nil
}

func (s *Service) invalidatePush() {
	s.mu.Lock()
	s.pushCache = nil
	s.mu.Unlock()
}

// sender returns the web push sender, nil when web push is off.
func (s *Service) sender(ctx context.Context) (*webpush.Sender, error) {
	p, err := s.loadPush(ctx)
	if err != nil || !p.usable() || s.o.Sealer == nil {
		return nil, err
	}
	priv, err := s.o.Sealer.Open(p.PrivateKeyEnc, webPushAD)
	if err != nil {
		return nil, fmt.Errorf("notify: web push key: %w", err)
	}
	return webpush.NewSender(webpush.Keys{Public: p.PublicKey, Private: string(priv)}, p.Subject, s.push)
}

// PlatformWebPush is the admin panel's view.
func (s *Service) PlatformWebPush(ctx context.Context) (api.PlatformWebPush, error) {
	s.invalidatePush()
	p, err := s.loadPush(ctx)
	if err != nil {
		return api.PlatformWebPush{}, err
	}
	return api.PlatformWebPush{Enabled: p.Enabled, Configured: p.PublicKey != "", PublicKey: p.PublicKey, Subject: p.Subject}, nil
}

// UpdatePlatformWebPush stores the settings; the first save and
// regenerate create a key pair.
func (s *Service) UpdatePlatformWebPush(ctx context.Context, in api.PlatformWebPushInput) (api.PlatformWebPush, error) {
	subject := strings.TrimSpace(in.Subject)
	if !validSubject(subject) {
		return api.PlatformWebPush{}, apperr.Validation("subject", "Use a mailto: address or an https:// URL.")
	}
	if s.o.PlatformTx == nil || s.o.Sealer == nil {
		return api.PlatformWebPush{}, apperr.Unavailable("WEB_PUSH_UNAVAILABLE", "Web push cannot be configured here.")
	}
	s.invalidatePush()
	cur, err := s.loadPush(ctx)
	if err != nil {
		return api.PlatformWebPush{}, err
	}
	regenerated := false
	if cur.PublicKey == "" || (in.RegenerateKeys != nil && *in.RegenerateKeys) {
		k, err := webpush.GenerateKeys()
		if err != nil {
			return api.PlatformWebPush{}, err
		}
		enc, err := s.o.Sealer.Seal([]byte(k.Private), webPushAD)
		if err != nil {
			return api.PlatformWebPush{}, err
		}
		cur.PublicKey, cur.PrivateKeyEnc, regenerated = k.Public, enc, true
	}
	cur.Enabled, cur.Subject = in.Enabled, subject
	b, _ := json.Marshal(cur)
	pctx := tenant.Platform(ctx)
	err = s.o.PlatformTx(ctx, func(q *db.Queries) error {
		if err := q.UpsertPlatformSetting(pctx, db.UpsertPlatformSettingParams{Key: SettingWebPush, Value: b}); err != nil {
			return err
		}
		return audit.Record(pctx, q, audit.Entry{Action: "platform.web_push_update", EntityType: "platform_settings",
			Changes: map[string]any{"enabled": cur.Enabled, "subject": cur.Subject, "keys_regenerated": regenerated}})
	})
	s.invalidatePush()
	if err != nil {
		return api.PlatformWebPush{}, err
	}
	return s.PlatformWebPush(ctx)
}

func validSubject(s string) bool {
	if strings.HasPrefix(s, "mailto:") {
		return strings.Contains(s, "@") && len(s) > 10
	}
	u, err := url.Parse(s)
	return err == nil && u.Scheme == "https" && u.Host != ""
}

// ── The person's devices ──────────────────────────────────────────────────

var errNotFound = apperr.NotFound("Device not found.")

// PushDevices lists the caller's devices and whether web push is on.
func (s *Service) PushDevices(ctx context.Context, p *principal.Principal) (api.PushSubscriptionList, error) {
	out := api.PushSubscriptionList{Items: []api.PushSubscription{}}
	cfg, err := s.loadPush(ctx)
	if err != nil {
		return out, err
	}
	if cfg.usable() {
		out.Enabled, out.PublicKey = true, cfg.PublicKey
	}
	subs, err := s.q.ListPushSubscriptions(ctx, p.ID)
	if err != nil {
		return out, err
	}
	for _, sub := range subs {
		out.Items = append(out.Items, toAPIDevice(sub))
	}
	return out, nil
}

func toAPIDevice(sub db.PushSubscription) api.PushSubscription {
	return api.PushSubscription{Id: sub.ID, UserAgent: sub.UserAgent, CreatedAt: sub.CreatedAt, LastUsedAt: sub.LastUsedAt}
}

// AddPushDevice stores a browser's subscription for the caller.
func (s *Service) AddPushDevice(ctx context.Context, p *principal.Principal, in api.PushSubscriptionInput) (api.PushSubscription, error) {
	cfg, err := s.loadPush(ctx)
	if err != nil {
		return api.PushSubscription{}, err
	}
	if !cfg.usable() {
		return api.PushSubscription{}, apperr.Conflict("WEB_PUSH_DISABLED", "Web push is not available.")
	}
	if _, err := s.safe.CheckURL(in.Endpoint); err != nil {
		return api.PushSubscription{}, apperr.Validation("endpoint", "The push service address is not allowed.")
	}
	if b, err := unb64url(in.Keys.P256dh); err != nil || !validPoint(b) {
		return api.PushSubscription{}, apperr.Validation("keys.p256dh", "Not a P-256 public key.")
	}
	if !validKey(in.Keys.Auth, 16) {
		return api.PushSubscription{}, apperr.Validation("keys.auth", "Not a 16-byte secret.")
	}
	ua := ""
	if in.UserAgent != nil {
		ua = clip(strings.TrimSpace(*in.UserAgent), 300)
	}
	sub, err := s.q.UpsertPushSubscription(ctx, db.UpsertPushSubscriptionParams{UserID: p.ID, Endpoint: in.Endpoint,
		P256dh: strings.TrimRight(in.Keys.P256dh, "="), Auth: strings.TrimRight(in.Keys.Auth, "="), UserAgent: ua})
	if err != nil {
		return api.PushSubscription{}, err
	}
	return toAPIDevice(sub), nil
}

// validPoint reports whether b is an uncompressed P-256 public key.
func validPoint(b []byte) bool {
	_, err := ecdh.P256().NewPublicKey(b)
	return err == nil
}

func validKey(s string, n int) bool {
	b, err := unb64url(s)
	return err == nil && len(b) == n
}

// RemovePushDevice deletes one of the caller's devices.
func (s *Service) RemovePushDevice(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	n, err := s.q.DeletePushSubscription(ctx, db.DeletePushSubscriptionParams{ID: id, UserID: p.ID})
	if err != nil {
		return err
	}
	if n == 0 {
		return errNotFound
	}
	return nil
}

var testPushBody = map[string]string{
	"tr": "Deneme bildirimi: bu cihazda web bildirimleri çalışıyor.",
	"en": "Test notification: web push works on this device.",
	"de": "Testbenachrichtigung: Web-Push funktioniert auf diesem Gerät.",
	"es": "Notificación de prueba: las notificaciones web funcionan en este dispositivo.",
	"fr": "Notification de test : les notifications web fonctionnent sur cet appareil.", //nolint:misspell // French "appareil"
	"it": "Notifica di prova: le notifiche web funzionano su questo dispositivo.",
}

// TestPush sends a test message to the caller's devices.
func (s *Service) TestPush(ctx context.Context, p *principal.Principal, locale string) (sent, failed int, err error) {
	cfg, err := s.loadPush(ctx)
	if err != nil {
		return 0, 0, err
	}
	if !cfg.usable() {
		return 0, 0, apperr.Conflict("WEB_PUSH_DISABLED", "Web push is not available.")
	}
	body, ok := testPushBody[langOf(locale)]
	if !ok {
		body = testPushBody["en"]
	}
	return s.pushTo(ctx, p.ID, pushMessage{Title: "Messora", Body: body, URL: s.link(ctx, "/account/notifications"), Tag: "test", Test: true})
}
