package messaging

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

func def(category, format, components string) db.MessageTemplate {
	return db.MessageTemplate{ID: uuid.New(), MetaTemplateID: "m1", Name: "t", Language: "tr", Category: category,
		ParameterFormat: format, Components: json.RawMessage(components)}
}

func text(ps ...string) []whatsapp.TemplateParameter {
	out := make([]whatsapp.TemplateParameter, len(ps))
	for i, p := range ps {
		out[i] = whatsapp.TemplateParameter{Type: "text", Text: p}
	}
	return out
}

func TestSnapshotTextButtons(t *testing.T) {
	d := def("UTILITY", "POSITIONAL", `[
		{"type":"HEADER","format":"TEXT","text":"Sipariş {{1}}"},
		{"type":"BODY","text":"Merhaba *{{1}}*,\nkargonuz {{2}} tarihinde gelir."},
		{"type":"FOOTER","text":"Messora"},
		{"type":"BUTTONS","buttons":[
			{"type":"QUICK_REPLY","text":"Tamam"},
			{"type":"URL","text":"Takip","url":"https://shop.example/t/{{1}}"},
			{"type":"URL","text":"Site","url":"https://shop.example"},
			{"type":"PHONE_NUMBER","text":"Ara","phone_number":"+905551112233"}]}]`)
	sent := &whatsapp.Template{Name: "t", Components: []whatsapp.TemplateComponent{
		{Type: "header", Parameters: text("42")},
		{Type: "body", Parameters: text("Ali", "1 Aralık")},
		{Type: "button", SubType: "quick_reply", Index: "0", Parameters: []whatsapp.TemplateParameter{{Type: "payload", Payload: "ok"}}},
		{Type: "button", SubType: "url", Index: "1", Parameters: text("ABC")},
	}}
	s := BuildTemplateSnapshot(d, sent, SnapshotSent)
	if s.Header.Text.Text != "Sipariş 42" || s.Header.Text.Params["1"] != "42" {
		t.Fatalf("header %+v", s.Header.Text)
	}
	if s.Body.Text != "Merhaba *Ali*,\nkargonuz 1 Aralık tarihinde gelir." || s.Body.RawText == s.Body.Text || s.Body.Params["2"] != "1 Aralık" {
		t.Fatalf("body %+v", s.Body)
	}
	if s.Footer != "Messora" || len(s.Buttons) != 4 {
		t.Fatalf("footer/buttons %+v", s)
	}
	want := []SnapshotButton{{Type: "QUICK_REPLY", Text: "Tamam", Payload: "ok"}, {Type: "URL", Text: "Takip", URL: "https://shop.example/t/ABC"},
		{Type: "URL", Text: "Site", URL: "https://shop.example"}, {Type: "PHONE_NUMBER", Text: "Ara", PhoneNumber: "+905551112233"}}
	for i, b := range want {
		if s.Buttons[i] != b {
			t.Errorf("button %d = %+v, want %+v", i, s.Buttons[i], b)
		}
	}
	if s.MissingParams || s.Source != SnapshotSent || s.Name != "t" || s.TemplateID == nil {
		t.Fatalf("meta %+v", s)
	}
	if got := s.Summary(); got != "Sipariş 42" {
		t.Fatalf("summary %q", got)
	}
}

func TestSnapshotNamedAndSummary(t *testing.T) {
	d := def("MARKETING", "NAMED", `[{"type":"BODY","text":"\n*Hi* {{first_name}}!\nSecond line"}]`)
	sent := &whatsapp.Template{Components: []whatsapp.TemplateComponent{{Type: "body",
		Parameters: []whatsapp.TemplateParameter{{Type: "text", ParameterName: "first_name", Text: "Ayşe"}}}}}
	s := BuildTemplateSnapshot(d, sent, SnapshotSent)
	if s.Body.Params["first_name"] != "Ayşe" {
		t.Fatalf("params %+v", s.Body.Params)
	}
	if got := s.Summary(); got != "Hi Ayşe!" {
		t.Fatalf("summary %q", got)
	}
}

func TestSnapshotMediaCarouselOffer(t *testing.T) {
	d := def("MARKETING", "POSITIONAL", `[
		{"type":"HEADER","format":"IMAGE"},
		{"type":"LIMITED_TIME_OFFER","limited_time_offer":{"text":"Son gün","has_expiration":true}},
		{"type":"BODY","text":"İndirim {{1}}"},
		{"type":"BUTTONS","buttons":[{"type":"COPY_CODE","example":"SAMPLE"},{"type":"URL","text":"Al","url":"https://s.example/{{1}}"}]},
		{"type":"CAROUSEL","cards":[
			{"components":[{"type":"HEADER","format":"IMAGE"},{"type":"BODY","text":"Kart {{1}}"},
				{"type":"BUTTONS","buttons":[{"type":"QUICK_REPLY","text":"Seç"}]}]},
			{"components":[{"type":"HEADER","format":"VIDEO"},{"type":"BODY","text":"İkinci"}]}]}]`)
	sent := &whatsapp.Template{Components: []whatsapp.TemplateComponent{
		{Type: "header", Parameters: []whatsapp.TemplateParameter{{Type: "image", Image: &whatsapp.Media{ID: "media-1"}}}},
		{Type: "body", Parameters: text("%20")},
		{Type: "limited_time_offer", Parameters: []whatsapp.TemplateParameter{{Type: "limited_time_offer",
			LimitedTimeOffer: &whatsapp.LimitedTimeOffer{ExpirationTimeMS: 1900000000000}}}},
		{Type: "button", SubType: "copy_code", Index: "0", Parameters: []whatsapp.TemplateParameter{{Type: "coupon_code", CouponCode: "SALE10"}}},
		{Type: "button", SubType: "url", Index: "1", Parameters: text("x")},
		{Type: "carousel", Cards: []whatsapp.TemplateCard{
			{CardIndex: 0, Components: []whatsapp.TemplateComponent{
				{Type: "header", Parameters: []whatsapp.TemplateParameter{{Type: "image", Image: &whatsapp.Media{ID: "card-1"}}}},
				{Type: "body", Parameters: text("A")},
				{Type: "button", SubType: "quick_reply", Index: "0", Parameters: []whatsapp.TemplateParameter{{Type: "payload", Payload: "pick-a"}}}}},
			{CardIndex: 1, Components: []whatsapp.TemplateComponent{
				{Type: "header", Parameters: []whatsapp.TemplateParameter{{Type: "video", Video: &whatsapp.Media{Link: "https://v.example/a.mp4"}}}}}},
		}},
	}}
	s := BuildTemplateSnapshot(d, sent, SnapshotSent)
	if s.Header.Format != "IMAGE" || s.Header.Media.ID != "media-1" {
		t.Fatalf("header %+v", s.Header)
	}
	if s.LimitedTimeOffer == nil || !s.LimitedTimeOffer.HasExpiration || s.LimitedTimeOffer.ExpirationTimeMS != 1900000000000 || s.LimitedTimeOffer.Text != "Son gün" {
		t.Fatalf("offer %+v", s.LimitedTimeOffer)
	}
	if s.Buttons[0].Code != "SALE10" || s.Buttons[1].URL != "https://s.example/x" {
		t.Fatalf("buttons %+v", s.Buttons)
	}
	if len(s.Cards) != 2 || s.Cards[0].Header.Media.ID != "card-1" || s.Cards[0].Body.Text != "Kart A" ||
		s.Cards[0].Buttons[0].Payload != "pick-a" || s.Cards[1].Header.Media.Link != "https://v.example/a.mp4" {
		t.Fatalf("cards %+v", s.Cards)
	}
	ids := s.MediaIDs()
	if len(ids) != 2 || ids[0].ID != "media-1" || ids[1].ID != "card-1" {
		t.Fatalf("media ids %+v", ids)
	}
}

func TestSnapshotLibraryAsset(t *testing.T) {
	d := def("MARKETING", "POSITIONAL", `[
		{"type":"HEADER","format":"IMAGE"},
		{"type":"BODY","text":"Yeni sezon"},
		{"type":"CAROUSEL","cards":[{"components":[{"type":"HEADER","format":"DOCUMENT"},{"type":"BODY","text":"Katalog"}]}]}]`)
	img, doc := uuid.NewString(), uuid.NewString()
	sent := &whatsapp.Template{Components: []whatsapp.TemplateComponent{
		{Type: "header", Parameters: []whatsapp.TemplateParameter{{Type: "image", Image: &whatsapp.Media{AssetID: img}}}},
		{Type: "carousel", Cards: []whatsapp.TemplateCard{{CardIndex: 0, Components: []whatsapp.TemplateComponent{
			{Type: "header", Parameters: []whatsapp.TemplateParameter{{Type: "document",
				Document: &whatsapp.Media{AssetID: doc, Filename: "katalog-2026.pdf"}}}}}}}},
	}}
	s := BuildTemplateSnapshot(d, sent, SnapshotSent)
	asked := map[string]int{}
	s.SetAssets(func(id string) (AssetInfo, bool) {
		asked[id]++
		switch id {
		case img:
			return AssetInfo{MimeType: "image/jpeg", Filename: "kampanya.jpg"}, true
		case doc:
			return AssetInfo{MimeType: "application/pdf", Filename: "catalogue.pdf"}, true
		}
		return AssetInfo{}, false
	})
	if m := s.Header.Media; m == nil || m.AssetID != img || m.MimeType != "image/jpeg" || m.Filename != "kampanya.jpg" || m.ID != "" || m.Link != "" {
		t.Fatalf("header %+v", s.Header.Media)
	}
	// The name sent with the document wins over the library's.
	if m := s.Cards[0].Header.Media; m == nil || m.AssetID != doc || m.MimeType != "application/pdf" || m.Filename != "katalog-2026.pdf" {
		t.Fatalf("card %+v", s.Cards[0].Header.Media)
	}
	if asked[img] != 1 || asked[doc] != 1 {
		t.Fatalf("lookups %v", asked)
	}
	// Library headers have no Meta media id to download.
	if ids := s.MediaIDs(); len(ids) != 0 {
		t.Fatalf("media ids %+v", ids)
	}
	raw, _ := json.Marshal(s)
	back := ParseTemplateSnapshot(raw)
	if back == nil || back.Header.Media.AssetID != img {
		t.Fatalf("round trip %s", raw)
	}

	// An unknown file keeps only its id; a direct upload is untouched.
	s = BuildTemplateSnapshot(d, sent, SnapshotSent)
	s.SetAssets(func(string) (AssetInfo, bool) { return AssetInfo{}, false })
	if m := s.Header.Media; m.AssetID != img || m.MimeType != "" || m.Filename != "" {
		t.Fatalf("unknown %+v", m)
	}
	direct := &whatsapp.Template{Components: []whatsapp.TemplateComponent{
		{Type: "header", Parameters: []whatsapp.TemplateParameter{{Type: "image", Image: &whatsapp.Media{ID: "media-1"}}}}}}
	s = BuildTemplateSnapshot(d, direct, SnapshotSent)
	s.SetAssets(func(string) (AssetInfo, bool) { t.Fatal("looked up a direct upload"); return AssetInfo{}, false })
	if m := s.Header.Media; m.ID != "media-1" || m.AssetID != "" {
		t.Fatalf("direct %+v", m)
	}
}

func TestSnapshotAuthentication(t *testing.T) {
	d := def("AUTHENTICATION", "POSITIONAL", `[
		{"type":"BODY","text":"*{{1}}* is your verification code.","add_security_recommendation":true},
		{"type":"FOOTER","text":"This code expires in 5 minutes.","code_expiration_minutes":5},
		{"type":"BUTTONS","buttons":[{"type":"URL","text":"Copy code","url":"https://www.whatsapp.com/otp/code/?otp_type=COPY_CODE&code=otp{{1}}"}]}]`)
	sent := &whatsapp.Template{Components: []whatsapp.TemplateComponent{
		{Type: "body", Parameters: text("482913")},
		{Type: "button", SubType: "url", Index: "0", Parameters: text("482913")},
	}}
	s := BuildTemplateSnapshot(d, sent, SnapshotSent)
	if s.Authentication == nil || s.Authentication.Code != "482913" || !s.Authentication.SecurityRecommendation || s.Authentication.CodeExpirationMinutes != 5 {
		t.Fatalf("auth %+v", s.Authentication)
	}
	if b := s.Buttons[0]; b.Type != "OTP" || b.Code != "482913" || b.URL != "" {
		t.Fatalf("otp button %+v", b)
	}
	if got := s.Summary(); got != "482913 is your verification code." {
		t.Fatalf("summary %q", got)
	}
}

func TestSnapshotReconstructedMissingParams(t *testing.T) {
	d := def("UTILITY", "POSITIONAL", `[{"type":"BODY","text":"Merhaba {{1}}, {{2}}"}]`)
	s := BuildTemplateSnapshot(d, &whatsapp.Template{Components: []whatsapp.TemplateComponent{{Type: "body", Parameters: text("Ali")}}}, SnapshotReconstructed)
	if !s.MissingParams || s.Body.Text != "Merhaba Ali, {{2}}" {
		t.Fatalf("snapshot %+v %+v", s, s.Body)
	}
	none := BuildTemplateSnapshot(d, nil, SnapshotReconstructed)
	if !none.MissingParams || none.Body.Text != "Merhaba {{1}}, {{2}}" || none.Body.Params != nil {
		t.Fatalf("no params %+v", none.Body)
	}
	m := MissingTemplateSnapshot("gone", "en")
	if m.Source != SnapshotMissing || m.Summary() != "gone" {
		t.Fatalf("missing %+v", m)
	}
}

func TestTemplateTextAndParse(t *testing.T) {
	s := BuildTemplateSnapshot(def("UTILITY", "POSITIONAL", `[{"type":"BODY","text":"Hi {{1}}"},{"type":"BUTTONS","buttons":[{"type":"QUICK_REPLY","text":"Yes"}]}]`),
		&whatsapp.Template{Components: []whatsapp.TemplateComponent{{Type: "body", Parameters: text("Ali")}}}, SnapshotSent)
	raw, _ := json.Marshal(s)
	if got := TemplateText(db.Message{Body: "Hi Ali", TemplateSnapshot: raw}); got != "Hi Ali\nButtons: Yes" {
		t.Fatalf("text %q", got)
	}
	if ParseTemplateSnapshot(nil) != nil || ParseTemplateSnapshot([]byte("{}")) != nil {
		t.Fatal("empty snapshots must not parse")
	}
	payload, _ := json.Marshal(whatsapp.Message{Type: "template", Template: &whatsapp.Template{Name: "x", Language: whatsapp.TemplateLanguage{Code: "tr"}}})
	if st := SentTemplate(payload); st == nil || st.Name != "x" {
		t.Fatalf("sent %+v", st)
	}
}
