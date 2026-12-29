// Package campaigns sends approved templates to an audience at the
// throughput Meta allows. See docs/ARCHITECTURE.md §7.
//
//	start → preparing ─materialize→ running ─dispatch ticks→ completed
//	                                  ↕ pause/resume          cancel → cancelled
//
// Recipients are materialised once (resumably) into campaign_recipients.
// The dispatcher turns at most a window of them into messages at a time, so
// the queue never holds the whole audience. Sending itself is the messaging
// module's at-most-once path.
package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/contacts/segment"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Task types.
const (
	TypeMaterialize = "campaign:materialize"
	TypeDispatch    = "campaign:dispatch"
	TypeReaper      = "campaign:reaper"
	TypeStartDue    = "campaign:start_due"
	// TypeAnalyticsReconcile recomputes counters, checks spam protection
	// and expires export files.
	TypeAnalyticsReconcile = "campaign:analytics_reconcile"
)

// Tunables.
const (
	materializePage = 1000
	tickInterval    = time.Second
	// inflightSeconds is how many seconds of its share a campaign keeps in
	// flight (queued or being sent): enough to absorb send latency and
	// retries, small enough that the queue never holds the audience.
	inflightSeconds = 10
	// minInflight is the in-flight floor of a campaign with a tiny share.
	minInflight = 20
	// maxTick is the most recipients one tick takes.
	maxTick = 1000
)

// Service is the campaign engine.
type Service struct {
	pool     *pgxpool.Pool
	q        *db.Queries
	contacts *contacts.Service
	log      *slog.Logger
	// sched is the per-number send scheduler (nil: Meta's default
	// throughput, no shares stored).
	sched *messaging.Throttle
	// classifier labels free-text replies (nil: none).
	classifier ReplyClassifier
	// buttons starts the automation of a tapped template button.
	buttons ButtonRunner
	// exports keeps generated export files (nil: exports unavailable).
	exports *ExportStore
	// TickInterval is the dispatcher period (tests shorten it).
	TickInterval time.Duration
	// SettleWait is how long the end waits for Meta's word on the last
	// messages (settleWait; tests shorten it).
	SettleWait time.Duration
	// CompareLimit is how long the queries of a comparison may take (tests
	// shorten it).
	CompareLimit time.Duration
	// sendGate is billing's say on sending (nil: always allowed).
	sendGate SendGate
	// messages sends campaign tests (nil: refused).
	messages *messaging.Service
	// lib is the media library (nil: asset_id refused).
	lib Library
	// quiet reports the workspace's quiet hours (nil: none).
	quiet QuietHours
	// readTemplate asks Meta for a template (nil: the stored one counts).
	readTemplate TemplateReader
	// unreadable remembers the messaging limits already logged as such.
	unreadable sync.Map
	// replyDepartment validates a reply department (Departments mode;
	// nil: refused).
	replyDepartment func(ctx context.Context, id uuid.UUID) error
}

// SetReplyDepartmentCheck installs the check of a campaign's reply
// department (departments.Service.ReplyDepartmentCheck).
func (s *Service) SetReplyDepartmentCheck(fn func(ctx context.Context, id uuid.UUID) error) {
	s.replyDepartment = fn
}

// checkReply validates the reply department and window of in.
func (s *Service) checkReply(ctx context.Context, in Input) error {
	if in.ReplyWindowHours != nil && (*in.ReplyWindowHours < 1 || *in.ReplyWindowHours > 720) {
		return apperr.Validation("reply_window_hours", "The reply window is 1 to 720 hours.")
	}
	if in.ReplyDepartmentID == nil {
		return nil
	}
	if s.replyDepartment == nil {
		return apperr.Validation("reply_department_id", "Replies go to a department only while Departments mode runs.")
	}
	return s.replyDepartment(ctx, *in.ReplyDepartmentID)
}

// setReply stores the reply department and window when in changes them.
func setReply(ctx context.Context, q *db.Queries, c db.Campaign, in Input) (db.Campaign, error) {
	if in.ReplyDepartmentID == nil && !in.ClearReplyDepartment && in.ReplyWindowHours == nil {
		return c, nil
	}
	dept, hours := c.ReplyDepartmentID, c.ReplyWindowHours
	if in.ClearReplyDepartment {
		dept = nil
	}
	if in.ReplyDepartmentID != nil {
		dept = in.ReplyDepartmentID
	}
	if in.ReplyWindowHours != nil {
		hours = *in.ReplyWindowHours
	}
	if err := q.SetCampaignReplyDepartment(ctx, db.SetCampaignReplyDepartmentParams{ID: c.ID, ReplyDepartmentID: dept, WindowHours: hours}); err != nil {
		return c, err
	}
	return q.GetCampaign(ctx, c.ID)
}

// QuietHours reports whether the context tenant is inside its quiet hours
// now and when they end (quiethours.Service.Until).
type QuietHours func(ctx context.Context) (until time.Time, quiet bool)

// SetQuietHours installs the quiet hours: a running campaign pauses at the
// window's start (reason quiet_hours) and resumes by itself at its end.
func (s *Service) SetQuietHours(q QuietHours) { s.quiet = q }

// Pause reasons set by billing. Campaigns paused by the retired message
// balance check keep their reason "message_balance" and resume by hand.
const (
	PauseReasonReadOnly = "subscription_read_only"
	// PauseReasonQuietHours waits for the workspace's quiet hours to end
	// (resume_at is the window's end).
	PauseReasonQuietHours = "quiet_hours"
)

// SendGate decides whether campaign c may send now: "" and nil when it
// may; otherwise the pause reason of a running campaign and the error
// starting or resuming answers (402).
type SendGate func(ctx context.Context, q *db.Queries, c db.Campaign) (reason string, err error)

// SetSendGate installs billing's check (a read-only subscription).
func (s *Service) SetSendGate(g SendGate) { s.sendGate = g }

func (s *Service) gate(ctx context.Context, q *db.Queries, c db.Campaign) (string, error) {
	if s.sendGate == nil {
		return "", nil
	}
	return s.sendGate(ctx, q, c)
}

// New returns the service.
func New(pool *pgxpool.Pool, c *contacts.Service, log *slog.Logger) *Service {
	return &Service{pool: pool, q: db.New(pool), contacts: c, log: log, TickInterval: tickInterval, SettleWait: settleWait, CompareLimit: 20 * time.Second}
}

// SetScheduler makes the dispatcher size campaigns by the number's
// capacity and publish their fair shares to the send path.
func (s *Service) SetScheduler(t *messaging.Throttle) { s.sched = t }

// Audience selects recipients.
type Audience struct {
	SegmentID *uuid.UUID `json:"segment_id,omitempty"`
	GroupID   *uuid.UUID `json:"group_id,omitempty"`
	TagID     *uuid.UUID `json:"tag_id,omitempty"`
	All       bool       `json:"all,omitempty"`
	// PreviousCampaign targets the customers an earlier campaign did not
	// reach, by why (audience.go).
	PreviousCampaign *PreviousCampaign `json:"previous_campaign,omitempty"`
	// ContactIDs is an explicit list of contacts (e.g. a follow-up to a
	// selection of another campaign's recipients), at most MaxAudienceContacts.
	ContactIDs []uuid.UUID `json:"contact_ids,omitempty"`
	// ConsentedOnly sends only to people with recorded marketing consent
	// where the İYS rule applies (+90 numbers); not a source.
	ConsentedOnly bool `json:"consented_only,omitempty"`
	// IncludeUnknownConsent also sends marketing to people whose consent is
	// unknown; without it a marketing campaign goes only to recorded
	// consent. Not a source.
	IncludeUnknownConsent bool `json:"include_unknown_consent,omitempty"`
}

// MaxAudienceContacts caps an explicit contact list audience.
const MaxAudienceContacts = 50000

func (a Audience) validate() error {
	if a.ContactIDs != nil && len(a.ContactIDs) == 0 {
		return apperr.Validation("audience.contact_ids", "Choose at least one contact.")
	}
	if len(a.ContactIDs) > MaxAudienceContacts {
		return apperr.Validation("audience.contact_ids", fmt.Sprintf("A contact list audience has at most %d contacts.", MaxAudienceContacts))
	}
	n := 0
	for _, set := range []bool{a.SegmentID != nil, a.GroupID != nil, a.TagID != nil, a.All, a.PreviousCampaign != nil, a.ContactIDs != nil} {
		if set {
			n++
		}
	}
	if n != 1 {
		return apperr.Validation("audience", "Choose exactly one audience: a segment, a group, a tag, all contacts, a previous campaign's unreached customers or a list of contacts.")
	}
	if a.PreviousCampaign != nil {
		return a.PreviousCampaign.validate()
	}
	return nil
}

// Params maps template components to values. Each value may contain
// placeholders: {{name}}, {{phone}}, {{email}}, {{var1}}…{{var5}},
// {{attr:<key>}}; anything else is literal. Named-parameter templates use
// objects ({"first_name": "{{name}}"}), positional ones arrays.
type Params struct {
	Header json.RawMessage `json:"header,omitempty"`
	Body   json.RawMessage `json:"body,omitempty"`
	// Buttons[i] fills the dynamic suffix of URL button i.
	Buttons []string `json:"buttons,omitempty"`
	// Fallback replaces an empty placeholder; without it the recipient is
	// skipped (Meta rejects empty parameters).
	Fallback map[string]string `json:"fallback,omitempty"`
	// HeaderMedia fills an image, video or document header.
	HeaderMedia *HeaderMedia `json:"header_media,omitempty"`
	Extras
}

// Extras fill the components beyond variables and header media: location
// headers, copy code, limited-time offer, carousel, one-time password and
// Flow buttons. Automations embed them too.
type Extras struct {
	// Location fills a location header; name and address may contain
	// placeholders.
	Location *Location `json:"location,omitempty"`
	// CouponCode fills the copy code button (placeholders allowed).
	CouponCode string `json:"coupon_code,omitempty"`
	// ExpirationTimeMS is when a limited-time offer ends (Unix ms). A
	// campaign linked to an offer takes it from the offer.
	ExpirationTimeMS *int64 `json:"expiration_time_ms,omitempty"`
	// Cards fill a carousel's cards, in order.
	Cards []CardParams `json:"cards,omitempty"`
	// OTPCode is the one-time password of an authentication template.
	OTPCode string `json:"otp_code,omitempty"`
	// Flow fills a Flow button.
	Flow *FlowParams `json:"flow,omitempty"`
}

// Location is the place of a location header, in decimal degrees.
type Location struct {
	Latitude  string `json:"latitude"`
	Longitude string `json:"longitude"`
	Name      string `json:"name,omitempty"`
	Address   string `json:"address,omitempty"`
}

// CardParams fills one carousel card: its image or video, body variables
// and the dynamic suffixes of its URL buttons (by button position).
type CardParams struct {
	HeaderMedia *HeaderMedia    `json:"header_media,omitempty"`
	Body        json.RawMessage `json:"body,omitempty"`
	Buttons     []string        `json:"buttons,omitempty"`
}

// FlowParams opens a Flow button's Flow: the token identifies the session
// to the business's Flow endpoint (Meta's default "unused" when empty), the
// data pre-fills its first screen.
type FlowParams struct {
	Token      string         `json:"flow_token,omitempty"`
	ActionData map[string]any `json:"flow_action_data,omitempty"`
}

// HeaderMedia is the media of a template header: an uploaded media ID, a
// public https link or a media library file (sent with a Meta id of the
// sending number, docs/LIBRARY.md).
type HeaderMedia struct {
	Type     string `json:"type"` // image | video | document
	ID       string `json:"id,omitempty"`
	Link     string `json:"link,omitempty"`
	AssetID  string `json:"asset_id,omitempty"`
	Filename string `json:"filename,omitempty"`
}

// Input creates or edits a campaign.
type Input struct {
	// UnchangedSince (edits) refuses the change when somebody else saved the
	// campaign after this moment.
	UnchangedSince   *time.Time
	Name             *string
	PhoneNumberID    *uuid.UUID
	TemplateName     *string
	TemplateLanguage *string
	Params           *Params
	Audience         *Audience
	WindowSize       *int32
	// OfferID links the campaign to an offer; ClearOffer (edits) unlinks it.
	OfferID    *uuid.UUID
	ClearOffer bool
	// Priority is high, normal or low (the campaign's weight in the
	// number's send scheduler); MaxMPS caps its rate (ClearMaxMPS removes
	// the cap).
	Priority    *string
	MaxMPS      *float64
	ClearMaxMPS bool
	// ReactionMap maps quick reply buttons to positive/negative/neutral.
	ReactionMap *map[string]string
	// ReplyDepartmentID sends replies to a department for ReplyWindowHours
	// (Departments mode); ClearReplyDepartment (edits) removes it.
	ReplyDepartmentID    *uuid.UUID
	ClearReplyDepartment bool
	ReplyWindowHours     *int32
	// ResendPlan says when the people Meta puts off are tried again (nil:
	// the default, or unchanged).
	ResendPlan *ResendPlan
	// LabelIDs are the campaign's labels (labels.go); nil leaves them alone.
	LabelIDs *[]uuid.UUID
	// SuggestedStartAt is when the campaign's creator suggests to start it.
	// It starts and schedules nothing; ClearSuggestedStart (edits) removes it.
	SuggestedStartAt    *time.Time
	ClearSuggestedStart bool
}

// Create stores a draft.
func (s *Service) Create(ctx context.Context, in Input) (db.Campaign, error) {
	if in.Name == nil || strings.TrimSpace(*in.Name) == "" {
		return db.Campaign{}, apperr.Validation("name", "Name is required.")
	}
	if in.PhoneNumberID == nil {
		pn, err := s.q.GetDefaultPhoneNumber(ctx)
		if errors.Is(err, pgx.ErrNoRows) {
			return db.Campaign{}, apperr.Conflict("NO_PHONE_NUMBER", "Connect a WhatsApp account before creating campaigns.")
		}
		if err != nil {
			return db.Campaign{}, err
		}
		in.PhoneNumberID = &pn.ID
	}
	if in.TemplateName == nil || in.TemplateLanguage == nil {
		return db.Campaign{}, apperr.Validation("template", "Template name and language are required.")
	}
	if in.Audience == nil {
		return db.Campaign{}, apperr.Validation("audience", "Audience is required.")
	}
	if err := s.validate(ctx, in); err != nil {
		return db.Campaign{}, err
	}
	if err := s.checkReply(ctx, in); err != nil {
		return db.Campaign{}, err
	}
	params := Params{}
	if in.Params != nil {
		params = *in.Params
	}
	pj, _ := json.Marshal(params)
	aj, _ := json.Marshal(in.Audience)
	var window int32
	if in.WindowSize != nil {
		window = *in.WindowSize
	}
	priority := "normal"
	if in.Priority != nil {
		priority = *in.Priority
	}
	member, key := creator(ctx)
	var c db.Campaign
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var err error
		c, err = q.InsertCampaign(ctx, db.InsertCampaignParams{Name: strings.TrimSpace(*in.Name), PhoneNumberID: *in.PhoneNumberID,
			TemplateName: *in.TemplateName, TemplateLanguage: *in.TemplateLanguage, TemplateParams: pj, Audience: aj,
			WindowSize: window, CreatedBy: member, OfferID: in.OfferID, Priority: priority, MaxMps: in.MaxMPS,
			CreatedByApiKey: key, SuggestedStartAt: in.SuggestedStartAt})
		if err != nil {
			return err
		}
		if in.ReactionMap != nil {
			rm, _ := json.Marshal(*in.ReactionMap)
			if c, err = q.SetCampaignReactionMap(ctx, db.SetCampaignReactionMapParams{ID: c.ID, ReactionMap: rm}); err != nil {
				return err
			}
		}
		if c, err = setReply(ctx, q, c, in); err != nil {
			return err
		}
		if c, err = setPlan(ctx, q, c, in); err != nil {
			return err
		}
		if c, err = seeCategory(ctx, q, c); err != nil {
			return err
		}
		if in.LabelIDs != nil {
			if _, err := setLabels(ctx, q, c.ID, *in.LabelIDs); err != nil {
				return err
			}
		}
		if err := notifyDraft(ctx, tx, c); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign.create", EntityType: "campaign", EntityID: &c.ID})
	})
	if err == nil {
		s.syncUses(ctx, c)
	}
	return c, err
}

// validate checks references in the parts of in that are set.
func (s *Service) validate(ctx context.Context, in Input) error {
	if in.Audience != nil {
		if err := in.Audience.validate(); err != nil {
			return err
		}
		if in.Audience.SegmentID != nil {
			if _, err := s.q.GetSegment(ctx, *in.Audience.SegmentID); errors.Is(err, pgx.ErrNoRows) {
				return apperr.Validation("audience.segment_id", "Unknown segment.")
			}
		}
		if in.Audience.GroupID != nil {
			if _, err := s.q.GetContactGroup(ctx, *in.Audience.GroupID); errors.Is(err, pgx.ErrNoRows) {
				return apperr.Validation("audience.group_id", "Unknown group.")
			}
		}
		if in.Audience.TagID != nil {
			if _, err := s.q.GetTag(ctx, *in.Audience.TagID); errors.Is(err, pgx.ErrNoRows) {
				return apperr.Validation("audience.tag_id", "Unknown tag.")
			}
		}
	}
	if in.Audience != nil && in.Audience.PreviousCampaign != nil {
		if err := s.validatePrevious(ctx, *in.Audience.PreviousCampaign); err != nil {
			return err
		}
	}
	if in.SuggestedStartAt != nil && !in.SuggestedStartAt.After(time.Now()) {
		return apperr.Validation("suggested_start_at", "The suggested start must be in the future.")
	}
	if err := validateSettings(in.Priority, in.MaxMPS); err != nil {
		return err
	}
	if in.ReactionMap != nil {
		for k, v := range *in.ReactionMap {
			if k == "" || len(k) > 256 || !ValidReaction(v) {
				return apperr.Validation("reaction_map", "Each quick reply maps to positive, negative or neutral.")
			}
		}
	}
	if in.PhoneNumberID != nil {
		if _, err := s.q.GetPhoneNumber(ctx, *in.PhoneNumberID); errors.Is(err, pgx.ErrNoRows) {
			return apperr.Validation("phone_number_id", "Unknown phone number.")
		}
	}
	if in.Params != nil {
		for _, raw := range []json.RawMessage{in.Params.Header, in.Params.Body} {
			if len(raw) == 0 {
				continue
			}
			var list []string
			var named map[string]string
			if json.Unmarshal(raw, &list) != nil && json.Unmarshal(raw, &named) != nil {
				return apperr.Validation("template_params", "Header and body parameters are a list of strings or an object of strings.")
			}
		}
	}
	if in.Params != nil && in.Params.HeaderMedia != nil {
		if err := checkHeaderMedia("template_params.header_media", in.Params.HeaderMedia); err != nil {
			return err
		}
		if len(in.Params.Header) > 0 {
			return apperr.Validation("template_params.header", "A header is either text variables or media, not both.")
		}
	}
	if in.Params != nil {
		for k, card := range in.Params.Cards {
			if card.HeaderMedia == nil {
				continue
			}
			if err := checkHeaderMedia(fmt.Sprintf("template_params.cards.%d.header_media", k), card.HeaderMedia); err != nil {
				return err
			}
		}
	}
	if in.Params != nil {
		if err := CheckLibraryMedia(ctx, s.lib, *in.Params); err != nil {
			return err
		}
	}
	if in.OfferID != nil {
		o, err := s.q.GetOffer(ctx, *in.OfferID)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.Validation("offer_id", "Unknown offer.")
		}
		if err != nil {
			return err
		}
		if offerEnded(o, time.Now()) {
			return apperr.Validation("offer_id", fmt.Sprintf("The offer %q has ended; choose a running or upcoming offer.", o.Title))
		}
	}
	if in.WindowSize != nil && (*in.WindowSize < 0 || *in.WindowSize > 10000) {
		return apperr.Validation("window_size", "Window must be between 1 and 10000 (0 = automatic).")
	}
	return nil
}

func checkHeaderMedia(field string, hm *HeaderMedia) error {
	if hm.Type != "image" && hm.Type != "video" && hm.Type != "document" {
		return apperr.Validation(field+".type", "Header media is an image, video or document.")
	}
	n := 0
	for _, v := range []string{hm.ID, hm.Link, hm.AssetID} {
		if v != "" {
			n++
		}
	}
	if n != 1 {
		return apperr.Validation(field, "Give exactly one of id, link or asset_id.")
	}
	if hm.AssetID != "" {
		if _, err := uuid.Parse(hm.AssetID); err != nil {
			return apperr.Validation(field+".asset_id", "asset_id is a library file id.")
		}
	}
	if hm.Link != "" && !strings.HasPrefix(hm.Link, "https://") {
		return apperr.Validation(field+".link", "Media links must use https.")
	}
	return nil
}

// Update edits a draft or scheduled campaign.
func (s *Service) Update(ctx context.Context, id uuid.UUID, in Input) (db.Campaign, error) {
	if err := s.validate(ctx, in); err != nil {
		return db.Campaign{}, err
	}
	if err := s.checkReply(ctx, in); err != nil {
		return db.Campaign{}, err
	}
	p := db.UpdateCampaignDraftParams{ID: id, Name: in.Name, PhoneNumberID: in.PhoneNumberID, TemplateName: in.TemplateName,
		TemplateLanguage: in.TemplateLanguage, WindowSize: in.WindowSize, Priority: in.Priority, MaxMps: in.MaxMPS, ClearMaxMps: in.ClearMaxMPS,
		SuggestedStartAt: in.SuggestedStartAt, ClearSuggestedStartAt: in.ClearSuggestedStart}
	if in.Params != nil {
		p.TemplateParams, _ = json.Marshal(in.Params)
	}
	if in.Audience != nil {
		p.Audience, _ = json.Marshal(in.Audience)
	}
	var c db.Campaign
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := unchanged(ctx, q, id, in.UnchangedSince); err != nil {
			return err
		}
		if err := approvedByPerson(ctx, q, id); err != nil {
			return err
		}
		was, err := q.GetCampaign(ctx, id)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		c, err = q.UpdateCampaignDraft(ctx, p)
		if errors.Is(err, pgx.ErrNoRows) {
			if _, gerr := q.GetCampaign(ctx, id); errors.Is(gerr, pgx.ErrNoRows) {
				return apperr.NotFound("Campaign not found.")
			}
			return apperr.Conflict("CAMPAIGN_STARTED", "Only draft or scheduled campaigns can be edited.")
		}
		if err != nil {
			return err
		}
		// A draft is made for the category its editor sees; a scheduled
		// campaign keeps the approved one unless it gets another template.
		moved := (categoryCheck{c: was}).moved(c)
		if moved || (c.Status == "draft" && in.TemplateName != nil) {
			if c, err = seeCategory(ctx, q, c); err != nil {
				return err
			}
		}
		if moved && c.ButtonAutomations != nil {
			// The answer was about another template's buttons.
			if c, err = q.SetCampaignButtons(ctx, db.SetCampaignButtonsParams{ID: id}); err != nil {
				return err
			}
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "campaign.update", EntityType: "campaign", EntityID: &id}); err != nil {
			return err
		}
		if in.ReactionMap != nil {
			rm, _ := json.Marshal(*in.ReactionMap)
			if c, err = q.SetCampaignReactionMap(ctx, db.SetCampaignReactionMapParams{ID: id, ReactionMap: rm}); err != nil {
				return err
			}
		}
		if c, err = setReply(ctx, q, c, in); err != nil {
			return err
		}
		if c, err = setPlan(ctx, q, c, in); err != nil {
			return err
		}
		if in.LabelIDs != nil {
			if _, err := setLabels(ctx, q, id, *in.LabelIDs); err != nil {
				return err
			}
		}
		if in.OfferID == nil && !in.ClearOffer {
			return nil
		}
		if err := q.SetCampaignOffer(ctx, db.SetCampaignOfferParams{ID: id, OfferID: in.OfferID}); err != nil {
			return err
		}
		c, err = q.GetCampaign(ctx, id)
		return err
	})
	if err == nil {
		s.syncUses(ctx, c)
	}
	return c, err
}

// Delete removes a campaign that is not in progress.
func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	n, err := s.q.DeleteCampaign(ctx, id)
	if err != nil {
		return err
	}
	if n == 0 {
		if _, gerr := s.q.GetCampaign(ctx, id); errors.Is(gerr, pgx.ErrNoRows) {
			return apperr.NotFound("Campaign not found.")
		}
		return apperr.Conflict("CAMPAIGN_ACTIVE", "Pause or cancel the campaign before deleting it.")
	}
	return nil
}

// transition changes status and records an event, publishing progress.
func (s *Service) transition(ctx context.Context, q *db.Queries, tx pgx.Tx, id uuid.UUID, to string, from []string,
	kind string, detail map[string]any, actor *uuid.UUID, scheduledAt *time.Time) (db.Campaign, error) {
	c, err := q.SetCampaignStatus(ctx, db.SetCampaignStatusParams{ID: id, Status: to, FromStates: from, ScheduledAt: scheduledAt,
		LastError: lastError(detail)})
	if err == nil {
		c, err = s.recordPauseChange(ctx, q, c, kind, detail, actor)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		cur, gerr := q.GetCampaign(ctx, id)
		if errors.Is(gerr, pgx.ErrNoRows) {
			return c, apperr.NotFound("Campaign not found.")
		}
		return c, apperr.Conflict("INVALID_TRANSITION", fmt.Sprintf("A %s campaign cannot be %s.", cur.Status, kind))
	}
	if err != nil {
		return c, err
	}
	if detail == nil {
		detail = map[string]any{}
	}
	dj, _ := json.Marshal(detail)
	if err := q.InsertCampaignEvent(ctx, db.InsertCampaignEventParams{CampaignID: id, Kind: kind, Detail: dj, ActorID: actor}); err != nil {
		return c, err
	}
	if audited[kind] {
		if err := audit.Record(ctx, q, audit.Entry{Action: "campaign." + kind, EntityType: "campaign", EntityID: &id, Changes: detail}); err != nil {
			return c, err
		}
	}
	if err := announce(ctx, tx, c, kind); err != nil {
		return c, err
	}
	if err := notifyFinished(ctx, tx, c); err != nil {
		return c, err
	}
	return c, s.publish(ctx, tx, q, c)
}

// notifyFinished tells whoever created a campaign (else the people who
// manage campaigns) that it completed or failed (docs/NOTIFICATIONS.md).
func notifyFinished(ctx context.Context, tx pgx.Tx, c db.Campaign) error {
	kind := notify.CampaignFinished
	switch c.Status {
	case "completed":
	case "failed":
		kind = notify.CampaignFailed
	default:
		return nil
	}
	ev := notify.Event{Kind: kind, Users: notify.Users(c.CreatedBy), Link: "/campaigns/" + c.ID.String(),
		Key: "campaign:" + c.Status + ":" + c.ID.String(), Data: map[string]string{"campaign_id": c.ID.String()},
		Params: map[string]string{"campaign": c.Name, "recipients": strconv.FormatInt(c.TotalRecipients, 10)}}
	if c.LastError != nil {
		ev.Params["reason"] = *c.LastError
	}
	if len(ev.Users) == 0 {
		ev.Permission = "campaigns.start"
	}
	return notify.Send(ctx, tx, ev)
}

func lastError(d map[string]any) *string {
	if v, ok := d["error"].(string); ok {
		return &v
	}
	return nil
}

// ChangedSince returns the current state of campaign id (or of all with
// nil) when it changed at or after since or is still active, oldest change
// first (realtime re-sync).
func (s *Service) ChangedSince(ctx context.Context, id *uuid.UUID, since time.Time, limit int) ([]realtime.CampaignEvent, error) {
	cs, err := s.q.ListCampaignsChangedSince(ctx, db.ListCampaignsChangedSinceParams{Since: since, ID: id, Lim: int32(min(limit, 1000))}) //nolint:gosec // bounded above
	if err != nil {
		return nil, err
	}
	out := make([]realtime.CampaignEvent, 0, len(cs))
	for _, c := range cs {
		counts, err := stats(ctx, s.q, c.ID)
		if err != nil {
			return nil, err
		}
		p, err := progress(ctx, s.q, c, counts)
		if err != nil {
			return nil, err
		}
		out = append(out, realtime.NewCampaignEvent(c, counts, p))
	}
	return out, nil
}

func (s *Service) publish(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign) error {
	return s.publishAs(ctx, tx, q, c, realtime.TypeCampaignUpdated)
}

// publishAs announces c with its counts, measured rate and estimated time
// left: campaign.updated for state changes, campaign.progress for the
// throttled live counters.
func (s *Service) publishAs(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign, typ string) error {
	counts, err := stats(ctx, q, c.ID)
	if err != nil {
		return err
	}
	p, err := progress(ctx, q, c, counts)
	if err != nil {
		return err
	}
	ev := realtime.NewCampaignEvent(c, counts, p)
	ev.Type = typ
	ev.Rate, ev.ETASeconds = c.SendRate, eta(c, counts)
	return realtime.PublishCampaign(ctx, tx, ev)
}

// unchanged locks the campaign and refuses when it was saved after since:
// nobody may send a text they have not seen.
func unchanged(ctx context.Context, q *db.Queries, id uuid.UUID, since *time.Time) error {
	if since == nil {
		return nil
	}
	cur, err := q.LockCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return err
	}
	if !cur.UpdatedAt.Equal(*since) {
		return apperr.Conflict("CAMPAIGN_CHANGED", "Somebody changed the campaign in the meantime; look at it again.")
	}
	return nil
}

// StartOptions says when a campaign starts (nil: now) and which state of it
// the person saw.
type StartOptions struct {
	At             *time.Time
	UnchangedSince *time.Time
	// ConfirmedCategory is the template category the person saw and starts
	// the campaign for; without it the one it was made for counts.
	ConfirmedCategory *string
	// RunButtonAutomations is the answer to whether taps on the template's
	// buttons start their automations (see freezeButtons).
	RunButtonAutomations *bool
}

// Start begins sending now, or schedules the campaign for later.
func (s *Service) Start(ctx context.Context, id uuid.UUID, o StartOptions, actor *uuid.UUID) (db.Campaign, error) {
	if err := validCategory(o.ConfirmedCategory); err != nil {
		return db.Campaign{}, err
	}
	at := o.At
	draft, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.Campaign{}, apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return db.Campaign{}, err
	}
	var k categoryCheck
	var before, after quote
	if draft.Status == "draft" || draft.Status == "scheduled" {
		// Meta is asked, and the cost estimated, before anything is locked.
		if k, err = s.askCategory(ctx, draft); err != nil {
			return db.Campaign{}, err
		}
		if k.template != "" && k.unread == nil {
			sendAt := time.Now()
			if at != nil && at.After(sendAt) {
				sendAt = *at
			}
			was, now, same := k.startCategory(draft, o.ConfirmedCategory)
			after = s.estimate(ctx, draft, now, sendAt)
			if !same {
				before = s.estimate(ctx, draft, was, sendAt)
			}
		}
	} else {
		k.c = draft
	}
	var c db.Campaign
	var refusal error // told after what the person saw is kept
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := unchanged(ctx, q, id, o.UnchangedSince); err != nil {
			return err
		}
		cur, err := q.GetCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Campaign not found.")
		}
		if err != nil {
			return err
		}
		if _, err := s.checkTemplate(ctx, q, cur); err != nil {
			return err
		}
		if _, err := s.gate(ctx, q, cur); err != nil {
			return err
		}
		if err := s.checkRoom(ctx, tx, q, cur); err != nil {
			return err
		}
		if k.moved(cur) {
			return errChangedMeanwhile()
		}
		if k.unread != nil {
			return errCategoryUnread()
		}
		was, now, same := k.startCategory(cur, o.ConfirmedCategory)
		if k.template != "" && !same {
			refusal = errCategoryChanged(was, now, before, after)
			return q.KeepCampaignSeenCategory(ctx, db.KeepCampaignSeenCategoryParams{ID: id, Category: was})
		}
		if err := s.checkIYS(ctx, tx, q, cur); err != nil {
			return err
		}
		start := time.Now()
		if at != nil && at.After(start) {
			start = *at
		}
		if err := planOf(cur).checkStart(start); err != nil {
			return err
		}
		detail := map[string]any{}
		if k.template != "" && (cur.Status == "draft" || cur.Status == "scheduled") {
			if _, err := approveCategory(ctx, q, cur, now, after); err != nil {
				return err
			}
			detail = approvalDetail(now, after)
		}
		if cur.Status == "draft" || cur.Status == "scheduled" {
			run, err := freezeButtons(ctx, q, cur, o.RunButtonAutomations)
			if err != nil {
				return err
			}
			if run {
				detail["button_automations"] = true
			}
		}
		if at != nil && at.After(time.Now().Add(30*time.Second)) {
			detail["at"] = at.UTC()
			c, err = s.transition(ctx, q, tx, id, "scheduled", []string{"draft", "scheduled"}, "scheduled", detail, actor, at)
			return err
		}
		// Scheduling is fine: the account may be connected again by then.
		if err := checkConnected(ctx, q, cur.PhoneNumberID); err != nil {
			return err
		}
		c, err = s.transition(ctx, q, tx, id, "preparing", []string{"draft", "scheduled"}, "started", detail, actor, nil)
		if err != nil {
			return err
		}
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeMaterialize), map[string]string{"campaign_id": id.String()}, 0)
		return err
	})
	if err == nil {
		err = refusal
	}
	return c, err
}

// checkTemplate verifies that the campaign can be sent: its offer has not
// ended, its template is approved and the parameters (with the offer's
// values) fill it. It returns the template's shape.
func (s *Service) checkTemplate(ctx context.Context, q *db.Queries, c db.Campaign) (Shape, error) {
	sh, _, err := s.resolveTemplate(ctx, q, c)
	return sh, err
}

// resolveTemplate is checkTemplate with the parameters it checked.
func (s *Service) resolveTemplate(ctx context.Context, q *db.Queries, c db.Campaign) (Shape, Params, error) {
	offer, err := campaignOffer(ctx, q, c)
	if err != nil {
		return Shape{}, Params{}, err
	}
	if offer != nil && offerEnded(*offer, time.Now()) {
		return Shape{}, Params{}, apperr.Conflict("OFFER_EXPIRED", fmt.Sprintf("The offer %q ended on %s; link a running offer or remove it before sending.",
			offer.Title, offer.EndsAt.UTC().Format("2006-01-02 15:04 MST")))
	}
	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if err != nil {
		return Shape{}, Params{}, apperr.Validation("phone_number_id", "The campaign's phone number no longer exists.")
	}
	t, err := q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: c.TemplateName, Language: c.TemplateLanguage})
	if errors.Is(err, pgx.ErrNoRows) {
		return Shape{}, Params{}, apperr.Validation("template_name", "The template does not exist on the sender's account; sync templates first.")
	}
	if err != nil {
		return Shape{}, Params{}, err
	}
	if t.Status != "APPROVED" {
		return Shape{}, Params{}, apperr.Validation("template_name", fmt.Sprintf("The template is %s; only approved templates can be sent.", t.Status))
	}
	var params Params
	if len(c.TemplateParams) > 0 {
		if err := json.Unmarshal(c.TemplateParams, &params); err != nil {
			return Shape{}, Params{}, apperr.Validation("template_params", "The template parameters are malformed.")
		}
	}
	sh := ShapeOf(t.Components, t.ParameterFormat, t.Category)
	if offer != nil {
		params = ApplyOffer(params, sh, *offer)
	}
	return sh, params, CheckParams(sh, params)
}

// templateShape is the shape of the campaign's template, or the zero shape
// when the template is gone (the legacy positional rendering then applies
// and Meta reports what is missing).
func templateShape(ctx context.Context, q *db.Queries, c db.Campaign) (Shape, *db.MessageTemplate, error) {
	pn, err := q.GetPhoneNumber(ctx, c.PhoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Shape{}, nil, nil
	}
	if err != nil {
		return Shape{}, nil, err
	}
	t, err := q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: c.TemplateName, Language: c.TemplateLanguage})
	if errors.Is(err, pgx.ErrNoRows) {
		return Shape{}, nil, nil
	}
	if err != nil {
		return Shape{}, nil, err
	}
	return ShapeOf(t.Components, t.ParameterFormat, t.Category), &t, nil
}

// Pause stops dispatching; queued messages that are not yet sending are
// held until resume. On a campaign a disconnect paused it keeps the pause
// after the reconnect.
func (s *Service) Pause(ctx context.Context, id uuid.UUID, actor *uuid.UUID, reason string) (db.Campaign, error) {
	var c db.Campaign
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var detail map[string]any
		if reason != "" {
			detail = map[string]any{"reason": reason}
		}
		from := []string{"running", "preparing", "paused_limit"}
		cur, err := q.LockCampaign(ctx, id)
		if err == nil && cur.PausedReason != nil && *cur.PausedReason == PauseReasonDisconnected {
			from = append(from, "paused") // now a person's pause: the reconnect leaves it
		} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		c, err = s.transition(ctx, q, tx, id, "paused", from, "paused", detail, actor, nil)
		return err
	})
	return c, err
}

// ResumeOptions are what an operator may change when resuming.
type ResumeOptions struct {
	Settings
	// At schedules the resume for later (the campaign stays paused until
	// then); nil or a past time resumes now.
	At *time.Time
	// ConfirmedCategory is the template category it goes on for. Without it
	// a person's resume accepts the one its pause named.
	ConfirmedCategory *string
	// Explicit refuses that: integrations and assistants have to name the
	// category (no person read the pause).
	Explicit bool
	// due marks a resume nobody asked for just now: its time has come.
	due bool
}

// Resume continues a paused campaign (any pause kind): held messages are
// queued again and a new dispatcher chain starts (the old one stops at its
// next tick). Recipients already sent to are never sent again: they are no
// longer pending, and held messages keep their identity.
func (s *Service) Resume(ctx context.Context, id uuid.UUID, actor *uuid.UUID) (db.Campaign, error) {
	return s.ResumeWith(ctx, id, actor, ResumeOptions{})
}

// ResumeWith is Resume with changes and an optional later start.
func (s *Service) ResumeWith(ctx context.Context, id uuid.UUID, actor *uuid.UUID, o ResumeOptions) (db.Campaign, error) {
	if err := o.validate(); err != nil {
		return db.Campaign{}, err
	}
	if err := validCategory(o.ConfirmedCategory); err != nil {
		return db.Campaign{}, err
	}
	paused, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return db.Campaign{}, apperr.NotFound("Campaign not found.")
	}
	if err != nil {
		return db.Campaign{}, err
	}
	k := categoryCheck{c: paused}
	var before, after quote
	if IsPaused(paused.Status) {
		if k, err = s.askCategory(ctx, paused); err != nil {
			return db.Campaign{}, err
		}
		if was, now := k.approvedOr(paused), k.now(paused); k.template != "" && k.unread == nil && !o.due &&
			(was != now || deref(paused.PausedReason) == PauseReasonCategory || deref(o.ConfirmedCategory) != "") {
			before, after = s.estimate(ctx, paused, was, time.Now()), s.estimate(ctx, paused, now, time.Now())
		}
	}
	var c db.Campaign
	var refusal error // told after the new pause is stored
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		cur, err := q.LockCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Campaign not found.")
		}
		if err != nil {
			return err
		}
		if !IsPaused(cur.Status) {
			return apperr.Conflict("INVALID_TRANSITION", fmt.Sprintf("A %s campaign cannot be resumed.", cur.Status))
		}
		if _, err := s.gate(ctx, q, cur); err != nil {
			return err
		}
		goesOn := time.Now()
		if o.At != nil && o.At.After(goesOn) {
			goesOn = *o.At
		}
		// The campaign would only end. When the time to go on came by
		// itself, that is what it does.
		if !o.due && lastDatePassed(cur, goesOn) {
			return apperr.Conflict("LAST_DATE_PASSED", "The campaign's last date is before it would go on; change when people are tried again first.")
		}
		if cur.PausedReason != nil && *cur.PausedReason == PauseReasonContactLimit {
			// With only new contacts left there must be room now.
			onlyNew, err := q.OnlyNewRecipientsLeft(ctx, id)
			if err != nil {
				return err
			}
			if onlyNew {
				room, err := s.contacts.CampaignRoom(ctx, q)
				if err != nil {
					return err
				}
				if err := room.Err(1); err != nil {
					return err
				}
			}
		}
		if o.At == nil || !o.At.After(time.Now().Add(5*time.Second)) {
			detail, err := disconnected(ctx, q, cur)
			switch {
			case err != nil:
				return err
			case detail != nil && o.due:
				// From now on it waits for the reconnect.
				c, err = s.pauseDisconnected(ctx, tx, q, cur, detail)
				return err
			case detail != nil:
				return channels.ErrDisconnected()
			}
		}
		kept, goes, approve, no, err := s.decideResume(ctx, tx, q, cur, k, o, before, after)
		if err != nil || !goes {
			c, refusal = kept, no
			return err
		}
		detail := map[string]any{}
		if approve {
			if cur, err = approveCategory(ctx, q, cur, k.now(cur), after); err != nil {
				return err
			}
			detail = approvalDetail(k.now(cur), after)
		}
		changes, err := s.applySettings(ctx, q, cur, o.Settings)
		if err != nil {
			return err
		}
		// Inside quiet hours a resume waits for the window's end.
		if s.quiet != nil {
			if until, quiet := s.quiet(ctx); quiet && (o.At == nil || o.At.Before(until)) {
				o.At = &until
			}
		}
		if o.At != nil && o.At.After(time.Now().Add(5*time.Second)) {
			c, err = s.resumeLater(ctx, tx, q, id, *o.At, changes, actor)
			return err
		}
		cur, err = q.GetCampaign(ctx, id)
		if err != nil {
			return err
		}
		if IsPaused(cur.Status) {
			if _, err := s.checkTemplate(ctx, q, cur); err != nil {
				var ae *apperr.Error
				if errors.As(err, &ae) && ae.Code == "OFFER_EXPIRED" {
					return err
				}
			}
		}
		if len(changes) > 0 {
			detail["changes"] = changes
		}
		c, err = s.goOn(ctx, tx, q, cur, detail, actor)
		return err
	})
	if err == nil {
		err = refusal
	}
	return c, err
}

// goOn ends the pause of cur, locked by the caller: held messages are
// queued again and a new dispatcher chain starts, after the rest of the
// recipients are collected when the pause came before that was done.
func (s *Service) goOn(ctx context.Context, tx pgx.Tx, q *db.Queries, cur db.Campaign, detail map[string]any, actor *uuid.UUID) (db.Campaign, error) {
	next, topic := "running", TypeDispatch
	collected, err := q.CampaignCollected(ctx, cur.ID)
	if err != nil {
		return cur, err
	}
	if !collected {
		// Paused while preparing: finish materialising first.
		next, topic = "preparing", TypeMaterialize
	}
	c, err := s.transition(ctx, q, tx, cur.ID, next, PausedStatuses, "resumed", detail, actor, nil)
	if err != nil {
		return c, err
	}
	held, err := q.ReleaseHeldMessages(ctx, &cur.ID)
	if err != nil {
		return c, err
	}
	for _, m := range held {
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(messaging.TypeSend), messaging.SendPayload(m, &cur.ID), 0); err != nil {
			return c, err
		}
	}
	_, err = outbox.Write(ctx, tx, outbox.TaskTopic(topic), dispatchPayload(c), 0)
	return c, err
}

// Unschedule takes a scheduled campaign back to draft: nobody was collected
// or written to yet, so it can be edited, scheduled again or started.
func (s *Service) Unschedule(ctx context.Context, id uuid.UUID, actor *uuid.UUID) (db.Campaign, error) {
	var c db.Campaign
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var err error
		c, err = s.transition(ctx, q, tx, id, "draft", []string{"scheduled"}, "unscheduled", nil, actor, nil)
		if err != nil {
			return err
		}
		// Asked again at the next start.
		c, err = q.SetCampaignButtons(ctx, db.SetCampaignButtonsParams{ID: id})
		return err
	})
	return c, err
}

// Cancel stops the campaign for good; unsent messages are cancelled.
func (s *Service) Cancel(ctx context.Context, id uuid.UUID, actor *uuid.UUID) (db.Campaign, error) {
	var c db.Campaign
	err := s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		var err error
		c, err = s.transition(ctx, q, tx, id, "cancelled", append([]string{"draft", "scheduled", "preparing", "running"}, PausedStatuses...), "cancelled", nil, actor, nil)
		if err != nil {
			return err
		}
		if _, err := q.CancelPendingRecipients(ctx, id); err != nil {
			return err
		}
		_, err = q.CancelUnsentMessages(ctx, &id)
		return err
	})
	return c, err
}

func dispatchPayload(c db.Campaign) map[string]any {
	return map[string]any{"campaign_id": c.ID.String(), "gen": c.DispatchGen}
}

// filter turns an audience into a contact filter.
func filter(ctx context.Context, q *db.Queries, a Audience) (contacts.Filter, error) {
	f := contacts.Filter{TagID: a.TagID, GroupID: a.GroupID, ContactIDs: a.ContactIDs}
	if pc := a.PreviousCampaign; pc != nil {
		f.FromCampaign, f.FromClasses = &pc.CampaignID, pc.Classes
	}
	if a.SegmentID != nil {
		sg, err := q.GetSegment(ctx, *a.SegmentID)
		if err != nil {
			return f, fmt.Errorf("segment: %w", err)
		}
		n, err := segment.Parse(sg.Definition)
		if err != nil {
			return f, err
		}
		f.Segment = n
	}
	return f, nil
}

// Materialize resolves the audience into recipients, resuming after the
// last stored contact. Opted-out contacts are recorded as skipped.
func (s *Service) Materialize(ctx context.Context, id uuid.UUID) error {
	c, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && c.Status != "preparing") {
		return nil
	}
	if err != nil {
		return err
	}
	if stop, err := s.pauseIfOfferEnded(ctx, c); stop || err != nil {
		return err
	}
	if c.MaterializeCursor == nil {
		// The pre-launch forecast is fixed as the campaign starts.
		s.snapshotForecast(ctx, c)
	}
	var a Audience
	_ = json.Unmarshal(c.Audience, &a)
	f, err := filter(ctx, s.q, a)
	if err != nil {
		return s.fail(ctx, id, "The audience could not be resolved: "+err.Error())
	}
	rules, err := rulesOf(ctx, s.q, c.PhoneNumberID, c.TemplateName, c.TemplateLanguage, a)
	if err != nil {
		return err
	}
	cursor := c.MaterializeCursor
	for {
		var page []db.Contact
		err := s.contacts.Page(ctx, f, cursor, materializePage, func(ct db.Contact) { page = append(page, ct) })
		if err != nil {
			return err
		}
		if len(page) == 0 {
			break
		}
		// İYS's answers for the page's +90 numbers, asked outside the
		// transaction; one that cannot be had pauses the campaign (an
		// outage is never consent) and resuming asks again from here.
		statuses, missing, err := rules.iysStatuses(ctx, s.q, page)
		if err != nil {
			return err
		}
		if missing {
			return s.pauseIYSUnavailable(ctx, id)
		}
		err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
			cur, err := q.LockCampaign(ctx, id)
			if err != nil {
				return err
			}
			if cur.Status != "preparing" {
				return errStopped
			}
			var added int64
			for _, ct := range page {
				state, reason := "pending", (*string)(nil)
				// Consent blocks, and contacts the number cannot write to,
				// are visible and counted as skipped.
				d, _, err := rules.decide(ctx, q, ct, statuses)
				if err != nil {
					return err
				}
				if !d.Allowed() {
					state, reason = "skipped", ptr(d.Reason)
				}
				n, err := q.InsertRecipient(ctx, db.InsertRecipientParams{CampaignID: id, ContactID: ct.ID, PhoneE164: ct.PhoneE164, State: state, SkipReason: reason})
				if err != nil {
					return err
				}
				added += n
			}
			last := page[len(page)-1].ID
			return q.SetMaterializeCursor(ctx, db.SetMaterializeCursorParams{ID: id, Cursor: &last, Added: added})
		})
		if errors.Is(err, errStopped) {
			return nil // paused or cancelled meanwhile; resume continues here
		}
		if err != nil {
			return err
		}
		last := page[len(page)-1].ID
		cursor = &last
		if ctx.Err() != nil {
			return ctx.Err() // progress is saved; the retry resumes
		}
	}
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := s.transition(ctx, q, tx, id, "running", []string{"preparing"}, "materialized", nil, nil, nil)
		if err != nil {
			var ae *apperr.Error
			if errors.As(err, &ae) {
				return nil // paused or cancelled at the last moment
			}
			return err
		}
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeDispatch), dispatchPayload(c), 0)
		return err
	})
}

var errStopped = errors.New("campaign stopped")

func (s *Service) fail(ctx context.Context, id uuid.UUID, msg string) error {
	return s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		_, err := s.transition(ctx, q, tx, id, "failed", []string{"preparing", "running", "paused"}, "failed", map[string]any{"error": msg}, nil, nil)
		var ae *apperr.Error
		if errors.As(err, &ae) {
			return nil
		}
		return err
	})
}

// Dispatch is one dispatcher tick: it tops up the in-flight window and
// schedules the next tick, or finishes the campaign.
func (s *Service) Dispatch(ctx context.Context, id uuid.UUID, gen int32) error {
	resends, giveUp, err := s.resendsVerified(ctx, id)
	if err != nil {
		return err
	}
	statuses, missing, err := s.resendStatuses(ctx, id)
	if err != nil {
		return err
	}
	tick := func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if c.Status != "running" || c.DispatchGen != gen {
			return nil // paused, cancelled or superseded by a newer chain
		}
		if lastDatePassed(c, time.Now()) {
			return s.endAtLastDate(ctx, tx, q, c)
		}
		offer, err := campaignOffer(ctx, q, c)
		if err != nil {
			return err
		}
		if offer != nil && offerEnded(*offer, time.Now()) {
			// The offer ended mid-campaign: stop with the reason. The
			// remaining recipients wait; resuming is refused while the
			// ended offer is linked, so the campaign is cancelled or
			// recreated with a running offer.
			_, err := s.transition(ctx, q, tx, id, "paused", []string{"running"}, "paused", offerExpiredDetail(*offer), nil, nil)
			return err
		}
		// Billing: a read-only subscription pauses the campaign with its
		// reason; resuming is refused until it is paid.
		if reason, err := s.gate(ctx, q, c); reason != "" {
			_, err := s.transition(ctx, q, tx, id, "paused", []string{"running"}, "paused", map[string]any{"reason": reason}, nil, nil)
			return err
		} else if err != nil {
			return err
		}
		// The account was disconnected while the campaign was preparing.
		if detail, err := disconnected(ctx, q, c); err != nil {
			return err
		} else if detail != nil {
			_, err := s.pauseDisconnected(ctx, tx, q, c, detail)
			return err
		}
		if stopped, err := s.stopIfCategoryChanged(ctx, tx, q, c); err != nil || stopped {
			return err
		}
		// Quiet hours: wait for the window's end, then resume by itself
		// (StartDue). Messages already queued are held by the send path
		// (HoldIfCampaignStopped) and released on resume; a message whose
		// send was already running waits for the end too (messaging.Send).
		if s.quiet != nil {
			if until, quiet := s.quiet(ctx); quiet {
				_, err := s.transition(ctx, q, tx, id, "paused", []string{"running"}, "paused",
					map[string]any{"reason": PauseReasonQuietHours, "resume_at": until.UTC()}, nil, nil)
				return err
			}
		}
		if giveUp {
			_, err := s.pauseUnread(ctx, tx, q, c)
			return err
		}
		if missing {
			// As while collecting the recipients: resuming asks again.
			_, err := s.transition(ctx, q, tx, id, "paused", []string{"running"}, "paused", map[string]any{"reason": PauseReasonIYSUnavailable}, nil, nil)
			return err
		}
		// The scheduler sizes this tick: the campaign's fair share of the
		// number's campaign capacity bounds what it keeps in flight, and the
		// portfolio's messaging limit bounds how many new customers it may
		// reach (engine.go).
		pl, err := s.plan(ctx, q, c)
		if err != nil {
			return err
		}
		inflight, err := q.CountInFlight(ctx, &id)
		if err != nil {
			return err
		}
		// The campaign really begins with its first message, whenever that is:
		// quiet hours or a pause may come before it.
		first := false
		if inflight == 0 {
			wrote, err := q.CampaignWroteToSomebody(ctx, &id)
			if err != nil {
				return err
			}
			first = !wrote
		}
		queued, limitHit := 0, false
		next := s.TickInterval
		var full *entitlements.ContactReservation // somebody found no room in it
		if free := pl.Inflight - inflight; free > 0 {
			lim := int32(min(free, maxTick)) //nolint:gosec // bounded
			noRoom, err := s.noRoom(ctx, q)
			if err != nil {
				return err
			}
			behind := false // others than the new contacts are left
			claim := func(retries, countedOnly bool) error {
				rows := make([]db.ClaimPendingRecipientsRow, 0, lim)
				if retries {
					// Resends of withheld messages first: they waited a day already.
					due, err := q.ClaimDueRetries(ctx, db.ClaimDueRetriesParams{CampaignID: id, Lim: lim})
					if err != nil {
						return err
					}
					for _, r := range due {
						rows = append(rows, db.ClaimPendingRecipientsRow(r))
					}
				}
				if left := lim - int32(len(rows)); left > 0 { //nolint:gosec // bounded
					pending, err := q.ClaimPendingRecipients(ctx, db.ClaimPendingRecipientsParams{CampaignID: id, Lim: left, CountedOnly: countedOnly})
					if err != nil {
						return err
					}
					behind = behind || (countedOnly && len(pending) > 0)
					rows = append(rows, pending...)
				}
				if len(rows) == 0 {
					return nil
				}
				var room batchRoom
				queued, limitHit, err = s.queue(ctx, tx, q, c, offer, rows, statuses, pl.Budget, &room)
				if room.full {
					full = room.res
				}
				return err
			}
			// Without room those who count already come first, wherever they
			// stand; the new contacts are looked at once nobody else is left
			// (some may count in this period already).
			if err := claim(resends, noRoom); err != nil {
				return err
			}
			again := full != nil
			if noRoom {
				again = !behind && inflight == 0
			}
			if again && queued == 0 && !limitHit {
				if err := claim(false, !noRoom); err != nil {
					return err
				}
			}
			if behind {
				full = nil
			}
		}
		if full != nil && queued == 0 && inflight == 0 {
			onlyNew, err := q.OnlyNewRecipientsLeft(ctx, id)
			if err != nil {
				return err
			}
			if onlyNew {
				_, err := s.transition(ctx, q, tx, id, "paused", []string{"running"}, "paused",
					map[string]any{"reason": PauseReasonContactLimit, "used": full.Used, "limit": full.Limit}, nil, nil)
				return err
			}
			// Others wait for another try.
			next = max(next, deferredTick)
		}
		if limitHit && queued == 0 && pl.Limit.InFlight == 0 {
			// The next customer would exceed the portfolio's messaging
			// limit: wait (paused_limit) until the oldest counted customer
			// ages out; the scheduler job resumes the campaign then. While
			// messages are still in flight the budget is only an upper
			// bound (some of them may not count), so the tick just waits.
			_, err := s.transition(ctx, q, tx, id, "paused_limit", []string{"running"}, "paused_limit", pl.limitDetail(), nil, nil)
			return err
		}
		if queued == 0 && inflight == 0 {
			pending, err := q.CountPendingRecipients(ctx, id)
			if err != nil {
				return err
			}
			retries, err := q.CountRetries(ctx, id)
			if err != nil {
				return err
			}
			if retries.Due > 0 && !resends {
				next = max(next, deferredTick) // Meta is asked for the category first
			}
			if pending == 0 && retries.Due == 0 {
				// Recipients waiting for a resend (131049), and messages
				// deferred before those could be planned, take no in-flight
				// slot, but the campaign is not done until they are sent or
				// given up.
				deferred, err := q.CountDeferred(ctx, &id)
				if err != nil {
					return err
				}
				if deferred == 0 && retries.Total == 0 {
					// Meta may still withhold the messages it accepted just now.
					if s.SettleWait > 0 && planOf(c).allows(time.Now()) {
						if wait, err := q.AwaitingFate(ctx, db.AwaitingFateParams{CampaignID: &id, WithinSeconds: s.SettleWait.Seconds()}); err != nil {
							return err
						} else if wait {
							return s.nextTick(ctx, tx, c, max(next, settleTick))
						}
					}
					_, err := s.transition(ctx, q, tx, id, "completed", []string{"running"}, "completed", nil, nil, nil)
					return err
				}
				next = max(next, deferredTick)
			}
		}
		rd, err := q.RecordDispatch(ctx, db.RecordDispatchParams{ID: id, Queued: int64(queued)})
		if err != nil {
			return err
		}
		if first && queued > 0 {
			if err := webhooks.CampaignChanged(ctx, tx, webhooks.TypeCampaignStarted, c); err != nil {
				return err
			}
		}
		if queued > 0 || (rd.Rolled != nil && *rd.Rolled) {
			// At most every two seconds per campaign (ClaimCampaignProgress).
			if err := s.PublishProgress(ctx, tx, q, id); err != nil {
				return err
			}
		}
		return s.nextTick(ctx, tx, c, next)
	}
	// Nothing is sent here (the sends are queued with the transaction), so
	// the tick is safe to repeat.
	if err := database.RetryDeadlock(ctx, s.log, "campaign dispatch", func() error { return s.tx(ctx, tick) }); err != nil {
		return err
	}
	// A large campaign's counters stay quick to read while it sends. The tick
	// is done: a failure here must not repeat it, and the reaper folds too.
	if err := s.q.FoldCampaignCounters(ctx, id); err != nil {
		s.log.WarnContext(ctx, "fold campaign counters", "campaign_id", id, "error", err)
	}
	return nil
}

// nextTick continues c's dispatcher chain after a while.
func (s *Service) nextTick(ctx context.Context, tx pgx.Tx, c db.Campaign, after time.Duration) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeDispatch), dispatchPayload(c), after)
	return err
}

// noRoom reports whether the plan has no room for a new contact and the
// workspace has people who would be one.
func (s *Service) noRoom(ctx context.Context, q *db.Queries) (bool, error) {
	if some, err := q.HasUncountedContacts(ctx); err != nil || !some {
		return false, err
	}
	room, err := s.contacts.CampaignRoom(ctx, q)
	return err == nil && room.Limited && room.Used >= room.Limit, err
}

// batchRoom is the plan's room for the new contacts of one batch.
type batchRoom struct {
	res *entitlements.ContactReservation
	// full: somebody found no room, and stays pending.
	full bool
}

// deferredTick is the dispatcher period while only deferred messages are
// left: nothing to top up, only completion to notice.
const deferredTick = time.Minute

// settleTick is the dispatcher period while the campaign waits for Meta's
// word on its last messages.
const settleTick = 10 * time.Second

// queue renders and stores messages for claimed recipients. budget (nil =
// no limit) is how many more customers the portfolio may reach outside
// their service window; when the next recipient would exceed it, queue
// stops (the rest stay pending) and reports limitHit. New contacts beyond
// the plan's contact limit stay pending too, with room.full; the others of
// the batch are queued. statuses are what İYS says now about the people who
// are tried again.
func (s *Service) queue(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign, offer *db.Offer, rows []db.ClaimPendingRecipientsRow,
	statuses map[string]consent.IYSStatus, budget *limitBudget, room *batchRoom) (n int, limitHit bool, err error) {
	var params Params
	_ = json.Unmarshal(c.TemplateParams, &params)
	var aud Audience
	_ = json.Unmarshal(c.Audience, &aud)
	rules, err := rulesOfCampaign(ctx, q, c, aud)
	if err != nil {
		return 0, false, err
	}
	sh, def, err := templateShape(ctx, q, c)
	if err != nil {
		return 0, false, err
	}
	if offer != nil {
		params = ApplyOffer(params, sh, *offer)
	}
	// Taken before anything of the batch is written, like everywhere the
	// plan's contacts are counted.
	ids := make([]uuid.UUID, 0, len(rows))
	for _, r := range rows {
		if r.ContactID != nil {
			ids = append(ids, *r.ContactID)
		}
	}
	if room.res, err = s.contacts.ReserveRecipients(ctx, q, ids); err != nil {
		return 0, false, err
	}
	defer func() {
		if err == nil {
			err = s.contacts.ReportRecipients(ctx, tx, room.res, room.full)
		}
	}()
	// The header's library file, read once for the batch.
	assets := messaging.AssetLookup(ctx, q)
	for _, r := range rows {
		var ct db.Contact
		var err error
		if r.ContactID != nil {
			ct, err = q.GetContact(ctx, *r.ContactID)
		}
		if r.ContactID == nil || errors.Is(err, pgx.ErrNoRows) {
			if err := q.MarkRecipientSkipped(ctx, db.MarkRecipientSkippedParams{ID: r.ID, SkipReason: ptr("contact_deleted")}); err != nil {
				return n, false, err
			}
			continue
		}
		if err != nil {
			return n, false, err
		}
		// A merge may have left the contact in the campaign twice.
		if again, err := q.RecipientRepeated(ctx, db.RecipientRepeatedParams{ID: r.ID, CampaignID: &c.ID, ContactID: ct.ID, State: r.State}); err != nil {
			return n, false, err
		} else if again {
			if err := q.MarkRecipientSkipped(ctx, db.MarkRecipientSkippedParams{ID: r.ID, SkipReason: ptr("contact_merged")}); err != nil {
				return n, false, err
			}
			continue
		}
		// Consent may have changed since materialisation, and at İYS since
		// the first try.
		var iys map[string]consent.IYSStatus
		if r.State == "retry" {
			if iys = statuses; iys == nil {
				iys = map[string]consent.IYSStatus{}
			}
		}
		d, addr, err := rules.decide(ctx, q, ct, iys)
		if err != nil {
			return n, false, err
		}
		if r.State == "retry" && d.Reason == consent.ReasonIYSUnavailable {
			continue // due only now: the next tick asks first
		}
		if !d.Allowed() {
			if err := q.MarkRecipientSkipped(ctx, db.MarkRecipientSkippedParams{ID: r.ID, SkipReason: ptr(d.Reason)}); err != nil {
				return n, false, err
			}
			continue
		}
		tpl, missing := Render(sh, params, ct, c.TemplateName, c.TemplateLanguage)
		if missing != "" {
			if err := q.MarkRecipientSkipped(ctx, db.MarkRecipientSkippedParams{ID: r.ID, SkipReason: ptr("missing_" + missing)}); err != nil {
				return n, false, err
			}
			continue
		}
		if !ct.Counted && room.res != nil && !room.res.Take(entitlements.QuotaKey(ct.PhoneE164, ct.ID)) {
			room.full = true
			continue
		}
		if budget != nil {
			counts, err := budget.counts(ctx, q, c.PhoneNumberID, ct.ID)
			if err != nil {
				return n, false, err
			}
			if counts && budget.left <= 0 {
				return n, true, nil
			}
			if counts {
				budget.left--
			}
		}
		var retryOf *uuid.UUID
		if r.State == "retry" {
			retryOf = r.MessageID
		}
		wm := whatsapp.Message{Type: "template", To: addr.To, Recipient: addr.Recipient, Template: &tpl}
		payload, _ := json.Marshal(wm)
		// What the customer sees, kept with the message (the inbox shows
		// it); without the definition only the name is known.
		snap := messaging.MissingTemplateSnapshot(c.TemplateName, c.TemplateLanguage)
		if def != nil {
			snap = messaging.BuildTemplateSnapshot(*def, &tpl, messaging.SnapshotSent)
			snap.SetAssets(assets)
		}
		snapJSON, _ := json.Marshal(snap)
		mid := uuid.Must(uuid.NewV7())
		msg, err := q.InsertCampaignMessage(ctx, db.InsertCampaignMessageParams{ID: mid, PhoneNumberID: c.PhoneNumberID,
			ContactID: ct.ID, Body: snap.Summary(), Payload: payload, CampaignID: &c.ID, ConsentCategory: &rules.category, RetryOf: retryOf,
			TemplateSnapshot: snapJSON})
		if err != nil {
			return n, false, err
		}
		if err := messaging.RecordCampaignMessage(ctx, q, msg); err != nil {
			return n, false, err
		}
		if err := q.MarkRecipientQueued(ctx, db.MarkRecipientQueuedParams{ID: r.ID, MessageID: &mid}); err != nil {
			return n, false, err
		}
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(messaging.TypeSend), messaging.SendPayload(mid, &c.ID), 0); err != nil {
			return n, false, err
		}
		n++
	}
	return n, false, nil
}

// PublishProgress publishes a campaign's counts after a delivery status
// change, at most every two seconds per campaign; later changes in a quiet
// period are published by Reap.
func (s *Service) PublishProgress(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID) error {
	c, err := q.ClaimCampaignProgress(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	full, err := q.GetCampaign(ctx, c.ID)
	if err != nil {
		return err
	}
	return s.publishAs(ctx, tx, q, full, realtime.TypeCampaignProgress)
}

// StartDue starts scheduled campaigns and resumes whose time has come, and
// continues campaigns whose account is connected again.
func (s *Service) StartDue(ctx context.Context) (int, error) {
	n := 0
	ids, err := s.q.DueScheduledCampaigns(ctx)
	if err != nil {
		return n, err
	}
	var errs []error
	for _, id := range ids {
		started, err := s.startScheduled(ctx, id)
		if err != nil {
			// The others start; this one is tried again in a minute.
			errs = append(errs, fmt.Errorf("campaign %s: %w", id, err))
			continue
		}
		if started {
			n++
		}
	}
	if err := errors.Join(errs...); err != nil {
		return n, err
	}
	// Paused campaigns whose resume time has come: paused_limit once the
	// portfolio limit frees up, any pause with a resume scheduled by an
	// operator. A campaign still over the limit pauses again at once.
	due, err := s.q.DueResumes(ctx)
	if err != nil {
		return n, err
	}
	for _, id := range due {
		if c, err := s.q.GetCampaign(ctx, id); err == nil && c.PausedReason != nil && *c.PausedReason == PauseReasonDisconnected {
			if _, err := s.continueReconnected(ctx, id, true); err != nil {
				s.log.ErrorContext(ctx, "resume after the reconnect", "campaign_id", id, "error", err)
			} else {
				n++
			}
			continue
		}
		_, err := s.ResumeWith(ctx, id, nil, ResumeOptions{due: true})
		if e, ok := apperr.As(err); ok {
			s.log.WarnContext(ctx, "scheduled resume refused", "campaign_id", id, "code", e.Code)
			_, _ = s.q.SetCampaignResumeAt(ctx, db.SetCampaignResumeAtParams{ID: id})
			continue
		}
		if err != nil {
			return n, err
		}
		n++
	}
	back, err := s.resumeReconnected(ctx, nil)
	return n + back, err
}

// Reap repairs work a crashed worker left behind:
//   - messages stuck in "sending" become "unknown" (never re-sent; the
//     status webhook reconciles them);
//   - pending messages whose task may be lost get a fresh send task (the
//     send path claims each message once, so a duplicate task is harmless);
//   - running campaigns whose dispatcher stalled get a new chain;
//   - preparing campaigns whose materialisation stalled are resumed.
//
// It also folds the campaigns' counters (FoldCounters).
func (s *Service) Reap(ctx context.Context, send func(context.Context, uuid.UUID) error) (fixed int, err error) {
	if err := s.FoldCounters(ctx); err != nil {
		// They are exact unfolded too, only slower to read.
		s.log.WarnContext(ctx, "fold campaign counters", "error", err)
	}
	stuck, err := s.q.StuckSendingMessages(ctx, 600)
	if err != nil {
		return 0, err
	}
	for _, id := range stuck {
		if err := send(ctx, id); err != nil { // Send marks "sending" leftovers unknown
			return fixed, err
		}
		fixed++
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		stale, err := q.StalePendingMessages(ctx, 600)
		if err != nil {
			return err
		}
		for _, m := range stale {
			if err := q.TouchMessage(ctx, m.ID); err != nil {
				return err
			}
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(messaging.TypeSend), messaging.SendPayload(m.ID, m.CampaignID), 0); err != nil {
				return err
			}
			fixed++
		}
		// Messages that waited for a disconnected account, and whose number
		// belongs to a connected one now.
		stranded, err := q.ReleaseStrandedMessages(ctx, 500)
		if err != nil {
			return err
		}
		for _, m := range stranded {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(messaging.TypeSend), messaging.SendPayload(m.ID, m.CampaignID), 0); err != nil {
				return err
			}
			fixed++
		}
		// Deferred messages whose retry task was lost.
		due, err := q.DueDeferredMessages(ctx, 600)
		if err != nil {
			return err
		}
		for _, m := range due {
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(messaging.TypeSend), messaging.SendPayload(m.ID, m.CampaignID), 0); err != nil {
				return err
			}
			fixed++
		}
		return nil
	})
	if err != nil {
		return fixed, err
	}
	// The campaigns on their own: a resume locks its campaign and then its
	// held messages, which the steps above have.
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		idle, err := q.IdleRunningCampaigns(ctx, 120)
		if err != nil {
			return err
		}
		for _, id := range idle {
			c, err := q.SetCampaignStatus(ctx, db.SetCampaignStatusParams{ID: id, Status: "running", FromStates: []string{"running"}})
			if err != nil {
				return err
			}
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeDispatch), dispatchPayload(c), 0); err != nil {
				return err
			}
			fixed++
		}
		return nil
	})
	if err != nil {
		return fixed, err
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		dirty, err := q.TakeDirtyCampaigns(ctx)
		if err != nil {
			return err
		}
		for _, c := range dirty {
			if err := s.publish(ctx, tx, q, c); err != nil {
				return err
			}
		}
		prep, err := q.StalePreparingCampaigns(ctx, 300)
		if err != nil {
			return err
		}
		for _, id := range prep {
			if err := q.TouchCampaign(ctx, id); err != nil {
				return err
			}
			if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeMaterialize), map[string]string{"campaign_id": id.String()}, 0); err != nil {
				return err
			}
			fixed++
		}
		return nil
	})
	return fixed, err
}

// Stats returns recipient and message counts.
func (s *Service) Stats(ctx context.Context, id uuid.UUID) (map[string]int64, error) {
	return stats(ctx, s.q, id)
}

// stats reads the campaign's incremental counters (one row; see
// analytics.go): recipients by state, messages by status and the analytics
// counters.
func stats(ctx context.Context, q *db.Queries, id uuid.UUID) (map[string]int64, error) {
	k, err := counters(ctx, q, id)
	if err != nil {
		return nil, err
	}
	out := countsOf(k)
	return out, autoRepliedCounts(ctx, q, map[uuid.UUID]map[string]int64{id: out})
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

func ptr[T any](v T) *T { return &v }
