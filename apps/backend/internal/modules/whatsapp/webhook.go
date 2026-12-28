package whatsapp

import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strconv"
	"strings"
	"time"
)

// VerifySignature checks X-Hub-Signature-256 ("sha256=<hex>") over the raw
// request body against any of the app secrets, in constant time.
func VerifySignature(body []byte, header string, appSecrets ...string) bool {
	got, ok := strings.CutPrefix(header, "sha256=")
	if !ok {
		return false
	}
	sig, err := hex.DecodeString(got)
	if err != nil || len(sig) != sha256.Size {
		return false
	}
	for _, secret := range appSecrets {
		if secret == "" {
			continue
		}
		m := hmac.New(sha256.New, []byte(secret))
		m.Write(body)
		if hmac.Equal(m.Sum(nil), sig) {
			return true
		}
	}
	return false
}

// Sign returns the X-Hub-Signature-256 value for body (used by tests and the
// mock server).
func Sign(body []byte, appSecret string) string {
	m := hmac.New(sha256.New, []byte(appSecret))
	m.Write(body)
	return "sha256=" + hex.EncodeToString(m.Sum(nil))
}

// VerifyChallenge answers Meta's subscription handshake: it returns the
// challenge when mode is "subscribe" and the token matches.
func VerifyChallenge(mode, token, challenge, expected string) (string, bool) {
	if mode != "subscribe" || expected == "" || challenge == "" {
		return "", false
	}
	if subtle.ConstantTimeCompare([]byte(token), []byte(expected)) != 1 {
		return "", false
	}
	return challenge, true
}

// Notification is a webhook POST body.
type Notification struct {
	Object string  `json:"object"` // "whatsapp_business_account"
	Entry  []Entry `json:"entry"`
}

// Entry groups changes for one WABA.
type Entry struct {
	ID      string   `json:"id"`   // WABA ID
	Time    int64    `json:"time"` // set on account-level changes
	Changes []Change `json:"changes"`
}

// At is when Meta triggered the change (now when not sent).
func (e Entry) At() time.Time {
	if e.Time <= 0 {
		return time.Now().UTC()
	}
	return time.Unix(e.Time, 0).UTC()
}

// Change is one event; Field selects how Value is interpreted.
type Change struct {
	Field string          `json:"field"`
	Value json.RawMessage `json:"value"`
}

// MessagesValue is the value of field "messages".
type MessagesValue struct {
	MessagingProduct string `json:"messaging_product"`
	Metadata         struct {
		DisplayPhoneNumber string `json:"display_phone_number"`
		PhoneNumberID      string `json:"phone_number_id"`
	} `json:"metadata"`
	Contacts []Contact        `json:"contacts"`
	Messages []InboundMessage `json:"messages"`
	Statuses []Status         `json:"statuses"`
	Errors   []WebhookError   `json:"errors"`
	// Coexistence: the fields below arrive as the smb_message_echoes,
	// history and smb_app_state_sync webhook fields.
	MessageEchoes []EchoMessage   `json:"message_echoes"`
	History       []HistoryChunk  `json:"history"`
	StateSync     []StateSyncItem `json:"state_sync"`
}

// Contact is the sender's profile in a messages webhook. WaID is empty for
// users who adopted a username (UserID, the business-scoped ID, is then the
// only identity).
type Contact struct {
	WaID         string         `json:"wa_id"`
	UserID       string         `json:"user_id"`
	ParentUserID string         `json:"parent_user_id"`
	Profile      ContactProfile `json:"profile"`
}

// ContactProfile is a contact's WhatsApp profile.
type ContactProfile struct {
	Name string `json:"name"`
	// Username has its leading "@" removed.
	Username string `json:"username"`
}

// UnmarshalJSON strips the "@" Meta may put in front of the username.
func (p *ContactProfile) UnmarshalJSON(b []byte) error {
	type plain ContactProfile
	var v plain
	if err := json.Unmarshal(b, &v); err != nil {
		return err
	}
	v.Username = strings.TrimPrefix(v.Username, "@")
	*p = ContactProfile(v)
	return nil
}

// EchoMessage is a message the business sent from the WhatsApp Business app
// (smb_message_echoes). The content fields are those of an inbound message;
// From is the business number. To is empty when the customer is only known
// by ToUserID.
type EchoMessage struct {
	InboundMessage
	To             string `json:"to"`
	ToUserID       string `json:"to_user_id"`
	ToParentUserID string `json:"to_parent_user_id"`
}

// HistoryChunk is one history webhook payload: a slice of the chats the
// Business app shares after onboarding, or the error that declines it.
type HistoryChunk struct {
	Metadata struct {
		Phase      int `json:"phase"` // 0 (the last day), 1 (days 1-90), 2 (days 90-180)
		ChunkOrder int `json:"chunk_order"`
		Progress   int `json:"progress"` // percent; 100 is the last one
	} `json:"metadata"`
	Threads []HistoryThread `json:"threads"`
	// Errors carry code 2593109 when the business declined sharing history.
	Errors []WebhookError `json:"errors"`
}

// HistoryThread is one chat of a history chunk.
type HistoryThread struct {
	ID       string           `json:"id"`
	Context  HistoryContext   `json:"context"`
	Messages []InboundMessage `json:"messages"`
}

// HistoryContext identifies the customer of a thread.
type HistoryContext struct {
	WaID         string `json:"wa_id"`
	UserID       string `json:"user_id"`
	ParentUserID string `json:"parent_user_id"`
	// Username has its leading "@" removed.
	Username string `json:"username"`
}

// UnmarshalJSON strips the "@" Meta may put in front of the username.
func (c *HistoryContext) UnmarshalJSON(b []byte) error {
	type plain HistoryContext
	var v plain
	if err := json.Unmarshal(b, &v); err != nil {
		return err
	}
	v.Username = strings.TrimPrefix(v.Username, "@")
	*c = HistoryContext(v)
	return nil
}

// StateSyncItem is one contact change of the Business app's address book
// (smb_app_state_sync).
type StateSyncItem struct {
	Type    string `json:"type"`   // contact
	Action  string `json:"action"` // add | remove
	Contact struct {
		FullName     string `json:"full_name"`
		FirstName    string `json:"first_name"`
		PhoneNumber  string `json:"phone_number,omitempty"`
		UserID       string `json:"user_id,omitempty"`
		ParentUserID string `json:"parent_user_id,omitempty"`
		Username     string `json:"username,omitempty"`
	} `json:"contact"`
	Metadata struct {
		Timestamp string `json:"timestamp"`
	} `json:"metadata"`
}

// InboundMessage is a message from a customer. The raw JSON is kept so new
// types are stored even before Messora understands them.
type InboundMessage struct {
	From             string `json:"from"`
	FromUserID       string `json:"from_user_id"`
	FromParentUserID string `json:"from_parent_user_id"`
	ID               string `json:"id"`
	Timestamp        string `json:"timestamp"`
	Type             string `json:"type"`
	Context          *struct {
		From string `json:"from"`
		ID   string `json:"id"`
	} `json:"context"`
	Text *struct {
		Body string `json:"body"`
	} `json:"text"`
	Image    *InboundMedia `json:"image"`
	Video    *InboundMedia `json:"video"`
	Audio    *InboundMedia `json:"audio"`
	Document *InboundMedia `json:"document"`
	Sticker  *InboundMedia `json:"sticker"`
	Location *Location     `json:"location"`
	Button   *struct {
		Payload string `json:"payload"`
		Text    string `json:"text"`
	} `json:"button"`
	Interactive *struct {
		Type        string `json:"type"`
		ButtonReply *struct {
			ID    string `json:"id"`
			Title string `json:"title"`
		} `json:"button_reply"`
		ListReply *struct {
			ID          string `json:"id"`
			Title       string `json:"title"`
			Description string `json:"description"`
		} `json:"list_reply"`
	} `json:"interactive"`
	Reaction *Reaction      `json:"reaction"`
	Referral *Referral      `json:"referral"`
	System   *System        `json:"system"`
	Errors   []WebhookError `json:"errors"`
	// Unsupported says what a message of type "unsupported" was.
	Unsupported *Unsupported `json:"unsupported"`
	// Edit and Revoke are the content of the echo types "edit" and
	// "revoke": a message was changed, or deleted for everyone, in the
	// WhatsApp Business app.
	Edit *struct {
		OriginalMessageID string          `json:"original_message_id"`
		Message           json.RawMessage `json:"message"` // without id and timestamp
	} `json:"edit"`
	Revoke *struct {
		OriginalMessageID string `json:"original_message_id"`
	} `json:"revoke"`
	// HistoryContext is set on messages inside a history thread.
	HistoryContext *struct {
		Status string `json:"status"` // ERROR | PENDING | SENT | DELIVERED | READ | PLAYED
	} `json:"history_context"`
}

// Unsupported is what Meta tells about a message it does not pass on (type
// "unsupported", error 131051): only its kind, never which message a
// deletion or an edit was about.
type Unsupported struct {
	Type    string `json:"type"`
	RawType string `json:"raw_type"`
}

// UnmarshalJSON never fails: a form that is not known yet must not cost the
// rest of the webhook.
func (u *Unsupported) UnmarshalJSON(b []byte) error {
	var v struct {
		Type    any `json:"type"`
		RawType any `json:"raw_type"`
	}
	if json.Unmarshal(b, &v) == nil {
		u.Type, _ = v.Type.(string)
		u.RawType, _ = v.RawType.(string)
	}
	return nil
}

// Kind is Meta's word for what the message was ("revoke", "poll_creation" …);
// "" when it does not say.
func (u *Unsupported) Kind() string {
	if u == nil {
		return ""
	}
	k := u.Type
	if (k == "" || k == "unknown") && u.RawType != "" {
		k = u.RawType
	}
	if r := []rune(k); len(r) > 64 {
		k = string(r[:64])
	}
	return k
}

// noticeKinds are the kinds that are only an event, not something the
// customer waits for an answer to.
var noticeKinds = []string{"revoke", "edit", "pin", "keep_in_chat", "poll_update"}

// IsNotice reports whether the message only says that something happened to
// another one: it was deleted, edited or pinned, or a poll got a vote. The
// same rule as message_is_notice in the database (migration 00281).
func (m *InboundMessage) IsNotice() bool {
	return m.Type == "unsupported" && slices.Contains(noticeKinds, m.Unsupported.Kind())
}

// Referral is the click-to-WhatsApp ad (or post) the first message came from.
type Referral struct {
	SourceURL      string `json:"source_url"`
	SourceID       string `json:"source_id"`
	SourceType     string `json:"source_type"` // ad | post
	Headline       string `json:"headline"`
	Body           string `json:"body"`
	MediaType      string `json:"media_type"`
	ImageURL       string `json:"image_url"`
	VideoURL       string `json:"video_url"`
	ThumbnailURL   string `json:"thumbnail_url"`
	CtwaClid       string `json:"ctwa_clid"`
	WelcomeMessage struct {
		Text string `json:"text"`
	} `json:"welcome_message"`
}

// System is the payload of a "system" message. Messora acts on
// user_changed_user_id (the customer's BSUID changed) and user_changed_number
// (the customer moved to another phone number, WaID).
type System struct {
	Type                 string `json:"type"`
	Body                 string `json:"body"`
	WaID                 string `json:"wa_id"`
	PreviousUserID       string `json:"previous_user_id"`
	UserID               string `json:"user_id"`
	PreviousParentUserID string `json:"previous_parent_user_id"`
	ParentUserID         string `json:"parent_user_id"`
}

// InboundMedia references customer media (ID valid for 7 days).
type InboundMedia struct {
	ID       string `json:"id"`
	MimeType string `json:"mime_type"`
	SHA256   string `json:"sha256"`
	Caption  string `json:"caption"`
	Filename string `json:"filename"`
	Voice    bool   `json:"voice"`
	Animated bool   `json:"animated"`
}

// Media returns the media object for media-bearing types.
func (m *InboundMessage) Media() *InboundMedia {
	switch m.Type {
	case "image":
		return m.Image
	case "video":
		return m.Video
	case "audio":
		return m.Audio
	case "document":
		return m.Document
	case "sticker":
		return m.Sticker
	}
	return nil
}

// Body is a plain-text rendering used for search, automation keywords and
// previews.
func (m *InboundMessage) Body() string {
	switch {
	case m.Text != nil:
		return m.Text.Body
	case m.Button != nil:
		return m.Button.Text
	case m.Interactive != nil && m.Interactive.ButtonReply != nil:
		return m.Interactive.ButtonReply.Title
	case m.Interactive != nil && m.Interactive.ListReply != nil:
		return m.Interactive.ListReply.Title
	case m.Reaction != nil:
		return m.Reaction.Emoji
	case m.Location != nil:
		return strings.TrimSpace(m.Location.Name + " " + m.Location.Address)
	}
	if md := m.Media(); md != nil {
		return md.Caption
	}
	return ""
}

// Time parses the Unix timestamp string.
func (m *InboundMessage) Time() time.Time { return parseUnix(m.Timestamp) }

// Status is a delivery update for an outbound message.
type Status struct {
	ID          string `json:"id"` // wamid
	Status      string `json:"status"`
	Timestamp   string `json:"timestamp"`
	RecipientID string `json:"recipient_id"`
	// RecipientUserID / RecipientParentUserID identify the recipient by BSUID;
	// RecipientID is empty for username-only users.
	RecipientUserID       string         `json:"recipient_user_id"`
	RecipientParentUserID string         `json:"recipient_parent_user_id"`
	BizOpaqueCallbackData string         `json:"biz_opaque_callback_data"`
	Errors                []WebhookError `json:"errors"`
	// Pricing is present on either the "sent" or the "delivered" status,
	// never both (and not on read/failed).
	Pricing      *Pricing        `json:"pricing"`
	Conversation json.RawMessage `json:"conversation"`
}

// Pricing is the status webhook's pricing object. It carries no amount.
type Pricing struct {
	// Billable is deprecated by Meta (type and category decide).
	Billable     *bool  `json:"billable"`
	PricingModel string `json:"pricing_model"` // PMP (CBP before 2025-07-01)
	// Type: regular (charged) | free_customer_service | free_entry_point |
	// free_group_customer_service.
	Type string `json:"type"`
	// Category: marketing | utility | authentication |
	// authentication-international | service | marketing_lite |
	// referral_conversion | group_marketing | group_utility | group_service.
	Category string `json:"category"`
	Subtype  string `json:"subtype"` // free_tier | paid_exempt (free service only)
}

// Time parses the Unix timestamp string.
func (s *Status) Time() time.Time { return parseUnix(s.Timestamp) }

// WebhookError describes a failure inside a webhook.
type WebhookError struct {
	Code      int    `json:"code"`
	Title     string `json:"title"`
	Message   string `json:"message"`
	ErrorData struct {
		Details string `json:"details"`
	} `json:"error_data"`
}

// TemplateStatusValue is the value of field "message_template_status_update".
type TemplateStatusValue struct {
	Event                   string      `json:"event"`
	MessageTemplateID       json.Number `json:"message_template_id"`
	MessageTemplateName     string      `json:"message_template_name"`
	MessageTemplateLanguage string      `json:"message_template_language"`
	MessageTemplateCategory string      `json:"message_template_category"`
	Reason                  string      `json:"reason"`
	// OtherInfo explains a pause or a disable (title e.g. FIRST_PAUSE).
	OtherInfo struct {
		Title       string `json:"title"`
		Description string `json:"description"`
	} `json:"other_info"`
	// DisableInfo says when a flagged template is disabled.
	DisableInfo struct {
		DisableDate unixTime `json:"disable_date"`
	} `json:"disable_info"`
	// RejectionInfo is Meta's own explanation of a rejection (so far only
	// of INVALID_FORMAT).
	RejectionInfo struct {
		Reason         string `json:"reason"`
		Recommendation string `json:"recommendation"`
	} `json:"rejection_info"`
}

// DisableAt is when Meta disables the template (nil: not said).
func (v TemplateStatusValue) DisableAt() *time.Time { return v.DisableInfo.DisableDate.time() }

// TemplateCategoryValue is the value of field "template_category_update".
// With CorrectCategory Meta announces a change: the template is
// NewCategory now and becomes CorrectCategory at CategoryUpdateTimestamp.
// Without it the change is done: it was PreviousCategory.
type TemplateCategoryValue struct {
	MessageTemplateID       json.Number `json:"message_template_id"`
	MessageTemplateName     string      `json:"message_template_name"`
	MessageTemplateLanguage string      `json:"message_template_language"`
	PreviousCategory        string      `json:"previous_category"`
	NewCategory             string      `json:"new_category"`
	CorrectCategory         string      `json:"correct_category"`
	CategoryUpdateTimestamp unixTime    `json:"category_update_timestamp"`
}

// ChangesAt is when an announced change happens (nil: not said).
func (v TemplateCategoryValue) ChangesAt() *time.Time { return v.CategoryUpdateTimestamp.time() }

// unixTime is a time in unix seconds, sent as a number or a string.
// Anything else reads as no time: it must not cost the whole webhook.
type unixTime int64

// UnmarshalJSON implements json.Unmarshaler.
func (u *unixTime) UnmarshalJSON(b []byte) error {
	*u = 0
	if n, err := strconv.ParseInt(strings.Trim(string(b), `"`), 10, 64); err == nil {
		*u = unixTime(n)
	}
	return nil
}

func (u unixTime) time() *time.Time {
	if u <= 0 {
		return nil
	}
	t := time.Unix(int64(u), 0).UTC()
	return &t
}

// QualityValue is the value of field "phone_number_quality_update".
// Events seen: ONBOARDING, THROUGHPUT_UPGRADE (the number moved to the
// higher throughput) and, in older payloads, FLAGGED/UNFLAGGED/UPGRADE/
// DOWNGRADE. current_limit/old_limit are being replaced by
// max_daily_conversations_per_business (the portfolio's messaging limit).
type QualityValue struct {
	DisplayPhoneNumber               string `json:"display_phone_number"`
	Event                            string `json:"event"`
	CurrentLimit                     string `json:"current_limit"`
	OldLimit                         string `json:"old_limit"`
	MaxDailyConversationsPerBusiness string `json:"max_daily_conversations_per_business"`
}

// MessagingLimit is the portfolio limit the event reports, preferring the
// current field.
func (v QualityValue) MessagingLimit() string {
	if v.MaxDailyConversationsPerBusiness != "" {
		return v.MaxDailyConversationsPerBusiness
	}
	if v.Event == "THROUGHPUT_UPGRADE" {
		return "" // current_limit is the throughput tier here, not the limit
	}
	return v.CurrentLimit
}

// NameUpdateValue is the value of field "phone_number_name_update": Meta
// reviewed a display name.
type NameUpdateValue struct {
	DisplayPhoneNumber    string `json:"display_phone_number"`
	Decision              string `json:"decision"` // APPROVED, REJECTED …
	RequestedVerifiedName string `json:"requested_verified_name"`
	RejectionReason       string `json:"rejection_reason"`
}

// AccountUpdateValue is the value of field "account_update". Only the
// fields Messora acts on are decoded; the raw value is stored.
type AccountUpdateValue struct {
	Event           string `json:"event"`
	PhoneNumber     string `json:"phone_number"`
	RestrictionInfo []struct {
		RestrictionType string `json:"restriction_type"`
		Expiration      int64  `json:"expiration"`
	} `json:"restriction_info"`
	BanInfo *struct {
		WABABanState string `json:"waba_ban_state"`
		WABABanDate  string `json:"waba_ban_date"`
	} `json:"ban_info"`
	ViolationInfo *struct {
		ViolationType string `json:"violation_type"`
	} `json:"violation_info"`
	// DisconnectionInfo explains a PARTNER_REMOVED (coexistence number
	// disconnected from the Business app side).
	DisconnectionInfo *struct {
		Reason      string `json:"reason"`
		InitiatedBy string `json:"initiated_by"`
	} `json:"disconnection_info"`
	// WABAInfo names the account of an event about a partner: there the
	// entry's id is the partner's business.
	WABAInfo *struct {
		WABAID string `json:"waba_id"`
	} `json:"waba_info"`
}

// LimitsMessages reports whether the event is about sending messages. A
// lifted ban is a DISABLED_UPDATE too, and ACCOUNT_RESTRICTION also reports
// limits on calls and on adding numbers.
func (v AccountUpdateValue) LimitsMessages() bool {
	switch v.Event {
	case "DISABLED_UPDATE":
		return v.BanInfo == nil || v.BanInfo.WABABanState != "REINSTATE"
	case "ACCOUNT_RESTRICTION":
		for _, r := range v.RestrictionInfo {
			if !strings.Contains(r.RestrictionType, "CALL") && r.RestrictionType != "RESTRICTED_ADD_PHONE_NUMBER_ACTION" {
				return true
			}
		}
		return len(v.RestrictionInfo) == 0
	}
	return true
}

// WABA is the WhatsApp Business Account the entry is about: its id, or the
// one an account_update names itself.
func (e Entry) WABA() string {
	for _, c := range e.Changes {
		if c.Field != "account_update" {
			continue
		}
		var v AccountUpdateValue
		if json.Unmarshal(c.Value, &v) == nil && v.WABAInfo != nil && v.WABAInfo.WABAID != "" {
			return v.WABAInfo.WABAID
		}
	}
	return e.ID
}

// TemplateQualityValue is the value of field "message_template_quality_update".
type TemplateQualityValue struct {
	PreviousQualityScore    string      `json:"previous_quality_score"`
	NewQualityScore         string      `json:"new_quality_score"` // GREEN | YELLOW | RED | UNKNOWN
	MessageTemplateID       json.Number `json:"message_template_id"`
	MessageTemplateName     string      `json:"message_template_name"`
	MessageTemplateLanguage string      `json:"message_template_language"`
}

// CapabilityValue is the value of field "business_capability_update".
type CapabilityValue struct {
	// MaxDailyConversationsPerBusiness is documented as a tier string
	// (TIER_2K) but Meta's own example sends a number; both are accepted.
	MaxDailyConversationsPerBusiness json.RawMessage `json:"max_daily_conversations_per_business"`
	MaxDailyConversationPerPhone     *int64          `json:"max_daily_conversation_per_phone"`
	MaxPhoneNumbersPerBusiness       *int64          `json:"max_phone_numbers_per_business"`
	MaxPhoneNumbersPerWABA           *int64          `json:"max_phone_numbers_per_waba"`
}

// MessagingLimit returns the portfolio limit as a tier name (TIER_250 …
// TIER_UNLIMITED), or "" when the event does not carry one.
func (v CapabilityValue) MessagingLimit() string {
	if len(v.MaxDailyConversationsPerBusiness) > 0 {
		var s string
		if json.Unmarshal(v.MaxDailyConversationsPerBusiness, &s) == nil && s != "" {
			return s
		}
		var n int64
		if json.Unmarshal(v.MaxDailyConversationsPerBusiness, &n) == nil {
			return LimitTier(n)
		}
	}
	if v.MaxDailyConversationPerPhone != nil {
		return LimitTier(*v.MaxDailyConversationPerPhone)
	}
	return ""
}

// LimitTier names a numeric messaging limit (-1 = unlimited).
func LimitTier(n int64) string {
	switch n {
	case -1:
		return "TIER_UNLIMITED"
	case 2000:
		return "TIER_2K"
	case 10000:
		return "TIER_10K"
	case 100000:
		return "TIER_100K"
	}
	if n <= 0 {
		return ""
	}
	return "TIER_" + strconv.FormatInt(n, 10)
}

// UserPreferencesValue is the value of field "user_preferences": a user
// stopped or resumed marketing messages from the business in WhatsApp.
type UserPreferencesValue struct {
	Metadata struct {
		DisplayPhoneNumber string `json:"display_phone_number"`
		PhoneNumberID      string `json:"phone_number_id"`
	} `json:"metadata"`
	UserPreferences []UserPreference `json:"user_preferences"`
}

// UserPreference is one preference change.
type UserPreference struct {
	WaID         string      `json:"wa_id"`   // omitted for username-only users
	UserID       string      `json:"user_id"` // business-scoped user ID, when enabled
	ParentUserID string      `json:"parent_user_id"`
	Detail       string      `json:"detail"`
	Category     string      `json:"category"` // marketing_messages
	Value        string      `json:"value"`    // stop | resume
	Timestamp    json.Number `json:"timestamp"`
}

// Time parses the Unix timestamp.
func (p UserPreference) Time() time.Time { return parseUnix(p.Timestamp.String()) }

func parseUnix(s string) time.Time {
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil || n <= 0 {
		return time.Time{}
	}
	return time.Unix(n, 0).UTC()
}
