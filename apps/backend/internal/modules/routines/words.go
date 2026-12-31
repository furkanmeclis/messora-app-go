package routines

// The words of the notifications, in the six languages.
//
//nolint:misspell // six languages
var (
	kindNames = map[string]map[string]string{
		Summary: {"tr": "Gece özeti", "en": "Summary of the night", "de": "Zusammenfassung der Nacht", "es": "Resumen de la noche",
			"fr": "Résumé de la nuit", "it": "Riepilogo della notte"},
		Suggestions: {"tr": "AI profili önerileri", "en": "Suggestions for the AI profiles", "de": "Vorschläge für die KI-Profile",
			"es": "Sugerencias para los perfiles de IA", "fr": "Suggestions pour les profils IA", "it": "Suggerimenti per i profili IA"},
	}
	problems = map[string]map[string]string{
		"no_access": {"tr": "Rolünüz buna artık izin vermediği için durdu", "en": "It stopped because your role no longer allows it",
			"de": "Gestoppt, weil Ihre Rolle es nicht mehr erlaubt", "es": "Se detuvo porque su rol ya no lo permite",
			"fr": "Arrêtée, car votre rôle ne le permet plus", "it": "Si è fermata perché il suo ruolo non lo consente più"},
		"failing": {"tr": "Üst üste üç kez çalışamadığı için durdu", "en": "It stopped after failing three times in a row",
			"de": "Gestoppt, weil es dreimal hintereinander fehlschlug", "es": "Se detuvo tras fallar tres veces seguidas",
			"fr": "Arrêtée après trois échecs de suite", "it": "Si è fermata dopo tre errori di fila"},
		codeCreditsLow: {"tr": "AI kredisi azaldı, kalanı müşterilere cevap veren profillere ayrıldı", "en": "AI credits are low, the rest is kept for the profiles that answer customers",
			"de": "Die KI-Credits sind knapp, der Rest bleibt für die Profile, die Kunden antworten", "es": "Quedan pocos créditos de IA, el resto se reserva para los perfiles que responden a los clientes",
			"fr": "Les crédits IA sont bas, le reste est réservé aux profils qui répondent aux clients", "it": "I crediti IA sono pochi, il resto è riservato ai profili che rispondono ai clienti"},
	}
	taskReady = map[string]string{"tr": "Sonuç Ora sohbetinizde", "en": "The result is in your chat with Ora", "de": "Das Ergebnis steht in Ihrem Chat mit Ora",
		"es": "El resultado está en su chat con Ora", "fr": "Le résultat est dans votre conversation avec Ora", "it": "Il risultato è nella sua chat con Ora"}
	taskWaits = map[string]string{"tr": "Bir değişiklik onayınızı bekliyor", "en": "A change waits for your approval", "de": "Eine Änderung wartet auf Ihre Freigabe",
		"es": "Un cambio espera su aprobación", "fr": "Une modification attend votre approbation", "it": "Una modifica attende la sua approvazione"}
	figureNames = map[string]map[string]string{
		itemWaiting: {"tr": "Yanıt bekleyen", "en": "Waiting for an answer", "de": "Warten auf Antwort", "es": "Esperan respuesta",
			"fr": "En attente d’une réponse", "it": "In attesa di risposta"},
		itemUnanswered: {"tr": "Cevapsız soru", "en": "Unanswered questions", "de": "Unbeantwortete Fragen", "es": "Preguntas sin respuesta",
			"fr": "Questions sans réponse", "it": "Domande senza risposta"},
		itemHandovers: {"tr": "Devredilen sohbet", "en": "Handed over", "de": "Übergeben", "es": "Transferidas", "fr": "Transférées", "it": "Passate al team"},
		itemTeam: {"tr": "Ekibin yanıtlamadığı soru", "en": "Not answered by the team", "de": "Vom Team nicht beantwortet", "es": "Sin respuesta del equipo",
			"fr": "Sans réponse de l’équipe", "it": "Senza risposta del team"},
		itemReplies: {"tr": "AI yanıtı", "en": "AI answers", "de": "KI-Antworten", "es": "Respuestas de la IA", "fr": "Réponses de l’IA", "it": "Risposte dell’IA"},
	}
)

// languages names the member's language to the model.
var languages = map[string]string{"tr": "Turkish", "en": "English", "de": "German", "es": "Spanish", "fr": "French", "it": "Italian"}
