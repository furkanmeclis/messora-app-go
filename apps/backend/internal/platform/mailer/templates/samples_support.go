package templates

import "fmt"

// sampleSignature is a signature as the admin panel's editor writes it.
func sampleSignature(locale string) string {
	line := "\n"
	if locale == "tr" {
		line = "\\\n" // the editor's hard break
	}
	w := map[string][2]string{
		"tr": {"Müşteri Destek Uzmanı", "Yardım merkezi"},
		"en": {"Customer Support", "Help centre"},
		"de": {"Kundensupport", "Hilfe-Center"},
		"fr": {"Assistance client", "Centre d’aide"},
		"it": {"Assistenza clienti", "Centro assistenza"},
		"es": {"Atención al cliente", "Centro de ayuda"},
	}[locale]
	return fmt.Sprintf("**Deniz Kaya**%s%s · Messora\n[messora.tech](https://messora.tech) · [%s](%s)\n\n![Messora](https://messora.tech/email/logo-light@2x.png)",
		line, w[0], w[1], siteLink(siteURL+"/help", locale))
}
