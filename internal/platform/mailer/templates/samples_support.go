package templates

// sampleSignature is a signature as the admin panel's editor writes it.
func sampleSignature(tr bool) string {
	if tr {
		return "**Deniz Kaya**\\\nMüşteri Destek Uzmanı · Messora\n[messora.tech](https://messora.tech) · [Yardım merkezi](https://messora.tech/help)\n\n![Messora](https://messora.tech/email/logo-light@2x.png)"
	}
	return "**Deniz Kaya**\nCustomer Support · Messora\n[messora.tech](https://messora.tech) · [Help centre](https://messora.tech/en/help)\n\n![Messora](https://messora.tech/email/logo-light@2x.png)"
}
