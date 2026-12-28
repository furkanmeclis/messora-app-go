package whatsapp

import (
	"encoding/json"
	"regexp"
	"strings"
	"time"
)

// userID is Meta's business-scoped user id (BSUID): country code, "ENT."
// for a parent id, then the id. The database refuses anything else.
var userID = regexp.MustCompile(`^[A-Z]{2}\.(?:ENT\.)?[A-Za-z0-9]{1,128}$`)

// IsUserID reports whether v is a business-scoped user id (or a parent one).
func IsUserID(v string) bool { return userID.MatchString(v) }

// Message is the body of POST /{phone-number-id}/messages. Exactly one of the
// type-specific fields is set, matching Type.
type Message struct {
	MessagingProduct string `json:"messaging_product"` // always "whatsapp"
	RecipientType    string `json:"recipient_type"`    // "individual"
	To               string `json:"to,omitempty"`
	// Recipient is a business-scoped user ID (BSUID). It replaces To: a
	// BSUID in "to" is accepted by Meta (200 with a wamid) and silently
	// dropped.
	Recipient string `json:"recipient,omitempty"`
	Type      string `json:"type"`

	Context *Context `json:"context,omitempty"`
	// BizOpaqueCallbackData is echoed in status webhooks; Messora puts its
	// own message ID here to reconcile sends whose outcome was ambiguous.
	BizOpaqueCallbackData string `json:"biz_opaque_callback_data,omitempty"`

	Text        *Text           `json:"text,omitempty"`
	Template    *Template       `json:"template,omitempty"`
	Image       *Media          `json:"image,omitempty"`
	Video       *Media          `json:"video,omitempty"`
	Audio       *Media          `json:"audio,omitempty"`
	Document    *Media          `json:"document,omitempty"`
	Sticker     *Media          `json:"sticker,omitempty"`
	Location    *Location       `json:"location,omitempty"`
	Reaction    *Reaction       `json:"reaction,omitempty"`
	Interactive json.RawMessage `json:"interactive,omitempty"`
}

// Context marks a reply to an earlier message.
type Context struct {
	MessageID string `json:"message_id"`
}

// Text message.
type Text struct {
	Body       string `json:"body"`
	PreviewURL bool   `json:"preview_url,omitempty"`
}

// Media by uploaded ID or public link.
type Media struct {
	ID       string `json:"id,omitempty"`
	Link     string `json:"link,omitempty"`
	Caption  string `json:"caption,omitempty"`
	Filename string `json:"filename,omitempty"`
	// AssetID names a Messora media library file instead of ID or Link.
	// It is kept in the stored payload and replaced by a Meta media id of
	// the sending number right before the message goes to Meta (it never
	// reaches Meta).
	AssetID string `json:"messora_asset_id,omitempty"`
}

// Location message.
type Location struct {
	Latitude  float64 `json:"latitude"`
	Longitude float64 `json:"longitude"`
	Name      string  `json:"name,omitempty"`
	Address   string  `json:"address,omitempty"`
}

// Reaction to a message (empty Emoji removes it).
type Reaction struct {
	MessageID string `json:"message_id"`
	Emoji     string `json:"emoji"`
}

// Template message.
type Template struct {
	Name       string              `json:"name"`
	Language   TemplateLanguage    `json:"language"`
	Components []TemplateComponent `json:"components,omitempty"`
}

// TemplateLanguage selects the translation.
type TemplateLanguage struct {
	Code string `json:"code"`
}

// TemplateComponent fills header, body, button, limited-time-offer or
// carousel parameters.
type TemplateComponent struct {
	Type       string              `json:"type"`               // header | body | button | limited_time_offer | carousel
	SubType    string              `json:"sub_type,omitempty"` // url | quick_reply | copy_code | flow (buttons)
	Index      string              `json:"index,omitempty"`    // button index, "0"…
	Parameters []TemplateParameter `json:"parameters,omitempty"`
	// Cards of a media card carousel (type carousel).
	Cards []TemplateCard `json:"cards,omitempty"`
}

// TemplateCard fills one card of a carousel: the card's header, body and
// button parameters.
type TemplateCard struct {
	CardIndex  int                 `json:"card_index"`
	Components []TemplateComponent `json:"components"`
}

// TemplateParameter is one variable value.
type TemplateParameter struct {
	Type          string `json:"type"` // text | image | video | document | location | payload | coupon_code | limited_time_offer | action
	ParameterName string `json:"parameter_name,omitempty"`
	Text          string `json:"text,omitempty"`
	Payload       string `json:"payload,omitempty"`
	Image         *Media `json:"image,omitempty"`
	Video         *Media `json:"video,omitempty"`
	Document      *Media `json:"document,omitempty"`
	// Location fills a location header.
	Location *TemplateLocation `json:"location,omitempty"`
	// CouponCode fills a copy code button.
	CouponCode string `json:"coupon_code,omitempty"`
	// LimitedTimeOffer carries the offer's end (limited-time offer templates).
	LimitedTimeOffer *LimitedTimeOffer `json:"limited_time_offer,omitempty"`
	// Action opens the Flow of a Flow button.
	Action *FlowAction `json:"action,omitempty"`
}

// TemplateLocation is a location header's place. Meta documents latitude
// and longitude as decimal-degree strings.
type TemplateLocation struct {
	Latitude  string `json:"latitude"`
	Longitude string `json:"longitude"`
	Name      string `json:"name,omitempty"`
	Address   string `json:"address,omitempty"`
}

// LimitedTimeOffer is the send-time part of a limited-time offer: when the
// offer code expires, as Unix milliseconds.
type LimitedTimeOffer struct {
	ExpirationTimeMS int64 `json:"expiration_time_ms"`
}

// FlowAction is the send-time part of a Flow button.
type FlowAction struct {
	FlowToken      string         `json:"flow_token,omitempty"`
	FlowActionData map[string]any `json:"flow_action_data,omitempty"`
}

// SendResult is Meta's acceptance of a message (not delivery).
type SendResult struct {
	MessageID string
	WaID      string
	Status    string // accepted | held_for_quality_assessment | paused (paced templates)
}

type sendResponse struct {
	Contacts []struct {
		Input string `json:"input"`
		WaID  string `json:"wa_id"`
	} `json:"contacts"`
	Messages []struct {
		ID            string `json:"id"`
		MessageStatus string `json:"message_status"`
	} `json:"messages"`
}

// PhoneNumber as returned by GET /{waba-id}/phone_numbers.
type PhoneNumber struct {
	ID                     string `json:"id"`
	DisplayPhoneNumber     string `json:"display_phone_number"`
	VerifiedName           string `json:"verified_name"`
	QualityRating          string `json:"quality_rating"`
	CodeVerificationStatus string `json:"code_verification_status"`
	Status                 string `json:"status"`
	// NameStatus is Meta's review of the display name, NewNameStatus that of
	// a name asked for later ("" without one).
	NameStatus     string `json:"name_status"`
	NewNameStatus  string `json:"new_name_status"`
	MessagingLimit string `json:"whatsapp_business_manager_messaging_limit"`
	Throughput     struct {
		Level string `json:"level"`
	} `json:"throughput"`
	// IsOnBizApp is true when the number is also used in the WhatsApp
	// Business app (coexistence); read it with OnBizApp.
	IsOnBizApp   *bool  `json:"is_on_biz_app,omitempty"`
	PlatformType string `json:"platform_type,omitempty"` // CLOUD_API | ON_PREMISE | NOT_APPLICABLE
}

// NameProblem is why Meta does not send from a number because of its display
// name's review status (error 131037): "pending_review", "declined" or
// "expired"; "" when the name is fine or its status is not known.
func NameProblem(status string) string {
	switch status {
	case "PENDING_REVIEW", "DECLINED", "EXPIRED":
		return strings.ToLower(status)
	}
	return ""
}

// OnBizApp reports whether the number is also used in the WhatsApp
// Business app; nil while Meta does not know. For some minutes after a
// signup the platform type is NOT_APPLICABLE and a false means nothing.
func (p PhoneNumber) OnBizApp() *bool {
	if p.IsOnBizApp == nil || (!*p.IsOnBizApp && (p.PlatformType == "" || p.PlatformType == "NOT_APPLICABLE")) {
		return nil
	}
	return p.IsOnBizApp
}

// ThroughputMPS converts the throughput level to messages per second:
// STANDARD is Meta's default 80, HIGH the upgraded 1,000. Unknown levels
// (NOT_APPLICABLE, missing) return 0.
func (p PhoneNumber) ThroughputMPS() int {
	switch strings.ToUpper(p.Throughput.Level) {
	case "STANDARD":
		return 80
	case "HIGH":
		return 1000
	}
	return 0
}

// PricingQuery selects pricing_analytics data points.
type PricingQuery struct {
	Start, End  time.Time
	Granularity string   // DAILY | HALF_HOUR | MONTHLY
	Dimensions  []string // COUNTRY, PHONE, PRICING_CATEGORY, PRICING_TYPE, TIER
	MetricTypes []string // COST, VOLUME
}

// PricingDataPoint is one pricing_analytics data point. Cost is nil when
// Meta does not report it (accounts on a partner's credit line).
type PricingDataPoint struct {
	Start           int64    `json:"start"`
	End             int64    `json:"end"`
	PhoneNumber     string   `json:"phone_number,omitempty"`
	Country         string   `json:"country,omitempty"`
	PricingType     string   `json:"pricing_type,omitempty"`
	PricingCategory string   `json:"pricing_category,omitempty"`
	Tier            string   `json:"tier,omitempty"`
	Volume          int64    `json:"volume"`
	Cost            *float64 `json:"cost,omitempty"`
}

// TemplateInfo as returned by GET /{waba-id}/message_templates.
type TemplateInfo struct {
	ID              string          `json:"id"`
	Name            string          `json:"name"`
	Language        string          `json:"language"`
	Category        string          `json:"category"`
	Status          string          `json:"status"`
	ParameterFormat string          `json:"parameter_format"`
	QualityScore    json.RawMessage `json:"quality_score,omitempty"`
	RejectedReason  string          `json:"rejected_reason"`
	Components      json.RawMessage `json:"components"`
	// CorrectCategory is the category Meta will move the template to
	// (empty: it stays); PreviousCategory the one it had before Meta moved
	// it.
	CorrectCategory  string `json:"correct_category"`
	PreviousCategory string `json:"previous_category"`
	SubCategory      string `json:"sub_category"`
	LastUpdatedTime  string `json:"last_updated_time"`
}

// TemplateQuality is a template's quality_score.
type TemplateQuality struct {
	Score   string   `json:"score"`
	Reasons []string `json:"reasons"`
	Date    int64    `json:"date"` // unix seconds
}

// Quality reads QualityScore; a score Meta did not send is empty.
func (t TemplateInfo) Quality() TemplateQuality {
	var q TemplateQuality
	if len(t.QualityScore) == 0 {
		return q
	}
	if json.Unmarshal(t.QualityScore, &q) != nil {
		// A field in a form we do not know must not cost the score.
		var score struct {
			Score string `json:"score"`
		}
		_ = json.Unmarshal(t.QualityScore, &score)
		return TemplateQuality{Score: score.Score}
	}
	return q
}

// UpdatedAt reads LastUpdatedTime (nil when Meta did not send it).
func (t TemplateInfo) UpdatedAt() *time.Time {
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05-0700"} {
		if at, err := time.Parse(layout, t.LastUpdatedTime); err == nil {
			at = at.UTC()
			return &at
		}
	}
	return nil
}

// MediaInfo as returned by GET /{media-id}.
type MediaInfo struct {
	ID       string `json:"id"`
	URL      string `json:"url"`
	MimeType string `json:"mime_type"`
	SHA256   string `json:"sha256"`
	FileSize int64  `json:"file_size"`
}

// SMBSyncKind selects what POST /{phone-number-id}/smb_app_data asks the
// WhatsApp Business app to send. Each kind may be requested once, within 24
// hours of onboarding.
type SMBSyncKind string

const (
	// SMBSyncContacts requests the app's contacts (smb_app_state_sync webhook).
	SMBSyncContacts SMBSyncKind = "smb_app_state_sync"
	// SMBSyncHistory requests the chat history (history webhooks).
	SMBSyncHistory SMBSyncKind = "history"
)
