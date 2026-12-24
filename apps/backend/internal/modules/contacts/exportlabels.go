package contacts

// exportHeaders are the headers of ExportColumns in the panel's languages
// (exportContacts lang). The panel recognises them when such a file is
// imported (contacts/import/mapping.ts, whose test reads this file).
var exportHeaders = map[string][]string{
	"tr": {"Telefon", "Ad", "Profil adı", "E-posta", "Değişken 1", "Değişken 2", "Değişken 3", "Değişken 4", "Değişken 5", "Etiketler",
		"Abonelikten çıktı", "Eklenme tarihi", "WhatsApp kimliği", "WhatsApp kullanıcı adı", "Pazarlama izni", "Hizmet izni"},
	"en": {"Phone", "Name", "Profile name", "E-mail", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Tags",
		"Opted out", "Added on", "WhatsApp ID", "WhatsApp username", "Marketing consent", "Service consent"},
	"de": {"Telefon", "Name", "Profilname", "E-Mail", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Tags",
		"Abgemeldet", "Hinzugefügt am", "WhatsApp-ID", "WhatsApp-Benutzername", "Marketing-Einwilligung", "Service-Einwilligung"},
	"fr": {"Téléphone", "Nom", "Nom du profil", "E-mail", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Tags",
		"Désinscrit", "Ajouté le", "Identifiant WhatsApp", "Nom d’utilisateur WhatsApp", "Consentement marketing", "Consentement service"},
	"it": {"Telefono", "Nome", "Nome del profilo", "E-mail", "Variabile 1", "Variabile 2", "Variabile 3", "Variabile 4", "Variabile 5", "Tag",
		"Disiscritto", "Aggiunto il", "ID WhatsApp", "Nome utente WhatsApp", "Consenso marketing", "Consenso servizio"},
	"es": {"Teléfono", "Nombre", "Nombre del perfil", "Correo electrónico", "Variable 1", "Variable 2", "Variable 3", "Variable 4", "Variable 5", "Etiquetas",
		"Dado de baja", "Añadido el", "ID de WhatsApp", "Usuario de WhatsApp", "Consentimiento de marketing", "Consentimiento de servicio"},
}
