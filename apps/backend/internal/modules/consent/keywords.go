package consent

import (
	"strings"
	"unicode"
)

// Keyword kinds.
const (
	KindStop    = "stop"    // an exact stop word: opted out of marketing at once
	KindRequest = "request" // a phrase asking to stop: opt-out requested, an agent confirms
	KindResume  = "resume"  // an exact resubscribe word
)

// Keywords are the company's lists. Stop and resume words match the whole
// message; request phrases match anywhere in it (on word boundaries).
// The usual ways of asking to stop count besides them (requests.go).
type Keywords struct {
	Stop    []string `json:"stop"`
	Request []string `json:"request"`
	Resume  []string `json:"resume"`
}

// DefaultKeywords is the initial Turkish and English list.
func DefaultKeywords() Keywords {
	return Keywords{
		Stop: []string{"İPTAL", "STOP", "DUR", "ABONELİKTEN ÇIK", "UNSUBSCRIBE"},
		Request: []string{"mesaj istemiyorum", "bana tekrar yazmayın", "artık mesaj almak istemiyorum",
			"abonelikten çıkmak istiyorum", "stop sending me messages", "do not message me"},
		Resume: []string{"BAŞLAT", "START", "ABONE OL"},
	}
}

// DefaultKeywordsFor is the initial list of a company working in locale:
// its own words and the international ones. Turkish and English companies
// start with the shared list.
func DefaultKeywordsFor(locale string) Keywords {
	english := []string{"stop sending me messages", "do not message me"}
	switch locale {
	case "de":
		return Keywords{
			Stop:    []string{"STOPP", "STOP", "ABMELDEN", "ABBESTELLEN", "UNSUBSCRIBE"},
			Request: append([]string{"keine Nachrichten mehr", "keine Werbung mehr", "nicht mehr anschreiben", "möchte mich abmelden"}, english...),
			Resume:  []string{"START", "ANMELDEN"},
		}
	case "fr":
		return Keywords{
			Stop:    []string{"STOP", "ARRÊT", "DÉSABONNER", "SE DÉSABONNER", "UNSUBSCRIBE"},
			Request: append([]string{"plus recevoir de messages", "plus de publicité", "ne m’écrivez plus", "je veux me désabonner"}, english...),
			Resume:  []string{"START", "S’ABONNER"},
		}
	case "it":
		return Keywords{
			Stop:    []string{"STOP", "DISISCRIVIMI", "CANCELLAMI", "UNSUBSCRIBE"},
			Request: append([]string{"non voglio più messaggi", "non scrivetemi più", "niente pubblicità", "voglio disiscrivermi"}, english...),
			Resume:  []string{"START", "ISCRIVIMI"},
		}
	case "es":
		return Keywords{
			Stop:    []string{"STOP", "BAJA", "DARME DE BAJA", "UNSUBSCRIBE"},
			Request: append([]string{"no quiero más mensajes", "no me escriban más", "no quiero publicidad", "quiero darme de baja"}, english...),
			Resume:  []string{"START", "ALTA"},
		}
	}
	return DefaultKeywords()
}

// maxPhraseMessage bounds the messages scanned for request phrases: a long
// message quoting a phrase is not an opt-out request.
const maxPhraseMessage = 300

// fold maps letters to a case- and accent-insensitive form. Turkish has a
// dotted and a dotless i in both cases (İ i, I ı); people type either, so
// all four become "i". Turkish letters with marks lose them (ç→c, ğ→g,
// ö→o, ş→s, ü→u) because customers often type without them; so do the
// accented letters of the other panel languages.
var fold = map[rune]rune{
	'İ': 'i', 'I': 'i', 'ı': 'i', 'i': 'i',
	'Ç': 'c', 'ç': 'c', 'Ğ': 'g', 'ğ': 'g', 'Ö': 'o', 'ö': 'o', 'Ş': 's', 'ş': 's', 'Ü': 'u', 'ü': 'u',
	'Â': 'a', 'â': 'a', 'Î': 'i', 'î': 'i', 'Û': 'u', 'û': 'u',
	'Á': 'a', 'á': 'a', 'À': 'a', 'à': 'a', 'Ä': 'a', 'ä': 'a',
	'É': 'e', 'é': 'e', 'È': 'e', 'è': 'e', 'Ê': 'e', 'ê': 'e', 'Ë': 'e', 'ë': 'e',
	'Í': 'i', 'í': 'i', 'Ì': 'i', 'ì': 'i', 'Ï': 'i', 'ï': 'i',
	'Ó': 'o', 'ó': 'o', 'Ò': 'o', 'ò': 'o', 'Ô': 'o', 'ô': 'o',
	'Ú': 'u', 'ú': 'u', 'Ù': 'u', 'ù': 'u', 'Ñ': 'n', 'ñ': 'n',
}

// Normalize folds case and Turkish letters, turns punctuation and symbols
// into spaces, and collapses whitespace: "  İptal!!! " → "iptal".
func Normalize(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	space := true // drop leading spaces
	for _, r := range s {
		if f, ok := fold[r]; ok {
			r = f
		} else if unicode.IsLetter(r) || unicode.IsDigit(r) {
			r = unicode.ToLower(r)
		} else if unicode.Is(unicode.Mn, r) {
			continue // a combining mark (decomposed input): İ written as I + U+0307
		} else {
			r = ' '
		}
		if r == ' ' {
			if space {
				continue
			}
			space = true
		} else {
			space = false
		}
		b.WriteRune(r)
	}
	return strings.TrimRight(b.String(), " ")
}

// Match classifies an inbound text: a stop word, a resubscribe word, a
// request phrase, or "" for none. Exact words win over phrases.
func (k Keywords) Match(text string) string {
	n := Normalize(text)
	if n == "" {
		return ""
	}
	for _, w := range k.Stop {
		if Normalize(w) == n {
			return KindStop
		}
	}
	for _, w := range k.Resume {
		if Normalize(w) == n {
			return KindResume
		}
	}
	if len(n) > maxPhraseMessage {
		return ""
	}
	padded := " " + n + " "
	for _, p := range k.Request {
		if p = Normalize(p); p != "" && strings.Contains(padded, " "+p+" ") {
			return KindRequest
		}
	}
	if asksToStop(n) {
		return KindRequest
	}
	return ""
}
