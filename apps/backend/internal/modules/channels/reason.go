package channels

import (
	"regexp"

	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
)

// accountReasons are the problems this package and
// whatsapp.AccountProblemReason report, in the panel's other languages, for
// the e-mail to the owners. The panel and the mobile app explain the same
// texts (packages/meta-texts).
var accountReasons = []struct { //nolint:gosec // texts about tokens, not credentials
	en    *regexp.Regexp
	words map[string]string
}{
	{regexp.MustCompile(`(?s)^The access token has expired\..*$`), map[string]string{
		"tr": "Erişim token’ının süresi doldu. Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).",
		"de": "Das Zugriffstoken ist abgelaufen. Ersetzen Sie es in den Einstellungen des WhatsApp-Kontos (ein System-User-Token läuft nicht ab).",
		"fr": "Le jeton d’accès a expiré. Remplacez-le dans les réglages du compte WhatsApp (un jeton System User n’expire pas).",
		"it": "Il token di accesso è scaduto. Lo sostituisca nelle impostazioni dell’account WhatsApp (un token System User non scade).",
		"es": "El token de acceso ha caducado. Sustitúyalo en los ajustes de la cuenta de WhatsApp (un token de System User no caduca).",
	}},
	{regexp.MustCompile(`(?s)^The access token was invalidated .*$`), map[string]string{
		"tr": "Erişim token’ı geçersiz kılındı (şifre değişikliği, oturum kapatma ya da uygulama erişiminin kaldırılması). Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).",
		"de": "Meta hat das Zugriffstoken entzogen (Passwortänderung, Abmeldung oder entfernter Zugriff der App). Ersetzen Sie es in den Einstellungen des WhatsApp-Kontos (ein System-User-Token läuft nicht ab).",
		"fr": "Meta a révoqué le jeton d’accès (changement de mot de passe, déconnexion ou retrait de l’accès de l’application). Remplacez-le dans les réglages du compte WhatsApp (un jeton System User n’expire pas).",
		"it": "Meta ha revocato il token di accesso (cambio di password, disconnessione o rimozione dell’accesso dell’app). Lo sostituisca nelle impostazioni dell’account WhatsApp (un token System User non scade).",
		"es": "Meta ha revocado el token de acceso (cambio de contraseña, cierre de sesión o retirada del acceso de la aplicación). Sustitúyalo en los ajustes de la cuenta de WhatsApp (un token de System User no caduca).",
	}},
	{regexp.MustCompile(`(?s)^Meta rejected the access token\..*$`), map[string]string{
		"tr": "Meta erişim token’ını reddetti. Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).",
		"de": "Meta akzeptiert das Zugriffstoken nicht. Ersetzen Sie es in den Einstellungen des WhatsApp-Kontos (ein System-User-Token läuft nicht ab).",
		"fr": "Meta refuse le jeton d’accès. Remplacez-le dans les réglages du compte WhatsApp (un jeton System User n’expire pas).",
		"it": "Meta non accetta il token di accesso. Lo sostituisca nelle impostazioni dell’account WhatsApp (un token System User non scade).",
		"es": "Meta no acepta el token de acceso. Sustitúyalo en los ajustes de la cuenta de WhatsApp (un token de System User no caduca).",
	}},
	{regexp.MustCompile(`(?s)^The access token lacks a permission \(.*$`), map[string]string{
		"tr": "Erişim token’ının bir izni eksik (bu WhatsApp Business hesabına erişimle birlikte whatsapp_business_messaging ve whatsapp_business_management gerekir).",
		"de": "Dem Zugriffstoken fehlt eine Berechtigung (erforderlich sind whatsapp_business_messaging und whatsapp_business_management mit Zugriff auf dieses WhatsApp-Business-Konto).",
		"fr": "Il manque une autorisation au jeton d’accès (il faut whatsapp_business_messaging et whatsapp_business_management, avec l’accès à ce compte WhatsApp Business).",
		"it": "Al token di accesso manca un’autorizzazione (servono whatsapp_business_messaging e whatsapp_business_management, con accesso a questo account WhatsApp Business).",
		"es": "Al token de acceso le falta un permiso (necesita whatsapp_business_messaging y whatsapp_business_management, con acceso a esta cuenta de WhatsApp Business).",
	}},
	{regexp.MustCompile(`(?s)^Meta has restricted this WhatsApp Business Account;.*$`), map[string]string{
		"tr": "Meta bu WhatsApp Business hesabını kısıtladı; Business Manager’ı kontrol edin.",
		"de": "Meta hat dieses WhatsApp-Business-Konto eingeschränkt; der Grund steht im Business Manager.",
		"fr": "Meta a restreint ce compte WhatsApp Business ; la raison est indiquée dans Business Manager.",
		"it": "Meta ha limitato questo account WhatsApp Business; il motivo è indicato in Business Manager.", //nolint:misspell // Italian "limitato"
		"es": "Meta ha restringido esta cuenta de WhatsApp Business; el motivo figura en Business Manager.",
	}},
	{regexp.MustCompile(`(?s)^The phone number is not registered for the Cloud API;.*$`), map[string]string{
		"tr": "Telefon numarası Cloud API’ye kayıtlı değil; WhatsApp numaralarından kaydedin.",
		"de": "Die Telefonnummer ist noch nicht bei WhatsApp registriert; registrieren Sie sie im Panel unter Telefonnummern.",
		"fr": "Le numéro de téléphone n’est pas encore enregistré auprès de WhatsApp ; enregistrez-le dans le panneau, sous Numéros de téléphone.",
		"it": "Il numero di telefono non è ancora registrato su WhatsApp; lo registri nel pannello, in Numeri di telefono.", //nolint:misspell // Italian "registrato"
		"es": "El número de teléfono todavía no está registrado en WhatsApp; regístrelo en el panel, en Números de teléfono.",
	}},
	{regexp.MustCompile(`(?s)^The access token of "(.+)" expires on (.+); afterwards nothing can be sent\..*$`), map[string]string{
		"tr": "“$1” hesabının erişim token’ının süresi $2 tarihinde doluyor; sonrasında hiçbir şey gönderilemez. Yerine bir System User token’ı girin.",
		"de": "Das Zugriffstoken von „$1“ läuft am $2 ab; danach kann nichts mehr gesendet werden. Ersetzen Sie es durch ein System-User-Token.",
		"fr": "Le jeton d’accès de « $1 » expire le $2 ; ensuite, plus aucun envoi n’est possible. Remplacez-le par un jeton System User.",
		"it": "Il token di accesso di “$1” scade il $2; dopo non sarà possibile inviare nulla. Lo sostituisca con un token System User.", //nolint:misspell // Italian "possibile"
		"es": "El token de acceso de «$1» caduca el $2; después no se podrá enviar nada. Sustitúyalo por un token de System User.",
	}},
	{regexp.MustCompile(`(?s)^The access token lacks the permission (.+)\.$`), map[string]string{
		"tr": "Erişim token’ında şu izin eksik: $1.",
		"de": "Dem Zugriffstoken fehlt diese Berechtigung: $1.",
		"fr": "Il manque cette autorisation au jeton d’accès : $1.",
		"it": "Al token di accesso manca questa autorizzazione: $1.",
		"es": "Al token de acceso le falta este permiso: $1.",
	}},
	{regexp.MustCompile(`(?s)^The access token has no access to WhatsApp Business Account (\d+);.*$`), map[string]string{
		"tr": "Erişim token’ının $1 WhatsApp Business hesabına erişimi yok; hesabı Business Settings’te System User’a atayın.",
		"de": "Das Zugriffstoken erreicht das WhatsApp-Business-Konto $1 nicht; weisen Sie das Konto in den Business Settings dem System User zu.",
		"fr": "Le jeton d’accès ne donne pas accès au compte WhatsApp Business $1 ; attribuez le compte au System User dans les Business Settings.",
		"it": "Il token di accesso non raggiunge l’account WhatsApp Business $1; assegni l’account al System User nelle Business Settings.",
		"es": "El token de acceso no llega a la cuenta de WhatsApp Business $1; asigne la cuenta al System User en Business Settings.",
	}},
	{regexp.MustCompile(`(?s)^Meta says this access token is not valid(.*)\. Create a System User token.*$`), map[string]string{
		"tr": "Meta bu erişim token’ının geçerli olmadığını söylüyor$1. Business Settings’te bir System User token’ı oluşturun (süresi dolmaz).",
		"de": "Laut Meta ist dieses Zugriffstoken nicht gültig$1. Erstellen Sie in den Business Settings ein System-User-Token (es läuft nicht ab).",
		"fr": "Meta indique que ce jeton d’accès n’est pas valide$1. Créez un jeton System User dans les Business Settings (il n’expire pas).",
		"it": "Secondo Meta questo token di accesso non è valido$1. Crei un token System User nelle Business Settings (non scade).",
		"es": "Meta indica que este token de acceso no es válido$1. Cree un token de System User en Business Settings (no caduca).",
	}},
}

// ReasonIn is an account problem in locale. Meta's own texts, and those
// nobody translated, stay as they are.
func ReasonIn(locale, reason string) string {
	lang := templates.Locale(locale)
	if lang == "en" {
		return reason
	}
	for _, r := range accountReasons {
		if r.en.MatchString(reason) {
			return r.en.ReplaceAllString(reason, r.words[lang])
		}
	}
	return reason
}
