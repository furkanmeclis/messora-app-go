package campaigns

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// Why a campaign did not go on is told in every language of the panel.
func TestResumeWordsInEveryLanguage(t *testing.T) {
	for i, words := range []map[string]string{wordsOfferEnded, wordsOfferEndedDisconnected, wordsNotReached, wordsPlan, wordsSpam, wordsTemplate} {
		for _, lang := range notify.Languages {
			if words[lang] == "" {
				t.Errorf("%d: no %s words", i, lang)
			}
		}
	}
}
