package billing

import (
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// The payment notifications are written in every language of the panel,
// each sentence with its values.
func TestPaymentTextsInEveryLanguage(t *testing.T) {
	for _, lang := range notify.Languages {
		w := paymentTexts[lang]
		for text, verbs := range map[string]int{w.due: 3, w.renew: 1, w.failed: 3, w.next: 1, w.last: 0} {
			if text == "" || strings.Count(text, "%s") != verbs {
				t.Errorf("%s: %q", lang, text)
			}
		}
	}
}
