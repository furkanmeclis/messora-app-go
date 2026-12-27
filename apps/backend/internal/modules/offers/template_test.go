package offers

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func str(s string) *string { return &s }

func TestTemplateName(t *testing.T) {
	at := time.Date(2026, 12, 8, 15, 30, 0, 0, time.UTC)
	for title, want := range map[string]string{
		"Kış İndirimi":          "offer_kis_indirimi_1208_1530",
		"  50% OFF — today! ":   "offer_50_off_today_1208_1530",
		"Été à Paris":           "offer_ete_a_paris_1208_1530",
		"🎁🎁":                    "offer_deal_1208_1530",
		strings.Repeat("a", 90): "offer_" + strings.Repeat("a", 40) + "_1208_1530",
	} {
		if got := TemplateName(title, at); got != want {
			t.Errorf("TemplateName(%q) = %q, want %q", title, got, want)
		}
	}
}

func validOffer() Fields {
	return Fields{Title: "Winter sale", StartsAt: time.Now(), EndsAt: time.Now().Add(time.Hour),
		CouponCode: str("WINTER25"), CTAURL: str("https://shop.test/winter")}
}

func validSpec() TemplateSpec {
	return TemplateSpec{Language: "en", Body: "Hi {{1}}, 25% off everything.", BodyExamples: []string{"Ece"}, ButtonText: "Visit website"}
}

func field(err error) string {
	if e, ok := apperr.As(err); ok {
		return e.Field
	}
	return ""
}

func TestCheckSpec(t *testing.T) {
	sp := validSpec()
	if err := checkSpec(&sp, validOffer()); err != nil {
		t.Fatalf("valid: %v", err)
	}
	if sp.Header != "none" {
		t.Fatalf("header defaults to none, got %q", sp.Header)
	}
	cases := []struct {
		name  string
		offer func(*Fields)
		spec  func(*TemplateSpec)
		field string
	}{
		{"title over 16", func(f *Fields) { f.Title = "A very long winter sale" }, nil, "title"},
		{"coupon over 15", func(f *Fields) { f.CouponCode = str("WINTERSALE2026XX") }, nil, "coupon_code"},
		{"no website", func(f *Fields) { f.CTAURL = nil }, nil, "cta_url"},
		{"no body", nil, func(s *TemplateSpec) { s.Body = " " }, "template.body"},
		{"no button text", nil, func(s *TemplateSpec) { s.ButtonText = "" }, "template.button_text"},
		{"no language", nil, func(s *TemplateSpec) { s.Language = "" }, "template.language"},
		{"missing example", nil, func(s *TemplateSpec) { s.BodyExamples = nil }, "template.body_examples"},
		{"variables out of order", nil, func(s *TemplateSpec) { s.Body = "Hi {{2}}"; s.BodyExamples = []string{"x", "y"} }, "template.body"},
		{"image without library image", nil, func(s *TemplateSpec) { s.Header = "image" }, "image_asset_id"},
		{"text header with a variable", nil, func(s *TemplateSpec) { s.Header = "text"; s.HeaderText = "Hi {{1}}" }, "template.header_text"},
		{"unknown header", nil, func(s *TemplateSpec) { s.Header = "video" }, "template.header"},
	}
	for _, c := range cases {
		f, sp := validOffer(), validSpec()
		if c.offer != nil {
			c.offer(&f)
		}
		if c.spec != nil {
			c.spec(&sp)
		}
		if got := field(checkSpec(&sp, f)); got != c.field {
			t.Errorf("%s: field %q, want %q", c.name, got, c.field)
		}
	}
}

func TestLTOComponents(t *testing.T) {
	sp := validSpec()
	sp.Header = "image"
	got := ltoComponents(sp, validOffer(), "4::aW")
	want := `[
	  {"type":"HEADER","format":"IMAGE","example":{"header_handle":["4::aW"]}},
	  {"type":"LIMITED_TIME_OFFER","limited_time_offer":{"text":"Winter sale","has_expiration":true}},
	  {"type":"BODY","text":"Hi {{1}}, 25% off everything.","example":{"body_text":[["Ece"]]}},
	  {"type":"BUTTONS","buttons":[{"type":"COPY_CODE","example":"WINTER25"},{"type":"URL","text":"Visit website","url":"https://shop.test/winter"}]}]`
	var a, b any
	_ = json.Unmarshal(got, &a)
	_ = json.Unmarshal([]byte(want), &b)
	ja, _ := json.Marshal(a)
	jb, _ := json.Marshal(b)
	if string(ja) != string(jb) {
		t.Fatalf("components:\n%s\nwant\n%s", ja, jb)
	}
	// Meta's own checks accept it.
	if err := channels.ValidateComponents("MARKETING", "POSITIONAL", got); err != nil {
		t.Fatalf("invalid: %v", err)
	}
	// Without a coupon there is no copy code button.
	f := validOffer()
	f.CouponCode = nil
	sp.Header = "none"
	if s := string(ltoComponents(sp, f, "")); strings.Contains(s, "COPY_CODE") || strings.Contains(s, "HEADER") {
		t.Fatalf("unexpected: %s", s)
	}
}

// refusing makes CreateWithTemplate stop before the database: it records
// what reached it.
type refusing struct {
	created []channels.TemplateInput
	samples int
	// deptErr answers CheckDepartments, checked is what it was asked.
	deptErr error
	checked []uuid.UUID
}

func (r *refusing) CheckDepartments(_ context.Context, ids []uuid.UUID) error {
	r.checked = ids
	return r.deptErr
}

func (r *refusing) OpenToDepartments(context.Context, uuid.UUID, []uuid.UUID) error {
	return errors.New("no template was created")
}

func (r *refusing) TemplateAccount(context.Context, *uuid.UUID) (uuid.UUID, error) {
	return uuid.New(), nil
}

func (r *refusing) CreateTemplate(_ context.Context, in channels.TemplateInput) (db.MessageTemplate, error) {
	r.created = append(r.created, in)
	return db.MessageTemplate{}, apperr.Validation("name", "Meta refused it.")
}

func (r *refusing) Sample(context.Context, uuid.UUID, uuid.UUID) (string, error) {
	r.samples++
	return "h", nil
}

func TestCreateWithTemplateChecksFirst(t *testing.T) {
	r := &refusing{}
	s := &Service{now: time.Now, tpl: r}
	// An invalid offer never reaches Meta.
	f := validOffer()
	f.Title = "A very long winter sale"
	if _, _, err := s.CreateWithTemplate(context.Background(), f, validSpec(), true, nil); field(err) != "title" {
		t.Fatalf("err %v", err)
	}
	if len(r.created) != 0 || r.samples != 0 {
		t.Fatal("an invalid offer reached Meta")
	}
	// A valid one is submitted with a generated name, and Meta's refusal
	// of the name is reported on template.name.
	_, _, err := s.CreateWithTemplate(context.Background(), validOffer(), validSpec(), true, nil)
	if field(err) != "template.name" {
		t.Fatalf("err %v", err)
	}
	if len(r.created) != 1 || !strings.HasPrefix(r.created[0].Name, "offer_winter_sale_") || r.created[0].Category != "MARKETING" {
		t.Fatalf("created %+v", r.created)
	}
	if r.checked != nil {
		t.Fatal("departments checked though none were chosen")
	}
	// Departments are checked before Meta gets the template; a wrong one is
	// reported on template.department_ids, a missing right as it is.
	sp := validSpec()
	sp.DepartmentIDs = []uuid.UUID{uuid.New()}
	r.deptErr = apperr.Validation("department_ids", "Choose active departments.")
	if _, _, err := s.CreateWithTemplate(context.Background(), validOffer(), sp, true, nil); field(err) != "template.department_ids" {
		t.Fatalf("err %v", err)
	}
	r.deptErr = apperr.Forbidden("FORBIDDEN", "No.")
	if _, _, err := s.CreateWithTemplate(context.Background(), validOffer(), sp, true, nil); !errors.Is(err, r.deptErr) {
		t.Fatalf("err %v", err)
	}
	if len(r.created) != 1 {
		t.Fatal("a template with refused departments reached Meta")
	}
	// template_id and template together are refused.
	f = validOffer()
	id := uuid.New()
	f.TemplateID = &id
	if _, _, err := s.CreateWithTemplate(context.Background(), f, validSpec(), true, nil); field(err) != "template_id" {
		t.Fatalf("err %v", err)
	}
}
