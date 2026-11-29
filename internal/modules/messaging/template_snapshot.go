package messaging

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
)

// Snapshot sources.
const (
	// SnapshotSent was captured when the message was queued: exactly what
	// was sent.
	SnapshotSent = "sent"
	// SnapshotReconstructed was rebuilt later from the template's current
	// definition and the parameters stored with the message (messages
	// queued before snapshots existed). The template may have changed.
	SnapshotReconstructed = "reconstructed"
	// SnapshotMissing names a template that no longer exists.
	SnapshotMissing = "missing"
)

// TemplateSnapshot is what a template message showed the customer: the
// template's identity and its components with every parameter resolved.
// It is stored with the message (messages.template_snapshot) when the
// message is queued, so it never depends on the template staying the same.
type TemplateSnapshot struct {
	Version         int        `json:"version"`
	Source          string     `json:"source"`
	TemplateID      *uuid.UUID `json:"template_id,omitempty"`
	MetaTemplateID  string     `json:"meta_template_id,omitempty"`
	Name            string     `json:"name"`
	Language        string     `json:"language"`
	Category        string     `json:"category,omitempty"`
	ParameterFormat string     `json:"parameter_format,omitempty"`
	// MissingParams is true when a variable had no value in what was
	// stored (only reconstructed snapshots); its {{name}} stays in text.
	MissingParams    bool             `json:"missing_params,omitempty"`
	Header           *SnapshotHeader  `json:"header,omitempty"`
	Body             *SnapshotText    `json:"body,omitempty"`
	Footer           string           `json:"footer,omitempty"`
	Buttons          []SnapshotButton `json:"buttons,omitempty"`
	Cards            []SnapshotCard   `json:"cards,omitempty"`
	LimitedTimeOffer *SnapshotOffer   `json:"limited_time_offer,omitempty"`
	Authentication   *SnapshotAuth    `json:"authentication,omitempty"`
}

// SnapshotText is a text with variables: Text has the values substituted,
// RawText is the template's text and Params the value of each variable
// ("1", "2" … or the parameter's name).
type SnapshotText struct {
	Text    string            `json:"text"`
	RawText string            `json:"raw_text"`
	Params  map[string]string `json:"params,omitempty"`
}

// SnapshotHeader is a text, media or location header.
type SnapshotHeader struct {
	Format   string                     `json:"format"` // TEXT | IMAGE | VIDEO | DOCUMENT | LOCATION
	Text     *SnapshotText              `json:"text,omitempty"`
	Media    *SnapshotMedia             `json:"media,omitempty"`
	Location *whatsapp.TemplateLocation `json:"location,omitempty"`
}

// SnapshotMedia is a media header as sent: Meta's media id, an https link
// or a media library file, and a document's file name. MimeType is filled
// when known.
type SnapshotMedia struct {
	ID       string `json:"id,omitempty"`
	Link     string `json:"link,omitempty"`
	Filename string `json:"filename,omitempty"`
	MimeType string `json:"mime_type,omitempty"`
	// AssetID is the library file (media_assets) the header was sent with;
	// the Meta media id it becomes at send time is never stored here.
	AssetID string `json:"asset_id,omitempty"`
	// FileID is Messora's copy of the file; set when the message is read,
	// never stored.
	FileID *uuid.UUID `json:"file_id,omitempty"`
}

// SnapshotButton is a button with its final value.
type SnapshotButton struct {
	// QUICK_REPLY | URL | PHONE_NUMBER | COPY_CODE | OTP | FLOW |
	// VOICE_CALL | CATALOG | MPM | …
	Type string `json:"type"`
	Text string `json:"text,omitempty"`
	// URL is the address the button opens, its dynamic part filled.
	URL         string `json:"url,omitempty"`
	PhoneNumber string `json:"phone_number,omitempty"`
	// Code is what a copy code or one-time password button copies.
	Code string `json:"code,omitempty"`
	// Payload is what a quick reply reports when tapped.
	Payload    string `json:"payload,omitempty"`
	OTPType    string `json:"otp_type,omitempty"`
	FlowID     string `json:"flow_id,omitempty"`
	FlowAction string `json:"flow_action,omitempty"`
	FlowToken  string `json:"flow_token,omitempty"`
}

// SnapshotCard is one carousel card.
type SnapshotCard struct {
	Header  *SnapshotHeader  `json:"header,omitempty"`
	Body    *SnapshotText    `json:"body,omitempty"`
	Buttons []SnapshotButton `json:"buttons,omitempty"`
}

// SnapshotOffer is a limited-time offer block; ExpirationTimeMS is the
// offer's end as Unix milliseconds (0 when not sent).
type SnapshotOffer struct {
	Text             string `json:"text,omitempty"`
	HasExpiration    bool   `json:"has_expiration"`
	ExpirationTimeMS int64  `json:"expiration_time_ms,omitempty"`
}

// SnapshotAuth is an authentication template's one-time password.
type SnapshotAuth struct {
	Code                   string `json:"code,omitempty"`
	SecurityRecommendation bool   `json:"security_recommendation,omitempty"`
	CodeExpirationMinutes  int    `json:"code_expiration_minutes,omitempty"`
}

// ── Template definitions (Meta's JSON, untrusted) ─────────────────────────

type defButton struct {
	Type         string          `json:"type"`
	Text         string          `json:"text"`
	URL          string          `json:"url"`
	PhoneNumber  string          `json:"phone_number"`
	Example      json.RawMessage `json:"example"`
	OTPType      string          `json:"otp_type"`
	AutofillText string          `json:"autofill_text"`
	FlowID       json.RawMessage `json:"flow_id"`
	FlowAction   string          `json:"flow_action"`
}

type defComponent struct {
	Type                      string         `json:"type"`
	Format                    string         `json:"format"`
	Text                      string         `json:"text"`
	AddSecurityRecommendation bool           `json:"add_security_recommendation"`
	CodeExpirationMinutes     *int           `json:"code_expiration_minutes"`
	Buttons                   []defButton    `json:"buttons"`
	Cards                     []defCard      `json:"cards"`
	LimitedTimeOffer          *defOfferBlock `json:"limited_time_offer"`
}

type defCard struct {
	Components []defComponent `json:"components"`
}

type defOfferBlock struct {
	Text          string `json:"text"`
	HasExpiration bool   `json:"has_expiration"`
}

var snapshotVar = regexp.MustCompile(`\{\{\s*([A-Za-z0-9_]+)\s*\}\}`)

// sentParts indexes the parameters of a sent template.
type sentParts struct {
	header  []whatsapp.TemplateParameter
	body    []whatsapp.TemplateParameter
	buttons map[int]whatsapp.TemplateComponent
	offer   *whatsapp.LimitedTimeOffer
	cards   map[int]sentParts
}

func indexSent(cs []whatsapp.TemplateComponent) sentParts {
	p := sentParts{buttons: map[int]whatsapp.TemplateComponent{}, cards: map[int]sentParts{}}
	for _, c := range cs {
		switch strings.ToLower(c.Type) {
		case "header":
			p.header = c.Parameters
		case "body":
			p.body = c.Parameters
		case "button":
			if i, err := strconv.Atoi(c.Index); err == nil {
				p.buttons[i] = c
			}
		case "limited_time_offer":
			for _, x := range c.Parameters {
				if x.LimitedTimeOffer != nil {
					p.offer = x.LimitedTimeOffer
				}
			}
		case "carousel":
			for _, card := range c.Cards {
				p.cards[card.CardIndex] = indexSent(card.Components)
			}
		}
	}
	return p
}

// values maps a component's text parameters to their variables: by name
// for named templates, by position ("1", "2" …) otherwise.
func values(ps []whatsapp.TemplateParameter, named bool) map[string]string {
	out := map[string]string{}
	pos := 0
	for _, x := range ps {
		if !strings.EqualFold(x.Type, "text") && x.Type != "" {
			continue
		}
		pos++
		if named && x.ParameterName != "" {
			out[x.ParameterName] = x.Text
		} else {
			out[strconv.Itoa(pos)] = x.Text
		}
	}
	return out
}

// fill substitutes the variables of raw; it reports whether one had no
// value (and stays as {{name}}).
func fill(raw string, vals map[string]string) (*SnapshotText, bool) {
	missing := false
	used := map[string]string{}
	text := snapshotVar.ReplaceAllStringFunc(raw, func(m string) string {
		name := snapshotVar.FindStringSubmatch(m)[1]
		v, ok := vals[name]
		if !ok {
			missing = true
			return m
		}
		used[name] = v
		return v
	})
	st := &SnapshotText{Text: text, RawText: raw}
	if len(used) > 0 {
		st.Params = used
	}
	return st, missing
}

func mediaOf(ps []whatsapp.TemplateParameter) *SnapshotMedia {
	for _, x := range ps {
		for _, m := range []*whatsapp.Media{x.Image, x.Video, x.Document} {
			if m != nil {
				return &SnapshotMedia{ID: m.ID, Link: m.Link, Filename: m.Filename, AssetID: m.AssetID}
			}
		}
	}
	return nil
}

func locationOf(ps []whatsapp.TemplateParameter) *whatsapp.TemplateLocation {
	for _, x := range ps {
		if x.Location != nil {
			l := *x.Location
			return &l
		}
	}
	return nil
}

func exampleString(raw json.RawMessage) string {
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return s
	}
	var list []string
	if json.Unmarshal(raw, &list) == nil && len(list) > 0 {
		return list[0]
	}
	return ""
}

func rawString(raw json.RawMessage) string {
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return s
	}
	var n json.Number
	if json.Unmarshal(raw, &n) == nil {
		return n.String()
	}
	return ""
}

// snapshotBuilder carries what every component needs.
type snapshotBuilder struct {
	named, auth bool
	missing     bool
	code        string // the one-time password of an authentication template
}

func (b *snapshotBuilder) text(raw string, vals map[string]string) *SnapshotText {
	st, miss := fill(raw, vals)
	b.missing = b.missing || miss
	return st
}

func (b *snapshotBuilder) header(c defComponent, sent []whatsapp.TemplateParameter) *SnapshotHeader {
	format := strings.ToUpper(c.Format)
	if format == "" {
		format = "TEXT"
	}
	h := &SnapshotHeader{Format: format}
	switch format {
	case "TEXT":
		h.Text = b.text(c.Text, values(sent, b.named))
	case "LOCATION":
		h.Location = locationOf(sent)
	default:
		h.Media = mediaOf(sent)
	}
	return h
}

func (b *snapshotBuilder) buttons(defs []defButton, sent map[int]whatsapp.TemplateComponent) []SnapshotButton {
	out := make([]SnapshotButton, 0, len(defs))
	for i, d := range defs {
		t := strings.ToUpper(d.Type)
		s, hasSent := sent[i]
		var p whatsapp.TemplateParameter
		if hasSent && len(s.Parameters) > 0 {
			p = s.Parameters[0]
		}
		btn := SnapshotButton{Type: t, Text: d.Text}
		switch {
		case t == "OTP" || (b.auth && t == "URL"):
			// Meta stores an authentication template's OTP button as a URL
			// button; it copies (or autofills) the code.
			btn.Type, btn.OTPType = "OTP", strings.ToUpper(d.OTPType)
			btn.Code = p.Text
			if btn.Code == "" {
				btn.Code = b.code
			}
			if btn.Code == "" {
				b.missing = true
			}
		case t == "URL":
			if snapshotVar.MatchString(d.URL) {
				if hasSent && p.Text != "" {
					btn.URL = snapshotVar.ReplaceAllLiteralString(d.URL, p.Text)
				} else {
					btn.URL = d.URL
					b.missing = true
				}
			} else {
				btn.URL = d.URL
			}
		case t == "PHONE_NUMBER":
			btn.PhoneNumber = d.PhoneNumber
		case t == "COPY_CODE":
			btn.Code = p.CouponCode
			if btn.Code == "" {
				btn.Code = exampleString(d.Example)
				b.missing = b.missing || !hasSent
			}
		case t == "QUICK_REPLY":
			btn.Payload = p.Payload
		case t == "FLOW":
			btn.FlowID, btn.FlowAction = rawString(d.FlowID), d.FlowAction
			if p.Action != nil {
				btn.FlowToken = p.Action.FlowToken
			}
		}
		out = append(out, btn)
	}
	return out
}

// BuildTemplateSnapshot resolves a template definition with the template
// payload that was (or is about to be) sent.
func BuildTemplateSnapshot(def db.MessageTemplate, sent *whatsapp.Template, source string) TemplateSnapshot {
	id := def.ID
	snap := TemplateSnapshot{Version: 1, Source: source, TemplateID: &id, MetaTemplateID: def.MetaTemplateID,
		Name: def.Name, Language: def.Language, Category: def.Category, ParameterFormat: def.ParameterFormat}
	if id == uuid.Nil {
		snap.TemplateID = nil
	}
	var comps []defComponent
	_ = json.Unmarshal(def.Components, &comps)
	var parts sentParts
	if sent != nil {
		parts = indexSent(sent.Components)
	}
	b := &snapshotBuilder{named: strings.EqualFold(def.ParameterFormat, "NAMED"),
		auth: strings.EqualFold(def.Category, "AUTHENTICATION")}
	if b.auth {
		// Meta writes the body ("{{1}} is your verification code"); its one
		// parameter is the code, which the button copies too.
		b.code = values(parts.body, false)["1"]
	}
	for _, c := range comps {
		switch strings.ToUpper(c.Type) {
		case "HEADER":
			snap.Header = b.header(c, parts.header)
		case "BODY":
			if c.Text != "" {
				snap.Body = b.text(c.Text, values(parts.body, b.named))
			}
			if b.auth {
				snap.ensureAuth().SecurityRecommendation = c.AddSecurityRecommendation
			}
		case "FOOTER":
			snap.Footer = c.Text
			if c.CodeExpirationMinutes != nil {
				snap.ensureAuth().CodeExpirationMinutes = *c.CodeExpirationMinutes
			}
		case "BUTTONS":
			snap.Buttons = b.buttons(c.Buttons, parts.buttons)
		case "LIMITED_TIME_OFFER":
			o := &SnapshotOffer{}
			if c.LimitedTimeOffer != nil {
				o.Text, o.HasExpiration = c.LimitedTimeOffer.Text, c.LimitedTimeOffer.HasExpiration
			}
			if parts.offer != nil {
				o.ExpirationTimeMS = parts.offer.ExpirationTimeMS
			}
			snap.LimitedTimeOffer = o
		case "CAROUSEL":
			for k, card := range c.Cards {
				sc := parts.cards[k] // zero (no parameters) when not sent
				var out SnapshotCard
				for _, cc := range card.Components {
					switch strings.ToUpper(cc.Type) {
					case "HEADER":
						out.Header = b.header(cc, sc.header)
					case "BODY":
						out.Body = b.text(cc.Text, values(sc.body, b.named))
					case "BUTTONS":
						out.Buttons = b.buttons(cc.Buttons, sc.buttons)
					}
				}
				snap.Cards = append(snap.Cards, out)
			}
		}
	}
	if b.auth {
		snap.ensureAuth().Code = b.code
		if b.code == "" {
			b.missing = true
		}
	}
	// A snapshot taken at send time is complete by construction (Meta
	// would refuse the message otherwise); only rebuilt ones report gaps.
	snap.MissingParams = b.missing && source != SnapshotSent
	return snap
}

func (s *TemplateSnapshot) ensureAuth() *SnapshotAuth {
	if s.Authentication == nil {
		s.Authentication = &SnapshotAuth{}
	}
	return s.Authentication
}

// MissingTemplateSnapshot stands for a template that no longer exists.
func MissingTemplateSnapshot(name, language string) TemplateSnapshot {
	return TemplateSnapshot{Version: 1, Source: SnapshotMissing, Name: name, Language: language}
}

// formatting strips WhatsApp's inline markers from a summary line.
var formatting = regexp.MustCompile("```([^`]+)```|`([^`\n]+)`|\\*([^*\n]+)\\*|_([^_\n]+)_|~([^~\n]+)~")

func plain(s string) string {
	return formatting.ReplaceAllStringFunc(s, func(m string) string {
		for _, g := range formatting.FindStringSubmatch(m)[1:] {
			if g != "" {
				return g
			}
		}
		return m
	})
}

func firstLine(s string) string {
	for _, l := range strings.Split(s, "\n") {
		if l = strings.TrimSpace(l); l != "" {
			return l
		}
	}
	return ""
}

// Summary is the short readable text of a template message (the message's
// body: conversation list, search, timelines, webhooks): the text header,
// else the body's first line, else the template's name.
func (s TemplateSnapshot) Summary() string {
	line := ""
	if s.Header != nil && s.Header.Text != nil {
		line = firstLine(s.Header.Text.Text)
	}
	if line == "" && s.Body != nil {
		line = firstLine(s.Body.Text)
	}
	if line == "" && s.Authentication != nil && s.Authentication.Code != "" {
		line = s.Authentication.Code
	}
	if line == "" && len(s.Cards) > 0 && s.Cards[0].Body != nil {
		line = firstLine(s.Cards[0].Body.Text)
	}
	if line == "" {
		return s.Name
	}
	line = plain(line)
	if r := []rune(line); len(r) > 200 {
		line = string(r[:199]) + "…"
	}
	return line
}

// FullText is the whole visible text (header, body, footer, button labels),
// for readers such as the AI that need more than the summary.
func (s TemplateSnapshot) FullText() string {
	var parts []string
	if s.Header != nil && s.Header.Text != nil && s.Header.Text.Text != "" {
		parts = append(parts, s.Header.Text.Text)
	}
	if s.Body != nil && s.Body.Text != "" {
		parts = append(parts, s.Body.Text)
	} else if s.Authentication != nil && s.Authentication.Code != "" {
		parts = append(parts, s.Authentication.Code+" is your verification code.")
	}
	if s.Footer != "" {
		parts = append(parts, s.Footer)
	}
	for i, c := range s.Cards {
		if c.Body != nil && c.Body.Text != "" {
			parts = append(parts, fmt.Sprintf("Card %d: %s", i+1, c.Body.Text))
		}
	}
	var labels []string
	for _, b := range s.Buttons {
		if b.Text != "" {
			labels = append(labels, b.Text)
		}
	}
	if len(labels) > 0 {
		parts = append(parts, "Buttons: "+strings.Join(labels, " | "))
	}
	return strings.Join(parts, "\n")
}

// MediaIDs lists the Meta media ids of the snapshot's header and cards.
func (s TemplateSnapshot) MediaIDs() []SnapshotMedia {
	var out []SnapshotMedia
	if s.Header != nil && s.Header.Media != nil && s.Header.Media.ID != "" {
		out = append(out, *s.Header.Media)
	}
	for _, c := range s.Cards {
		if c.Header != nil && c.Header.Media != nil && c.Header.Media.ID != "" {
			out = append(out, *c.Header.Media)
		}
	}
	return out
}

// AssetInfo is what a snapshot keeps of a library file.
type AssetInfo struct {
	MimeType string
	Filename string
}

// headerMedia lists the media of the snapshot's header and cards.
func (s *TemplateSnapshot) headerMedia() []*SnapshotMedia {
	var out []*SnapshotMedia
	if s.Header != nil && s.Header.Media != nil {
		out = append(out, s.Header.Media)
	}
	for _, c := range s.Cards {
		if c.Header != nil && c.Header.Media != nil {
			out = append(out, c.Header.Media)
		}
	}
	return out
}

// SetAssets records the type and name of the snapshot's library files;
// info reports false for a file it does not know (only the id stays). A
// name given with the message (a document's filename) is kept.
func (s *TemplateSnapshot) SetAssets(info func(id string) (AssetInfo, bool)) {
	for _, m := range s.headerMedia() {
		if m.AssetID == "" {
			continue
		}
		a, ok := info(m.AssetID)
		if !ok {
			continue
		}
		m.MimeType = a.MimeType
		if m.Filename == "" {
			m.Filename = a.Filename
		}
	}
}

// AssetLookup returns library files by id from q (the tenant's, under
// RLS), each read once; unknown or unreadable files report false.
func AssetLookup(ctx context.Context, q *db.Queries) func(id string) (AssetInfo, bool) {
	seen := map[string]*AssetInfo{}
	return func(id string) (AssetInfo, bool) {
		if a, ok := seen[id]; ok {
			return derefAsset(a)
		}
		var info *AssetInfo
		if uid, err := uuid.Parse(id); err == nil {
			if a, err := q.GetMediaAssetAny(ctx, uid); err == nil {
				info = &AssetInfo{MimeType: a.MimeType, Filename: a.Name}
			}
		}
		seen[id] = info
		return derefAsset(info)
	}
}

func derefAsset(a *AssetInfo) (AssetInfo, bool) {
	if a == nil {
		return AssetInfo{}, false
	}
	return *a, true
}

// ParseTemplateSnapshot reads a stored snapshot (nil when absent or not
// readable).
func ParseTemplateSnapshot(raw []byte) *TemplateSnapshot {
	if len(raw) == 0 {
		return nil
	}
	var s TemplateSnapshot
	if json.Unmarshal(raw, &s) != nil || s.Name == "" {
		return nil
	}
	return &s
}

// SentTemplate returns the template payload stored with a message.
func SentTemplate(payload []byte) *whatsapp.Template {
	var m whatsapp.Message
	if json.Unmarshal(payload, &m) != nil || m.Template == nil || m.Template.Name == "" {
		return nil
	}
	return m.Template
}

// TemplateText is what readers of the conversation (the AI) see of a
// template message: its full text when a snapshot exists.
func TemplateText(m db.Message) string {
	if s := ParseTemplateSnapshot(m.TemplateSnapshot); s != nil {
		if t := s.FullText(); t != "" {
			return t
		}
	}
	return m.Body
}

// keepTemplateMedia records the Meta media of a template's header and
// cards as files of the message and schedules their download, so the inbox
// shows them through the conversation media endpoint like inbound media.
// Campaigns do not call it: thousands of messages share one file there.
func keepTemplateMedia(ctx context.Context, tx pgx.Tx, q *db.Queries, messageID uuid.UUID, s TemplateSnapshot) error {
	seen := map[string]bool{}
	for _, m := range s.MediaIDs() {
		if seen[m.ID] {
			continue
		}
		seen[m.ID] = true
		id := m.ID
		f, err := q.InsertMediaFile(ctx, db.InsertMediaFileParams{MessageID: &messageID, MetaMediaID: &id,
			MimeType: m.MimeType, Filename: m.Filename})
		if err != nil {
			return err
		}
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeMediaDownload), map[string]string{"media_id": f.ID.String()}, 0); err != nil {
			return err
		}
	}
	return nil
}
