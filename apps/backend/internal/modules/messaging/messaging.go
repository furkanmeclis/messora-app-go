// Package messaging queues and sends WhatsApp messages, ingests Meta's
// webhooks and downloads inbound media.
//
// Delivery guarantees:
//   - A message is sent at most once. It is claimed (pending → sending)
//     before the Graph API call; a message found in "sending" by a later
//     attempt means a worker died mid-request, so it becomes "unknown"
//     instead of being sent again.
//   - Only outcomes that prove Meta did not accept the message (connection
//     never established, rate limited, Meta-declared transient errors) are
//     retried.
//   - Ambiguous outcomes become "unknown" and are reconciled by the status
//     webhook, which carries Messora's message ID in biz_opaque_callback_data.
package messaging

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	goredis "github.com/redis/go-redis/v9"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/linkpreview"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Task types.
const (
	TypeSend          = "whatsapp:send"
	TypeWebhook       = "whatsapp:webhook"
	TypeMediaDownload = "whatsapp:media_download"
	TypeLinkPreview   = "whatsapp:link_preview"
)

// ServiceWindow is Meta's customer service window.
const ServiceWindow = 24 * time.Hour

// WindowClosingThreshold is how close to its end an open customer service
// window counts as "closing" in the inbox filter.
const WindowClosingThreshold = 4 * time.Hour

// SendPayload is the payload of a TypeSend task. A campaign message names its
// campaign, which routes the task to the campaigns queue (queue.RouteTask);
// inbox, API and automation sends stay in the critical queue, which has
// handler slots of its own.
func SendPayload(messageID uuid.UUID, campaignID *uuid.UUID) map[string]string {
	p := map[string]string{"message_id": messageID.String()}
	if campaignID != nil && *campaignID != uuid.Nil {
		p["campaign_id"] = campaignID.String()
	}
	return p
}

// maxSendAttempts bounds retries of definitely-not-sent messages.
const maxSendAttempts = 8

// InboundHook is told, inside the webhook transaction, about every new
// customer message and its conversation (the AI reply loop listens here).
// p says which listeners the message is for.
type InboundHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, p InboundParts) error

// SetInboundHook registers the inbound hook.
func (s *Service) SetInboundHook(h InboundHook) { s.inboundHook = h }

// OutboundHook is told, in the transaction that queues it, about every
// message the company sends and its conversation (SLA response clocks).
type OutboundHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message) error

// SetOutboundHook registers the outbound hook.
func (s *Service) SetOutboundHook(h OutboundHook) { s.outboundHook = h }

// ReopenHook is told, in the inbound transaction, that a customer message
// reopened a closed conversation and when it had been closed.
type ReopenHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, closedAt *time.Time) error

// SetReopenHook registers the reopen hook.
func (s *Service) SetReopenHook(h ReopenHook) { s.reopenHook = h }

// RoutingInput is what the routing hook learns about a customer message
// besides the conversation and the message.
type RoutingInput struct {
	// Reopened: the message reopened a closed conversation, closed at
	// PrevClosedAt.
	Reopened     bool
	PrevClosedAt *time.Time
	// NewContact: the sender wrote for the first time.
	NewContact bool
}

// RoutingHook is told, inside the webhook transaction and before the
// message's automation triggers and the inbound hook, about every new
// customer message (Departments routing). deferred holds those back until
// ResumeInbound; consent, campaign replies and the message.received
// webhook go on regardless.
type RoutingHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, in RoutingInput) (deferred bool, err error)

// SetRoutingHook registers the routing hook (nil removes it).
func (s *Service) SetRoutingHook(h RoutingHook) { s.routingHook = h }

// SetThrottle enables per-number pacing (nil disables it).
func (s *Service) SetThrottle(t *Throttle) { s.throttle = t }

// SetMediaLimit installs the platform's limit of stored customer files
// (runtime settings); it never exceeds the built-in 100 MB.
func (s *Service) SetMediaLimit(fn func(ctx context.Context) int64) { s.mediaLimit = fn }

func (s *Service) inboundMax(ctx context.Context) int64 {
	if s.mediaLimit != nil {
		if n := s.mediaLimit(ctx); n > 0 && n < s.maxMedia {
			return n
		}
	}
	return s.maxMedia
}

// CampaignProgress is told, inside the webhook transaction, that a
// campaign message changed state (the campaign engine publishes counts).
type CampaignProgress func(ctx context.Context, tx pgx.Tx, q *db.Queries, campaignID uuid.UUID) error

// SetCampaignProgress registers the campaign progress hook.
func (s *Service) SetCampaignProgress(f CampaignProgress) { s.campaignProgress = f }

// CampaignWithheld is told, inside the transaction that marks it failed,
// that Meta withheld a campaign message for ecosystem health (131049): in
// its answer to the request, or in a status webhook after accepting it.
type CampaignWithheld func(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error

// SetCampaignWithheld registers the hook that schedules a resend.
func (s *Service) SetCampaignWithheld(f CampaignWithheld) { s.campaignWithheld = f }

// AccountSignal is an account webhook as campaign spam protection sees it.
type AccountSignal struct {
	AccountID                       uuid.UUID
	PhoneNumberID                   *uuid.UUID
	AccountEvent, NumberQuality     string
	TemplateName, TemplateLanguage  string
	TemplateStatus, TemplateQuality string
}

// CampaignHooks are told, inside the transaction that records them, about
// what campaign analytics and spam protection follow: a new inbound message
// (replies, quick replies), a campaign message that ended with an error
// (131048/131049/131050), and account webhooks (restrictions, quality,
// template status).
type CampaignHooks struct {
	Inbound      func(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error
	MessageError func(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error
	Account      func(ctx context.Context, tx pgx.Tx, q *db.Queries, sig AccountSignal) error
	// Priced: Meta reported the pricing category it charges a campaign
	// message for.
	Priced func(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, category string) error
	// Button: a customer tapped a template's button (a "button" message),
	// before automations and the AI see it. start is false while nothing may
	// start; the message comes again from ResumeInbound.
	Button func(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, start bool) (ButtonTap, error)
	// Answered is the campaign message a customer message answers (nil:
	// none), for message.received.
	Answered func(ctx context.Context, q *db.Queries, m db.Message) (*webhooks.CampaignAnswer, error)
}

// ButtonTap is what a tap on a template button started.
type ButtonTap struct {
	// Automation runs for this tap: the same message does not start it again.
	Automation *uuid.UUID
	// Writes: it may write to the customer, so the AI leaves this message to it.
	Writes bool
}

// tapped tells the campaign about a tap on a template button. The returned
// context keeps the message's other events from starting its automation again.
func (s *Service) tapped(ctx context.Context, tx pgx.Tx, q *db.Queries, conv db.Conversation, m db.Message, start bool) (context.Context, ButtonTap, error) {
	if m.Type != "button" || s.hooks.Button == nil {
		return ctx, ButtonTap{}, nil
	}
	tap, err := s.hooks.Button(ctx, tx, q, conv, m, start)
	if err != nil {
		return ctx, tap, fmt.Errorf("template button: %w", err)
	}
	if tap.Automation != nil {
		ctx = trigger.Except(ctx, *tap.Automation)
	}
	return ctx, tap, nil
}

// SetCampaignHooks registers the analytics hooks.
func (s *Service) SetCampaignHooks(h CampaignHooks) { s.hooks = h }

// SourcePartner marks a message the Partner API sent (docs/PARTNERS.md).
const SourcePartner = "partner"

// PartnerInbound is a new customer message as the Partner API sees it:
// its number, contact and stored row, the consent keyword it matched (""
// for none), its media and, for a reaction, the wamid it reacts to.
type PartnerInbound struct {
	Number      db.PhoneNumber
	Contact     db.Contact
	Message     db.Message
	Keyword     string
	Media       *whatsapp.InboundMedia
	MediaFileID *uuid.UUID
	ReactionTo  string
}

// PartnerHooks connect the Partner API (the partners module), inside the
// transaction that records each change. State is told about a message it
// sent: after each send attempt (report "") and each status Meta reports
// (report: sent, delivered, read or failed), with the message as it is
// now; it settles the credits once and tells the provider once. Inbound
// is told about every new customer message (reply attribution, opt-out
// keywords).
type PartnerHooks struct {
	State   func(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message, report string) error
	Inbound func(ctx context.Context, tx pgx.Tx, q *db.Queries, in PartnerInbound) error
}

// SetPartnerHooks registers the Partner API's hooks.
func (s *Service) SetPartnerHooks(h PartnerHooks) { s.partner = h }

// Service implements messaging.
type Service struct {
	templateFiller   TemplateFiller
	hooks            CampaignHooks
	partner          PartnerHooks
	throttle         *Throttle
	sendMetrics      *SendMetrics
	campaignProgress CampaignProgress
	campaignWithheld CampaignWithheld
	inboundHook      InboundHook
	outboundHook     OutboundHook
	reopenHook       ReopenHook
	routingHook      RoutingHook
	phoneReplyHook   PhoneReplyHook
	agentHook        AgentHook
	autoReplyHook    AutoReplyHook
	deliveryHook     DeliveryHook
	pool             *pgxpool.Pool
	q                *db.Queries
	ch               *channels.Service
	log              *slog.Logger
	media            *MediaStore
	maxMedia         int64
	// mediaLimit is the platform's inbound media limit (≤ maxMedia).
	mediaLimit  func(ctx context.Context) int64
	sendGate    SendGate
	contactGate ContactGate
	limits      *notify.Limits
	// quiet reports the workspace's quiet hours (nil: none).
	quiet  func(ctx context.Context) (time.Time, bool)
	assets Assets
	// links reads the previews of links in messages.
	links LinkFetcher
	// noPortfolio holds the accounts whose missing business portfolio was
	// already logged.
	noPortfolio sync.Map
	// merger merges contacts that are one person and changes numbers.
	merger ContactMerger
	// typingRDB paces typing indicators; receiptsOn is the workspace's
	// "send read receipts" setting (receipts.go).
	typingRDB  goredis.UniversalClient
	receiptsOn func(ctx context.Context) (bool, error)
	// importBudget limits a run of the history import to so many batches
	// (0: to its time).
	importBudget int
	// erasureKey recognises people deleted during an import.
	erasureKey contacts.ErasureKey
	// webhookRetention is how long processed raw webhooks are kept.
	webhookRetention time.Duration
}

// ContactGate checks the plan's contact quota before a send creates a
// contact for a new number: 409 PLAN_LIMIT_REACHED when the
// period's unique contacts are used up.
type ContactGate interface {
	AllowNewContact(ctx context.Context, tx pgx.Tx, phone string) error
	// AllowContact is the same for a contact that exists: it passes unless
	// it was only imported from a phone.
	AllowContact(ctx context.Context, tx pgx.Tx, c db.Contact) error
}

// SetContactGate installs the contact quota check.
func (s *Service) SetContactGate(g ContactGate) { s.contactGate = g }

// SetQuietHours installs the workspace's quiet hours: a campaign message
// whose send comes inside the window waits until it ends (the campaign
// itself pauses at its next dispatcher tick). Other messages (inbox, API,
// automations, which defer their own send steps) are not affected.
func (s *Service) SetQuietHours(fn func(ctx context.Context) (time.Time, bool)) { s.quiet = fn }

// SetLimits installs the plan-limit notification reporter: Queue reports
// a contact quota refusal once its transaction rolled back.
func (s *Service) SetLimits(l *notify.Limits) { s.limits = l }

// SendGate is billing's check before a message is queued: a read-only
// subscription refuses every send (402). Meta's message fees are never
// checked: every company pays Meta itself.
type SendGate func(ctx context.Context) error

// SetSendGate installs the check.
func (s *Service) SetSendGate(g SendGate) { s.sendGate = g }

// New returns the service.
func New(pool *pgxpool.Pool, ch *channels.Service, media *MediaStore, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), ch: ch, log: log, media: media, maxMedia: 100 << 20,
		links: linkpreview.New(linkpreview.Options{})}
}

var e164 = regexp.MustCompile(`^\+[1-9][0-9]{6,14}$`)

// NormalizePhone turns "+90 555 111 22 33" or "905551112233" into E.164.
func NormalizePhone(s string) (string, bool) {
	var b strings.Builder
	for i, r := range strings.TrimSpace(s) {
		switch {
		case r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == '+' && i == 0, r == ' ', r == '-', r == '(', r == ')', r == '.':
		default:
			return "", false
		}
	}
	out := "+" + strings.TrimLeft(b.String(), "+")
	return out, e164.MatchString(out)
}

// SendInput is a message to queue.
type SendInput struct {
	// ID is the new message's id (nil: a new one), for callers that refer
	// to it before it is queued (the Partner API's credit reservation).
	ID            *uuid.UUID
	PhoneNumberID *uuid.UUID // sender; nil = default number
	// To is the recipient's phone number; a contact is made for a new one.
	To string
	// ContactID names an existing contact instead of To: it is written to
	// at its phone number, or by its WhatsApp user id when it has none.
	ContactID   *uuid.UUID
	Type        string
	Text        *whatsapp.Text
	Template    *whatsapp.Template
	Media       *whatsapp.Media // for image, video, audio, document, sticker
	Location    *whatsapp.Location
	Reaction    *whatsapp.Reaction
	Interactive json.RawMessage
	ReplyTo     string // wamid
	Source      string
	CreatedBy   *uuid.UUID
	// SentBy is who wrote the message (user, api_key, system or ai);
	// AIUsageID the AI request that wrote it.
	SentBy    string
	AIUsageID *uuid.UUID
	// IncludeUnknownConsent lets a marketing template go to a contact whose
	// marketing consent is unknown: a person writing to one contact by hand,
	// or a deliberate choice of an API caller or automation. Without it only
	// recorded consent is enough. Refusals stay refusals either way.
	IncludeUnknownConsent bool
	// Seen is the last message of the conversation the writer saw (nil: not
	// asked): when somebody else wrote to the customer after it, nothing is
	// sent and the error names that message (CONVERSATION_ADVANCED).
	Seen *uuid.UUID
	// Sender is who wrote a message sent through a connection.
	Sender *Sender
	// Automatic marks an automatic reply of Messora's own (webhooks.KindAI,
	// KindAutomation): it is refused where Messora does not answer
	// automatically. Empty for what always goes out: people's messages,
	// consent answers and the automations of template buttons.
	Automatic string
	// Aside marks a person's message that does not answer the customer: a
	// campaign test, or an AI reply they approved.
	Aside bool
	// DryRun is a send the caller rolls back (trying an automation):
	// nothing outside the transaction changes and İYS is not asked.
	DryRun bool
}

// TemplateFiller fills in.Template from params in the campaign format, for
// the contact and from the number of in.
type TemplateFiller func(ctx context.Context, in *SendInput, params json.RawMessage) error

// SetTemplateFiller sets how template.params are filled (the campaigns'
// rules, which this package cannot import).
func (s *Service) SetTemplateFiller(f TemplateFiller) { s.templateFiller = f }

// fillTemplate resolves the sender and fills the template's params.
func (s *Service) fillTemplate(ctx context.Context, in *SendInput, params json.RawMessage) error {
	if in.ContactID == nil {
		return validation("template.params", "Template parameters need contact_id; send components instead.")
	}
	if s.templateFiller == nil {
		return validation("template.params", "Send components instead.")
	}
	if in.PhoneNumberID == nil {
		pn, err := s.q.GetDefaultPhoneNumber(ctx)
		if errors.Is(err, pgx.ErrNoRows) {
			// Queue says that no number is connected.
			return nil
		}
		if err != nil {
			return err
		}
		in.PhoneNumberID = &pn.ID
	}
	return s.templateFiller(ctx, in, params)
}

// build validates input and produces the Graph API message and a preview.
func (in SendInput) build() (whatsapp.Message, string, error) {
	m := whatsapp.Message{Type: in.Type}
	var body string
	switch in.Type {
	case "text":
		if in.Text == nil || strings.TrimSpace(in.Text.Body) == "" {
			return m, "", apperr.Validation("text.body", "Text is required.")
		}
		if len([]rune(in.Text.Body)) > 4096 {
			return m, "", apperr.Validation("text.body", "Text is limited to 4096 characters.")
		}
		m.Text, body = in.Text, in.Text.Body
	case "template":
		if in.Template == nil || in.Template.Name == "" || in.Template.Language.Code == "" {
			return m, "", apperr.Validation("template", "Template name and language are required.")
		}
		m.Template, body = in.Template, "[template] "+in.Template.Name
	case "image", "video", "audio", "document", "sticker":
		md := in.Media
		if md == nil || refs(md) != 1 {
			return m, "", apperr.Validation("media", "Give exactly one of media.id, media.link or media.asset_id.")
		}
		if md.AssetID != "" {
			if _, err := uuid.Parse(md.AssetID); err != nil {
				return m, "", apperr.Validation("media.asset_id", "media.asset_id is a library file id.")
			}
		}
		if md.Link != "" && !strings.HasPrefix(md.Link, "https://") {
			return m, "", apperr.Validation("media.link", "Media links must use https.")
		}
		if (in.Type == "audio" || in.Type == "sticker") && md.Caption != "" {
			return m, "", apperr.Validation("media.caption", "Audio and stickers cannot have a caption.")
		}
		if in.Type != "document" && md.Filename != "" {
			return m, "", apperr.Validation("media.filename", "Only documents have a file name.")
		}
		if len([]rune(md.Caption)) > 1024 {
			return m, "", apperr.Validation("media.caption", "Captions are limited to 1024 characters.")
		}
		switch in.Type {
		case "image":
			m.Image = md
		case "video":
			m.Video = md
		case "audio":
			m.Audio = md
		case "document":
			m.Document = md
		case "sticker":
			m.Sticker = md
		}
		body = md.Caption
	case "location":
		l := in.Location
		if l == nil || l.Latitude < -90 || l.Latitude > 90 || l.Longitude < -180 || l.Longitude > 180 {
			return m, "", apperr.Validation("location", "Latitude and longitude are required and must be valid.")
		}
		m.Location, body = l, strings.TrimSpace(l.Name+" "+l.Address)
	case "reaction":
		if in.Reaction == nil || in.Reaction.MessageID == "" {
			return m, "", apperr.Validation("reaction.message_id", "The message to react to is required.")
		}
		m.Reaction, body = in.Reaction, in.Reaction.Emoji
	case "interactive":
		var probe struct {
			Type string `json:"type"`
			Body struct {
				Text string `json:"text"`
			} `json:"body"`
		}
		if len(in.Interactive) == 0 || json.Unmarshal(in.Interactive, &probe) != nil ||
			(probe.Type != "button" && probe.Type != "list" && probe.Type != "cta_url") || probe.Body.Text == "" {
			return m, "", apperr.Validation("interactive", "Interactive messages need a type (button, list, cta_url) and body.text.")
		}
		m.Interactive, body = in.Interactive, probe.Body.Text
	default:
		return m, "", apperr.Validation("type", "Unsupported message type.")
	}
	if in.ReplyTo != "" {
		m.Context = &whatsapp.Context{MessageID: in.ReplyTo}
	}
	return m, body, nil
}

// Queue validates and stores a message, and schedules sending it in the
// same transaction.
func (s *Service) Queue(ctx context.Context, in SendInput) (db.Message, error) {
	var out db.Message
	err := s.tx(ctx, func(tx pgx.Tx, _ *db.Queries) error {
		var err error
		out, err = s.QueueTx(ctx, tx, in)
		return err
	})
	// A contact quota refusal rolled the transaction back: its
	// notification goes out now.
	s.limits.ReportRefusal(ctx, err)
	return out, err
}

// ReportRefusal sends the notification of a contact quota refusal in err
// (nil: none), after the caller's transaction with QueueTx rolled back.
func (s *Service) ReportRefusal(ctx context.Context, err error) { s.limits.ReportRefusal(ctx, err) }

// QueueTx is Queue inside the caller's transaction, so callers such as the
// automation runner can record "message queued" and their own progress
// atomically. A contact quota refusal (entitlements.Refusal) is the
// caller's to report (notify.Refused) once the refused work rolled back.
func (s *Service) QueueTx(ctx context.Context, tx pgx.Tx, in SendInput) (db.Message, error) {
	to, ok := NormalizePhone(in.To)
	if in.ContactID == nil && !ok {
		return db.Message{}, apperr.Validation("to", "Recipient must be a phone number in international format, e.g. +905551112233.")
	}
	msg, body, err := in.build()
	if err != nil {
		return db.Message{}, err
	}
	used, err := s.checkAssets(ctx, &msg)
	if err != nil {
		return db.Message{}, err
	}

	pn, err := s.resolveNumber(ctx, in.PhoneNumberID)
	if err != nil {
		return db.Message{}, err
	}
	if in.Source == "" {
		in.Source = SourceAPI
	}
	if !waits(in.Source) {
		// An API caller is told now instead of waiting for the reconnect.
		if err := channels.CheckConnected(ctx, s.q, pn.AccountID); err != nil {
			return db.Message{}, err
		}
	}
	// The consent category: a template's own, otherwise a reply inside the
	// customer's window.
	category, needsPhone := consent.Service, false
	var snapshot *TemplateSnapshot
	if in.Type == "template" {
		t, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: in.Template.Name, Language: in.Template.Language.Code})
		if errors.Is(err, pgx.ErrNoRows) {
			return db.Message{}, apperr.Validation("template.name", "No template with this name and language on the sender's account; sync templates first.")
		}
		if err != nil {
			return db.Message{}, err
		}
		if t.Status != "APPROVED" {
			return db.Message{}, apperr.Validation("template.name", fmt.Sprintf("Template is %s; only approved templates can be sent.", t.Status))
		}
		category, needsPhone = consent.MessageCategory(t.Category), NeedsPhone(t.Category)
		snap := BuildTemplateSnapshot(t, in.Template, SnapshotSent)
		// Library headers were checked above (checkAssets).
		snap.SetAssets(AssetLookup(ctx, db.New(tx)))
		snapshot, body = &snap, snap.Summary()
	}
	var snapJSON []byte
	if snapshot != nil {
		if snapJSON, err = json.Marshal(snapshot); err != nil {
			return db.Message{}, err
		}
	}
	var out db.Message
	q := db.New(tx)
	if s.sendGate != nil {
		if err := s.sendGate(ctx); err != nil {
			return db.Message{}, err
		}
	}
	err = func() error {
		c, err := s.recipient(ctx, tx, q, in, to)
		if err != nil {
			return err
		}
		if in.Seen != nil {
			if err := checkSeen(ctx, q, in, c.ID, pn.ID); err != nil {
				return err
			}
		}
		if err := checkAutomatic(ctx, q, in, c.ID, pn.ID); err != nil {
			return err
		}
		// The window belongs to the thread between this customer and the
		// sending number (the conversation).
		lastInbound, err := threadLastInbound(ctx, q, c.ID, pn.ID)
		if err != nil {
			return err
		}
		if in.Type != "template" && !WindowOpen(lastInbound, time.Now()) {
			return &apperr.Error{Status: 422, Code: codeOutsideWindow,
				Message: "The customer has not written to this number in the last 24 hours; only approved templates can be sent."}
		}
		// Consent applies to every source alike (inbox, API, automations);
		// hard blocks cannot be bypassed.
		if err := s.checkConsent(ctx, q, c, category, lastInbound, in); err != nil {
			return err
		}
		addr, reason, err := AddressOf(ctx, q, c, pn.AccountID, needsPhone)
		if err != nil {
			return err
		}
		if reason != "" {
			return unaddressableErr(reason)
		}
		msg.To, msg.Recipient = addr.To, addr.Recipient
		payload, err := json.Marshal(msg)
		if err != nil {
			return err
		}
		id := uuid.Must(uuid.NewV7())
		if in.ID != nil {
			id = *in.ID
		}
		row := db.InsertOutboundMessageParams{ID: id, PhoneNumberID: pn.ID,
			ContactID: c.ID, Type: in.Type, Body: body, Payload: payload, ReplyToWamid: nonEmpty(in.ReplyTo),
			Source: in.Source, CreatedBy: in.CreatedBy, ConsentCategory: &category, SentBy: nonEmpty(in.SentBy), AiUsageID: in.AIUsageID,
			TemplateSnapshot: snapJSON}
		if by := in.Sender; by != nil {
			row.ConnectionID, row.SenderKind, row.SenderID, row.SenderName = &by.Connection, &by.Kind, by.ID, &by.Name
		}
		out, err = q.InsertOutboundMessage(ctx, row)
		if err != nil {
			return err
		}
		if _, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeSend), SendPayload(out.ID, nil), 0); err != nil {
			return err
		}
		if snapshot != nil {
			if err := keepTemplateMedia(ctx, tx, q, out.ID, *snapshot); err != nil {
				return err
			}
		} else if err := keepSentMedia(ctx, tx, q, out.ID, in); err != nil {
			return err
		}
		conv, _, err := recordNew(ctx, tx, q, out, pn.NotificationOnly, nil)
		if err != nil {
			return err
		}
		if s.agentHook != nil && in.byAgent() && !in.DryRun {
			if err := s.agentHook(ctx, tx, q, conv, out); err != nil {
				return err
			}
		}
		if s.outboundHook == nil {
			return nil
		}
		return s.outboundHook(ctx, tx, q, conv, out)
	}()
	if err == nil && s.assets != nil && !in.DryRun {
		for _, id := range used {
			s.assets.MarkUsed(ctx, id)
		}
	}
	return out, err
}

func (s *Service) resolveNumber(ctx context.Context, id *uuid.UUID) (db.PhoneNumber, error) {
	var pn db.PhoneNumber
	var err error
	if id != nil {
		pn, err = s.q.GetPhoneNumber(ctx, *id)
	} else {
		pn, err = s.q.GetDefaultPhoneNumber(ctx)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		if id == nil {
			return pn, apperr.Conflict("NO_PHONE_NUMBER", "Connect a WhatsApp account before sending messages.")
		}
		return pn, apperr.Validation("phone_number_id", "Unknown phone number.")
	}
	return pn, err
}

// Get returns a message; one with a deleted contact is gone, too.
func (s *Service) Get(ctx context.Context, id uuid.UUID) (db.Message, error) {
	m, err := s.q.GetMessage(ctx, id)
	if err == nil {
		_, err = s.q.GetContact(ctx, m.ContactID)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return m, apperr.NotFound("Message not found.")
	}
	return m, err
}

// SendResult describes what HandleSend did (useful in tests and logs).
type SendResult struct {
	Outcome    string
	RetryAfter time.Duration
}

// ErrRetry asks the queue to try again after the delay.
type ErrRetry struct {
	After  time.Duration
	Reason string
}

func (e *ErrRetry) Error() string { return fmt.Sprintf("retry in %s: %s", e.After, e.Reason) }

// Send performs one send attempt for a queued message.
func (s *Service) Send(ctx context.Context, id uuid.UUID) error {
	// A paused campaign holds its unsent messages; a cancelled one drops them.
	if st, err := s.q.HoldIfCampaignStopped(ctx, id); err == nil {
		s.log.DebugContext(ctx, "campaign stopped; message not sent", "message_id", id, "status", st)
		return nil
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	cur, err := s.q.GetMessage(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // deleted meanwhile
	}
	if err != nil {
		return err
	}
	// Waiting for its turn comes first: a large campaign's messages come
	// back here many times, and the checks below count when it is sent.
	if s.quiet != nil && cur.CampaignID != nil && (cur.Status == "pending" || (cur.Status == "deferred" && due(cur))) {
		if until, quiet := s.quiet(ctx); quiet {
			// Not a failed attempt: the window's end sends it, or holds
			// it if the campaign paused meanwhile.
			return &ErrRetry{After: max(time.Until(until), time.Second), Reason: "quiet hours"}
		}
	}
	if s.throttle != nil && (cur.Status == "pending" || (cur.Status == "deferred" && due(cur))) {
		var wait time.Duration
		if cur.CampaignID != nil {
			wait = s.throttle.WaitCampaign(ctx, cur.PhoneNumberID, *cur.CampaignID)
		} else {
			wait = s.throttle.Wait(ctx, cur.PhoneNumberID)
		}
		if wait > 0 {
			// Not a failed attempt: the queue retries without counting it.
			return &ErrRetry{After: wait, Reason: "per-number rate limit"}
		}
	}
	// An account disconnected after this is found once the message is
	// claimed (claimedOnDisconnected).
	if stopped, err := s.stopDisconnected(ctx, id); err != nil || stopped {
		return err
	}
	// Last, so an answer from the phone counts until the message goes out.
	if cur.Source == "ai" || cur.Source == "automation" {
		if skipped, err := s.skipAnswered(ctx, id); err != nil || skipped {
			return err
		}
	}
	// Likewise when the other side answers automatically now, or nobody.
	if cur.Source == "ai" || cur.Source == "automation" || cur.ConnectionID != nil {
		if skipped, err := s.stopped(ctx, cur); err != nil || skipped {
			return err
		}
	}
	m, err := s.claim(ctx, id)
	if errors.Is(err, errRepeated) {
		s.log.InfoContext(ctx, "contact already in the campaign after a merge; message not sent", "message_id", id)
		return nil
	}
	if errors.Is(err, pgx.ErrNoRows) {
		cur, gerr := s.q.GetMessage(ctx, id) // as it is now
		if errors.Is(gerr, pgx.ErrNoRows) {
			return nil // deleted meanwhile
		}
		if gerr != nil {
			return gerr
		}
		if cur.Status == "sending" {
			// A previous attempt was interrupted after claiming: the request
			// may have reached Meta. Never send twice.
			s.log.WarnContext(ctx, "message left in sending state, marking unknown", "message_id", id)
			return s.settle(ctx, id, func(q *db.Queries) error {
				return q.MarkMessageUnknown(ctx, db.MarkMessageUnknownParams{ID: id, ErrorTitle: ptr("Interrupted while sending; awaiting status from Meta.")})
			})
		}
		if cur.Status == "deferred" && cur.NextAttemptAt != nil {
			// Woken early (a duplicate task): wait for the retry time.
			return &ErrRetry{After: max(time.Until(*cur.NextAttemptAt), time.Second), Reason: "deferred by Meta (131049)"}
		}
		return nil // already handled
	}
	if err != nil {
		return err
	}
	// Consent is checked again right before Meta is called: it may have
	// changed since the message was queued. A blocked message is skipped,
	// with the reason.
	if d, err := s.recheckConsent(ctx, m); errors.Is(err, pgx.ErrNoRows) {
		return s.settle(ctx, id, func(q *db.Queries) error {
			return q.MarkMessageSkipped(ctx, db.MarkMessageSkippedParams{ID: id, FailureClass: ptr(whatsapp.FailureCancelled), ErrorCode: ptr(ReasonContactDeleted),
				ErrorTitle: ptr("The contact was deleted before the message was sent.")})
		})
	} else if err != nil {
		_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: id})
		return err
	} else if d.Verdict == consent.Block {
		return s.settle(ctx, id, func(q *db.Queries) error {
			return q.MarkMessageSkipped(ctx, db.MarkMessageSkippedParams{ID: id, FailureClass: ptr(whatsapp.FailureBlockedByConsent),
				ErrorCode: &d.Reason, ErrorTitle: ptr(consent.Explain(d.Reason))})
		})
	}

	sender, err := s.ch.SenderFor(ctx, m.PhoneNumberID)
	if err != nil {
		var ae *apperr.Error
		if errors.As(err, &ae) && ae.Code == channels.CodeDisconnected && !channels.IsTokenUnreadable(err) {
			return s.claimedWithoutToken(ctx, m, sender.Account.ID)
		}
		if errors.As(err, &ae) {
			return s.markFailed(ctx, db.MarkMessageFailedParams{ID: id, ErrorCode: &ae.Code, ErrorTitle: &ae.Message, FailureClass: ptr(whatsapp.FailurePermanent)})
		}
		// Database trouble: nothing was sent yet, put it back.
		_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: id})
		return err
	}
	if sender.Account.Status == channels.StatusDisconnected {
		return s.claimedOnDisconnected(ctx, m, sender.Account.ID)
	}
	if sender.Account.Status == "error" && !channels.TokenInDoubt(sender.Account) {
		code, title := "ACCOUNT_ERROR", "The WhatsApp account needs attention: "+deref(sender.Account.LastError)
		return s.markFailed(ctx, db.MarkMessageFailedParams{ID: id, ErrorCode: &code, ErrorTitle: &title, FailureClass: ptr(whatsapp.FailurePermanent)})
	}
	if late, err := s.waitedTooLong(ctx, m); err != nil {
		_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: id})
		return err
	} else if late {
		code, title := codeOutsideWindow, "The customer's 24-hour window closed while this message waited to be sent. Send an approved template instead."
		return s.markFailed(ctx, db.MarkMessageFailedParams{ID: id, ErrorCode: &code, ErrorTitle: &title, FailureClass: ptr(whatsapp.FailurePermanent)})
	}
	var wm whatsapp.Message
	if err := json.Unmarshal(m.Payload, &wm); err != nil {
		code, title := "INVALID_PAYLOAD", "Stored message could not be decoded."
		return s.markFailed(ctx, db.MarkMessageFailedParams{ID: id, ErrorCode: &code, ErrorTitle: &title, FailureClass: ptr(whatsapp.FailurePermanent)})
	}
	if reason, err := s.readdress(ctx, m, sender.Account.ID, &wm); err != nil {
		_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: id})
		return err
	} else if reason != "" {
		e := unaddressableErr(reason)
		return s.markFailed(ctx, db.MarkMessageFailedParams{ID: id, ErrorCode: &e.Code, ErrorTitle: &e.Message, FailureClass: ptr(whatsapp.FailurePermanent)})
	}
	wm.BizOpaqueCallbackData = m.ID.String()
	// Library files become Meta media ids of this number (uploaded once,
	// reused while they live).
	started := time.Now()
	assetIDs, err := s.resolveAssets(ctx, m.PhoneNumberID, &wm)
	if err != nil {
		var api *whatsapp.APIError
		if errors.As(err, &api) && whatsapp.TokenExpired(api.Code) {
			// Only a dead token: a missing permission may be about uploads.
			return s.tokenRefused(context.WithoutCancel(ctx), m, sender.Account.ID, api, started)
		}
		// A refused file (validation, deleted, or Meta rejecting the upload)
		// fails the message; anything else is retried.
		if ae, ok := apperr.As(err); ok && (ae.Status < 500 || ae.Code == "META_API_ERROR") {
			return s.markFailed(ctx, db.MarkMessageFailedParams{ID: id, ErrorCode: &ae.Code, ErrorTitle: &ae.Message, FailureClass: ptr(whatsapp.FailurePermanent)})
		}
		_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: id})
		return err
	}
	// A template outside the customer's service window counts against the
	// portfolio's messaging limit once Meta accepts it.
	countsTowardLimit := false
	if wm.Type == "template" {
		last, err := threadLastInbound(ctx, s.q, m.ContactID, m.PhoneNumberID)
		if err != nil {
			_ = s.q.ReleaseMessageForRetry(ctx, db.ReleaseMessageForRetryParams{ID: id})
			return err
		}
		countsTowardLimit = !WindowOpen(last, time.Now())
	}

	s.sendMetrics.first(m)
	started = time.Now()
	res, err := s.ch.Client().SendMessage(ctx, sender.PhoneNumber.PhoneNumberID, sender.Token, wm, int(m.Attempts)-1)
	if s.throttle != nil {
		if err == nil {
			s.throttle.Succeeded(ctx, m.PhoneNumberID)
		} else if se, ok := whatsapp.AsSendError(err); ok && se.API != nil && (se.API.Code == 130429 || se.API.HTTPStatus == 429) {
			rate := s.throttle.Backoff(ctx, m.PhoneNumberID)
			s.log.WarnContext(ctx, "Meta throughput limit; slowing down", "phone_number_id", m.PhoneNumberID, "rate_per_second", rate)
		}
	}
	if err == nil {
		// Acceptance must be recorded even if the job context is ending.
		bg := context.WithoutCancel(ctx)
		s.ch.TokenWorked(bg, sender.Account, started)
		if res.Status != "" && res.Status != "accepted" {
			_ = s.q.SetMessageMetaStatus(bg, db.SetMessageMetaStatusParams{ID: id, MetaStatus: &res.Status})
		}
		return s.settle(bg, id, func(q *db.Queries) error {
			if countsTowardLimit {
				if err := q.RecordPortfolioReach(bg, db.RecordPortfolioReachParams{ContactID: m.ContactID, PhoneNumberID: m.PhoneNumberID}); err != nil {
					return err
				}
			}
			return q.MarkMessageAccepted(bg, db.MarkMessageAcceptedParams{ID: id, Wamid: &res.MessageID})
		})
	}
	se, ok := whatsapp.AsSendError(err)
	if !ok {
		se = &whatsapp.SendError{Outcome: whatsapp.Ambiguous, Err: err}
	}
	bg := context.WithoutCancel(ctx)
	if len(assetIDs) > 0 && se.API != nil && mediaRefused(se.API.Code) {
		// Meta no longer knows the cached id (expired or deleted early):
		// the next send uploads the file again.
		for _, a := range assetIDs {
			s.assets.ForgetMetaMedia(bg, a, m.PhoneNumberID)
		}
	}
	if se.TokenGone() {
		return s.tokenRefused(bg, m, sender.Account.ID, se.API, started)
	}
	code, title := se.Code(), truncate(se.Error(), 500)
	switch se.Outcome {
	case whatsapp.Retryable:
		if se.Deferred {
			// 131049: Meta limits marketing to this user for ecosystem
			// health. A campaign's plan says when its recipient gets a new
			// message (CampaignWithheld); any other message is retried no
			// earlier than a day later and given up after a few days.
			if m.CampaignID != nil && s.campaignWithheld != nil {
				return s.settle(bg, id, func(q *db.Queries) error {
					return q.MarkMessageFailed(bg, db.MarkMessageFailedParams{ID: id, ErrorCode: nonEmpty(code), ErrorTitle: &title,
						FailureClass: ptr(whatsapp.FailureEcosystemLimit)})
				})
			}
			if m.Attempts >= maxEcosystemAttempts {
				title = "Meta kept withholding the message for ecosystem health: " + title
				return s.markFailed(bg, db.MarkMessageFailedParams{ID: id, ErrorCode: nonEmpty(code), ErrorTitle: &title,
					FailureClass: ptr(whatsapp.FailureEcosystemLimit)})
			}
			if err := s.settle(bg, id, func(q *db.Queries) error {
				return q.DeferMessage(bg, db.DeferMessageParams{ID: id, ErrorCode: nonEmpty(code), ErrorTitle: &title,
					AfterSeconds: se.RetryAfter.Seconds()})
			}); err != nil {
				return err
			}
			return &ErrRetry{After: se.RetryAfter, Reason: title}
		}
		if m.Attempts >= maxSendAttempts {
			title = "Gave up after repeated temporary errors: " + title
			return s.markFailed(bg, db.MarkMessageFailedParams{ID: id, ErrorCode: nonEmpty(code), ErrorTitle: &title,
				FailureClass: ptr(whatsapp.FailureTemporary)})
		}
		if err := s.q.ReleaseMessageForRetry(bg, db.ReleaseMessageForRetryParams{ID: id, ErrorCode: nonEmpty(code), ErrorTitle: &title}); err != nil {
			return err
		}
		return &ErrRetry{After: se.RetryAfter, Reason: title}
	case whatsapp.Ambiguous:
		s.log.WarnContext(ctx, "send outcome unknown; waiting for Meta's status webhook", "message_id", id, "error", err)
		return s.settle(bg, id, func(q *db.Queries) error {
			return q.MarkMessageUnknown(bg, db.MarkMessageUnknownParams{ID: id, ErrorTitle: &title})
		})
	default:
		if se.AccountProblem {
			if se.API != nil {
				s.ch.AccountRefused(bg, sender.Account.ID, se.API)
			} else {
				s.ch.FlagAccountProblem(bg, sender.Account.ID, title)
			}
		}
		return s.settle(bg, id, func(q *db.Queries) error {
			if err := q.MarkMessageFailed(bg, db.MarkMessageFailedParams{ID: id, ErrorCode: nonEmpty(code), ErrorTitle: &title,
				FailureClass: ptr(se.FailureClass())}); err != nil {
				return err
			}
			return applyMetaRefusal(bg, q, m, code)
		})
	}
}

// errRepeated: the message was cancelled because its contact gets the same
// campaign through another message.
var errRepeated = errors.New("messaging: repeated campaign message")

// claim takes a message for sending (pgx.ErrNoRows: it cannot be sent now).
// A campaign message is claimed under its contact's lock, which a merge
// takes too: when a merge left the contact with two messages of the
// campaign, one is claimed and the other is cancelled, its recipient
// skipped as contact_merged (errRepeated).
func (s *Service) claim(ctx context.Context, id uuid.UUID) (m db.Message, err error) {
	contact, err := s.q.CampaignMessageContact(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return s.q.ClaimMessageForSend(ctx, id)
	}
	if err != nil {
		return m, err
	}
	repeated := false
	err = s.retryTx(ctx, "claim message", func(tx pgx.Tx, q *db.Queries) error {
		// The contact may be merged away while we wait for its lock: lock
		// the one the message belongs to then.
		for {
			if err := q.LockContactIdentity(ctx, "contact:"+contact.String()); err != nil {
				return err
			}
			now, err := q.CampaignMessageContact(ctx, id)
			if err != nil {
				return err
			}
			if now == contact {
				break
			}
			contact = now
		}
		if repeated, err = q.CampaignMessageRepeated(ctx, id); err != nil {
			return err
		}
		if !repeated {
			m, err = q.ClaimMessageForSend(ctx, id)
			return err
		}
		// The message first: its recipient mirrors it.
		if err := q.CancelRepeatedCampaignMessage(ctx, id); err != nil {
			return err
		}
		if err := q.SkipRepeatedMessageRecipient(ctx, &id); err != nil {
			return err
		}
		cur, err := q.GetMessage(ctx, id)
		if err != nil {
			return err
		}
		return announceStatus(ctx, tx, q, cur)
	})
	if err == nil && repeated {
		err = errRepeated
	}
	return m, err
}

// maxEcosystemAttempts bounds 131049 deferrals (one a day).
const maxEcosystemAttempts = 3

// due reports whether a deferred message may be retried now.
func due(m db.Message) bool { return m.NextAttemptAt == nil || !m.NextAttemptAt.After(time.Now()) }

// settle records the outcome of a send attempt and, in the same
// transaction, announces the message's resulting state to the inbox. Only
// this transaction is repeated after a deadlock, never the request: left to
// the queue's retry, the message would be found in "sending" and marked
// unknown, although its outcome is known.
func (s *Service) settle(ctx context.Context, id uuid.UUID, mark func(q *db.Queries) error) error {
	return s.retryTx(ctx, "settle message", func(tx pgx.Tx, q *db.Queries) error {
		if err := mark(q); err != nil {
			return err
		}
		m, err := q.GetMessage(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // deleted meanwhile
		}
		if err != nil {
			return err
		}
		return s.settled(ctx, tx, q, m)
	})
}

// withheld reports whether m failed because Meta withheld it (131049).
func withheld(m db.Message) bool {
	return m.Status == "failed" && m.FailureClass != nil && *m.FailureClass == whatsapp.FailureEcosystemLimit
}

// settled tells everyone who follows m about the state it has now.
func (s *Service) settled(ctx context.Context, tx pgx.Tx, q *db.Queries, m db.Message) error {
	if m.Status == "failed" && m.CampaignID == nil {
		if err := recordFailure(ctx, tx, q, m); err != nil {
			return err
		}
	}
	if m.CampaignID != nil && s.campaignWithheld != nil && withheld(m) {
		if err := s.campaignWithheld(ctx, tx, q, m); err != nil {
			return err
		}
	}
	if m.CampaignID != nil && m.ErrorCode != nil && s.hooks.MessageError != nil {
		if err := s.hooks.MessageError(ctx, tx, q, m); err != nil {
			return err
		}
	}
	if m.Source == SourcePartner && s.partner.State != nil {
		if err := s.partner.State(ctx, tx, q, m, ""); err != nil {
			return err
		}
	}
	return announceStatus(ctx, tx, q, m)
}

func (s *Service) markFailed(ctx context.Context, p db.MarkMessageFailedParams) error {
	return s.settle(ctx, p.ID, func(q *db.Queries) error { return q.MarkMessageFailed(ctx, p) })
}

func (s *Service) tx(ctx context.Context, fn func(pgx.Tx, *db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(tx, db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// retryTx is tx, repeated when PostgreSQL ends it to resolve a deadlock.
func (s *Service) retryTx(ctx context.Context, what string, fn func(pgx.Tx, *db.Queries) error) error {
	return database.RetryDeadlock(ctx, s.log, what, func() error { return s.tx(ctx, fn) })
}

func ptr[T any](v T) *T { return &v }

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	for n > 0 && !utf8.RuneStart(s[n]) {
		n-- // never inside a letter: Postgres refuses half of one
	}
	return s[:n]
}

func validation(field, msg string) error { return apperr.Validation(field, msg) }
