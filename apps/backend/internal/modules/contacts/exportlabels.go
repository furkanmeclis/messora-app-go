package contacts

// exportHeaders are the headers of ExportColumns in the panel's languages
// (exportContacts lang). The panel recognises them when such a file is
// imported (contacts/import/mapping.ts, whose test reads this file).
var exportHeaders = map[string][]string{
	"tr": {"Telefon", "Ad", "Profil adı", "E-posta", "Değişken 1", "Değişken 2", "Değişken 3", "Değişken 4", "Değişken 5", "Etiketler",
		"Tüm mesajlardan çıktı", "Eklenme tarihi", "WhatsApp kimliği", "WhatsApp kullanıcı adı", "Pazarlama izni", "Hizmet izni", "Kaynak", "Gruplar"},
	"en": {"Phone", "Name", "Profile name", "E-mail", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Tags",
		"Opted out of all messages", "Added on", "WhatsApp ID", "WhatsApp username", "Marketing consent", "Service consent", "Source", "Groups"},
	"de": {"Telefon", "Name", "Profilname", "E-Mail", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Tags",
		"Von allen Nachrichten abgemeldet", "Hinzugefügt am", "WhatsApp-ID", "WhatsApp-Benutzername", "Marketing-Einwilligung", "Service-Einwilligung", "Quelle", "Gruppen"},
	"fr": {"Téléphone", "Nom", "Nom du profil", "E-mail", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Tags",
		"Désinscrit de tous les messages", "Ajouté le", "Identifiant WhatsApp", "Nom d’utilisateur WhatsApp", "Consentement marketing", "Consentement service", "Source", "Groupes"},
	"it": {"Telefono", "Nome", "Nome del profilo", "E-mail", "Variabile 1", "Variabile 2", "Variabile 3", "Variabile 4", "Variabile 5", "Tag",
		"Disiscritto da tutti i messaggi", "Aggiunto il", "ID WhatsApp", "Nome utente WhatsApp", "Consenso marketing", "Consenso servizio", "Origine", "Gruppi"},
	"es": {"Teléfono", "Nombre", "Nombre del perfil", "Correo electrónico", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Etiquetas",
		"Dado de baja de todos los mensajes", "Añadido el", "ID de WhatsApp", "Usuario de WhatsApp", "Consentimiento de marketing", "Consentimiento de servicio", "Origen", "Grupos"},
}

// exportWords are the values of an export in a language, worded as in the
// panel (i18n/messages: consent.statuses, contacts.detail.sources).
type exportWords struct {
	date, cell string // the form of a date: for time.Format, and in Excel
	values     map[string]string
}

var wordsOf = map[string]exportWords{
	"tr": {date: "02.01.2006 15:04", cell: "dd.mm.yyyy hh:mm", values: map[string]string{
		"true": "Evet", "false": "Hayır",
		"opted_in": "İzin verdi", "unknown": "Bilinmiyor", "opt_out_requested": "Çıkmak istedi", "opted_out": "Abonelikten çıktı", "resubscribed": "Yeniden abone oldu",
		"webhook": "Size WhatsApp’tan yazdı", "manual": "Panelden eklendi", "import": "Dosyadan içe aktarıldı", "api": "API ile eklendi",
	}},
	"en": {date: "2006-01-02 15:04", cell: "yyyy-mm-dd hh:mm", values: map[string]string{
		"true": "Yes", "false": "No",
		"opted_in": "Opted in", "unknown": "Unknown", "opt_out_requested": "Opt-out requested", "opted_out": "Opted out", "resubscribed": "Resubscribed",
		"webhook": "Wrote to you on WhatsApp", "manual": "Added in the panel", "import": "Imported from a file", "api": "Added through the API",
	}},
	"de": {date: "02.01.2006 15:04", cell: "dd.mm.yyyy hh:mm", values: map[string]string{
		"true": "Ja", "false": "Nein",
		"opted_in": "Eingewilligt", "unknown": "Unbekannt", "opt_out_requested": "Abmeldung angefragt", "opted_out": "Abgemeldet", "resubscribed": "Wieder angemeldet",
		"webhook": "Hat Ihnen auf WhatsApp geschrieben", "manual": "Im Panel hinzugefügt", "import": "Aus einer Datei importiert", "api": "Über die API hinzugefügt",
	}},
	"fr": {date: "02/01/2006 15:04", cell: "dd/mm/yyyy hh:mm", values: map[string]string{
		"true": "Oui", "false": "Non",
		"opted_in": "Abonné", "unknown": "Inconnu", "opt_out_requested": "Désinscription demandée", "opted_out": "Désinscrit", "resubscribed": "Réabonné",
		"webhook": "Vous a écrit sur WhatsApp", "manual": "Ajouté dans le panneau", "import": "Importé depuis un fichier", "api": "Ajouté via l’API",
	}},
	"it": {date: "02/01/2006 15:04", cell: "dd/mm/yyyy hh:mm", values: map[string]string{
		"true": "Sì", "false": "No",
		"opted_in": "Iscritto", "unknown": "Sconosciuto", "opt_out_requested": "Disiscrizione richiesta", "opted_out": "Disiscritto", "resubscribed": "Iscritto di nuovo",
		"webhook": "Le ha scritto su WhatsApp", "manual": "Aggiunto nel pannello", "import": "Importato da un file", "api": "Aggiunto tramite API",
	}},
	"es": {date: "02/01/2006 15:04", cell: "dd/mm/yyyy hh:mm", values: map[string]string{
		"true": "Sí", "false": "No",
		"opted_in": "Suscrito", "unknown": "Desconocido", "opt_out_requested": "Baja solicitada", "opted_out": "Dado de baja", "resubscribed": "Suscrito de nuevo",
		"webhook": "Le escribió por WhatsApp", "manual": "Añadido en el panel", "import": "Importado desde un archivo", "api": "Añadido a través de la API",
	}},
}
