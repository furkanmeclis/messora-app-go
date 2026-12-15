package messaging

import (
	"strings"
	"testing"
)

// A contact's phone cannot be typed in, so no refusal may ask for it.
func TestUnaddressableTextsAreActionable(t *testing.T) {
	for reason, want := range map[string]string{
		ReasonAuthenticationNeedsPhone: "another type of template",
		ReasonNoWhatsAppID:             "the number they wrote to",
	} {
		msg := unaddressableErr(reason).Message
		if strings.Contains(msg, "Add ") || !strings.Contains(msg, want) {
			t.Errorf("%s: %s", reason, msg)
		}
	}
}
