package channels

// What the template notifications say, in the languages of the panel and
// the app (notify.Languages).
//
//nolint:misspell // Spanish, French and Italian words
var (
	templateCount = words{"tr": "{n} şablon", "en": "{n} templates", "de": "{n} Vorlagen", "es": "{n} plantillas", "fr": "{n} modèles", "it": "{n} modelli"}

	categoryChanged = words{"tr": "Şablon kategorisi değişti", "en": "Template category changed", "de": "Vorlagenkategorie geändert",
		"es": "Cambió la categoría de la plantilla", "fr": "Catégorie du modèle modifiée", "it": "Categoria del modello cambiata"}
	categoryWillChange = words{"tr": "Şablon kategorisi değişecek", "en": "Template category will change", "de": "Vorlagenkategorie wird geändert",
		"es": "La categoría de la plantilla cambiará", "fr": "La catégorie du modèle va changer", "it": "La categoria del modello cambierà"}

	readyToSend = words{"tr": "Artık gönderebilirsiniz.", "en": "You can send it now.", "de": "Sie können sie jetzt senden.",
		"es": "Ya puede enviarla.", "fr": "Vous pouvez maintenant l’envoyer.", "it": "Ora può inviarlo."}
	backInUse = words{"tr": "Şablon yeniden gönderilebiliyor.", "en": "It can be sent again.", "de": "Sie kann wieder gesendet werden.",
		"es": "Se puede enviar de nuevo.", "fr": "Il peut de nouveau être envoyé.", "it": "Può essere inviato di nuovo."}

	rejections = map[string]words{
		"ABUSIVE_CONTENT": {"tr": "Meta içeriği uygunsuz buldu.", "en": "Meta considers the content abusive.",
			"de": "Meta hält den Inhalt für missbräuchlich.", "es": "Meta considera que el contenido es abusivo.",
			"fr": "Meta juge le contenu abusif.", "it": "Meta ritiene il contenuto offensivo."},
		"CATEGORY_NOT_AVAILABLE": {"tr": "Bu kategori hesabınızda kullanılamıyor.", "en": "This category is not available for your account.",
			"de": "Diese Kategorie ist für Ihr Konto nicht verfügbar.", "es": "Esta categoría no está disponible para su cuenta.",
			"fr": "Cette catégorie n’est pas disponible pour votre compte.", "it": "Questa categoria non è disponibile per il Suo account."},
		"INCORRECT_CATEGORY": {"tr": "Seçilen kategori içeriğe uymuyor.", "en": "The chosen category does not fit the content.",
			"de": "Die gewählte Kategorie passt nicht zum Inhalt.", "es": "La categoría elegida no corresponde al contenido.",
			"fr": "La catégorie choisie ne correspond pas au contenu.", "it": "La categoria scelta non corrisponde al contenuto."},
		"INVALID_FORMAT": {"tr": "Şablonun biçimi hatalı (değişkenler, örnekler veya bağlantılar).", "en": "The format is not valid (variables, examples or links).",
			"de": "Das Format ist ungültig (Variablen, Beispiele oder Links).", "es": "El formato no es válido (variables, ejemplos o enlaces).",
			"fr": "Le format n’est pas valide (variables, exemples ou liens).", "it": "Il formato non è valido (variabili, esempi o link)."},
		"PROMOTIONAL": {"tr": "İçerik tanıtım amaçlı, seçilen kategori buna izin vermiyor.", "en": "The content is promotional, which the chosen category does not allow.",
			"de": "Der Inhalt ist werblich, was die gewählte Kategorie nicht erlaubt.", "es": "El contenido es promocional y la categoría elegida no lo permite.",
			"fr": "Le contenu est promotionnel, ce que la catégorie choisie n’autorise pas.", "it": "Il contenuto è promozionale e la categoria scelta non lo consente."},
		"SCAM": {"tr": "Meta içeriği dolandırıcılık riski taşıyor olarak değerlendirdi.", "en": "Meta considers the content a possible scam.",
			"de": "Meta hält den Inhalt für möglichen Betrug.", "es": "Meta considera que el contenido puede ser una estafa.",
			"fr": "Meta considère que le contenu peut être une arnaque.", "it": "Meta ritiene che il contenuto possa essere una truffa."},
		"TAG_CONTENT_MISMATCH": {"tr": "Dil veya kategori içerikle uyuşmuyor.", "en": "The language or category does not match the content.",
			"de": "Sprache oder Kategorie passen nicht zum Inhalt.", "es": "El idioma o la categoría no coinciden con el contenido.",
			"fr": "La langue ou la catégorie ne correspond pas au contenu.", "it": "La lingua o la categoria non corrisponde al contenuto."},
	}
	rejectedOther = words{"tr": "Nedenini ve ne yapabileceğinizi şablonun sayfasında görebilirsiniz.", "en": "Open the template to see the reason and what you can do.",
		"de": "Öffnen Sie die Vorlage, um den Grund und die nächsten Schritte zu sehen.", "es": "Abra la plantilla para ver el motivo y qué puede hacer.",
		"fr": "Ouvrez le modèle pour voir la raison et ce que vous pouvez faire.", "it": "Apra il modello per vedere il motivo e cosa può fare."}

	pauses = map[string]words{
		"FIRST_PAUSE": {"tr": "Müşterilerin olumsuz tepkileri nedeniyle 3 saat gönderilemez.", "en": "It cannot be sent for 3 hours because customers reacted badly to it.",
			"de": "Sie kann 3 Stunden lang nicht gesendet werden, weil Kunden negativ reagiert haben.", "es": "No se puede enviar durante 3 horas porque los clientes reaccionaron mal.",
			"fr": "Il ne peut pas être envoyé pendant 3 heures, car les clients ont mal réagi.", "it": "Non può essere inviato per 3 ore perché i clienti hanno reagito male."},
		"SECOND_PAUSE": {"tr": "Müşterilerin olumsuz tepkileri nedeniyle 6 saat gönderilemez. Bir sonraki sefer Meta şablonu devre dışı bırakır.",
			"en": "It cannot be sent for 6 hours because customers reacted badly to it. The next time Meta disables it.",
			"de": "Sie kann 6 Stunden lang nicht gesendet werden, weil Kunden negativ reagiert haben. Beim nächsten Mal deaktiviert Meta sie.",
			"es": "No se puede enviar durante 6 horas porque los clientes reaccionaron mal. La próxima vez Meta la desactivará.",
			"fr": "Il ne peut pas être envoyé pendant 6 heures, car les clients ont mal réagi. La prochaine fois, Meta le désactivera.",
			"it": "Non può essere inviato per 6 ore perché i clienti hanno reagito male. La prossima volta Meta lo disattiverà."},
	}
	pausedOther = words{"tr": "Meta yeniden açana kadar gönderilemez.", "en": "It cannot be sent until Meta releases it.",
		"de": "Sie kann nicht gesendet werden, bis Meta sie freigibt.", "es": "No se puede enviar hasta que Meta la libere.",
		"fr": "Il ne peut pas être envoyé tant que Meta ne le débloque pas.", "it": "Non può essere inviato finché Meta non lo sblocca."}
	disabledWords = words{"tr": "Artık gönderilemez. Yeni bir şablon oluşturun.", "en": "It can no longer be sent. Create a new template.",
		"de": "Sie kann nicht mehr gesendet werden. Erstellen Sie eine neue Vorlage.", "es": "Ya no se puede enviar. Cree una plantilla nueva.",
		"fr": "Il ne peut plus être envoyé. Créez un nouveau modèle.", "it": "Non può più essere inviato. Crei un nuovo modello."}

	qualityLow = words{"tr": "Kalite düşük: müşteriler engelliyor veya şikâyet ediyor. Meta şablonu duraklatabilir.",
		"en": "Quality is low: customers block or report it. Meta may pause the template.",
		"de": "Die Qualität ist niedrig: Kunden blockieren oder melden sie. Meta kann die Vorlage pausieren.",
		"es": "La calidad es baja: los clientes la bloquean o denuncian. Meta puede pausar la plantilla.",
		"fr": "La qualité est faible : des clients la bloquent ou la signalent. Meta peut suspendre le modèle.",
		"it": "La qualità è bassa: i clienti lo bloccano o lo segnalano. Meta può sospendere il modello."}
	qualityMedium = words{"tr": "Kalite orta: müşterilerden olumsuz tepkiler geldi.", "en": "Quality is medium: some customers reacted badly.",
		"de": "Die Qualität ist mittel: Einige Kunden haben negativ reagiert.", "es": "La calidad es media: algunos clientes reaccionaron mal.",
		"fr": "La qualité est moyenne : certains clients ont mal réagi.", "it": "La qualità è media: alcuni clienti hanno reagito male."}

	categoryMoved = words{"tr": "Meta, kategoriyi {from} yerine {to} yaptı.", "en": "Meta changed the category from {from} to {to}.",
		"de": "Meta hat die Kategorie von {from} zu {to} geändert.", "es": "Meta cambió la categoría de {from} a {to}.",
		"fr": "Meta a changé la catégorie de {from} à {to}.", "it": "Meta ha cambiato la categoria da {from} a {to}."}
	categoryMoves = words{"tr": "Meta, kategoriyi {from} yerine {to} yapacak.", "en": "Meta will change the category from {from} to {to}.",
		"de": "Meta wird die Kategorie von {from} zu {to} ändern.", "es": "Meta cambiará la categoría de {from} a {to}.",
		"fr": "Meta va changer la catégorie de {from} à {to}.", "it": "Meta cambierà la categoria da {from} a {to}."}
	categoryMovesAt = words{"tr": "Meta, kategoriyi {date} itibarıyla {from} yerine {to} yapacak.", "en": "Meta will change the category from {from} to {to} on {date}.",
		"de": "Meta wird die Kategorie am {date} von {from} zu {to} ändern.", "es": "Meta cambiará la categoría de {from} a {to} el {date}.",
		"fr": "Meta va changer la catégorie de {from} à {to} le {date}.", "it": "Meta cambierà la categoria da {from} a {to} il {date}."}
	marketingPrice = words{"tr": "Bu şablonla gönderilen mesajlar pazarlama fiyatından ücretlendirilir.", "en": "Messages sent with it are charged at the marketing price.",
		"de": "Nachrichten mit dieser Vorlage werden zum Marketingpreis berechnet.", "es": "Los mensajes enviados con ella se cobran al precio de marketing.",
		"fr": "Les messages envoyés avec ce modèle sont facturés au tarif marketing.", "it": "I messaggi inviati con questo modello sono addebitati al prezzo marketing."}

	categoryNames = map[string]words{
		"MARKETING":      {"tr": "Pazarlama", "en": "Marketing", "de": "Marketing", "es": "Marketing", "fr": "Marketing", "it": "Marketing"},
		"UTILITY":        {"tr": "Hizmet", "en": "Utility", "de": "Utility", "es": "Utilidad", "fr": "Utilitaire", "it": "Utilità"},
		"AUTHENTICATION": {"tr": "Kimlik doğrulama", "en": "Authentication", "de": "Authentifizierung", "es": "Autenticación", "fr": "Authentification", "it": "Autenticazione"},
	}
)
