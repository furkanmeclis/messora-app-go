package ai

import (
	"encoding/json"
	"strings"
	"testing"
)

func reviewJSON(t *testing.T, changes map[string]any) []byte {
	t.Helper()
	m := map[string]any{"applicable": true, "topic": "price", "helped": "partly", "helped_reason": "The delivery price is not answered.",
		"tone": "fits", "tone_reason": "Clear and polite.", "facts": "contradicts", "facts_reason": "The passage names another price.",
		"facts_refs": []string{"k1"}, "suggestion": "Name the delivery price."}
	for k, v := range changes {
		m[k] = v
	}
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

var oneSource = []ReviewSource{{Ref: "k1", Title: "Prices", Text: "Delivery is 50."}}

func TestReviewNeedsASourceForFacts(t *testing.T) {
	r, used, err := DecodeAnswerReview(reviewJSON(t, nil), oneSource)
	if err != nil || r.Facts != FactsContradict || len(used) != 1 {
		t.Fatalf("with its source: %+v %v %v", r, used, err)
	}
	for name, c := range map[string]struct {
		change  map[string]any
		sources []ReviewSource
	}{
		"no source at all":  {nil, nil},
		"no ref":            {map[string]any{"facts_refs": []string{}}, oneSource},
		"an invented ref":   {map[string]any{"facts_refs": []string{"k9"}}, oneSource},
		"agrees without":    {map[string]any{"facts": "agrees"}, nil},
		"no reason":         {map[string]any{"facts_reason": " "}, oneSource},
		"a word of its own": {map[string]any{"facts": "wrong"}, oneSource},
	} {
		r, used, err := DecodeAnswerReview(reviewJSON(t, c.change), c.sources)
		if err != nil || r.Facts != ReviewUnknown || r.FactsReason != "" || len(used) != 0 || r.Helped != HelpedPartly {
			t.Errorf("%s: %+v %v %v", name, r, used, err)
		}
	}
	// Without a source the model is not even asked.
	req := AnswerReviewRequest(AnswerReviewInput{Language: "Turkish"})
	if props := req.Output.Schema["properties"].(map[string]any); props["facts"] != nil {
		t.Fatal("the schema asks for facts without a source")
	}
	req = AnswerReviewRequest(AnswerReviewInput{Language: "Turkish", Sources: oneSource})
	if props := req.Output.Schema["properties"].(map[string]any); props["facts"] == nil {
		t.Fatal("the schema has no facts with a source")
	}
}

func TestReviewHoldsNoRating(t *testing.T) {
	for _, text := range []string{"I give it 4/5.", "85/100", "★★★★", "10 üzerinden 7", "3 stars", "3 yıldız", "Puan: 8", "Score = 9", "8 out of 10"} {
		if _, _, err := DecodeAnswerReview(reviewJSON(t, map[string]any{"helped_reason": text}), oneSource); !UnusableAnswer(err) {
			t.Errorf("%q passed", text)
		}
		if _, _, err := DecodeAnswerReview(reviewJSON(t, map[string]any{"suggestion": text}), oneSource); !UnusableAnswer(err) {
			t.Errorf("suggestion %q passed", text)
		}
	}
	for _, text := range []string{"The price of 500 is missing.", "24 saat içinde teslim sorusu açık kaldı.", "Puan kazanma koşulu yazılmamış."} {
		if _, _, err := DecodeAnswerReview(reviewJSON(t, map[string]any{"helped_reason": text}), oneSource); err != nil {
			t.Errorf("%q: %v", text, err)
		}
	}
	// Neither do the schema and the kinds of words it allows.
	raw, _ := json.Marshal(AnswerReviewRequest(AnswerReviewInput{Sources: oneSource}).Output.Schema)
	for _, w := range []string{"score", "rating", "rank", "sentiment", "emotion", "number", "integer"} {
		if strings.Contains(string(raw), w) {
			t.Errorf("the schema holds %q", w)
		}
	}
}

func TestReviewWithoutAnythingToSay(t *testing.T) {
	for _, c := range []map[string]any{{"applicable": false},
		{"helped": "unknown", "tone": "unknown", "facts": "unknown"}, {"helped_reason": "", "tone_reason": "", "facts_reason": ""}} {
		if r, _, err := DecodeAnswerReview(reviewJSON(t, c), oneSource); err != nil || r.Applicable {
			t.Errorf("%v: %+v %v", c, r, err)
		}
	}
	if r, _, _ := DecodeAnswerReview(reviewJSON(t, map[string]any{"topic": "weather"}), nil); r.Topic != "other" {
		t.Errorf("topic %q", r.Topic)
	}
	if _, _, err := DecodeAnswerReview([]byte("no"), nil); !UnusableAnswer(err) {
		t.Error("not JSON")
	}
}
