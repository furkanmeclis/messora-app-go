package notify

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/webpush"
)

// Retention of notifications and receipts.
const (
	ReadRetentionDays    = 30
	AllRetentionDays     = 90
	ReceiptRetentionDays = 7
	// digestItems is how many notifications a digest lists.
	digestItems = 20
	// maxPushFailures removes a device after this many refusals in a row.
	maxPushFailures = 5
)

// Mailer sends the notification e-mails as the workspace (identity
// provides it: branding, link origin, sender, the recipient's language).
type Mailer interface {
	// SendUserMail renders kind for the member userID in their language
	// and sends it; build gets the absolute link maker of the workspace
	// and the branding block. It reports whether the e-mail went out.
	SendUserMail(ctx context.Context, userID uuid.UUID, kind templates.Kind,
		build func(link func(path string) string, c templates.Common) templates.Data) bool
	// WorkspaceLink is the absolute link of a panel path of the current
	// workspace (with ?workspace= at the shared app host).
	WorkspaceLink(ctx context.Context, path string) string
}

// Options configure the service.
type Options struct {
	Mail   Mailer
	Sealer *crypto.Sealer
	// PlatformTx runs platform work (the web push settings).
	PlatformTx func(ctx context.Context, fn func(q *db.Queries) error) error
	// PushClient replaces the SSRF-safe client of push services (tests).
	PushClient *http.Client
	// PushSafe replaces the address policy of push endpoints (tests:
	// AllowPrivate for a fake push service on 127.0.0.1).
	PushSafe *safehttp.Options
	// AllowHTTPPush accepts http:// push endpoints (development only).
	AllowHTTPPush bool
	// ExpoURL and ExpoClient replace Expo's push API and the client that
	// reaches it (tests: a fake push service).
	ExpoURL    string
	ExpoClient *http.Client
	Logger     *slog.Logger
}

// Service delivers notifications and serves the notification API.
type Service struct {
	pool *pgxpool.Pool
	q    *db.Queries
	o    Options
	log  *slog.Logger
	now  func() time.Time
	safe *safehttp.Client
	push *http.Client

	mu        sync.Mutex
	pushCache *pushSettings
	pushAt    time.Time

	// canRead reports whether a member may still read a conversation
	// (SetConversationCheck).
	canRead func(ctx context.Context, userID, conversationID uuid.UUID) (bool, error)
}

// SetConversationCheck installs the inbox's visibility check: a push about
// a conversation its recipient can no longer read (moved to another
// department) carries the neutral line and opens the inbox (departments
// spec D22).
func (s *Service) SetConversationCheck(fn func(ctx context.Context, userID, conversationID uuid.UUID) (bool, error)) {
	s.canRead = fn
}

// pushLine is what a push of n shows in locale (pushText after the
// conversation check).
func (s *Service) pushLine(ctx context.Context, n db.Notification, locale string, previews bool) (title, body, path string, err error) {
	hidden, err := s.hidden(ctx, n)
	if err != nil {
		return "", "", "", err
	}
	title, body, path = pushText(n, locale, previews, hidden)
	return title, body, path, nil
}

// hidden reports whether n is about a conversation its recipient cannot
// read.
func (s *Service) hidden(ctx context.Context, n db.Notification) (bool, error) {
	if s.canRead == nil || len(n.Data) == 0 {
		return false, nil
	}
	var data struct {
		ConversationID string `json:"conversation_id"`
	}
	if json.Unmarshal(n.Data, &data) != nil || data.ConversationID == "" {
		return false, nil
	}
	id, err := uuid.Parse(data.ConversationID)
	if err != nil {
		return false, nil
	}
	ok, err := s.canRead(ctx, n.UserID, id)
	return !ok, err
}

// pushText is the notification itself with previews on, else the neutral
// line; neutral and the inbox when hidden.
func pushText(n db.Notification, locale string, previews, hidden bool) (title, body, path string) {
	path = n.Link
	if path == "" {
		path = "/notifications"
	}
	title, body = n.Title, n.Body
	if !previews || hidden {
		title, body = neutral(locale)
	}
	if hidden {
		path = "/inbox"
	}
	return title, body, path
}

// New returns the service.
func New(pool *pgxpool.Pool, o Options) *Service {
	log := o.Logger
	if log == nil {
		log = slog.Default()
	}
	so := safehttp.Options{Timeout: 10 * time.Second, AllowHTTP: o.AllowHTTPPush, UserAgent: "Messora-Push/1"}
	if o.PushSafe != nil {
		so = *o.PushSafe
	}
	safe := safehttp.New(so)
	push := o.PushClient
	if push == nil {
		push = safe.HTTPClient()
	}
	return &Service{pool: pool, q: db.New(pool), o: o, log: log, now: time.Now, safe: safe, push: push}
}

// SetMailer sets the e-mail side after construction (identity is built
// after the service in the composition root).
func (s *Service) SetMailer(m Mailer) { s.o.Mail = m }

// SetPushTransport replaces the client and address policy of push
// services (tests with a fake push service on 127.0.0.1).
func (s *Service) SetPushTransport(c *http.Client, o safehttp.Options) {
	s.push, s.safe = c, safehttp.New(o)
}

// SetExpo replaces Expo's push API and the client that reaches it (tests:
// a fake push service).
func (s *Service) SetExpo(url string, c *http.Client) { s.o.ExpoURL, s.o.ExpoClient = url, c }

// SetClock replaces the service's clock (tests of quiet hours and digests).
func (s *Service) SetClock(now func() time.Time) { s.now = now }

func (s *Service) withTx(ctx context.Context, fn func(tx pgx.Tx, q *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, s.q.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// ErrBadPayload marks a task payload that can never be processed.
var ErrBadPayload = errors.New("notify: bad payload")

// workspaceDefaults reads the workspace's defaults (none: catalogue).
func workspaceDefaults(ctx context.Context, q *db.Queries) (Overrides, string, error) {
	d, err := q.GetNotificationDefaults(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return Overrides{}, string(Immediate), nil
	}
	if err != nil {
		return nil, "", err
	}
	return ParseOverrides(d.Events), d.EmailDigest, nil
}

// prefsOf resolves a member's preferences; tz is their time zone.
func prefsOf(ctx context.Context, q *db.Queries, user uuid.UUID, tz string, ws Overrides, wsDigest string) (Prefs, *time.Time, error) {
	row, err := q.GetNotificationPreferences(ctx, user)
	if errors.Is(err, pgx.ErrNoRows) {
		return Resolve(Overrides{}, ws, nil, wsDigest, QuietHours{}, tz), nil, nil
	}
	if err != nil {
		return Prefs{}, nil, err
	}
	quiet := QuietHours{Enabled: row.QuietEnabled, Start: int(row.QuietStart), End: int(row.QuietEnd)}
	return Resolve(ParseOverrides(row.Events), ws, row.EmailDigest, wsDigest, quiet, tz), row.LastDigestAt, nil
}

// Event payloads on the user channel. They carry ids and counts only; the
// client reads the notification itself from the API.
type centerEvent struct {
	realtime.Envelope
	NotificationID *uuid.UUID `json:"notification_id,omitempty"`
	Kind           string     `json:"kind,omitempty"`
	Category       string     `json:"category,omitempty"`
	Count          int32      `json:"count,omitempty"`
	Coalesced      bool       `json:"coalesced,omitempty"`
	UnreadCount    int64      `json:"unread_count"`
	At             time.Time  `json:"at"`
}

// TypeNotificationRead announces that notifications were read (another
// tab or device updates its badge).
const TypeNotificationRead = "notification.read"

func newCenterEvent(n db.Notification, coalesced bool, unread int64) centerEvent {
	id := n.ID
	return centerEvent{Envelope: realtime.NewEnvelope(realtime.TypeNotificationCreated), NotificationID: &id, Kind: n.Kind,
		Category: n.Category, Count: n.Count, Coalesced: coalesced, UnreadCount: unread, At: n.UpdatedAt.UTC()}
}

type idPayload struct {
	NotificationID uuid.UUID `json:"notification_id"`
}

// Deliver handles a notify:deliver task: e reaches each recipient once
// (key, else the task's id), as their preferences say.
func (s *Service) Deliver(ctx context.Context, raw []byte, taskID string) error {
	var e Event
	if err := json.Unmarshal(raw, &e); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	if err := e.Validate(); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	key := e.Key
	if key == "" {
		key = taskID
	}
	if key == "" {
		return fmt.Errorf("%w: no idempotency key", ErrBadPayload)
	}
	users := e.Users
	if users == nil {
		users = []uuid.UUID{}
	}
	recipients, err := s.q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: users, Perm: e.Permission})
	if err != nil {
		return err
	}
	ws, wsDigest, err := workspaceDefaults(ctx, s.q)
	if err != nil {
		return err
	}
	for _, r := range recipients {
		if slices.Contains(e.Exclude, r.ID) {
			continue
		}
		if err := s.deliverOne(ctx, e, key, r, ws, wsDigest); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) deliverOne(ctx context.Context, e Event, key string, r db.ListNotifyRecipientsRow, ws Overrides, wsDigest string) error {
	def := byKind[e.Kind]
	return s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		n, err := q.InsertNotificationReceipt(ctx, db.InsertNotificationReceiptParams{EventKey: key, UserID: r.ID})
		if err != nil || n == 0 { // delivered before (retry)
			return err
		}
		prefs, _, err := prefsOf(ctx, q, r.ID, r.Timezone, ws, wsDigest)
		if err != nil {
			return err
		}
		ch := prefs.Channels(e.Kind)
		if !ch.InApp && !ch.Push && !ch.MobilePush && !ch.Email {
			return nil
		}
		data, _ := json.Marshal(nonNil(e.Data))
		now := s.now()
		var note db.Notification
		created := true
		if def.Coalesce > 0 && e.GroupKey != "" {
			prev, err := q.FindCoalescibleNotification(ctx, db.FindCoalescibleNotificationParams{UserID: r.ID, Kind: string(e.Kind),
				GroupKey: e.GroupKey, InApp: ch.InApp, WindowSeconds: def.Coalesce.Seconds()})
			switch {
			case err == nil:
				title, body := def.Render(r.Locale, e.Params, int(prev.Count)+1)
				if note, err = q.UpdateCoalescedNotification(ctx, db.UpdateCoalescedNotificationParams{ID: prev.ID, Title: title,
					Body: body, Link: e.Link, Data: data}); err != nil {
					return err
				}
				created = false
			case !errors.Is(err, pgx.ErrNoRows):
				return err
			}
		}
		if created {
			title, body := def.Render(r.Locale, e.Params, 1)
			if note, err = q.InsertNotification(ctx, db.InsertNotificationParams{UserID: r.ID, Kind: string(e.Kind), Category: def.Category,
				GroupKey: e.GroupKey, Title: title, Body: body, Link: e.Link, Data: data, InApp: ch.InApp}); err != nil {
				return err
			}
		}
		if ch.InApp {
			unread, err := q.CountUnreadNotifications(ctx, r.ID)
			if err != nil {
				return err
			}
			if err := realtime.Publish(ctx, tx, realtime.UserChannel(r.ID), newCenterEvent(note, !created, unread)); err != nil {
				return err
			}
		}
		// Push and e-mail only for a new notification: a coalesced one
		// already reached the person (no buzz for every message).
		if !created {
			return nil
		}
		quiet := prefs.Quiet.Contains(now, prefs.Location)
		if ch.Push && !quiet {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypePush), idPayload{note.ID}, 0); err != nil {
				return err
			}
		}
		if ch.MobilePush && !quiet {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeMobilePush), idPayload{note.ID}, 0); err != nil {
				return err
			}
		}
		if ch.Email {
			if prefs.Digest == Immediate && !quiet {
				_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeEmail), idPayload{note.ID}, 0)
				return err
			}
			return q.SetNotificationEmailPending(ctx, note.ID)
		}
		return nil
	})
}

func nonNil(m map[string]string) map[string]string {
	if m == nil {
		return map[string]string{}
	}
	return m
}

// pushMessage is what the service worker shows (apps/web/public/push-sw.js).
type pushMessage struct {
	Title          string    `json:"title"`
	Body           string    `json:"body,omitempty"`
	URL            string    `json:"url"`
	Tag            string    `json:"tag"`
	NotificationID uuid.UUID `json:"notification_id,omitempty"`
	Test           bool      `json:"test,omitempty"`
}

// HandlePush sends a notification to every browser of its recipient.
func (s *Service) HandlePush(ctx context.Context, raw []byte) error {
	var p pushPayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return fmt.Errorf("%w: %w", ErrBadPayload, err)
	}
	n, err := s.q.GetNotification(ctx, p.NotificationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // removed by retention
	}
	if err != nil {
		return err
	}
	if n.ReadAt != nil && p.Waiting == 0 {
		return nil // seen in the panel already
	}
	tag := pushTag(n, p)
	locale := ""
	if rs, err := s.q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: []uuid.UUID{n.UserID}}); err == nil && len(rs) == 1 {
		locale = rs[0].Locale
	}
	title, body, link, err := s.pushLine(ctx, n, locale, true)
	if err != nil {
		return err
	}
	if p.Waiting > 0 {
		title, body, link = waitingLine(locale, p.Waiting), "", p.Link
	}
	msg := pushMessage{Title: title, Body: body, URL: s.link(ctx, link), Tag: tag, NotificationID: n.ID}
	_, _, err = s.pushTo(ctx, n.UserID, msg)
	return err
}

func (s *Service) link(ctx context.Context, path string) string {
	if s.o.Mail == nil {
		return path
	}
	if l := s.o.Mail.WorkspaceLink(ctx, path); l != "" {
		return l
	}
	return path
}

// pushTo sends msg to the user's devices; refused devices are counted,
// gone ones removed. Without web push set up nothing is sent.
func (s *Service) pushTo(ctx context.Context, user uuid.UUID, msg pushMessage) (sent, failed int, err error) {
	sender, err := s.sender(ctx)
	if err != nil || sender == nil {
		return 0, 0, err
	}
	subs, err := s.q.ListPushSubscriptions(ctx, user)
	if err != nil {
		return 0, 0, err
	}
	body, _ := json.Marshal(msg)
	for _, sub := range subs {
		err := sender.Send(ctx, webpush.Subscription{Endpoint: sub.Endpoint, P256dh: sub.P256dh, Auth: sub.Auth}, body,
			webpush.Options{TTL: 12 * time.Hour, Urgency: "high", Topic: topic(msg.Tag)})
		switch {
		case err == nil:
			sent++
			_ = s.q.MarkPushSubscriptionUsed(ctx, sub.ID)
		case errors.Is(err, webpush.ErrGone), errors.Is(err, webpush.ErrInvalidSubscription):
			failed++
			_ = s.q.DeletePushSubscriptionByID(ctx, sub.ID)
		default:
			failed++
			s.log.WarnContext(ctx, "web push refused", "subscription_id", sub.ID, "err", err)
			if n, ferr := s.q.MarkPushSubscriptionFailed(ctx, sub.ID); ferr == nil && n >= maxPushFailures {
				_ = s.q.DeletePushSubscriptionByID(ctx, sub.ID)
			}
		}
	}
	return sent, failed, nil
}

// topic is the push Topic of a tag: an undelivered message with the same
// topic is replaced (one pending push per conversation). Topics hold at
// most 32 URL-safe characters, so the tag is hashed.
func topic(tag string) string {
	sum := sha256.Sum256([]byte(tag))
	return base64.RawURLEncoding.EncodeToString(sum[:24])
}

// HandleEmail sends one notification e-mail at once.
func (s *Service) HandleEmail(ctx context.Context, raw []byte) error {
	var p idPayload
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
	if n.ReadAt != nil || s.o.Mail == nil {
		return nil
	}
	s.o.Mail.SendUserMail(ctx, n.UserID, templates.Notification, func(link func(string) string, c templates.Common) templates.Data {
		c.UnsubscribeURL = link("/account/notifications")
		return templates.NotificationData{Common: c, PreferencesURL: link("/account/notifications"), Item: item(n, link)}
	})
	return nil
}

func item(n db.Notification, link func(string) string) templates.NotificationItem {
	path := n.Link
	if path == "" {
		path = "/notifications"
	}
	return templates.NotificationItem{Title: n.Title, Body: n.Body, Count: int(n.Count), At: n.UpdatedAt, URL: link(path)}
}

// Digest sends the waiting e-mails of every member whose digest is due:
// hourly and daily summaries, and immediate e-mails held back by quiet
// hours. It runs per tenant from the scheduler.
func (s *Service) Digest(ctx context.Context) (int, error) {
	users, err := s.q.ListPendingEmailUsers(ctx)
	if err != nil || len(users) == 0 {
		return 0, err
	}
	ws, wsDigest, err := workspaceDefaults(ctx, s.q)
	if err != nil {
		return 0, err
	}
	recipients, err := s.q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: users})
	if err != nil {
		return 0, err
	}
	sent := 0
	for _, r := range recipients {
		ok, err := s.digestOne(ctx, r, ws, wsDigest)
		if err != nil {
			return sent, err
		}
		if ok {
			sent++
		}
	}
	return sent, nil
}

func (s *Service) digestOne(ctx context.Context, r db.ListNotifyRecipientsRow, ws Overrides, wsDigest string) (bool, error) {
	sent := false
	err := s.withTx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		prefs, last, err := prefsOf(ctx, q, r.ID, r.Timezone, ws, wsDigest)
		if err != nil {
			return err
		}
		now := s.now()
		if !prefs.DigestDue(now, last) {
			return nil
		}
		taken, err := q.TakePendingEmails(ctx, db.TakePendingEmailsParams{UserID: r.ID, Lim: 200})
		if err != nil || len(taken) == 0 {
			return err
		}
		if s.o.Mail != nil {
			daily := prefs.Digest == Daily
			sent = s.o.Mail.SendUserMail(ctx, r.ID, kindFor(taken, prefs.Digest), func(link func(string) string, c templates.Common) templates.Data {
				c.UnsubscribeURL = link("/account/notifications")
				if len(taken) == 1 && prefs.Digest == Immediate {
					return templates.NotificationData{Common: c, PreferencesURL: link("/account/notifications"), Item: item(taken[0], link)}
				}
				// Newest first in the e-mail.
				items := make([]templates.NotificationItem, 0, digestItems)
				for i := len(taken) - 1; i >= 0 && len(items) < digestItems; i-- {
					items = append(items, item(taken[i], link))
				}
				return templates.NotificationDigestData{Common: c, Daily: daily, Items: items, More: len(taken) - len(items),
					InboxURL: link("/notifications"), PreferencesURL: link("/account/notifications")}
			})
		}
		return q.TouchNotificationDigest(ctx, db.TouchNotificationDigestParams{UserID: r.ID, At: &now})
	})
	return sent, err
}

func kindFor(taken []db.Notification, d Digest) templates.Kind {
	if len(taken) == 1 && d == Immediate {
		return templates.Notification
	}
	return templates.NotificationDigest
}

// Retention removes old notifications and receipts of the tenant.
func (s *Service) Retention(ctx context.Context) (int64, error) {
	n, err := s.q.DeleteOldNotifications(ctx, db.DeleteOldNotificationsParams{ReadDays: ReadRetentionDays, AllDays: AllRetentionDays})
	if err != nil {
		return n, err
	}
	_, err = s.q.DeleteOldNotificationReceipts(ctx, ReceiptRetentionDays)
	return n, err
}

// NotificationsSince answers the re-sync of the user channel: the
// person's notifications changed since, as notification.created events.
func (s *Service) NotificationsSince(ctx context.Context, userID uuid.UUID, since time.Time, limit int) ([]realtime.Event, error) {
	rows, err := s.q.ListNotificationsSince(ctx, db.ListNotificationsSinceParams{UserID: userID, Since: since, Lim: int32(limit)}) //nolint:gosec // bounded by the caller
	if err != nil {
		return nil, err
	}
	unread, err := s.q.CountUnreadNotifications(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make([]realtime.Event, 0, len(rows))
	for _, n := range rows {
		out = append(out, newCenterEvent(n, n.Count > 1, unread))
	}
	return out, nil
}
