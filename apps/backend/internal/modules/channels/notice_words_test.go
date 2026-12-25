package channels

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// The notifications' own sentences exist in every language of the panel.
func TestNoticeWordsInEveryLanguage(t *testing.T) {
	sets := map[string]map[string]string{"chats": syncChats, "contacts": syncContacts, "both": syncBoth, "off": numberOff, "on": numberOn}
	for reason := range disconnectTexts {
		sets[reason] = noticeReasons[reason]
	}
	for name, words := range sets {
		for _, lang := range notify.Languages {
			if words[lang] == "" {
				t.Errorf("%s: no %s words", name, lang)
			}
		}
	}
}
