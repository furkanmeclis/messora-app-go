package channels

import (
	"encoding/json"
	"errors"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// metaFault is what Meta answered when something failed, stored with a
// failed onboarding (meta_onboardings.error_meta) so the explanation can be
// built in the reader's language on every read.
type metaFault struct {
	Code    int    `json:"code"`
	Subcode int    `json:"subcode"`
	TraceID string `json:"trace_id"`
	Raw     string `json:"raw"`
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}

// explanationAPI renders an explanation for the API, in the language of an
// Accept-Language header.
func explanationAPI(x whatsapp.Explanation, acceptLanguage string) *api.MetaErrorExplanation {
	l := x.In(whatsapp.LangOf(acceptLanguage))
	return &api.MetaErrorExplanation{Key: l.Key, Title: l.Title, What: l.What, Fix: l.Fix, Field: l.Field, FieldKey: l.FieldKey,
		Code: l.Code, Subcode: l.Subcode, Raw: l.Raw, TraceId: l.TraceID}
}

// onboardingExplanation explains a failed onboarding: Meta's answer when
// the step failed at Meta, else the step's own code.
func onboardingExplanation(errorCode *string, errorMessage *string, meta []byte, acceptLanguage string) *api.MetaErrorExplanation {
	step, raw := "", ""
	if errorCode != nil {
		step = *errorCode
	}
	if errorMessage != nil {
		raw = *errorMessage
	}
	var f metaFault
	if len(meta) > 0 && json.Unmarshal(meta, &f) == nil {
		return explanationAPI(whatsapp.ExplainParts(f.Code, f.Subcode, step, f.Raw, f.TraceID), acceptLanguage)
	}
	return explanationAPI(whatsapp.ExplainParts(0, 0, step, raw, ""), acceptLanguage)
}

// explainMeta explains err when it is a refusal from Meta's API (nil for
// anything else: a network error has nothing to explain).
func explainMeta(err error) *whatsapp.Explanation {
	var api *whatsapp.APIError
	if !errors.As(err, &api) {
		return nil
	}
	x := whatsapp.Explain(api, "")
	return &x
}
