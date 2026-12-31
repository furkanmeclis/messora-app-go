package memory

import (
	"regexp"
	"slices"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

// personal is what points to a person or an account: an e-mail address, a
// link, a long number (phone, order, identity, card) and an IBAN.
var personal = regexp.MustCompile(`(?i)[^\s@]+@[^\s@]+|https?://\S+|\+?\d(?:[\s().-]{0,3}\d){6,}|\b[a-z]{2}\d{2}(?: ?[a-z0-9]{4}){3,}`)

// sensitive start the words of what is never kept, folded, in the six
// languages: secrets, health, belief, origin, politics, sexuality. One with a
// space is a phrase.
//
//nolint:misspell // words of six languages
var sensitive = []string{
	// Secrets.
	"parola", "sifre", "password", "passwort", "kennwort", "contrasena", "mot de passe", "passcode", "pin kod", "pin code", "cvv", "cvc", "api key", "api anahtar",
	"kredi kart", "credit card", "kreditkart", "tarjeta de credito", "carte de credit", "carte bancaire", "carta di credito", "iban",
	"kimlik no", "kimlik numara", "tc kimlik", "passport", "pasaport", "reisepass", "pasaporte", "passeport", "passaporto",
	// Health.
	"hastalig", "hastayim", "hastaligi", "teshis", "tedavi", "ilac", "kanser", "diyabet", "seker hasta", "hamile", "gebe", "engelli", "depresyon", "psikolog", "psikiyatr", "ameliyat",
	"illness", "disease", "diagnos", "cancer", "diabet", "pregnan", "disabilit", "medication", "depressi", "psychiatr", "therapy", "surgery",
	"krankheit", "schwanger", "behinder", "krebs", "medikament", "therapie",
	"enfermedad", "embaraz", "discapacidad", "medicamento", "terapia",
	"maladie", "enceinte", "handicap", "medicament", "depression",
	"malattia", "incinta", "tumore", "farmaco",
	// Belief, origin, politics, sexuality.
	"musluman", "alevi", "sunni", "hristiyan", "yahudi", "ateist", "dini inanc", "mezheb", "etnik", "siyasi", "sendika", "escinsel", "cinsel",
	"muslim", "christian", "jewish", "atheist", "religio", "ethnic", "political", "trade union", "homosexual", "sexual",
	"christ", "judisch", "ethnisch", "politisch", "gewerkschaft", "sexuell",
	"musulman", "cristian", "judio", "etnico", "politic", "sindicato", "chretien", "juif", "ethnique", "syndicat", "sexuel", "ebreo", "sindacato", "sessual",
}

// Sensitive reports whether a text holds something that is never kept.
func Sensitive(text string) bool {
	if personal.MatchString(text) {
		return true
	}
	words := " " + strings.Join(fold.Words(text), " ") + " "
	return slices.ContainsFunc(sensitive, func(w string) bool { return strings.Contains(words, " "+w) })
}
