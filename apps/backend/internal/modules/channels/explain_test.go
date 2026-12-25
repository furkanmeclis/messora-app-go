package channels

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

func TestMetaStepErrorKeepsWhatMetaSaid(t *testing.T) {
	se := metaStepError("register_failed", &whatsapp.APIError{Code: 2655093, Message: "already shared", FBTraceID: "TR1"})
	if se.meta == nil || se.meta.Code != 2655093 || se.meta.TraceID != "TR1" {
		t.Fatalf("meta = %+v", se.meta)
	}
	b, _ := json.Marshal(se.meta)
	x := onboardingExplanation(&se.code, b, "tr-TR")
	if x.Key != "already_shared_with_partner" || x.TraceId != "TR1" || x.Raw != "already shared" {
		t.Fatalf("explanation = %+v", x)
	}
	if !strings.Contains(x.Title, "iş ortağı") {
		t.Errorf("not Turkish: %q", x.Title)
	}
	if en := onboardingExplanation(&se.code, b, "en-US"); !strings.Contains(en.Title, "partner") {
		t.Errorf("not English: %q", en.Title)
	}
}

func TestOnboardingExplanationWithoutMetaUsesStep(t *testing.T) {
	code := "waba_not_granted"
	x := onboardingExplanation(&code, nil, "")
	if x.Key != "step_waba_not_granted" {
		t.Fatalf("key = %q", x.Key)
	}
	internal := "internal"
	if x := onboardingExplanation(&internal, nil, ""); x.Key != "unknown" || x.Raw != "" {
		t.Fatalf("internal = %+v", x)
	}
}

func TestMetaFailureResponseCarriesExplanation(t *testing.T) {
	err := metaFailure(&whatsapp.APIError{Code: 190, Subcode: 463, Message: "Session has expired", FBTraceID: "FB9"})
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/", nil)
	req.Header.Set("Accept-Language", "tr")
	httpx.WriteError(rec, req, err, nil)
	var body struct {
		Error struct {
			Code        string `json:"code"`
			Explanation struct {
				Key      string `json:"key"`
				Title    string `json:"title"`
				FieldKey string `json:"field_key"`
				TraceID  string `json:"trace_id"`
				Raw      string `json:"raw"`
			} `json:"explanation"`
		} `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	x := body.Error.Explanation
	if rec.Code != http.StatusBadGateway || body.Error.Code != "META_API_ERROR" {
		t.Fatalf("status %d code %s", rec.Code, body.Error.Code)
	}
	if x.Key != "token_expired" || x.FieldKey != "access_token" || x.TraceID != "FB9" || x.Raw != "Session has expired" || x.Title != "Erişim anahtarınızın süresi dolmuş" {
		t.Fatalf("explanation = %+v", x)
	}
}

func TestTokenProblemExplainsOnAccessTokenField(t *testing.T) {
	err := asValidation(&tokenProblem{msg: "The access token lacks the permission x.", code: 200})
	rec := httptest.NewRecorder()
	httpx.WriteError(rec, httptest.NewRequest(http.MethodPost, "/", nil), err, nil)
	if !strings.Contains(rec.Body.String(), `"key":"permission_missing"`) || rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("%d %s", rec.Code, rec.Body.String())
	}
}

func TestAttentionReasonIsPlainInTheReadersLanguage(t *testing.T) {
	a := Attention{Reason: "The access token has expired. Replace the access token under Channels (a System User token never expires).",
		API: &whatsapp.APIError{Code: 190, Subcode: 463}}
	if got := AttentionReason("tr", a); !strings.Contains(got, "süresi dolmuş") || strings.Contains(got, "access token") {
		t.Errorf("tr: %q", got)
	}
	if got := AttentionReason("de", a); !strings.Contains(got, "abgelaufen") {
		t.Errorf("de: %q", got)
	}
	// Meta's own text has no translation: the English explanation.
	if got := AttentionReason("de", Attention{Reason: "Something Meta wrote", API: a.API}); !strings.Contains(got, "expired") {
		t.Errorf("de falls back to English: %q", got)
	}
	if got := AttentionReason("en", Attention{Reason: "plain"}); got != "plain" {
		t.Errorf("no API error keeps the reason: %q", got)
	}
}
