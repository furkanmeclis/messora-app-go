package statuspage

import (
	"strconv"
	"strings"
	"time"
)

// texts is the page copy in one language.
type texts struct {
	lang            string
	Heading         string
	Overall         map[string]string
	State           map[string]string
	IncidentStatus  map[string]string
	Checking        string
	StaleNote       string
	ActiveIncidents string
	Maintenance     string
	Components      string
	UptimeLabel     string
	MeasuredOne     string
	MeasuredMany    string
	DaysAgo         string
	Today           string
	Past            string
	NoPast          string
	Affected        string
	Updated         string
	Panel           string
	Website         string
	Feed            string
	NoData          string
	Legend          string
	months          []string
}

var trTexts = texts{
	lang:    "tr",
	Heading: "Sistem durumu",
	Overall: map[string]string{
		"operational":    "Tüm sistemler çalışıyor",
		"degraded":       "Bazı hizmetlerde yavaşlık var",
		"partial_outage": "Bazı hizmetlerde kesinti var",
		"major_outage":   "Büyük çaplı kesinti",
		"maintenance":    "Planlı bakım sürüyor",
	},
	State: map[string]string{
		"operational": "Çalışıyor", "degraded": "Yavaşlık", "partial_outage": "Kısmi kesinti",
		"major_outage": "Kesinti", "maintenance": "Bakım", "no_data": "Veri yok",
	},
	IncidentStatus: map[string]string{
		"investigating": "İnceleniyor", "identified": "Neden bulundu", "monitoring": "İzleniyor", "resolved": "Çözüldü",
		"scheduled": "Planlandı", "in_progress": "Sürüyor", "completed": "Tamamlandı",
	},
	Checking:        "Durum bilgisi kontrol ediliyor…",
	StaleNote:       "Durum bilgisi şu anda güncellenemiyor; son bilinen durum gösteriliyor.",
	ActiveIncidents: "Süren olaylar",
	Maintenance:     "Planlı bakımlar",
	Components:      "Hizmetler",
	UptimeLabel:     "erişilebilirlik",
	MeasuredOne:     "(1 günlük ölçüm)",
	MeasuredMany:    "({n} günlük ölçüm)",
	DaysAgo:         "90 gün önce",
	Today:           "Bugün",
	Past:            "Geçmiş olaylar",
	NoPast:          "Son 90 günde olay yok.",
	Affected:        "Etkilenen",
	Updated:         "Son güncelleme",
	Panel:           "Panele git",
	Website:         "messora.tech",
	Feed:            "Atom akışı",
	NoData:          "veri yok",
	Legend:          "Son 90 gün",
	months:          []string{"Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"},
}

var enTexts = texts{
	lang:    "en",
	Heading: "System status",
	Overall: map[string]string{
		"operational":    "All systems operational",
		"degraded":       "Some services are slow",
		"partial_outage": "Some services are down",
		"major_outage":   "Major outage",
		"maintenance":    "Scheduled maintenance in progress",
	},
	State: map[string]string{
		"operational": "Operational", "degraded": "Degraded", "partial_outage": "Partial outage",
		"major_outage": "Major outage", "maintenance": "Maintenance", "no_data": "No data",
	},
	IncidentStatus: map[string]string{
		"investigating": "Investigating", "identified": "Identified", "monitoring": "Monitoring", "resolved": "Resolved",
		"scheduled": "Scheduled", "in_progress": "In progress", "completed": "Completed",
	},
	Checking:        "Checking the status…",
	StaleNote:       "The status could not be refreshed; showing the last known state.",
	ActiveIncidents: "Ongoing incidents",
	Maintenance:     "Scheduled maintenance",
	Components:      "Services",
	UptimeLabel:     "uptime",
	MeasuredOne:     "(1 day measured)",
	MeasuredMany:    "({n} days measured)",
	DaysAgo:         "90 days ago",
	Today:           "Today",
	Past:            "Past incidents",
	NoPast:          "No incidents in the last 90 days.",
	Affected:        "Affected",
	Updated:         "Last updated",
	Panel:           "Open the panel",
	Website:         "messora.tech",
	Feed:            "Atom feed",
	NoData:          "no data",
	Legend:          "Last 90 days",
	months:          []string{"January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"},
}

func textsFor(lang string) texts {
	if lang == "tr" {
		return trTexts
	}
	return enTexts
}

// istanbul is the time zone dates are shown in (Messora's customers are in
// Türkiye); UTC when the zone database is missing.
var istanbul = func() *time.Location {
	if l, err := time.LoadLocation("Europe/Istanbul"); err == nil {
		return l
	}
	return time.FixedZone("UTC+3", 3*3600)
}()

func (t texts) formatDate(d time.Time) string {
	d = d.In(istanbul)
	m := t.months[d.Month()-1]
	if t.lang == "tr" {
		return strconv.Itoa(d.Day()) + " " + m + " " + strconv.Itoa(d.Year())
	}
	return m + " " + strconv.Itoa(d.Day()) + ", " + strconv.Itoa(d.Year())
}

func (t texts) formatTime(d time.Time) string {
	return t.formatDate(d) + " " + d.In(istanbul).Format("15:04") + " (UTC+3)"
}

func (t texts) percent(v float64) string {
	s := strconv.FormatFloat(v, 'f', 2, 64)
	if t.lang == "tr" {
		return "%" + strings.Replace(s, ".", ",", 1)
	}
	return s + "%"
}
