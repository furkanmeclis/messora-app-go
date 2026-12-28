package campaigns

import (
	_ "embed"
	"encoding/json"
	"math"
	"strconv"
	"strings"
	"time"
)

// The words of the comparison files in the panel's six languages. The panel
// and the app say the same things in the same words.
//
//go:embed compare_texts.json
var compareTextsJSON []byte

var compareTexts = func() map[string]map[string]string {
	var t map[string]map[string]string
	if err := json.Unmarshal(compareTextsJSON, &t); err != nil {
		panic("campaigns: compare_texts.json: " + err.Error())
	}
	return t
}()

// compareLang writes texts, numbers and times the way a member reads them.
type compareLang struct {
	code                   string
	zone                   *time.Location
	dateFormat, timeFormat string
}

func (l compareLang) has(key string) bool { _, ok := compareTexts[l.code][key]; return ok }

// t is the text key with its {name} parts filled from name, value pairs.
func (l compareLang) t(key string, pairs ...string) string {
	s, ok := compareTexts[l.code][key]
	if !ok {
		if s, ok = compareTexts["en"][key]; !ok {
			return key
		}
	}
	for i := 0; i+1 < len(pairs); i += 2 {
		s = strings.ReplaceAll(s, "{"+pairs[i]+"}", pairs[i+1])
	}
	return s
}

// or is the text key, or s when there is none (a status or class that was
// added later).
func (l compareLang) or(key, s string) string {
	if l.has(key) {
		return l.t(key)
	}
	return s
}

func (l compareLang) marks() (group, decimal string) {
	switch l.code {
	case "en":
		return ",", "."
	case "fr":
		return "\u00a0", ","
	}
	return ".", ","
}

func (l compareLang) num(v int64) string {
	group, _ := l.marks()
	s := strconv.FormatInt(v, 10)
	digits := strings.TrimPrefix(s, "-")
	if l.code == "es" && len(digits) == 4 {
		return s // Spanish groups from five digits on
	}
	var b strings.Builder
	for i, r := range digits {
		if i > 0 && (len(digits)-i)%3 == 0 {
			b.WriteString(group)
		}
		b.WriteRune(r)
	}
	if v < 0 {
		return "-" + b.String()
	}
	return b.String()
}

// dec writes v with at least low and at most high decimals.
func (l compareLang) dec(v float64, low, high int) string {
	s := strconv.FormatFloat(math.Abs(v), 'f', high, 64)
	whole, frac, _ := strings.Cut(s, ".")
	for len(frac) > low && strings.HasSuffix(frac, "0") {
		frac = frac[:len(frac)-1]
	}
	n, _ := strconv.ParseInt(whole, 10, 64)
	out := l.num(n)
	if frac != "" {
		_, d := l.marks()
		out += d + frac
	}
	if v < 0 {
		return "-" + out
	}
	return out
}

// pct is a share: %21,7 in Turkish, 21.7% in English, 21,7 % in German.
func (l compareLang) pct(v *float64) string {
	if v == nil {
		return "—"
	}
	s := l.dec(*v*100, 0, 1)
	switch l.code {
	case "tr":
		return "%" + s
	case "en", "it":
		return s + "%"
	}
	return s + "\u00a0%"
}

func (l compareLang) money(v *float64, currency string) string {
	if v == nil {
		return "—"
	}
	high := 2
	if math.Abs(*v) < 1 {
		high = 4 // a message costs a few cents
	}
	return strings.TrimSpace(l.dec(*v, 2, high) + "\u00a0" + currency)
}

// minutes is a length of time in its two largest units: 3 sa 20 dk.
func (l compareLang) minutes(v *float64) string {
	if v == nil {
		return "—"
	}
	m := int64(math.Round(*v))
	u := func(key string, n int64) string { return l.t(key, "n", l.num(n)) }
	two := func(a, b string, n, m int64) string {
		if m == 0 {
			return u(a, n)
		}
		return u(a, n) + " " + u(b, m)
	}
	switch {
	case m < 60:
		return u("u_min", m)
	case m < 48*60:
		return two("u_hour", "u_min", m/60, m%60)
	}
	return two("u_day", "u_hour", m/1440, m%1440/60)
}

var shortMonths = map[string][]string{
	"tr": {"Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"},
	"en": {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"},
	"de": {"Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."},
	"fr": {"janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."},
	"it": {"gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"},
	"es": {"ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"},
}

// date is the day in the workspace's date format.
func (l compareLang) date(t time.Time) string {
	t = t.In(l.zone)
	switch l.dateFormat {
	case "dd/MM/yyyy":
		return t.Format("02/01/2006")
	case "MM/dd/yyyy":
		return t.Format("01/02/2006")
	case "yyyy-MM-dd":
		return t.Format(time.DateOnly)
	case "d MMM yyyy":
		return strconv.Itoa(t.Day()) + " " + shortMonths[l.code][t.Month()-1] + " " + strconv.Itoa(t.Year())
	}
	return t.Format("02.01.2006")
}

func (l compareLang) at(t *time.Time) string {
	if t == nil {
		return "—"
	}
	if l.timeFormat == "12h" {
		return l.date(*t) + " " + t.In(l.zone).Format("3:04 PM")
	}
	return l.date(*t) + " " + t.In(l.zone).Format("15:04")
}

// excelDate is the cell format of a moment.
func (l compareLang) excelDate() string {
	d := map[string]string{"dd/MM/yyyy": `dd\/mm\/yyyy`, "MM/dd/yyyy": `mm\/dd\/yyyy`, "yyyy-MM-dd": "yyyy-mm-dd", "d MMM yyyy": "d mmm yyyy"}[l.dateFormat]
	if d == "" {
		d = "dd.mm.yyyy"
	}
	if l.timeFormat == "12h" {
		return d + " h:mm AM/PM"
	}
	return d + " hh:mm"
}
