package whatsapp

import (
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
)

func apiErr(code, sub int, msg, trace string) error {
	return &SendError{Outcome: Permanent, API: &APIError{HTTPStatus: 400, Code: code, Subcode: sub, Message: msg, FBTraceID: trace}, Err: &APIError{Code: code, Subcode: sub, Message: msg, FBTraceID: trace}}
}

func TestExplainKnownCodes(t *testing.T) {
	cases := []struct {
		name     string
		code     int
		sub      int
		key      string
		fieldKey string
	}{
		{"expired", 190, 463, "token_expired", "access_token"},
		{"invalidated", 190, 460, "token_invalidated", "access_token"},
		{"token generic", 190, 0, "token_invalid", "access_token"},
		{"token other subcode falls back to code", 190, 999, "token_invalid", "access_token"},
		{"auth", 0, 0, "auth_failed", "access_token"},
		{"permission", 10, 0, "permission_denied", "access_token"},
		{"invalid parameter", 100, 33, "invalid_parameter", "waba_id"},
		{"permission range", 200, 0, "permission_missing", "access_token"},
		{"blocked", 368, 0, "account_blocked", ""},
		{"locked number", 131031, 0, "number_restricted", ""},
		{"not registered", 131045, 0, "number_not_registered", ""},
		{"not registered 133010", 133010, 0, "number_not_registered_133010", ""},
		{"already shared with a partner", 2655093, 0, "already_shared_with_partner", ""},
		{"history declined", 2593109, 0, "history_declined", ""},
		{"inbound placeholder", 131060, 0, "inbound_unsupported", ""},
		{"bsuid not allowed", 131062, 0, "recipient_id_not_allowed", ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			x := Explain(apiErr(c.code, c.sub, "raw meta text", "AbC123"), "")
			if x.Key != c.key {
				t.Fatalf("key = %q, want %q", x.Key, c.key)
			}
			if x.FieldKey != c.fieldKey {
				t.Errorf("field key = %q, want %q", x.FieldKey, c.fieldKey)
			}
			if x.Code != c.code {
				t.Errorf("code = %d", x.Code)
			}
			for _, lang := range []string{"tr", "en"} {
				l := x.In(lang)
				if l.Title == "" || l.What == "" || l.Fix == "" || l.Field == "" {
					t.Errorf("%s text incomplete: %+v", lang, l)
				}
			}
			if x.In("tr").Title == x.In("en").Title {
				t.Errorf("TR and EN titles are the same: %q", x.In("en").Title)
			}
			if x.Raw != "raw meta text" || x.TraceID != "AbC123" {
				t.Errorf("raw/trace lost: %q %q", x.Raw, x.TraceID)
			}
		})
	}
}

func TestExplainSpecificSubcodeBeatsCode(t *testing.T) {
	a := Explain(apiErr(190, 463, "", ""), "")
	b := Explain(apiErr(190, 0, "", ""), "")
	if a.Key == b.Key {
		t.Fatalf("190/463 and 190 share %q", a.Key)
	}
}

func TestExplainUnknownKeepsRawAndTrace(t *testing.T) {
	x := Explain(apiErr(999999, 7, "Something Meta wrote", "TRACE-1"), "")
	if x.Key != "unknown" {
		t.Fatalf("key = %q", x.Key)
	}
	if x.Raw != "Something Meta wrote" || x.TraceID != "TRACE-1" || x.Code != 999999 || x.Subcode != 7 {
		t.Fatalf("lost data: %+v", x)
	}
	if l := x.In("tr"); l.Title == "" || l.Fix == "" {
		t.Fatalf("generic text missing: %+v", l)
	}
	if x.In("tr").Title == x.In("en").Title {
		t.Fatal("generic text is not translated")
	}
}

func TestExplainPrefersErrorDataDetails(t *testing.T) {
	e := &APIError{Code: 999999, Message: "short", FBTraceID: "T"}
	e.Data.Details = "the longer details"
	if x := Explain(e, ""); x.Raw != "the longer details" {
		t.Fatalf("raw = %q", x.Raw)
	}
}

func TestExplainStepAndNonAPIErrors(t *testing.T) {
	x := Explain(errors.New("boom"), "waba_not_granted")
	if x.Key != "step_waba_not_granted" {
		t.Fatalf("key = %q", x.Key)
	}
	if x.Raw != "" {
		t.Errorf("internal error text leaked: %q", x.Raw)
	}
	// A Graph code outranks the step; a step is used when the code is unknown.
	if got := Explain(apiErr(190, 463, "", ""), "token_check_failed").Key; got != "token_expired" {
		t.Errorf("code should win, got %q", got)
	}
	if got := Explain(apiErr(999999, 0, "m", ""), "register_failed").Key; got != "step_register_failed" {
		t.Errorf("step fallback, got %q", got)
	}
	if got := Explain(nil, "").Key; got != "unknown" {
		t.Errorf("nil error key = %q", got)
	}
}

func TestExplainStepBeatsGenericCodes(t *testing.T) {
	for _, c := range []int{0, 100} {
		x := Explain(apiErr(c, 0, "m", "T"), "register_failed")
		if x.Key != "step_register_failed" || x.FieldKey != "" {
			t.Errorf("code %d: key %q field %q", c, x.Key, x.FieldKey)
		}
		if x.Raw != "m" || x.TraceID != "T" {
			t.Errorf("code %d lost Meta's words: %+v", c, x)
		}
	}
	// Without a step the generic code still explains itself.
	if got := Explain(apiErr(100, 0, "m", ""), "").Key; got != "invalid_parameter" {
		t.Errorf("no step: %q", got)
	}
}

func TestExplainWrapped(t *testing.T) {
	err := fmt.Errorf("check token: %w", apiErr(368, 0, "m", ""))
	if got := Explain(err, "").Key; got != "account_blocked" {
		t.Fatalf("key = %q", got)
	}
}

func TestExplainLang(t *testing.T) {
	for in, want := range map[string]string{
		"":                        "tr",
		"tr-TR,tr;q=0.9,en;q=0.8": "tr",
		"en-US,en;q=0.9":          "en",
		"de-DE":                   "de",
		"fr":                      "fr",
		"it-IT,en;q=0.5":          "it",
		"es_MX":                   "es",
		"pt-BR":                   "en",
		"*":                       "tr",
		"tr_TR":                   "tr",
	} {
		if got := LangOf(in); got != want {
			t.Errorf("LangOf(%q) = %q, want %q", in, got, want)
		}
	}
}

// A refused edit has its own explanation in the panel's six languages, and
// keeps Meta's words for people. Others are read in English where the table
// has no text.
func TestExplainTemplateEdit(t *testing.T) {
	x := Explain(&APIError{Code: 100, Message: "Invalid parameter", UserMsg: "The template cannot be changed.", FBTraceID: "T"}, StepTemplateEdit)
	if x.Key != "template_edit_refused" || x.FieldKey != "" || x.Raw != "The template cannot be changed." {
		t.Fatalf("explanation: %+v", x)
	}
	titles := map[string]bool{}
	for _, lang := range []string{"tr", "en", "de", "fr", "it", "es"} {
		l := x.In(LangOf(lang))
		if l.Title == "" || l.What == "" || l.Fix == "" || l.Field == "" {
			t.Errorf("%s text incomplete: %+v", lang, l)
		}
		titles[l.Title] = true
	}
	if len(titles) != 6 {
		t.Errorf("%d titles in six languages", len(titles))
	}
	if y := Explain(apiErr(190, 463, "", ""), ""); y.In("de") != y.In("en") || y.In("de").Title == "" {
		t.Errorf("no English where German is missing: %+v", y.In("de"))
	}
}

// The embedded copy must be the shared table of packages/meta-texts.
func TestMetaErrorsCopyMatchesSource(t *testing.T) {
	src, err := os.ReadFile("../../../../../packages/meta-texts/errors.json")
	if err != nil {
		t.Skipf("shared table not reachable: %v", err)
	}
	if string(src) != string(metaErrorsJSON) {
		t.Fatal("whatsapp/metaerrors.json differs from packages/meta-texts/errors.json; run make meta-texts")
	}
}

func TestExplainTextsHavePlainLanguage(t *testing.T) {
	for _, e := range table.Entries {
		for lang, tx := range e.texts() {
			if tx.Title == "" || tx.What == "" || tx.Fix == "" || tx.Where == "" {
				t.Errorf("%s/%s incomplete", e.Key, lang)
			}
			if strings.Contains(tx.Title+tx.What+tx.Fix, "fbtrace") && e.Key != "unknown" {
				t.Errorf("%s/%s leaks a trace term", e.Key, lang)
			}
		}
	}
}
