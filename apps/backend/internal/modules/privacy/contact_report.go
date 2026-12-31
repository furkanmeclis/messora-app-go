package privacy

import (
	_ "embed"
	"html/template"
	"io"
	"slices"
	"strconv"
	"strings"
	"time"
)

// The readable half of one person's export: report.html, one page without
// scripts or anything loaded from elsewhere, in the language of the person
// who asked for it.

//go:embed contact_report.html
var contactReportHTML string

// reportLocales is the order of the words below.
var reportLocales = []string{"tr", "en", "de", "fr", "it", "es"}

// reportWords are the report's words, in the order of reportLocales. Values
// the database knows by a key are under "<group>.<key>".
var reportWords = map[string][6]string{
	"title":        {"Kişisel veri raporu", "Personal data report", "Bericht über personenbezogene Daten", "Rapport de données personnelles", "Rapporto sui dati personali", "Informe de datos personales"},
	"intro":        {"%s tarafından bu kişi hakkında Messora’da tutulan veriler.", "The data %s keeps about this person in Messora.", "Die Daten, die %s in Messora über diese Person speichert.", "Les données que %s conserve sur cette personne dans Messora.", "I dati che %s conserva su questa persona in Messora.", "Los datos que %s guarda sobre esta persona en Messora."},
	"generated":    {"Oluşturulma", "Created", "Erstellt", "Créé le", "Creato il", "Creado"},
	"machine":      {"Aynı veriler data.json dosyasında makine tarafından okunabilir biçimde, gönderilen ve alınan dosyalar files klasöründe yer alır.", "The same data is in data.json in a machine-readable form; files sent and received are in the files folder.", "Dieselben Daten stehen maschinenlesbar in data.json; gesendete und empfangene Dateien liegen im Ordner files.", "Les mêmes données figurent dans data.json sous une forme lisible par machine ; les fichiers envoyés et reçus se trouvent dans le dossier files.", "Gli stessi dati sono in data.json in formato leggibile da un programma; i file inviati e ricevuti sono nella cartella files.", "Los mismos datos están en data.json en un formato legible por máquina; los archivos enviados y recibidos están en la carpeta files."},
	"person":       {"Kişi", "Person", "Person", "Personne", "Persona", "Persona"},
	"name":         {"Ad", "Name", "Name", "Nom", "Nome", "Nombre"},
	"profile":      {"WhatsApp profil adı", "WhatsApp profile name", "WhatsApp-Profilname", "Nom de profil WhatsApp", "Nome del profilo WhatsApp", "Nombre de perfil de WhatsApp"},
	"addressbook":  {"Telefon rehberindeki ad", "Name in the address book", "Name im Adressbuch", "Nom dans le carnet d’adresses", "Nome nella rubrica", "Nombre en la agenda"},
	"phone":        {"Telefon", "Phone", "Telefon", "Téléphone", "Telefono", "Teléfono"},
	"email":        {"E-posta", "E-mail", "E-Mail", "E-mail", "E-mail", "Correo electrónico"},
	"created":      {"Kayıt tarihi", "Added on", "Angelegt am", "Ajouté le", "Aggiunto il", "Añadido el"},
	"lastinbound":  {"Kişiden gelen son mesaj", "Last message from the person", "Letzte Nachricht der Person", "Dernier message de la personne", "Ultimo messaggio della persona", "Último mensaje de la persona"},
	"marketing":    {"Pazarlama izni", "Marketing consent", "Einwilligung für Werbung", "Consentement marketing", "Consenso marketing", "Consentimiento de marketing"},
	"service":      {"Hizmet mesajı izni", "Consent to service messages", "Einwilligung für Servicenachrichten", "Consentement aux messages de service", "Consenso ai messaggi di servizio", "Consentimiento de mensajes de servicio"},
	"tags":         {"Etiketler", "Tags", "Tags", "Étiquettes", "Tag", "Etiquetas"},
	"groups":       {"Gruplar", "Groups", "Gruppen", "Groupes", "Gruppi", "Grupos"},
	"fields":       {"Özel alanlar", "Custom fields", "Eigene Felder", "Champs personnalisés", "Campi personalizzati", "Campos personalizados"},
	"identities":   {"WhatsApp kimlikleri", "WhatsApp identities", "WhatsApp-Kennungen", "Identifiants WhatsApp", "Identificativi WhatsApp", "Identificadores de WhatsApp"},
	"consents":     {"İzin geçmişi", "Consent history", "Verlauf der Einwilligungen", "Historique des consentements", "Cronologia dei consensi", "Historial de consentimientos"},
	"notes":        {"Notlar", "Notes", "Notizen", "Notes", "Note", "Notas"},
	"reviews":      {"Yapay zekânın incelediği yanıtlar (yanıt tarihi · inceleme tarihi)", "Answers the AI reviewed (date of the answer · of the review)", "Von der KI geprüfte Antworten (Datum der Antwort · der Prüfung)", "Réponses examinées par l’IA (date de la réponse · de l’examen)", "Risposte esaminate dall’IA (data della risposta · dell’esame)", "Respuestas revisadas por la IA (fecha de la respuesta · de la revisión)"},
	"orders":       {"Siparişler", "Orders", "Bestellungen", "Commandes", "Ordini", "Pedidos"},                                                                                                                                  //nolint:misspell // French, Italian
	"systems":      {"Bağlı sistemlerdeki kayıtlar", "Records in connected systems", "Einträge in verbundenen Systemen", "Fiches dans les systèmes connectés", "Schede nei sistemi collegati", "Fichas en sistemas conectados"}, //nolint:misspell // French
	"tickets":      {"Talepler", "Tickets", "Tickets", "Tickets", "Ticket", "Tickets"},
	"campaigns":    {"Kampanyalar", "Campaigns", "Kampagnen", "Campagnes", "Campagne", "Campañas"},
	"referrals":    {"Tıklanan reklamlar", "Ads clicked", "Angeklickte Anzeigen", "Publicités cliquées", "Annunci cliccati", "Anuncios pulsados"},
	"messages":     {"Mesajlar", "Messages", "Nachrichten", "Messages", "Messaggi", "Mensajes"},
	"none":         {"Kayıt yok.", "Nothing stored.", "Nichts gespeichert.", "Aucune donnée.", "Nessun dato.", "No hay datos."},
	"fileleft":     {"arşive sığmadı", "too large for this archive", "zu groß für dieses Archiv", "trop volumineux pour cette archive", "troppo grande per questo archivio", "demasiado grande para este archivo"},
	"filegone":     {"artık saklanmıyor", "no longer stored", "nicht mehr gespeichert", "n’est plus conservé", "non più conservato", "ya no se conserva"}, //nolint:misspell // French, Italian
	"file":         {"Dosya", "File", "Datei", "Fichier", "File", "Archivo"},
	"read":         {"Okundu", "Read", "Gelesen", "Lu", "Letto", "Leído"},
	"dir.inbound":  {"Kişiden", "From the person", "Von der Person", "De la personne", "Dalla persona", "De la persona"},
	"dir.outbound": {"Şirketten", "From the company", "Vom Unternehmen", "De l’entreprise", "Dall’azienda", "De la empresa"},
	"on.contact":   {"Kişi notu", "Note on the person", "Notiz zur Person", "Note sur la personne", "Nota sulla persona", "Nota sobre la persona"},
	"on.conversation": {"Görüşme notu", "Note on a conversation", "Notiz zu einem Gespräch", "Note sur une conversation", "Nota su una conversazione",
		"Nota sobre una conversación"},
	"on.ticket": {"Talep notu", "Note on a ticket", "Notiz zu einem Ticket", "Note sur un ticket", "Nota su un ticket", "Nota sobre un ticket"},

	"consent.opted_in":               {"İzin verdi", "Given", "Erteilt", "Donné", "Dato", "Otorgado"},
	"consent.unknown":                {"Bilinmiyor", "Unknown", "Unbekannt", "Inconnu", "Sconosciuto", "Desconocido"},
	"consent.opt_out_requested":      {"Çıkmak istedi", "Asked to stop", "Abmeldung gewünscht", "Désinscription demandée", "Ha chiesto di interrompere", "Pidió la baja"},
	"consent.opted_out":              {"Çıktı", "Withdrawn", "Widerrufen", "Retiré", "Revocato", "Retirado"},
	"consent.resubscribed":           {"Yeniden izin verdi", "Given again", "Erneut erteilt", "Donné à nouveau", "Dato di nuovo", "Otorgado de nuevo"},
	"consent.opt_in":                 {"İzin verdi", "Given", "Erteilt", "Donné", "Dato", "Otorgado"},
	"consent.opt_out":                {"Çıktı", "Withdrawn", "Widerrufen", "Retiré", "Revocato", "Retirado"},
	"consent.meta_marketing_stopped": {"WhatsApp’ta pazarlama mesajlarını durdurdu", "Stopped marketing messages in WhatsApp", "Werbung in WhatsApp gestoppt", "A arrêté les messages marketing dans WhatsApp", "Ha interrotto i messaggi marketing in WhatsApp", "Detuvo los mensajes de marketing en WhatsApp"},
	"consent.meta_marketing_resumed": {"WhatsApp’ta pazarlama mesajlarını yeniden açtı", "Resumed marketing messages in WhatsApp", "Werbung in WhatsApp wieder zugelassen", "A repris les messages marketing dans WhatsApp", "Ha riattivato i messaggi marketing in WhatsApp", "Reactivó los mensajes de marketing en WhatsApp"},
	"consent.undeliverable":          {"Numaraya ulaşılamıyor", "The number cannot be reached", "Nummer nicht erreichbar", "Numéro injoignable", "Numero non raggiungibile", "El número no está disponible"},
	"consent.deliverable":            {"Numaraya yeniden ulaşılıyor", "The number can be reached again", "Nummer wieder erreichbar", "Numéro de nouveau joignable", "Numero di nuovo raggiungibile", "El número vuelve a estar disponible"},
	"category.marketing":             {"Pazarlama", "Marketing", "Werbung", "Marketing", "Marketing", "Marketing"},
	"category.service":               {"Hizmet", "Service", "Service", "Service", "Servizio", "Servicio"},

	"order.awaiting_payment": {"Ödeme bekleniyor", "Awaiting payment", "Zahlung ausstehend", "En attente de paiement", "In attesa di pagamento", "Pendiente de pago"},
	"order.on_hold":          {"Beklemede", "On hold", "Zurückgestellt", "En attente", "In sospeso", "En espera"},
	"order.processing":       {"Hazırlanıyor", "Processing", "In Bearbeitung", "En préparation", "In lavorazione", "En preparación"},
	"order.shipped":          {"Kargoya verildi", "Shipped", "Versendet", "Expédiée", "Spedito", "Enviado"},
	"order.delivered":        {"Teslim edildi", "Delivered", "Zugestellt", "Livrée", "Consegnato", "Entregado"},
	"order.completed":        {"Tamamlandı", "Completed", "Abgeschlossen", "Terminée", "Completato", "Completado"},
	"order.cancelled":        {"İptal edildi", "Cancelled", "Storniert", "Annulée", "Annullato", "Cancelado"},
	"order.refunded":         {"İade edildi", "Refunded", "Erstattet", "Remboursée", "Rimborsato", "Reembolsado"},
	"order.failed":           {"Başarısız", "Failed", "Fehlgeschlagen", "Échouée", "Non riuscito", "Fallido"},
	"order.other":            {"Diğer", "Other", "Sonstiges", "Autre", "Altro", "Otro"},

	"ticket.open":             {"Açık", "Open", "Offen", "Ouvert", "Aperto", "Abierto"},
	"ticket.waiting_customer": {"Müşteri bekleniyor", "Waiting for the customer", "Wartet auf den Kunden", "En attente du client", "In attesa del cliente", "A la espera del cliente"},
	"ticket.waiting_internal": {"Ekip bekleniyor", "Waiting for the team", "Wartet auf das Team", "En attente de l’équipe", "In attesa del team", "A la espera del equipo"},
	"ticket.resolved":         {"Çözüldü", "Resolved", "Gelöst", "Résolu", "Risolto", "Resuelto"},
	"ticket.closed":           {"Kapalı", "Closed", "Geschlossen", "Fermé", "Chiuso", "Cerrado"},
}

// reportWord is the word key in locale (English for an unknown locale; the
// last part of key itself for an unknown value).
func reportWord(locale, key string) string {
	w, ok := reportWords[key]
	if !ok {
		if i := strings.IndexByte(key, '.'); i >= 0 {
			key = key[i+1:]
		}
		return strings.ReplaceAll(key, "_", " ")
	}
	for i, l := range reportLocales {
		if l == locale {
			return w[i]
		}
	}
	return w[1]
}

// writeContactReport writes d as report.html.
func writeContactReport(w io.Writer, d contactData, locale string, loc *time.Location) error {
	t, err := template.New("report").Funcs(template.FuncMap{
		"t":     func(key string) string { return reportWord(locale, key) },
		"v":     func(group, key string) string { return reportWord(locale, group+"."+key) },
		"intro": func() string { return strings.Replace(reportWord(locale, "intro"), "%s", d.Company, 1) },
		"lang": func() string {
			if slices.Contains(reportLocales, locale) {
				return locale
			}
			return "en"
		},
		"at": func(v any) string {
			switch x := v.(type) {
			case time.Time:
				return reportTime(x, loc)
			case *time.Time:
				if x != nil {
					return reportTime(*x, loc)
				}
			}
			return "–"
		},
		"kb": func(n int64) string { return strconv.FormatInt(max(1, (n+512)/1024), 10) + " KB" },
	}).Parse(contactReportHTML)
	if err != nil {
		return err
	}
	return t.Execute(w, d)
}

// reportTime is unambiguous in every language.
func reportTime(v time.Time, loc *time.Location) string {
	return v.In(loc).Format("2006-01-02 15:04 MST")
}
