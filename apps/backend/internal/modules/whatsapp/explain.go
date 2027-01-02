package whatsapp

import (
	_ "embed"
	"encoding/json"
	"errors"
	"strings"
)

// metaErrorsJSON is the shared table of packages/meta-texts/errors.json
// (copied here by `make meta-texts`; a test fails when the copy drifts).
//
//go:embed metaerrors.json
var metaErrorsJSON []byte

type text struct {
	Title string `json:"title"`
	What  string `json:"what"`
	Fix   string `json:"fix"`
	Where string `json:"where"`
}

type tableEntry struct {
	Key      string `json:"key"`
	Code     *int   `json:"code"`
	Subcode  *int   `json:"subcode"`
	Step     string `json:"step"`
	FieldKey string `json:"field_key"`
	TR       text   `json:"tr"`
	EN       text   `json:"en"`
	// The other languages of the panel; an entry without them is read in
	// English there.
	DE *text `json:"de"`
	FR *text `json:"fr"`
	IT *text `json:"it"`
	ES *text `json:"es"`
}

// texts are the entry's texts by language.
func (e tableEntry) texts() map[string]text {
	out := map[string]text{"tr": e.TR, "en": e.EN}
	for lang, tx := range map[string]*text{"de": e.DE, "fr": e.FR, "it": e.IT, "es": e.ES} {
		if tx != nil {
			out[lang] = *tx
		}
	}
	return out
}

type tableFile struct {
	Entries []tableEntry `json:"entries"`
	Generic struct {
		TR text `json:"tr"`
		EN text `json:"en"`
	} `json:"generic"`
}

var table = func() tableFile {
	var t tableFile
	if err := json.Unmarshal(metaErrorsJSON, &t); err != nil {
		panic("whatsapp: metaerrors.json: " + err.Error())
	}
	return t
}()

// Explanation says, in the business owner's words, what a Meta error means
// and what to fix. Title, What, Fix and Field hold one text per language
// ("tr" and "en" always, "de", "fr", "it" and "es" where the table has them);
// Raw and TraceID are Meta's own words and fbtrace_id, kept for the "Details"
// disclosure and for support.
type Explanation struct {
	Code, Subcode int
	// Key names the table entry ("token_expired"); "unknown" when the
	// error is not in the table.
	Key                     string
	Title, What, Fix, Field map[string]string
	// FieldKey is the form field to highlight ("access_token", "waba_id"),
	// empty when the fix is on a Meta screen.
	FieldKey string
	Raw      string
	TraceID  string
}

// Localized is an Explanation in one language.
type Localized struct {
	Code, Subcode           int
	Key                     string
	Title, What, Fix, Field string
	FieldKey                string
	Raw, TraceID            string
}

// In returns the explanation in lang, or in English when it has no text in it.
func (e Explanation) In(lang string) Localized {
	if _, ok := e.Title[lang]; !ok {
		lang = "en"
	}
	return Localized{Code: e.Code, Subcode: e.Subcode, Key: e.Key,
		Title: e.Title[lang], What: e.What[lang], Fix: e.Fix[lang], Field: e.Field[lang],
		FieldKey: e.FieldKey, Raw: e.Raw, TraceID: e.TraceID}
}

// LangOf picks the language of an Accept-Language header: one of the panel's
// six (Turkish also when the header is missing), or English.
func LangOf(acceptLanguage string) string {
	first := strings.ToLower(strings.TrimSpace(acceptLanguage))
	if i := strings.IndexAny(first, ",;"); i >= 0 {
		first = strings.TrimSpace(first[:i])
	}
	if first == "" || first == "*" {
		return "tr"
	}
	if i := strings.IndexAny(first, "-_"); i >= 0 {
		first = first[:i]
	}
	switch first {
	case "tr", "de", "fr", "it", "es":
		return first
	}
	return "en"
}

// StepTemplateEdit explains a refused edit of a template: Meta's code for it
// (100) says only that something about the request is not accepted.
const StepTemplateEdit = "template_edit"

func intIs(p *int, v int) bool { return p != nil && *p == v }

func find(code, subcode int, step string) (tableEntry, bool) {
	// The 200-299 family are all permission errors; the table keeps 200.
	if code > 200 && code <= 299 {
		code = 200
	}
	// A step with its own text beats the generic codes (0 and 100 say
	// little about which step failed).
	if step != "" && (code == 0 || code == 100) {
		for _, e := range table.Entries {
			if e.Step == step {
				return e, true
			}
		}
	}
	if code != 0 || subcode != 0 {
		for _, e := range table.Entries {
			if intIs(e.Code, code) && intIs(e.Subcode, subcode) {
				return e, true
			}
		}
	}
	for _, e := range table.Entries {
		if intIs(e.Code, code) && e.Subcode == nil {
			return e, true
		}
	}
	if step != "" {
		for _, e := range table.Entries {
			if e.Step == step {
				return e, true
			}
		}
	}
	return tableEntry{}, false
}

// Explain explains err (a Graph API error, possibly wrapped, or anything
// else) in plain language. It matches the Graph code with its subcode
// first, then the code alone, then step (an onboarding step code such as
// "waba_not_granted", or StepTemplateEdit). What is not in the table gets a
// general text, with Meta's own words and fbtrace_id kept in Raw and TraceID.
func Explain(err error, step string) Explanation {
	var api *APIError
	if errors.As(err, &api) {
		raw := api.Data.Details
		if raw == "" {
			raw = api.UserMsg
		}
		if raw == "" {
			raw = api.Message
		}
		return explain(api.Code, api.Subcode, step, raw, api.FBTraceID, !api.NoCode)
	}
	// Internal error text is never passed on: Raw stays empty.
	return explain(0, 0, step, "", "", false)
}

// ExplainParts is Explain for an error that was stored as its parts.
func ExplainParts(code, subcode int, step, raw, traceID string) Explanation {
	return explain(code, subcode, step, raw, traceID, code != 0 || subcode != 0)
}

func explain(code, subcode int, step, raw, trace string, fromAPI bool) Explanation {
	x := Explanation{Code: code, Subcode: subcode, Raw: raw, TraceID: trace}
	lookupCode := code
	if !fromAPI {
		lookupCode, subcode = -1, 0 // no Graph code: only the step can match
	}
	e, ok := find(lookupCode, subcode, step)
	if !ok {
		x.Key = "unknown"
		x.Title = map[string]string{"tr": table.Generic.TR.Title, "en": table.Generic.EN.Title}
		x.What = map[string]string{"tr": table.Generic.TR.What, "en": table.Generic.EN.What}
		x.Fix = map[string]string{"tr": table.Generic.TR.Fix, "en": table.Generic.EN.Fix}
		x.Field = map[string]string{"tr": table.Generic.TR.Where, "en": table.Generic.EN.Where}
		return x
	}
	x.Key, x.FieldKey = e.Key, e.FieldKey
	x.Title, x.What, x.Fix, x.Field = map[string]string{}, map[string]string{}, map[string]string{}, map[string]string{}
	for lang, tx := range e.texts() {
		x.Title[lang], x.What[lang], x.Fix[lang], x.Field[lang] = tx.Title, tx.What, tx.Fix, tx.Where
	}
	return x
}
