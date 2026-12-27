package statuspage

import (
	"math"
	"strconv"
	"strings"
	"time"
)

// Langs are the page's languages, in the order of the language menu.
// Turkish lives at the root, every other language under /<code>, as on the
// website.
var Langs = []string{"tr", "en", "de", "fr", "it", "es"}

// texts is the page copy in one language.
type texts struct {
	lang string
	// Name is the language's own name, OGLocale its Open Graph locale.
	Name, OGLocale string
	// SearchTitle and Description are what a search result shows. They speak
	// of the live tool; the website's /status page is the one written for
	// the search "Messora status".
	SearchTitle, Description string
	Heading                  string
	Overall                  map[string]string
	State                    map[string]string
	IncidentStatus           map[string]string
	// names are the services' names by component key. Turkish and English
	// come from the API; a key without a name here shows the API's English.
	names map[string]string

	Skip, Language               string
	Checking, CheckingNote       string
	Unavailable, UnavailableNote string
	StaleNote                    string
	Affected, Started            string
	Checked, LastKnown           string
	ActiveIncidents, Maintenance string
	Components, MeasuredSince    string
	UptimeLabel                  string
	MeasuredOne, MeasuredMany    string
	DaysAgo, Today, Legend       string
	NoData, NotMeasured          string
	NotableDays                  string
	Past, NoPast, NoHistory      string
	AllUpdates                   string
	OtherLanguage                string
	Follow, FollowText, Feed     string
	Help, HelpText, Contact      string
	About, Panel, Zone           string
	months                       []string
}

//nolint:misspell // words of six languages
var catalogue = map[string]texts{
	"tr": {
		lang: "tr", Name: "Türkçe", OGLocale: "tr_TR",
		SearchTitle: "Canlı hizmet durumu ve 90 günlük erişilebilirlik",
		Description: "Panel, API, webhook, anlık güncelleme, e-posta ve web sitesinin şu anki durumu, son 90 günün erişilebilirliği, süren olaylar ve planlı bakımlar.",
		Heading:     "Sistem durumu",
		Overall: map[string]string{
			"operational":    "Tüm sistemler çalışıyor",
			"degraded":       "Bazı hizmetlerde yavaşlık var",
			"partial_outage": "Bazı hizmetlerde kesinti var",
			"major_outage":   "Büyük çaplı kesinti",
			"maintenance":    "Planlı bakım sürüyor",
		},
		State: map[string]string{
			"operational": "Çalışıyor", "degraded": "Yavaşlık", "partial_outage": "Kısmi kesinti",
			"major_outage": "Kesinti", "maintenance": "Bakım",
		},
		IncidentStatus: map[string]string{
			"investigating": "İnceleniyor", "identified": "Neden bulundu", "monitoring": "İzleniyor", "resolved": "Çözüldü",
			"scheduled": "Planlandı", "in_progress": "Sürüyor", "completed": "Tamamlandı",
		},
		Skip: "İçeriğe geç", Language: "Dil",
		Checking:        "Durum bilgisi kontrol ediliyor",
		CheckingNote:    "İlk ölçüm sonuçları birkaç saniye içinde burada görünür. Sayfa kendini yeniler.",
		Unavailable:     "Durum bilgisi alınamıyor",
		UnavailableNote: "Hizmetlerin durumunu şu anda okuyamıyoruz; bu nedenle çalışıp çalışmadıklarını da söyleyemiyoruz. Sayfa kendini yeniler.",
		StaleNote:       "Durum bilgisi şu anda güncellenemiyor. Messora API’sine ulaşılamadığı için Panel ve API kesintide gösteriliyor; diğer hizmetler son bilinen durumlarıyla listeleniyor.",
		Affected:        "Etkilenen hizmetler",
		Started:         "Başlangıç",
		Checked:         "Son kontrol",
		LastKnown:       "Son bilinen durum",
		ActiveIncidents: "Süren olaylar",
		Maintenance:     "Planlı bakımlar",
		Components:      "Hizmetler",
		MeasuredSince:   "Ölçüm başlangıcı",
		UptimeLabel:     "erişilebilirlik",
		MeasuredOne:     "1 günlük ölçüm",
		MeasuredMany:    "{n} günlük ölçüm",
		DaysAgo:         "90 gün önce",
		Today:           "Bugün",
		Legend:          "Son 90 gün",
		NoData:          "ölçüm yok",
		NotMeasured:     "Ölçüm yok",
		NotableDays:     "Dikkat çeken günler",
		Past:            "Geçmiş olaylar",
		NoPast:          "Son 90 günde yayımlanan bir olay yok.",
		NoHistory:       "Geçmiş kayıtlar şu anda okunamıyor.",
		AllUpdates:      "Tüm güncellemeler",
		Follow:          "Olayları takip edin",
		FollowText:      "Atom akışını akış okuyucunuza ekleyin; yeni olaylar, bakımlar ve güncellemeleri orada görünür.",
		Feed:            "Atom akışı",
		Help:            "Sorun sizde sürüyor mu?",
		HelpText:        "Burada görünmeyen bir sorun yaşıyorsanız panelden destek talebi açın. Panele giremiyorsanız iletişim formunda “Teknik destek” konusunu seçin.",
		Contact:         "İletişim formu",
		About:           "Hizmetler neleri kapsar?",
		Panel:           "Panele git",
		Zone:            "Saatler Türkiye saatiyledir (UTC+3).",
		months:          []string{"Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"},
	},
	"en": {
		lang: "en", Name: "English", OGLocale: "en_GB",
		SearchTitle: "Live service state and 90-day uptime",
		Description: "The current state of the panel, API, webhooks, realtime updates, e-mail and website, their uptime over the last 90 days, open incidents and maintenance.",
		Heading:     "System status",
		Overall: map[string]string{
			"operational":    "All systems operational",
			"degraded":       "Some services are slow",
			"partial_outage": "Some services are down",
			"major_outage":   "Major outage",
			"maintenance":    "Scheduled maintenance in progress",
		},
		State: map[string]string{
			"operational": "Operational", "degraded": "Slow", "partial_outage": "Partial outage",
			"major_outage": "Outage", "maintenance": "Maintenance",
		},
		IncidentStatus: map[string]string{
			"investigating": "Investigating", "identified": "Identified", "monitoring": "Monitoring", "resolved": "Resolved",
			"scheduled": "Scheduled", "in_progress": "In progress", "completed": "Completed",
		},
		Skip: "Skip to content", Language: "Language",
		Checking:        "Checking the status",
		CheckingNote:    "The first results appear here within a few seconds. The page refreshes itself.",
		Unavailable:     "The status cannot be read",
		UnavailableNote: "We cannot read the state of the services right now, so we cannot say whether they work either. The page refreshes itself.",
		StaleNote:       "The status could not be refreshed. Messora’s API cannot be reached, so the panel and the API are shown as down; the other services are listed with their last known state.",
		Affected:        "Affected services",
		Started:         "Started",
		Checked:         "Last checked",
		LastKnown:       "Last known state",
		ActiveIncidents: "Ongoing incidents",
		Maintenance:     "Scheduled maintenance",
		Components:      "Services",
		MeasuredSince:   "Measurements began",
		UptimeLabel:     "uptime",
		MeasuredOne:     "1 day measured",
		MeasuredMany:    "{n} days measured",
		DaysAgo:         "90 days ago",
		Today:           "Today",
		Legend:          "Last 90 days",
		NoData:          "not measured",
		NotMeasured:     "Not measured",
		NotableDays:     "Notable days",
		Past:            "Past incidents",
		NoPast:          "No incidents were published in the last 90 days.",
		NoHistory:       "Past records cannot be read right now.",
		AllUpdates:      "All updates",
		Follow:          "Follow incidents",
		FollowText:      "Add the Atom feed to your feed reader to see new incidents, maintenance and their updates there.",
		Feed:            "Atom feed",
		Help:            "Still seeing a problem?",
		HelpText:        "If your problem is not listed here, open a support ticket in the panel. If you cannot sign in, choose “Technical support” in the contact form.",
		Contact:         "Contact form",
		About:           "What each service covers",
		Panel:           "Open the panel",
		Zone:            "Times are in Turkish time (UTC+3).",
		months:          []string{"January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"},
	},
	"de": {
		lang: "de", Name: "Deutsch", OGLocale: "de_DE",
		SearchTitle: "Aktueller Dienststatus und Verfügbarkeit",
		Description: "Der aktuelle Zustand von Panel, API, Webhooks, Echtzeit-Updates, E-Mail und Website, die Verfügbarkeit der letzten 90 Tage, laufende Störungen und Wartungen.",
		Heading:     "Systemstatus",
		Overall: map[string]string{
			"operational":    "Alle Systeme funktionieren",
			"degraded":       "Einige Dienste reagieren langsam",
			"partial_outage": "Einige Dienste sind gestört",
			"major_outage":   "Schwere Störung",
			"maintenance":    "Geplante Wartung läuft",
		},
		State: map[string]string{
			"operational": "In Betrieb", "degraded": "Verlangsamt", "partial_outage": "Teilausfall",
			"major_outage": "Ausfall", "maintenance": "Wartung",
		},
		IncidentStatus: map[string]string{
			"investigating": "Wird untersucht", "identified": "Ursache gefunden", "monitoring": "Wird beobachtet", "resolved": "Behoben",
			"scheduled": "Geplant", "in_progress": "Läuft", "completed": "Abgeschlossen",
		},
		names: map[string]string{"app": "Panel", "api": "API", "webhooks": "Webhooks (Meta)", "realtime": "Echtzeit-Updates", "email": "E-Mail", "website": "Website"},
		Skip:  "Zum Inhalt", Language: "Sprache",
		Checking:        "Status wird geprüft",
		CheckingNote:    "Die ersten Ergebnisse erscheinen hier in wenigen Sekunden. Die Seite lädt sich selbst neu.",
		Unavailable:     "Status nicht abrufbar",
		UnavailableNote: "Wir können den Zustand der Dienste derzeit nicht abrufen und daher auch nicht sagen, ob sie funktionieren. Die Seite lädt sich selbst neu.",
		StaleNote:       "Der Status konnte nicht aktualisiert werden. Die API von Messora ist nicht erreichbar, deshalb werden Panel und API als ausgefallen angezeigt; die übrigen Dienste stehen mit ihrem letzten bekannten Zustand in der Liste.",
		Affected:        "Betroffene Dienste",
		Started:         "Beginn",
		Checked:         "Zuletzt geprüft",
		LastKnown:       "Letzter bekannter Stand",
		ActiveIncidents: "Laufende Störungen",
		Maintenance:     "Geplante Wartungen",
		Components:      "Dienste",
		MeasuredSince:   "Messbeginn",
		UptimeLabel:     "Verfügbarkeit",
		MeasuredOne:     "1 Tag gemessen",
		MeasuredMany:    "{n} Tage gemessen",
		DaysAgo:         "Vor 90 Tagen",
		Today:           "Heute",
		Legend:          "Letzte 90 Tage",
		NoData:          "nicht gemessen",
		NotMeasured:     "Nicht gemessen",
		NotableDays:     "Auffällige Tage",
		Past:            "Frühere Störungen",
		NoPast:          "In den letzten 90 Tagen wurde keine Störung gemeldet.",
		NoHistory:       "Frühere Einträge sind derzeit nicht abrufbar.",
		AllUpdates:      "Alle Meldungen",
		OtherLanguage:   "Die Meldungen zu Störungen und Wartungen erscheinen auf Türkisch und Englisch.",
		Follow:          "Störungen verfolgen",
		FollowText:      "Fügen Sie den Atom-Feed Ihrem Feedreader hinzu, dann sehen Sie dort neue Störungen, Wartungen und Meldungen dazu.",
		Feed:            "Atom-Feed",
		Help:            "Besteht das Problem weiter?",
		HelpText:        "Wenn Ihr Problem hier nicht aufgeführt ist, stellen Sie im Panel eine Support-Anfrage. Wenn Sie sich nicht anmelden können, wählen Sie im Kontaktformular „Technischer Support“.",
		Contact:         "Kontaktformular",
		About:           "Was die Dienste umfassen",
		Panel:           "Zum Panel",
		Zone:            "Alle Uhrzeiten in türkischer Zeit (UTC+3).",
		months:          []string{"Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"},
	},
	"fr": {
		lang: "fr", Name: "Français", OGLocale: "fr_FR",
		SearchTitle: "État des services en direct et disponibilité",
		Description: "L’état actuel du panneau, de l’API, des webhooks, des mises à jour en temps réel, de l’e-mail et du site web, leur disponibilité sur 90 jours et les incidents.",
		Heading:     "État du système",
		Overall: map[string]string{
			"operational":    "Tous les systèmes fonctionnent",
			"degraded":       "Certains services sont ralentis",
			"partial_outage": "Certains services sont interrompus",
			"major_outage":   "Panne majeure",
			"maintenance":    "Maintenance planifiée en cours",
		},
		State: map[string]string{
			"operational": "Opérationnel", "degraded": "Ralenti", "partial_outage": "Panne partielle",
			"major_outage": "Panne", "maintenance": "Maintenance",
		},
		IncidentStatus: map[string]string{
			"investigating": "En cours d’analyse", "identified": "Cause identifiée", "monitoring": "Sous surveillance", "resolved": "Résolu",
			"scheduled": "Planifiée", "in_progress": "En cours", "completed": "Terminée",
		},
		names: map[string]string{"app": "Panneau", "api": "API", "webhooks": "Webhooks (Meta)", "realtime": "Mises à jour en temps réel", "email": "E-mail", "website": "Site web"},
		Skip:  "Aller au contenu", Language: "Langue",
		Checking:        "Vérification de l’état en cours",
		CheckingNote:    "Les premiers résultats s’affichent ici dans quelques secondes. La page s’actualise d’elle-même.",
		Unavailable:     "État indisponible",
		UnavailableNote: "Nous ne pouvons pas lire l’état des services pour le moment, ni donc dire s’ils fonctionnent. La page s’actualise d’elle-même.",
		StaleNote:       "L’état n’a pas pu être actualisé. L’API de Messora est injoignable : le panneau et l’API sont donc indiqués en panne, et les autres services figurent avec leur dernier état connu.",
		Affected:        "Services concernés",
		Started:         "Début",
		Checked:         "Dernière vérification",
		LastKnown:       "Dernier état connu",
		ActiveIncidents: "Incidents en cours",
		Maintenance:     "Maintenances planifiées",
		Components:      "Services",
		MeasuredSince:   "Début des mesures",
		UptimeLabel:     "disponibilité",
		MeasuredOne:     "1 jour mesuré",
		MeasuredMany:    "{n} jours mesurés",
		DaysAgo:         "Il y a 90 jours",
		Today:           "Aujourd’hui",
		Legend:          "90 derniers jours",
		NoData:          "non mesuré",
		NotMeasured:     "Non mesuré",
		NotableDays:     "Jours à signaler",
		Past:            "Incidents passés",
		NoPast:          "Aucun incident n’a été publié au cours des 90 derniers jours.",
		NoHistory:       "L’historique ne peut pas être lu pour le moment.",
		AllUpdates:      "Toutes les mises à jour",
		OtherLanguage:   "Les annonces d’incidents et de maintenances sont rédigées en turc et en anglais.",
		Follow:          "Suivre les incidents",
		FollowText:      "Ajoutez le flux Atom à votre lecteur de flux pour y voir les nouveaux incidents, les maintenances et leurs mises à jour.",
		Feed:            "Flux Atom",
		Help:            "Le problème persiste ?",
		HelpText:        "Si votre problème ne figure pas ici, ouvrez une demande d’assistance dans le panneau. Si vous ne pouvez pas vous connecter, choisissez « Support technique » dans le formulaire de contact.",
		Contact:         "Formulaire de contact",
		About:           "Ce que couvre chaque service",
		Panel:           "Ouvrir le panneau",
		Zone:            "Les heures sont indiquées à l’heure de Turquie (UTC+3).",
		months:          []string{"janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"},
	},
	"it": {
		lang: "it", Name: "Italiano", OGLocale: "it_IT",
		SearchTitle: "Stato dei servizi in tempo reale e disponibilità",
		Description: "Lo stato attuale di pannello, API, webhook, aggiornamenti in tempo reale, e-mail e sito web, la disponibilità in 90 giorni, i disservizi e le manutenzioni.",
		Heading:     "Stato del sistema",
		Overall: map[string]string{
			"operational":    "Tutti i sistemi funzionano",
			"degraded":       "Alcuni servizi sono rallentati",
			"partial_outage": "Alcuni servizi sono interrotti",
			"major_outage":   "Interruzione grave",
			"maintenance":    "Manutenzione programmata in corso",
		},
		State: map[string]string{
			"operational": "Operativo", "degraded": "Rallentato", "partial_outage": "Interruzione parziale",
			"major_outage": "Interruzione", "maintenance": "Manutenzione",
		},
		IncidentStatus: map[string]string{
			"investigating": "In fase di analisi", "identified": "Causa individuata", "monitoring": "Sotto osservazione", "resolved": "Risolto",
			"scheduled": "Programmata", "in_progress": "In corso", "completed": "Completata",
		},
		names: map[string]string{"app": "Pannello", "api": "API", "webhooks": "Webhook (Meta)", "realtime": "Aggiornamenti in tempo reale", "email": "E-mail", "website": "Sito web"},
		Skip:  "Vai al contenuto", Language: "Lingua",
		Checking:        "Verifica dello stato in corso",
		CheckingNote:    "I primi risultati compaiono qui entro pochi secondi. La pagina si aggiorna da sola.",
		Unavailable:     "Stato non disponibile",
		UnavailableNote: "Al momento non riusciamo a leggere lo stato dei servizi e quindi non possiamo dire se funzionano. La pagina si aggiorna da sola.",
		StaleNote:       "Non è stato possibile aggiornare lo stato. L’API di Messora non è raggiungibile, quindi il pannello e l’API risultano interrotti; gli altri servizi sono elencati con l’ultimo stato noto.",
		Affected:        "Servizi interessati",
		Started:         "Inizio",
		Checked:         "Ultima verifica",
		LastKnown:       "Ultimo stato noto",
		ActiveIncidents: "Disservizi in corso",
		Maintenance:     "Manutenzioni programmate",
		Components:      "Servizi",
		MeasuredSince:   "Inizio delle misurazioni",
		UptimeLabel:     "disponibilità",
		MeasuredOne:     "1 giorno misurato",
		MeasuredMany:    "{n} giorni misurati",
		DaysAgo:         "90 giorni fa",
		Today:           "Oggi",
		Legend:          "Ultimi 90 giorni",
		NoData:          "non misurato",
		NotMeasured:     "Non misurato",
		NotableDays:     "Giorni da segnalare",
		Past:            "Disservizi passati",
		NoPast:          "Negli ultimi 90 giorni non è stato pubblicato alcun disservizio.",
		NoHistory:       "Al momento non è possibile leggere lo storico.",
		AllUpdates:      "Tutti gli aggiornamenti",
		OtherLanguage:   "Gli avvisi su disservizi e manutenzioni sono scritti in turco e in inglese.",
		Follow:          "Segua i disservizi",
		FollowText:      "Aggiunga il feed Atom al Suo lettore di feed: vi troverà i nuovi disservizi, le manutenzioni e i relativi aggiornamenti.",
		Feed:            "Feed Atom",
		Help:            "Il problema continua?",
		HelpText:        "Se il Suo problema non compare qui, apra una richiesta di assistenza nel pannello. Se non riesce ad accedere, scelga «Supporto tecnico» nel modulo di contatto.",
		Contact:         "Modulo di contatto",
		About:           "Che cosa comprende ogni servizio",
		Panel:           "Apri il pannello",
		Zone:            "Gli orari sono indicati nell’ora della Turchia (UTC+3).",
		months:          []string{"gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"},
	},
	"es": {
		lang: "es", Name: "Español", OGLocale: "es_ES",
		SearchTitle: "Estado de los servicios en directo y disponibilidad",
		Description: "El estado actual del panel, la API, los webhooks, las actualizaciones en tiempo real, el correo y el sitio web, su disponibilidad en 90 días y las incidencias.",
		Heading:     "Estado del sistema",
		Overall: map[string]string{
			"operational":    "Todos los sistemas funcionan",
			"degraded":       "Algunos servicios funcionan con lentitud",
			"partial_outage": "Algunos servicios están interrumpidos",
			"major_outage":   "Interrupción grave",
			"maintenance":    "Mantenimiento programado en curso",
		},
		State: map[string]string{
			"operational": "Operativo", "degraded": "Lento", "partial_outage": "Interrupción parcial",
			"major_outage": "Interrupción", "maintenance": "Mantenimiento",
		},
		IncidentStatus: map[string]string{
			"investigating": "En investigación", "identified": "Causa identificada", "monitoring": "En observación", "resolved": "Resuelta",
			"scheduled": "Programado", "in_progress": "En curso", "completed": "Finalizado",
		},
		names: map[string]string{"app": "Panel", "api": "API", "webhooks": "Webhooks (Meta)", "realtime": "Actualizaciones en tiempo real", "email": "Correo electrónico", "website": "Sitio web"},
		Skip:  "Ir al contenido", Language: "Idioma",
		Checking:        "Comprobando el estado",
		CheckingNote:    "Los primeros resultados aparecerán aquí en unos segundos. La página se actualiza sola.",
		Unavailable:     "Estado no disponible",
		UnavailableNote: "Ahora mismo no podemos leer el estado de los servicios y, por tanto, tampoco decir si funcionan. La página se actualiza sola.",
		StaleNote:       "No se ha podido actualizar el estado. No se puede acceder a la API de Messora, por lo que el panel y la API figuran como interrumpidos; los demás servicios aparecen con su último estado conocido.",
		Affected:        "Servicios afectados",
		Started:         "Inicio",
		Checked:         "Última comprobación",
		LastKnown:       "Último estado conocido",
		ActiveIncidents: "Incidencias en curso",
		Maintenance:     "Mantenimientos programados",
		Components:      "Servicios",
		MeasuredSince:   "Inicio de las mediciones",
		UptimeLabel:     "disponibilidad",
		MeasuredOne:     "1 día medido",
		MeasuredMany:    "{n} días medidos",
		DaysAgo:         "Hace 90 días",
		Today:           "Hoy",
		Legend:          "Últimos 90 días",
		NoData:          "sin medición",
		NotMeasured:     "Sin medición",
		NotableDays:     "Días destacados",
		Past:            "Incidencias anteriores",
		NoPast:          "No se ha publicado ninguna incidencia en los últimos 90 días.",
		NoHistory:       "Ahora mismo no se puede leer el historial.",
		AllUpdates:      "Todas las actualizaciones",
		OtherLanguage:   "Los avisos de incidencias y mantenimientos se redactan en turco e inglés.",
		Follow:          "Seguir las incidencias",
		FollowText:      "Añada el canal Atom a su lector de canales para ver allí las nuevas incidencias, los mantenimientos y sus actualizaciones.",
		Feed:            "Canal Atom",
		Help:            "¿Sigue teniendo problemas?",
		HelpText:        "Si su problema no aparece aquí, abra una solicitud de soporte en el panel. Si no puede iniciar sesión, elija «Soporte técnico» en el formulario de contacto.",
		Contact:         "Formulario de contacto",
		About:           "Qué abarca cada servicio",
		Panel:           "Abrir el panel",
		Zone:            "Las horas corresponden a la hora de Turquía (UTC+3).",
		months:          []string{"enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"},
	},
}

// textsFor returns the copy in lang, English for an unknown language.
func textsFor(lang string) texts {
	if t, ok := catalogue[lang]; ok {
		return t
	}
	return catalogue["en"]
}

// pathOf is the page's path in lang: "/" for Turkish, "/<lang>" otherwise.
func pathOf(lang string) string {
	if lang == "tr" {
		return "/"
	}
	return "/" + lang
}

// feedPath is the Atom feed's path in lang.
func feedPath(lang string) string { return strings.TrimSuffix(pathOf(lang), "/") + "/feed.atom" }

// phrase is a text that may be in another language than the page.
type phrase struct {
	Text string
	// Lang is set when the text is not in the page's language.
	Lang string
}

// phrase picks l for the page. Incidents are written in Turkish and English
// only: the other languages show the English text, marked as such.
func (t texts) phrase(l Localized) phrase {
	lang := "en"
	if t.lang == "tr" && l.TR != "" || l.EN == "" {
		lang = "tr"
	}
	p := phrase{Text: l.In(lang)}
	if lang != t.lang && p.Text != "" {
		p.Lang = lang
	}
	return p
}

// component is a service's name on the page.
func (t texts) component(c Component) phrase {
	if n := t.names[c.Key]; n != "" {
		return phrase{Text: n}
	}
	return t.phrase(c.Name)
}

// Colon sets a label apart from its value; French puts a no-break space
// before it.
func (t texts) Colon() string {
	if t.lang == "fr" {
		return "\u00a0: "
	}
	return ": "
}

// istanbul is the time zone dates are shown in (Messora's customers are in
// Türkiye); UTC+3 when the zone database is missing.
var istanbul = func() *time.Location {
	if l, err := time.LoadLocation("Europe/Istanbul"); err == nil {
		return l
	}
	return time.FixedZone("UTC+3", 3*3600)
}()

// formatDay is a date without its year: 29 Kasım, 29 November, 29. November,
// 1er novembre, 29 de noviembre.
func (t texts) formatDay(d time.Time) string {
	d = d.In(istanbul)
	day, month := strconv.Itoa(d.Day()), t.months[d.Month()-1]
	switch {
	case t.lang == "de":
		return day + ". " + month
	case t.lang == "es":
		return day + " de " + month
	case t.lang == "fr" && d.Day() == 1:
		return "1er " + month
	}
	return day + " " + month
}

func (t texts) formatDate(d time.Time) string {
	year := strconv.Itoa(d.In(istanbul).Year())
	if t.lang == "es" {
		return t.formatDay(d) + " de " + year
	}
	return t.formatDay(d) + " " + year
}

const zone = "\u00a0(UTC+3)"

func clockTime(d time.Time) string { return d.In(istanbul).Format("15:04") }

func (t texts) formatTime(d time.Time) string {
	return t.formatDate(d) + ", " + clockTime(d) + zone
}

// formatRange is a period; its end repeats the date only when it is another
// day.
func (t texts) formatRange(from time.Time, to *time.Time) string {
	if to == nil {
		return t.formatTime(from)
	}
	start := t.formatDate(from) + ", " + clockTime(from)
	if t.formatDate(from) == t.formatDate(*to) {
		return start + "–" + clockTime(*to) + zone
	}
	return start + " – " + t.formatTime(*to)
}

// percent formats an uptime. It is cut, never rounded up: 99.996 is not 100.
func (t texts) percent(v float64) string {
	v = math.Floor(v*100+1e-6) / 100
	s := strconv.FormatFloat(v, 'f', 2, 64)
	if v == 100 {
		s = "100"
	}
	if t.lang != "en" {
		s = strings.Replace(s, ".", ",", 1)
	}
	switch t.lang {
	case "tr":
		return "%" + s
	case "de", "es":
		return s + "\u00a0%"
	case "fr":
		return s + "\u202f%"
	}
	return s + "%"
}
