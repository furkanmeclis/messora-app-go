package offers

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Meta's limits for limited-time offer templates (see
// channels/components.go and apps/web/…/templates/new/draft.ts).
const (
	ltoTextMax   = 16
	ltoCouponMax = 15
	ltoBodyMax   = 600
	headerMax    = 60
	buttonMax    = 25
)

// Templates creates the template an offer is made with (channels.Service
// and the media library, wired in internal/app).
type Templates interface {
	// TemplateAccount resolves the account (nil: the workspace's only one).
	TemplateAccount(ctx context.Context, id *uuid.UUID) (uuid.UUID, error)
	// CreateTemplate submits the template for Meta's review.
	CreateTemplate(ctx context.Context, in channels.TemplateInput) (db.MessageTemplate, error)
	// Sample uploads library image assetID as the template's header
	// example and returns Meta's handle.
	Sample(ctx context.Context, accountID, assetID uuid.UUID) (string, error)
	// CheckDepartments reports whether the caller may open a new template
	// to departments ids (docs/DEPARTMENTS.md).
	CheckDepartments(ctx context.Context, ids []uuid.UUID) error
	// OpenToDepartments opens the created template to them.
	OpenToDepartments(ctx context.Context, templateID uuid.UUID, ids []uuid.UUID) error
}

// SetTemplates installs what creates an offer's template (nil: refused).
func (s *Service) SetTemplates(t Templates) { s.tpl = t }

// TemplateSpec is the part of an offer's limited-time offer template that
// the offer itself does not hold; the rest comes from the offer (title,
// coupon, cta_url, ends_at).
type TemplateSpec struct {
	AccountID *uuid.UUID
	// Name is the template's name; empty: made from the offer's title.
	Name     string
	Language string
	// Header is none, image (the offer's library image) or text.
	Header       string
	HeaderText   string
	Body         string
	BodyExamples []string
	// ButtonText is the website button's text.
	ButtonText string
	// DepartmentIDs are the departments the template is opened to (empty:
	// none, as for any new template).
	DepartmentIDs []uuid.UUID
}

var (
	positional = regexp.MustCompile(`\{\{\s*(\d+)\s*\}\}`)
	notName    = regexp.MustCompile(`[^a-z0-9]+`)
	turkish    = strings.NewReplacer("ç", "c", "ğ", "g", "ı", "i", "ö", "o", "ş", "s", "ü", "u", "â", "a", "î", "i", "û", "u",
		"ä", "a", "ß", "ss", "é", "e", "è", "e", "ê", "e", "à", "a", "á", "a", "í", "i", "ó", "o", "ú", "u", "ñ", "n", "ò", "o", "ì", "i", "ù", "u")
)

// TemplateName makes a template name from an offer title: lowercase
// letters, digits and underscores, prefixed with offer_ and suffixed with
// the day and time so that weekly offers with the same title differ, e.g.
// "Kış İndirimi" at 8 Dec 15:30 → offer_kis_indirimi_1208_1530.
func TemplateName(title string, at time.Time) string {
	s := turkish.Replace(strings.ToLower(strings.ReplaceAll(title, "İ", "i")))
	s = strings.Trim(notName.ReplaceAllString(s, "_"), "_")
	if utf8.RuneCountInString(s) > 40 {
		s = strings.TrimRight(s[:40], "_")
	}
	if s == "" {
		s = "deal"
	}
	return "offer_" + s + "_" + at.UTC().Format("0102_1504")
}

// bodyVariables are the body's positional variables, in order, e.g. [1 2].
func bodyVariables(body string) []int {
	seen := map[int]bool{}
	var out []int
	for _, m := range positional.FindAllStringSubmatch(body, -1) {
		n, _ := strconv.Atoi(m[1])
		if !seen[n] {
			seen[n] = true
			out = append(out, n)
		}
	}
	return out
}

// checkSpec validates sp against the offer's fields f; the template's own
// fields are reported as template.<field>.
func checkSpec(sp *TemplateSpec, f Fields) error {
	sp.Name, sp.Language = strings.TrimSpace(sp.Name), strings.TrimSpace(sp.Language)
	sp.Body, sp.HeaderText, sp.ButtonText = strings.TrimSpace(sp.Body), strings.TrimSpace(sp.HeaderText), strings.TrimSpace(sp.ButtonText)
	if sp.Header == "" {
		sp.Header = "none"
	}
	switch {
	case tooLong(f.Title, ltoTextMax):
		return apperr.Validation("title", fmt.Sprintf("WhatsApp shows the offer title above the countdown: at most %d characters.", ltoTextMax))
	case f.CouponCode != nil && tooLong(*f.CouponCode, ltoCouponMax):
		return apperr.Validation("coupon_code", fmt.Sprintf("Limited-time offer templates take coupon codes of at most %d characters.", ltoCouponMax))
	case f.CTAURL == nil:
		return apperr.Validation("cta_url", "Give the website the offer's button opens.")
	case sp.Body == "" || tooLong(sp.Body, ltoBodyMax):
		return apperr.Validation("template.body", fmt.Sprintf("The message is required (at most %d characters).", ltoBodyMax))
	case sp.ButtonText == "" || tooLong(sp.ButtonText, buttonMax):
		return apperr.Validation("template.button_text", fmt.Sprintf("The button text is required (at most %d characters).", buttonMax))
	case len(sp.Language) < 2 || len(sp.Language) > 15:
		return apperr.Validation("template.language", "Choose the template's language.")
	}
	switch sp.Header {
	case "none":
	case "text":
		if sp.HeaderText == "" || tooLong(sp.HeaderText, headerMax) || strings.Contains(sp.HeaderText, "{{") {
			return apperr.Validation("template.header_text", fmt.Sprintf("The header is a plain text of at most %d characters.", headerMax))
		}
	case "image":
		if f.ImageAssetID == nil {
			return apperr.Validation("image_asset_id", "Choose the offer's image from the media library (it is the template's header).")
		}
	default:
		return apperr.Validation("template.header", "header is none, image or text.")
	}
	for i, n := range bodyVariables(sp.Body) {
		if n != i+1 {
			return apperr.Validation("template.body", "Number the variables {{1}}, {{2}}… in order.")
		}
		if i >= len(sp.BodyExamples) || strings.TrimSpace(sp.BodyExamples[i]) == "" {
			return apperr.Validation("template.body_examples", fmt.Sprintf("Give an example for {{%d}}: Meta reviews the message with it.", n))
		}
	}
	return nil
}

// ltoComponents is Meta's components JSON of the offer's limited-time
// offer template: optional header, the offer text with its countdown, the
// body, then the copy code button (when the offer has a coupon) and the
// website button.
func ltoComponents(sp TemplateSpec, f Fields, handle string) json.RawMessage {
	var comps []map[string]any
	switch sp.Header {
	case "text":
		comps = append(comps, map[string]any{"type": "HEADER", "format": "TEXT", "text": sp.HeaderText})
	case "image":
		comps = append(comps, map[string]any{"type": "HEADER", "format": "IMAGE", "example": map[string]any{"header_handle": []string{handle}}})
	}
	comps = append(comps, map[string]any{"type": "LIMITED_TIME_OFFER",
		"limited_time_offer": map[string]any{"text": f.Title, "has_expiration": true}})
	body := map[string]any{"type": "BODY", "text": sp.Body}
	if vars := bodyVariables(sp.Body); len(vars) > 0 {
		ex := make([]string, len(vars))
		for i := range vars {
			ex[i] = strings.TrimSpace(sp.BodyExamples[i])
		}
		body["example"] = map[string]any{"body_text": [][]string{ex}}
	}
	comps = append(comps, body)
	var buttons []map[string]any
	if f.CouponCode != nil {
		buttons = append(buttons, map[string]any{"type": "COPY_CODE", "example": *f.CouponCode})
	}
	buttons = append(buttons, map[string]any{"type": "URL", "text": sp.ButtonText, "url": *f.CTAURL})
	comps = append(comps, map[string]any{"type": "BUTTONS", "buttons": buttons})
	out, _ := json.Marshal(comps)
	return out
}

// CreateWithTemplate stores an offer together with its limited-time offer
// template: the template is built from the offer (title → offer text,
// coupon → copy code sample, cta_url → website button, ends_at → the
// countdown campaigns fill), submitted for Meta's review and linked. The
// offer is checked first, so a refused offer never reaches Meta, and
// nothing is stored when Meta refuses the template.
func (s *Service) CreateWithTemplate(ctx context.Context, f Fields, sp TemplateSpec, publish bool, actor *uuid.UUID) (db.Offer, db.MessageTemplate, error) {
	if s.tpl == nil {
		return db.Offer{}, db.MessageTemplate{}, apperr.Validation("template", "Templates cannot be created here; give template_id instead.")
	}
	if f.TemplateID != nil {
		return db.Offer{}, db.MessageTemplate{}, apperr.Validation("template_id", "Give template_id or template, not both.")
	}
	if err := s.check(ctx, &f); err != nil {
		return db.Offer{}, db.MessageTemplate{}, err
	}
	if !f.EndsAt.After(s.now()) {
		return db.Offer{}, db.MessageTemplate{}, apperr.Validation("ends_at", "The offer must end in the future.")
	}
	if err := checkSpec(&sp, f); err != nil {
		return db.Offer{}, db.MessageTemplate{}, err
	}
	if sp.Name == "" {
		sp.Name = TemplateName(f.Title, s.now())
	}
	// The components are checked before anything is uploaded to Meta.
	if err := channels.ValidateComponents("MARKETING", "POSITIONAL", ltoComponents(sp, f, "sample")); err != nil {
		// The other texts are checked above; what is left is the body.
		if e, ok := apperr.As(err); ok && strings.HasPrefix(e.Field, "components.") && strings.HasSuffix(e.Field, ".text") {
			e.Field = "template.body"
		}
		return db.Offer{}, db.MessageTemplate{}, err
	}
	if len(sp.DepartmentIDs) > 0 {
		if err := s.tpl.CheckDepartments(ctx, sp.DepartmentIDs); err != nil {
			if e, ok := apperr.As(err); ok && e.Status == 422 {
				return db.Offer{}, db.MessageTemplate{}, apperr.Validation("template.department_ids", e.Message)
			}
			return db.Offer{}, db.MessageTemplate{}, err
		}
	}
	account, err := s.tpl.TemplateAccount(ctx, sp.AccountID)
	if err != nil {
		return db.Offer{}, db.MessageTemplate{}, err
	}
	handle := ""
	if sp.Header == "image" {
		if handle, err = s.tpl.Sample(ctx, account, *f.ImageAssetID); err != nil {
			if e, ok := apperr.As(err); ok && e.Status == 422 {
				return db.Offer{}, db.MessageTemplate{}, apperr.Validation("image_asset_id", e.Message)
			}
			return db.Offer{}, db.MessageTemplate{}, err
		}
	}
	t, err := s.tpl.CreateTemplate(ctx, channels.TemplateInput{AccountID: account, Name: sp.Name, Language: sp.Language,
		Category: "MARKETING", ParameterFormat: "POSITIONAL", Components: ltoComponents(sp, f, handle)})
	if err != nil {
		if e, ok := apperr.As(err); ok && e.Status == 422 && (e.Field == "name" || e.Field == "language") {
			e.Field = "template." + e.Field
		}
		return db.Offer{}, db.MessageTemplate{}, err
	}
	if len(sp.DepartmentIDs) > 0 {
		// Checked above; if a department went meanwhile, the offer is kept
		// (Meta has the template) and the template's page opens it later.
		if err := s.tpl.OpenToDepartments(ctx, t.ID, sp.DepartmentIDs); err != nil {
			s.log.ErrorContext(ctx, "offer template not opened to its departments", "template_id", t.ID, "err", err)
		}
	}
	f.TemplateID = &t.ID
	o, err := s.Create(ctx, f, publish, actor)
	if err != nil {
		s.log.ErrorContext(ctx, "offer not stored after its template was submitted", "template_id", t.ID, "err", err)
	}
	return o, t, err
}
