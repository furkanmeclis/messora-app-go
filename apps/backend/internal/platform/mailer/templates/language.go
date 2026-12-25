package templates

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

// format is how one language writes dates, numbers, money and the few words
// the template functions add.
type format struct {
	months [12]string
	// of joins a day, a month and a year ("2 de enero de 2026"); at joins a
	// date and a time.
	of, at string
	// ordinal is what follows the day: of every day ("2. Januar"), or of the
	// first one only when firstOnly is set ("1er janvier").
	ordinal   string
	firstOnly bool
	// Units, singular and plural, and what joins two of them.
	day, hour, minute [2]string
	and               string
	thousands, dec    string
	// groupFrom is the number of digits from which thousands are separated.
	groupFrom int
	// symbolAfter writes "1.250,00 €"; otherwise "€1,250.00".
	symbolAfter    bool
	transfer, card string
	// Credit types, in the plural except in Turkish.
	aiCredits, messageCredits string
}

var formats = map[string]format{
	"tr": { //nolint:gosec // words, not credentials
		months: [12]string{"Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"},
		of:     " ", at: ", ",
		day: [2]string{"gün", "gün"}, hour: [2]string{"saat", "saat"}, minute: [2]string{"dakika", "dakika"}, and: " ",
		thousands: ".", dec: ",", groupFrom: 4, symbolAfter: true,
		transfer: "Havale / EFT", card: "Kredi / banka kartı",
		aiCredits: "AI kredisi", messageCredits: "mesaj kredisi",
	},
	"en": {
		months: [12]string{"January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"},
		of:     " ", at: " at ",
		day: [2]string{"day", "days"}, hour: [2]string{"hour", "hours"}, minute: [2]string{"minute", "minutes"}, and: " and ",
		thousands: ",", dec: ".", groupFrom: 4,
		transfer: "Bank transfer", card: "Card",
		aiCredits: "AI credits", messageCredits: "message credits",
	},
	"de": { //nolint:gosec // words, not credentials
		months: [12]string{"Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"},
		of:     " ", at: " um ", ordinal: ".",
		day: [2]string{"Tag", "Tage"}, hour: [2]string{"Stunde", "Stunden"}, minute: [2]string{"Minute", "Minuten"}, and: " und ",
		thousands: ".", dec: ",", groupFrom: 4, symbolAfter: true,
		transfer: "Überweisung", card: "Karte",
		aiCredits: "KI-Credits", messageCredits: "Nachrichten-Credits",
	},
	"fr": { //nolint:gosec // words, not credentials
		months: [12]string{"janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"},
		of:     " ", at: " à ", ordinal: "er", firstOnly: true,
		day: [2]string{"jour", "jours"}, hour: [2]string{"heure", "heures"}, minute: [2]string{"minute", "minutes"}, and: " et ",
		thousands: "\u00a0", dec: ",", groupFrom: 4, symbolAfter: true,
		transfer: "Virement bancaire", card: "Carte bancaire",
		aiCredits: "crédits IA", messageCredits: "crédits de messages",
	},
	"it": {
		months: [12]string{"gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"},
		of:     " ", at: ", ",
		day: [2]string{"giorno", "giorni"}, hour: [2]string{"ora", "ore"}, minute: [2]string{"minuto", "minuti"}, and: " e ",
		thousands: ".", dec: ",", groupFrom: 4, symbolAfter: true,
		transfer: "Bonifico bancario", card: "Carta",
		aiCredits: "crediti IA", messageCredits: "crediti messaggi",
	},
	"es": { //nolint:gosec // words, not credentials
		months: [12]string{"enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"},
		of:     " de ", at: ", ",
		day: [2]string{"día", "días"}, hour: [2]string{"hora", "horas"}, minute: [2]string{"minuto", "minutos"}, and: " y ",
		thousands: ".", dec: ",", groupFrom: 5, symbolAfter: true,
		transfer: "Transferencia bancaria", card: "Tarjeta",
		aiCredits: "créditos de IA", messageCredits: "créditos de mensajes",
	},
}

// formatOf is the format of a locale or tag (English for an unknown one).
func formatOf(tag string) format { return formats[Locale(tag)] }

func (f format) dayOf(t time.Time) string {
	d := strconv.Itoa(t.Day())
	if f.firstOnly && t.Day() != 1 {
		return d
	}
	return d + f.ordinal
}

func (f format) date(t time.Time) string {
	return f.dayOf(t) + f.of + f.months[t.Month()-1] + f.of + strconv.Itoa(t.Year())
}

// group writes n with the language's thousands separator.
func (f format) group(n int64) string {
	sign := ""
	if n < 0 {
		sign, n = "-", -n
	}
	s := strconv.FormatInt(n, 10)
	if len(s) < f.groupFrom {
		return sign + s
	}
	var b strings.Builder
	for i, r := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteString(f.thousands)
		}
		b.WriteRune(r)
	}
	return sign + b.String()
}

var currencySymbols = map[string]string{"TRY": "₺", "USD": "$", "EUR": "€", "GBP": "£"}

// money: "₺1,250.00" in English, "1.250,00 ₺" in the other languages (with
// their separators); unknown codes as "1,250.00 CHF".
func (f format) money(m Money) string {
	minor, sign := m.Minor, ""
	if minor < 0 {
		sign, minor = "-", -minor
	}
	amount := sign + f.group(minor/100) + f.dec + fmt.Sprintf("%02d", minor%100)
	sym, ok := currencySymbols[m.Currency]
	switch {
	case !ok:
		return amount + " " + m.Currency
	case f.symbolAfter:
		return amount + " " + sym
	default:
		return sym + amount
	}
}

// FormatMoney writes m as the e-mails do in lang, for texts outside the
// templates (notifications).
func FormatMoney(m Money, lang string) string { return formatOf(lang).money(m) }

// FormatDate writes the day of t as the e-mails do in lang ("2. Januar 2026").
func FormatDate(t time.Time, lang string) string { return formatOf(lang).date(t) }
