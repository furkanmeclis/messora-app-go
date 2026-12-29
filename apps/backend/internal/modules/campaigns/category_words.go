package campaigns

import (
	"fmt"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/modules/metacost"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
)

// The words of campaign.category_changed ({reason}), in every language.

var categoryNames = map[string]map[string]string{
	"MARKETING": {"tr": "Pazarlama", "en": "Marketing", "de": "Marketing", "es": "Marketing", "fr": "Marketing", "it": "Marketing"},
	"UTILITY":   {"tr": "Hizmet", "en": "Utility", "de": "Utility", "es": "Utilidad", "fr": "Utilitaire", "it": "Utilità"},
	"AUTHENTICATION": {"tr": "Kimlik doğrulama", "en": "Authentication", "de": "Authentifizierung", "es": "Autenticación",
		"fr": "Authentification", "it": "Autenticazione"},
}

func categoryName(category, lang string) string {
	if w, ok := categoryNames[strings.ToUpper(category)]; ok {
		return w[lang]
	}
	return category
}

var (
	// old category, new category, money spent, people left
	wordsCategoryChanged = map[string]string{
		"tr": "Meta şablonun kategorisini değiştirdi: %s → %s. Şu ana kadarki maliyet: %s. Kalan kişi: %d.",
		"en": "Meta changed the template's category: %s → %s. Cost so far: %s. People left: %d.",
		"de": "Meta hat die Kategorie der Vorlage geändert: %s → %s. Bisherige Kosten: %s. Verbleibende Personen: %d.",
		"es": "Meta ha cambiado la categoría de la plantilla: %s → %s. Coste hasta ahora: %s. Personas restantes: %d.",
		"fr": "Meta a changé la catégorie du modèle : %s → %s. Coût à ce jour : %s. Personnes restantes : %d.",
		"it": "Meta ha cambiato la categoria del modello: %s → %s. Costo finora: %s. Persone rimanenti: %d.",
	}
	// what the rest costs now, what it would have cost
	wordsCategoryCost = map[string]string{
		"tr": "Kalan tahmini maliyet: %s (önceki kategoride %s).",
		"en": "Estimated cost of the rest: %s (%s in the old category).",
		"de": "Geschätzte Restkosten: %s (in der alten Kategorie %s).",
		"es": "Coste estimado restante: %s (%s en la categoría anterior).",
		"fr": "Coût restant estimé : %s (%s dans l’ancienne catégorie).",
		"it": "Costo stimato rimanente: %s (%s nella vecchia categoria).",
	}
	wordsCategoryNoCost = map[string]string{
		"tr": "Kalan maliyet tahmin edilemedi.",
		"en": "The cost of the rest could not be estimated.",
		"de": "Die Restkosten konnten nicht geschätzt werden.",
		"es": "No se ha podido estimar el coste restante.",
		"fr": "Le coût restant n’a pas pu être estimé.",
		"it": "Non è stato possibile stimare il costo rimanente.", //nolint:misspell // Italian "possibile"
	}
	wordsCategoryDecide = map[string]string{
		"tr": "Devam etmek veya iptal etmek için kampanyayı açın.",
		"en": "Open the campaign to continue or cancel it.",
		"de": "Öffnen Sie die Kampagne, um sie fortzusetzen oder abzubrechen.",
		"es": "Abra la campaña para continuarla o cancelarla.", //nolint:misspell // Spanish "continuarla"
		"fr": "Ouvrez la campagne pour la poursuivre ou l’annuler.",
		"it": "Apri la campagna per continuarla o annullarla.", //nolint:misspell // Italian "continuarla"
	}
	categoryUnreadWords = map[string]string{
		"tr": "Şablonun kategorisi Meta'dan 15 dakikadır okunamıyor, bu yüzden gönderim yapılmadı. Devam etmek veya iptal etmek için kampanyayı açın.",
		"en": "Meta could not be asked for the template's category for 15 minutes, so nothing was sent. Open the campaign to continue or cancel it.",
		"de": "Die Kategorie der Vorlage konnte 15 Minuten lang nicht bei Meta abgefragt werden, daher wurde nichts gesendet. Öffnen Sie die Kampagne, um sie fortzusetzen oder abzubrechen.",
		"es": "Durante 15 minutos no se ha podido consultar a Meta la categoría de la plantilla, así que no se ha enviado nada. Abra la campaña para continuarla o cancelarla.", //nolint:misspell // Spanish "continuarla"
		"fr": "La catégorie du modèle n’a pas pu être demandée à Meta pendant 15 minutes, rien n’a donc été envoyé. Ouvrez la campagne pour la poursuivre ou l’annuler.",
		"it": "Per 15 minuti non è stato possibile chiedere a Meta la categoria del modello, quindi non è stato inviato nulla. Apri la campagna per continuarla o annullarla.", //nolint:misspell // Italian "possibile"
	}
)

func categoryChangedWords(ch CategoryChange) map[string]string {
	money := func(amount *string, lang string) string {
		if amount == nil {
			return "?"
		}
		m, err := metacost.ParseMicros(*amount)
		if err != nil {
			return *amount + " " + ch.Currency
		}
		return templates.FormatMoney(templates.Money{Minor: (int64(m) + 5000) / 10_000, Currency: ch.Currency}, lang)
	}
	out := map[string]string{}
	for _, lang := range notify.Languages {
		text := fmt.Sprintf(wordsCategoryChanged[lang], categoryName(ch.Approved, lang), categoryName(ch.Current, lang), money(&ch.Spent, lang), ch.Remaining)
		if ch.RemainingCost != nil {
			text += " " + fmt.Sprintf(wordsCategoryCost[lang], money(ch.RemainingCost, lang), money(ch.RemainingCostBefore, lang))
		} else {
			text += " " + wordsCategoryNoCost[lang]
		}
		out[lang] = text + " " + wordsCategoryDecide[lang]
	}
	return out
}
