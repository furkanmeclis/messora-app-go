package notify

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/expopush"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── Mobile push (the mobile_push channel; docs/MOBILE.md) ─────────────────
//
// The mobile app's notifications go through Expo's push service (one
// integration for FCM and APNs). Delivery follows the channel rules of
// Deliver: only new notifications (coalesced ones do not buzz again), never
// in quiet hours. A message carries IDs and the deep-link path; its words
// only when the person allows previews (else a neutral line, or how many
// customers wait). Expo's
// tickets are checked again after receiptDelay (receipts): a token Expo or
// the platform reports gone (DeviceNotRegistered) is removed, other
// refusals count towards maxPushFailures.

// SettingMobilePush is the platform setting of mobile push.
const SettingMobilePush = "mobile_push"

const (
	mobilePushAD = "platform:mobile_push.access_token"
	receiptDelay = 15 * time.Minute
)

type mobilePushSettings struct {
	Enabled        bool       `json:"enabled"`
	AccessTokenEnc []byte     `json:"access_token_enc,omitempty"`
	UpdatedAt      *time.Time `json:"updated_at,omitempty"`
}

func (s *Service) loadMobilePush(ctx context.Context) (mobilePushSettings, error) {
	var out mobilePushSettings
	raw, err := s.q.GetPlatformSetting(tenant.System(ctx), SettingMobilePush)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return out, nil
	case err != nil:
		return out, err
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return out, fmt.Errorf("notify: corrupt mobile push settings: %w", err)
	}
	return out, nil
}

func mobilePushView(m mobilePushSettings) api.PlatformMobilePush {
	return api.PlatformMobilePush{Enabled: m.Enabled, AccessTokenSet: len(m.AccessTokenEnc) > 0, UpdatedAt: m.UpdatedAt}
}

// PlatformMobilePush is the admin panel's view (the token never shown).
func (s *Service) PlatformMobilePush(ctx context.Context) (api.PlatformMobilePush, error) {
	m, err := s.loadMobilePush(ctx)
	if err != nil {
		return api.PlatformMobilePush{}, err
	}
	return mobilePushView(m), nil
}

// UpdatePlatformMobilePush stores the settings; the access token is sealed
// and write-only.
func (s *Service) UpdatePlatformMobilePush(ctx context.Context, in api.PlatformMobilePushInput) (api.PlatformMobilePush, error) {
	if s.o.PlatformTx == nil || s.o.Sealer == nil {
		return api.PlatformMobilePush{}, apperr.Unavailable("MOBILE_PUSH_UNAVAILABLE", "Mobile push cannot be configured here.")
	}
	cur, err := s.loadMobilePush(ctx)
	if err != nil {
		return api.PlatformMobilePush{}, err
	}
	tokenChanged := false
	switch {
	case in.ClearAccessToken != nil && *in.ClearAccessToken:
		cur.AccessTokenEnc, tokenChanged = nil, true
	case in.AccessToken != nil:
		t := strings.TrimSpace(*in.AccessToken)
		if len(t) < 20 || strings.ContainsAny(t, " \t\r\n") {
			return api.PlatformMobilePush{}, apperr.Validation("access_token", "This access token looks wrong (at least 20 characters, no spaces).")
		}
		if cur.AccessTokenEnc, err = s.o.Sealer.Seal([]byte(t), mobilePushAD); err != nil {
			return api.PlatformMobilePush{}, err
		}
		tokenChanged = true
	}
	now := s.now().UTC()
	cur.Enabled, cur.UpdatedAt = in.Enabled, &now
	b, _ := json.Marshal(cur)
	pctx := tenant.Platform(ctx)
	if err := s.o.PlatformTx(ctx, func(q *db.Queries) error {
		if err := q.UpsertPlatformSetting(pctx, db.UpsertPlatformSettingParams{Key: SettingMobilePush, Value: b}); err != nil {
			return err
		}
		return audit.Record(pctx, q, audit.Entry{Action: "platform.mobile_push_update", EntityType: "platform_settings",
			Changes: map[string]any{"enabled": cur.Enabled, "access_token_changed": tokenChanged}})
	}); err != nil {
		return api.PlatformMobilePush{}, err
	}
	return mobilePushView(cur), nil
}

// expo returns the Expo client, nil when mobile push is off.
func (s *Service) expo(ctx context.Context) (*expopush.Client, error) {
	m, err := s.loadMobilePush(ctx)
	if err != nil || !m.Enabled {
		return nil, err
	}
	token := ""
	if len(m.AccessTokenEnc) > 0 && s.o.Sealer != nil {
		b, err := s.o.Sealer.Open(m.AccessTokenEnc, mobilePushAD)
		if err != nil {
			return nil, fmt.Errorf("notify: mobile push token: %w", err)
		}
		token = string(b)
	}
	return expopush.New(s.o.ExpoURL, token, s.o.ExpoClient), nil
}

// neutral is the line of a push without previews.
func neutral(locale string) (title, body string) {
	l := strings.ToLower(locale)
	if len(l) > 2 {
		l = l[:2]
	}
	switch l {
	case "tr":
		return "Messora", "Yeni bir bildiriminiz var"
	case "de":
		return "Messora", "Sie haben eine neue Benachrichtigung"
	case "es":
		return "Messora", "Tienes una nueva notificación"
	case "fr":
		return "Messora", "Vous avez une nouvelle notification"
	case "it":
		return "Messora", "Hai una nuova notifica"
	}
	return "Messora", "You have a new notification"
}

// receiptsPayload is a notify:mobile_receipts task: Expo's ticket IDs with
// the device and token each was sent to.
type receiptsPayload struct {
	Tickets []sentTicket `json:"tickets"`
}

type sentTicket struct {
	ID       string    `json:"id"`
	DeviceID uuid.UUID `json:"device_id"`
	Token    string    `json:"token"`
}

// HandleMobilePush sends a notification to its recipient's signed-in
// devices.
func (s *Service) HandleMobilePush(ctx context.Context, raw []byte) error {
	var p pushPayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	n, err := s.q.GetNotification(ctx, p.NotificationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if n.ReadAt != nil && p.Waiting == 0 {
		return nil // seen already
	}
	client, err := s.expo(ctx)
	if err != nil || client == nil {
		return err
	}
	targets, err := s.q.ListMobilePushTargets(ctx, n.UserID)
	if err != nil || len(targets) == 0 {
		return err
	}
	previews, err := s.q.GetMobilePreviews(ctx, n.UserID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	hidden, err := s.hidden(ctx, n)
	if err != nil {
		return err
	}
	_, _, link := pushText(n, "", previews, hidden)
	if p.Waiting > 0 {
		link = p.Link
	}
	data := map[string]string{"notification_id": n.ID.String(), "kind": n.Kind, "category": n.Category,
		"tenant_id": tenant.ID(ctx).String(), "path": link, "url": s.link(ctx, link)}
	collapse := pushTag(n, p)
	msgs := make([]expopush.Message, 0, len(targets))
	for _, t := range targets {
		title, body, _ := pushText(n, t.Locale, previews, hidden)
		switch {
		case p.Waiting > 0:
			title, body = "Messora", waitingLine(t.Locale, p.Waiting)
		case !previews && !hidden:
			// A number says nothing about anybody.
			title, body = withoutNames(n, t.Locale, title, body)
		}
		msgs = append(msgs, expopush.Message{To: t.PushToken, Title: title, Body: body, Data: data, Sound: "default",
			Priority: "high", TTL: int((12 * time.Hour).Seconds()), ChannelID: "notifications", CollapseID: topic(collapse), ThreadID: n.Category})
	}
	var sent []sentTicket
	for start := 0; start < len(msgs); start += expopush.MaxBatch {
		end := min(start+expopush.MaxBatch, len(msgs))
		tickets, err := client.Send(ctx, msgs[start:end])
		if err != nil {
			return err // retried by the queue
		}
		for i, tk := range tickets {
			t := targets[start+i]
			sent = append(sent, s.ticketOutcome(ctx, t.ID, t.PushToken, tk)...)
		}
	}
	if len(sent) == 0 {
		return nil
	}
	return s.withTx(ctx, func(tx pgx.Tx, _ *db.Queries) error {
		_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeMobileReceipts), receiptsPayload{Tickets: sent}, receiptDelay)
		return err
	})
}

// ticketOutcome applies an answer of Expo (a ticket or a receipt) to the
// device; an ok ticket with an ID is returned for the receipt check.
func (s *Service) ticketOutcome(ctx context.Context, device uuid.UUID, token string, tk expopush.Ticket) []sentTicket {
	switch {
	case tk.OK():
		_ = s.q.MarkMobilePushSent(ctx, device)
		if tk.ID != "" {
			return []sentTicket{{ID: tk.ID, DeviceID: device, Token: token}}
		}
	case tk.Details.Error == expopush.ErrorDeviceNotRegistered:
		_ = s.q.ClearMobilePushToken(ctx, db.ClearMobilePushTokenParams{ID: device, PushToken: &token})
	default:
		s.log.WarnContext(ctx, "mobile push refused", "device_id", device, "error", tk.Details.Error, "message", tk.Message)
		if n, err := s.q.MarkMobilePushFailed(ctx, device); err == nil && n >= maxPushFailures {
			_ = s.q.ClearMobilePushToken(ctx, db.ClearMobilePushTokenParams{ID: device, PushToken: &token})
		}
	}
	return nil
}

// HandleMobileReceipts reads the receipts of sent pushes and prunes the
// tokens the platforms report gone.
func (s *Service) HandleMobileReceipts(ctx context.Context, raw []byte) error {
	var p receiptsPayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	client, err := s.expo(ctx)
	if err != nil || client == nil {
		return err
	}
	for start := 0; start < len(p.Tickets); start += expopush.MaxBatch {
		batch := p.Tickets[start:min(start+expopush.MaxBatch, len(p.Tickets))]
		ids := make([]string, 0, len(batch))
		for _, t := range batch {
			ids = append(ids, t.ID)
		}
		receipts, err := client.Receipts(ctx, ids)
		if err != nil {
			return err
		}
		for _, t := range batch {
			if r, ok := receipts[t.ID]; ok && !r.OK() {
				s.ticketOutcome(ctx, t.DeviceID, t.Token, r)
			}
		}
	}
	return nil
}
