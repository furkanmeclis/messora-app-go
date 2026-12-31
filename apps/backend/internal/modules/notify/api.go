package notify

import (
	"context"
	"encoding/base64"
	"errors"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

func unb64url(s string) ([]byte, error) {
	return base64.RawURLEncoding.DecodeString(strings.TrimRight(s, "="))
}

func toAPI(n db.Notification) api.Notification {
	if Kind(n.Kind) == AutomationFailed {
		n.Body = ai.TrimStoredError(n.Body) // may name the AI provider
	}
	return api.Notification{Id: n.ID, Kind: n.Kind, Category: n.Category, Title: n.Title, Body: n.Body, Link: n.Link,
		Count: int(n.Count), Read: n.ReadAt != nil, ReadAt: n.ReadAt, CreatedAt: n.CreatedAt, UpdatedAt: n.UpdatedAt}
}

// categoryPack is the tool pack (docs/MCP.md) whose tools show what a
// category's notifications are about: their words quote messages, contacts
// and campaigns. "" is for the categories no connected app reads.
var categoryPack = map[string]string{
	"inbox": "inbox", "campaigns": "campaigns", "contacts": "contacts", "automations": "automations", "channels": "messaging",
	"support": "support", "billing": "", "security": "", "compliance": "", "approvals": "templates", "templates": "templates", "ai": "", "departments": "", "assistant": "", "routines": "",
}

// assistantCategories are the categories the in-panel assistant reads:
// all but payments, the plan and sign-ins, which it has no tools for
// either, and its own. An allow list, so that a new category stays hidden until placed.
var assistantCategories = []string{"inbox", "campaigns", "contacts", "automations", "channels", "support", "approvals", "templates"}

// readableCategories are the categories an AI helper acting for p reads:
// a connected app those of its granted packs, the in-panel assistant
// assistantCategories. nil: the member's own list, uncut.
func readableCategories(p *principal.Principal) []string {
	if p.MCP == nil && p.Assistant == nil {
		return nil
	}
	out := []string{}
	for _, c := range Categories {
		pack := categoryPack[c]
		if (p.MCP != nil && pack != "" && slices.Contains(p.MCP.Scopes, pack)) ||
			(p.MCP == nil && slices.Contains(assistantCategories, c)) {
			out = append(out, c)
		}
	}
	return out
}

// List returns a page of the caller's notifications and the unread count.
func (s *Service) List(ctx context.Context, p *principal.Principal, before *uuid.UUID, unread bool, limit int) (api.NotificationList, error) {
	limit = min(max(limit, 1), 100)
	cats := readableCategories(p)
	rows, err := s.q.ListNotifications(ctx, db.ListNotificationsParams{UserID: p.ID, Before: before, UnreadOnly: unread,
		Categories: cats, Lim: int32(limit + 1)}) //nolint:gosec // ≤ 101
	if err != nil {
		return api.NotificationList{}, err
	}
	var count int64
	if cats == nil {
		count, err = s.q.CountUnreadNotifications(ctx, p.ID)
	} else {
		count, err = s.q.CountUnreadNotificationsIn(ctx, db.CountUnreadNotificationsInParams{UserID: p.ID, Categories: cats})
	}
	if err != nil {
		return api.NotificationList{}, err
	}
	out := api.NotificationList{Items: make([]api.Notification, 0, min(len(rows), limit)), UnreadCount: count, HasMore: len(rows) > limit}
	for _, n := range rows[:min(len(rows), limit)] {
		out.Items = append(out.Items, toAPI(n))
	}
	return out, nil
}

// MarkRead marks one notification (nil: all) of the caller read and tells
// the caller's other tabs and devices.
func (s *Service) MarkRead(ctx context.Context, p *principal.Principal, id *uuid.UUID) (updated, unread int64, err error) {
	err = s.withTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if id != nil {
			updated, err = q.MarkNotificationRead(ctx, db.MarkNotificationReadParams{ID: *id, UserID: p.ID})
		} else {
			updated, err = q.MarkAllNotificationsRead(ctx, p.ID)
		}
		if err != nil {
			return err
		}
		if id != nil && updated == 0 {
			// Not the caller's (or already read): tell which.
			n, err := q.GetNotification(ctx, *id)
			if errors.Is(err, pgx.ErrNoRows) || (err == nil && (n.UserID != p.ID || !n.InApp)) {
				return apperr.NotFound("Notification not found.")
			}
			if err != nil {
				return err
			}
		}
		if unread, err = q.CountUnreadNotifications(ctx, p.ID); err != nil {
			return err
		}
		if updated == 0 {
			return nil
		}
		return realtime.Publish(ctx, tx, realtime.UserChannel(p.ID), centerEvent{Envelope: realtime.NewEnvelope(TypeNotificationRead),
			NotificationID: id, UnreadCount: unread, At: s.now().UTC()})
	})
	return updated, unread, err
}

// ConversationKinds are the notifications that point at one conversation
// (GroupKey = its id): opening the conversation answers all of them, so
// reading it reads them (ReadConversation).
var ConversationKinds = []Kind{ConversationMessage, ConversationAssigned, HandoffToMe, NoteMention, NoteDepartmentMention}

// gatheringKinds tell of many conversations at once (GroupKey names the kind
// of wait; waits.go); one that is still about a single conversation is read
// with it.
var gatheringKinds = map[Kind]string{ConversationWaiting: "waiting", ConversationUnassigned: "unassigned",
	ConversationAIHandoff: "handed_over", ConversationWindowClosing: "window"}

// ReadConversation marks user's unread in-app notifications about
// conversation read, in tx (the transaction that reads the conversation),
// and tells the person's tabs and devices: one notification.read event per
// notification, so a client that keeps the list updates only those rows.
// It returns how many it marked.
func ReadConversation(ctx context.Context, tx pgx.Tx, user, conversation uuid.UUID) (int, error) {
	return ReadConversations(ctx, tx, user, []uuid.UUID{conversation})
}

// ReadConversations is ReadConversation for several conversations.
func ReadConversations(ctx context.Context, tx pgx.Tx, user uuid.UUID, conversations []uuid.UUID) (int, error) {
	keys := make([]string, len(conversations))
	for i, id := range conversations {
		keys[i] = id.String()
	}
	q := db.New(tx)
	kinds := make([]string, len(ConversationKinds))
	for i, k := range ConversationKinds {
		kinds[i] = string(k)
	}
	var gathering, groups []string
	for k, g := range gatheringKinds {
		gathering, groups = append(gathering, string(k)), append(groups, g)
	}
	ids, err := q.MarkGroupNotificationsRead(ctx, db.MarkGroupNotificationsReadParams{UserID: user, Kinds: kinds,
		GroupKeys: keys, Gathering: gathering, GatheringGroups: groups})
	if err != nil || len(ids) == 0 {
		return 0, err
	}
	unread, err := q.CountUnreadNotifications(ctx, user)
	if err != nil {
		return 0, err
	}
	at := time.Now().UTC()
	for _, id := range ids {
		if err := realtime.Publish(ctx, tx, realtime.UserChannel(user), centerEvent{Envelope: realtime.NewEnvelope(TypeNotificationRead),
			NotificationID: &id, UnreadCount: unread, At: at}); err != nil {
			return 0, err
		}
	}
	return len(ids), nil
}

// ── Preferences ───────────────────────────────────────────────────────────

func lockedOf(d Def) []api.NotificationChannel {
	out := []api.NotificationChannel{}
	for _, c := range d.Locked {
		out = append(out, api.NotificationChannel(c))
	}
	return out
}

func apiChannels(c Channels) api.NotificationChannels {
	return api.NotificationChannels{InApp: c.InApp, Push: c.Push, MobilePush: c.MobilePush, Email: c.Email}
}

// Preferences returns the caller's effective preferences.
func (s *Service) Preferences(ctx context.Context, p *principal.Principal) (api.NotificationPreferences, error) {
	ws, wsDigest, err := workspaceDefaults(ctx, s.q)
	if err != nil {
		return api.NotificationPreferences{}, err
	}
	tz := s.timezone(ctx, p.ID)
	prefs, _, err := prefsOf(ctx, s.q, p.ID, tz, ws, wsDigest)
	if err != nil {
		return api.NotificationPreferences{}, err
	}
	out := api.NotificationPreferences{Events: []api.NotificationEventPreference{}, EmailDigest: api.NotificationDigest(prefs.Digest),
		EmailDigestDefault: api.NotificationDigest(wsDigest), Timezone: tz,
		QuietHours: api.NotificationQuietHours{Enabled: prefs.Quiet.Enabled, Start: Clock(22 * 60), End: Clock(8 * 60)}}
	if row, err := s.q.GetNotificationPreferences(ctx, p.ID); err == nil {
		out.QuietHours.Start, out.QuietHours.End = Clock(int(row.QuietStart)), Clock(int(row.QuietEnd))
	}
	for _, d := range defs {
		c := prefs.Channels(d.Kind)
		out.Events = append(out.Events, api.NotificationEventPreference{Kind: string(d.Kind), Category: d.Category,
			InApp: c.InApp, Push: c.Push, MobilePush: c.MobilePush, Email: c.Email, Defaults: apiChannels(DefaultChannels(ws, d.Kind)), Locked: lockedOf(d)})
	}
	if on, err := s.q.GetMobilePreviews(ctx, p.ID); err == nil {
		out.MobilePreviews = on
	}
	return out, nil
}

// localeOf is the caller's language ("en" when unknown).
func (s *Service) localeOf(ctx context.Context, p *principal.Principal) string {
	rs, err := s.q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: []uuid.UUID{p.ID}})
	if err != nil || len(rs) == 0 {
		return "en"
	}
	return rs[0].Locale
}

// timezone is the caller's time zone ("UTC" when unknown).
func (s *Service) timezone(ctx context.Context, user uuid.UUID) string {
	rs, err := s.q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: []uuid.UUID{user}})
	if err != nil || len(rs) == 0 {
		return "UTC"
	}
	return rs[0].Timezone
}

// overridesFrom keeps the channels of in that differ from base (the next
// level), so a later change of base still reaches whoever did not choose.
func overridesFrom(in []api.NotificationEventInput, base func(Kind) Channels) (Overrides, error) {
	out := Overrides{}
	for i, e := range in {
		d, ok := byKind[Kind(e.Kind)]
		if !ok {
			return nil, apperr.Validation("events."+strconv.Itoa(i)+".kind", "Unknown notification kind.")
		}
		b := base(d.Kind)
		for _, c := range []struct {
			ch Channel
			v  *bool
		}{{InApp, e.InApp}, {Push, e.Push}, {MobilePush, e.MobilePush}, {Email, e.Email}} {
			if c.v == nil || d.IsLocked(c.ch) || *c.v == b.Get(c.ch) {
				continue
			}
			if out[d.Kind] == nil {
				out[d.Kind] = map[Channel]bool{}
			}
			out[d.Kind][c.ch] = *c.v
		}
	}
	return out, nil
}

// UpdatePreferences replaces the caller's choices.
func (s *Service) UpdatePreferences(ctx context.Context, p *principal.Principal, in api.NotificationPreferencesInput) (api.NotificationPreferences, error) {
	ws, _, err := workspaceDefaults(ctx, s.q)
	if err != nil {
		return api.NotificationPreferences{}, err
	}
	o, err := overridesFrom(in.Events, func(k Kind) Channels { return DefaultChannels(ws, k) })
	if err != nil {
		return api.NotificationPreferences{}, err
	}
	var digest *string
	if in.EmailDigest != nil {
		d := string(*in.EmailDigest)
		if !Digest(d).Valid() {
			return api.NotificationPreferences{}, apperr.Validation("email_digest", "Choose immediate, hourly or daily.")
		}
		digest = &d
	}
	quiet := QuietHours{Start: 22 * 60, End: 8 * 60}
	if row, err := s.q.GetNotificationPreferences(ctx, p.ID); err == nil {
		quiet = QuietHours{Enabled: row.QuietEnabled, Start: int(row.QuietStart), End: int(row.QuietEnd)}
	}
	if in.QuietHours != nil {
		start, err1 := Minutes(in.QuietHours.Start)
		end, err2 := Minutes(in.QuietHours.End)
		if err1 != nil || err2 != nil {
			return api.NotificationPreferences{}, apperr.Validation("quiet_hours", "Use HH:MM.")
		}
		if in.QuietHours.Enabled && start == end {
			return api.NotificationPreferences{}, apperr.Validation("quiet_hours.end", "Quiet hours must end at another time than they start.")
		}
		quiet = QuietHours{Enabled: in.QuietHours.Enabled, Start: start, End: end}
	}
	if _, err := s.q.UpsertNotificationPreferences(ctx, db.UpsertNotificationPreferencesParams{UserID: p.ID, Events: o.JSON(),
		EmailDigest: digest, QuietEnabled: quiet.Enabled, QuietStart: int16(quiet.Start), QuietEnd: int16(quiet.End)}); err != nil { //nolint:gosec // < 1440
		return api.NotificationPreferences{}, err
	}
	if in.MobilePreviews != nil {
		if err := s.q.SetMobilePreviews(ctx, db.SetMobilePreviewsParams{UserID: p.ID, MobilePreviews: *in.MobilePreviews}); err != nil {
			return api.NotificationPreferences{}, err
		}
	}
	return s.Preferences(ctx, p)
}

// Defaults returns the workspace's defaults.
func (s *Service) Defaults(ctx context.Context) (api.NotificationDefaults, error) {
	ws, digest, err := workspaceDefaults(ctx, s.q)
	if err != nil {
		return api.NotificationDefaults{}, err
	}
	out := api.NotificationDefaults{Events: []api.NotificationDefaultEvent{}, EmailDigest: api.NotificationDigest(digest)}
	for _, d := range defs {
		c := DefaultChannels(ws, d.Kind)
		out.Events = append(out.Events, api.NotificationDefaultEvent{Kind: string(d.Kind), Category: d.Category, InApp: c.InApp,
			Push: c.Push, MobilePush: c.MobilePush, Email: c.Email, Catalog: apiChannels(d.Defaults), Locked: lockedOf(d)})
	}
	return out, nil
}

// UpdateDefaults replaces the workspace's defaults (audited).
func (s *Service) UpdateDefaults(ctx context.Context, p *principal.Principal, in api.NotificationDefaultsInput) (api.NotificationDefaults, error) {
	if !Digest(in.EmailDigest).Valid() {
		return api.NotificationDefaults{}, apperr.Validation("email_digest", "Choose immediate, hourly or daily.")
	}
	o, err := overridesFrom(in.Events, func(k Kind) Channels { return byKind[k].Defaults })
	if err != nil {
		return api.NotificationDefaults{}, err
	}
	var by *uuid.UUID
	if p != nil && p.Kind == principal.KindUser {
		by = &p.ID
	}
	err = s.withTx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if _, err := q.UpsertNotificationDefaults(ctx, db.UpsertNotificationDefaultsParams{Events: o.JSON(), EmailDigest: string(in.EmailDigest),
			UpdatedBy: by}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "settings.notifications_update", EntityType: "settings",
			Changes: map[string]any{"email_digest": in.EmailDigest, "overrides": len(o)}})
	})
	if err != nil {
		return api.NotificationDefaults{}, err
	}
	return s.Defaults(ctx)
}
