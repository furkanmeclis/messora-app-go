package channels

import (
	"regexp"
	"strings"
)

// turkishReasons are the Turkish texts of the problems this package and
// whatsapp.AccountProblemReason report, for the e-mail to the owners. The
// panel and the mobile app explain the same texts (packages/meta-texts).
var turkishReasons = map[string]string{ //nolint:gosec // texts about tokens, not credentials
	"The access token has expired. Replace the access token under Channels (a System User token never expires).":                                                                "Erişim token’ının süresi doldu. Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).",
	"The access token was invalidated (password change, logout, or the app's access was removed). Replace the access token under Channels (a System User token never expires).": "Erişim token’ı geçersiz kılındı (şifre değişikliği, oturum kapatma ya da uygulama erişiminin kaldırılması). Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).",
	"Meta rejected the access token. Replace the access token under Channels (a System User token never expires).":                                                              "Meta erişim token’ını reddetti. Erişim token’ını WhatsApp hesabının ayarlarından değiştirin (System User token’ının süresi dolmaz).",
	"The access token lacks a permission (whatsapp_business_messaging and whatsapp_business_management are required, with access to this WhatsApp Business Account).":           "Erişim token’ının bir izni eksik (bu WhatsApp Business hesabına erişimle birlikte whatsapp_business_messaging ve whatsapp_business_management gerekir).",
	"Meta has restricted this WhatsApp Business Account; check Business Manager.":                                                                                               "Meta bu WhatsApp Business hesabını kısıtladı; Business Manager’ı kontrol edin.",
	"The phone number is not registered for the Cloud API; register it under Channels.":                                                                                         "Telefon numarası Cloud API’ye kayıtlı değil; WhatsApp numaralarından kaydedin.",
}

var turkishReasonPatterns = []struct {
	en *regexp.Regexp
	tr string
}{
	{regexp.MustCompile(`^The access token of "(.+)" expires on (.+); afterwards nothing can be sent\..*$`),
		"“$1” hesabının erişim token’ının süresi $2 tarihinde doluyor; sonrasında hiçbir şey gönderilemez. Yerine bir System User token’ı girin."},
	{regexp.MustCompile(`^The access token lacks the permission (.+)\.$`), "Erişim token’ında şu izin eksik: $1."},
	{regexp.MustCompile(`^The access token has no access to WhatsApp Business Account (\d+);.*$`),
		"Erişim token’ının $1 WhatsApp Business hesabına erişimi yok; hesabı Business Settings’te System User’a atayın."},
	{regexp.MustCompile(`^Meta says this access token is not valid(.*)\. Create a System User token.*$`),
		"Meta bu erişim token’ının geçerli olmadığını söylüyor$1. Business Settings’te bir System User token’ı oluşturun (süresi dolmaz)."},
}

// ReasonIn is an account problem in locale. Only Turkish is translated, and
// Meta's own texts stay as they are.
func ReasonIn(locale, reason string) string {
	if !strings.HasPrefix(locale, "tr") {
		return reason
	}
	if t, ok := turkishReasons[reason]; ok {
		return t
	}
	for _, p := range turkishReasonPatterns {
		if p.en.MatchString(reason) {
			return p.en.ReplaceAllString(reason, p.tr)
		}
	}
	return reason
}
