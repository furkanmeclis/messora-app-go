package feedback

import (
	"fmt"
	"slices"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The question sets.
const (
	setModule   = "module"
	setPeriodic = "periodic"
	setGeneral  = "general"
	setOptOut   = "opt_out"
	setPublish  = "publish"
	setListing  = "listing"
)

// StruggleBelow is the limit: a score below it also asks what was hardest.
const StruggleBelow = 6

// quoteKey is the answer that may be published.
const quoteKey = "liked"

// maxText is the longest question text, in characters.
const maxText = 500

// placeholder stands for the module's name in a question; the panel and the
// app put the name of their own menu there.
const placeholder = "{module}"

// texts are a set's texts: language → question key → text.
type texts = map[string]map[string]string

// setOrder is the order the admin panel lists the sets in.
var setOrder = []string{setModule, setPeriodic, setGeneral, setOptOut, setPublish, setListing}

// setKeys are the questions of each set, in the order they are asked.
var setKeys = map[string][]string{
	setModule:   {"liked", "score", "struggle", "wish"},
	setPeriodic: {"score", "liked", "complaint", "unused"},
	setGeneral:  {"liked", "score", "struggle", "wish"},
	setOptOut:   {"reason"},
	setPublish:  {"consent"},
	setListing:  {"consent", "question"},
}

// builtin are the texts of version 1.
var builtin = map[string]texts{
	setModule: {
		"tr": {"liked": "{module} kullanırken işinizi ne kolaylaştırdı?", "score": "{module} için 1 ile 10 arasında kaç puan verirsiniz?",
			"struggle": "Sizi en çok ne zorladı?", "wish": "Bu özelliğe ne eklenmesini isterdiniz?"},
		"en": {"liked": "What made your work easier when using {module}?", "score": "How would you rate {module} from 1 to 10?",
			"struggle": "What was hardest for you?", "wish": "What would you like us to add to it?"},
		"de": {"liked": "Was hat Ihnen die Arbeit mit {module} erleichtert?", "score": "Wie bewerten Sie {module} von 1 bis 10?",
			"struggle": "Was war für Sie am schwierigsten?", "wish": "Was sollen wir hier ergänzen?"},
		"fr": {"liked": "Qu'est-ce qui a facilité votre travail avec {module} ?", "score": "Quelle note de 1 à 10 donnez-vous à {module} ?",
			"struggle": "Qu'est-ce qui a été le plus difficile ?", "wish": "Qu'aimeriez-vous que nous y ajoutions ?"},
		"it": {"liked": "Che cosa ti ha semplificato il lavoro usando {module}?", "score": "Che voto da 1 a 10 dai a {module}?",
			"struggle": "Che cosa ti ha creato più difficoltà?", "wish": "Che cosa vorresti che aggiungessimo?"},
		"es": {"liked": "¿Qué le facilitó el trabajo al usar {module}?", "score": "¿Qué nota del 1 al 10 le da a {module}?",
			"struggle": "¿Qué le resultó más difícil?", "wish": "¿Qué le gustaría que añadiéramos?"},
	},
	setPeriodic: {
		"tr": {"score": "Son zamanlarda sık kullandığınız {module} için 1 ile 10 arasında kaç puan verirsiniz?", "liked": "{module} ile ilgili neden memnunsunuz?",
			"complaint": "{module} ile ilgili şikâyetiniz var mı?", "unused": "{module} bölümünü son zamanlarda neden kullanmadınız?"},
		"en": {"score": "You used {module} often lately. How would you rate it from 1 to 10?", "liked": "What do you like about {module}?",
			"complaint": "What bothers you about {module}?", "unused": "Why have you not used {module} lately?"},
		"de": {"score": "Sie haben {module} zuletzt oft genutzt. Wie bewerten Sie es von 1 bis 10?", "liked": "Was gefällt Ihnen an {module}?",
			"complaint": "Was stört Sie an {module}?", "unused": "Warum haben Sie {module} zuletzt nicht genutzt?"},
		"fr": {"score": "Vous avez souvent utilisé {module} ces derniers temps. Quelle note de 1 à 10 lui donnez-vous ?", "liked": "Qu'appréciez-vous dans {module} ?",
			"complaint": "Qu'est-ce qui vous gêne dans {module} ?", "unused": "Pourquoi n'avez-vous pas utilisé {module} ces derniers temps ?"},
		"it": {"score": "Di recente hai usato spesso {module}. Che voto gli dai da 1 a 10?", "liked": "Che cosa ti piace di {module}?",
			"complaint": "Che cosa non ti convince di {module}?", "unused": "Perché di recente non hai usato {module}?"},
		"es": {"score": "Últimamente ha usado mucho {module}. ¿Qué nota le da del 1 al 10?", "liked": "¿Qué le gusta de {module}?",
			"complaint": "¿Qué le molesta de {module}?", "unused": "¿Por qué no ha usado {module} últimamente?"},
	},
	setGeneral: {
		"tr": {"liked": "Messora işinizde neyi kolaylaştırdı?", "score": "Messora'ya 1 ile 10 arasında kaç puan verirsiniz?",
			"struggle": "Sizi en çok ne zorladı?", "wish": "Messora'ya ne eklenmesini isterdiniz?"},
		"en": {"liked": "What has Messora made easier in your work?", "score": "How would you rate Messora from 1 to 10?",
			"struggle": "What was hardest for you?", "wish": "What would you like us to add to Messora?"},
		"de": {"liked": "Was hat Messora Ihnen bei der Arbeit erleichtert?", "score": "Wie bewerten Sie Messora von 1 bis 10?",
			"struggle": "Was war für Sie am schwierigsten?", "wish": "Was sollen wir in Messora ergänzen?"},
		"fr": {"liked": "Qu'est-ce que Messora a facilité dans votre travail ?", "score": "Quelle note de 1 à 10 donnez-vous à Messora ?",
			"struggle": "Qu'est-ce qui a été le plus difficile ?", "wish": "Qu'aimeriez-vous que nous ajoutions à Messora ?"},
		"it": {"liked": "Che cosa ti ha semplificato Messora nel lavoro?", "score": "Che voto da 1 a 10 dai a Messora?",
			"struggle": "Che cosa ti ha creato più difficoltà?", "wish": "Che cosa vorresti che aggiungessimo a Messora?"},
		"es": {"liked": "¿Qué le ha facilitado Messora en su trabajo?", "score": "¿Qué nota del 1 al 10 le da a Messora?",
			"struggle": "¿Qué le resultó más difícil?", "wish": "¿Qué le gustaría que añadiéramos a Messora?"},
	},
	setOptOut: {
		"tr": {"reason": "Neden artık sorulmasını istemiyorsunuz?"},
		"en": {"reason": "Why would you rather not be asked?"},
		"de": {"reason": "Warum möchten Sie nicht mehr gefragt werden?"},
		"fr": {"reason": "Pourquoi préférez-vous ne plus être sollicité ?"},
		"it": {"reason": "Perché preferisci non ricevere più domande?"},
		"es": {"reason": "¿Por qué prefiere que no le preguntemos?"},
	},
	setPublish: {
		"tr": {"consent": "Cevabınızı tanıtım sitemizde paylaşabilir miyiz?"},
		"en": {"consent": "May we share your answer on our website?"},
		"de": {"consent": "Dürfen wir Ihre Antwort auf unserer Website zeigen?"},
		"fr": {"consent": "Pouvons-nous publier votre réponse sur notre site web ?"},
		"it": {"consent": "Possiamo pubblicare la tua risposta sul nostro sito?"},
		"es": {"consent": "¿Podemos publicar su respuesta en nuestro sitio web?"},
	},
	setListing: {
		"tr": {"consent": "Firmamızın adı ve yazdığım cevap, Messora'nın tanıtım sitesindeki \"Müşterilerimiz\" bölümünde gösterilebilir.",
			"question": "Messora yönetiminizde neyi kolaylaştırdı?"},
		"en": {"consent": "Our company's name and the answer I wrote may be shown in \"Our customers\" on Messora's website.",
			"question": "What has Messora made easier in running your business?"},
		"de": {"consent": "Der Name unserer Firma und meine Antwort dürfen auf der Website von Messora unter „Unsere Kunden“ gezeigt werden.",
			"question": "Was hat Messora Ihnen in der Unternehmensführung erleichtert?"},
		"fr": {"consent": "Le nom de notre entreprise et ma réponse peuvent être affichés dans la section « Nos clients » du site de Messora.",
			"question": "Qu'est-ce que Messora a facilité dans la gestion de votre entreprise ?"},
		"it": {"consent": "Il nome della nostra azienda e la mia risposta possono essere mostrati nella sezione \"I nostri clienti\" del sito di Messora.",
			"question": "Che cosa ha semplificato Messora nella gestione della tua azienda?"},
		"es": {"consent": "El nombre de nuestra empresa y mi respuesta pueden mostrarse en la sección «Nuestros clientes» del sitio web de Messora.", //nolint:misspell // Spanish "clientes"
			"question": "¿Qué le ha facilitado Messora en la gestión de su empresa?"},
	},
}

// questionSet is a set's texts in one version.
type questionSet struct {
	key     string
	version int64
	texts   texts
}

// text is question key in locale.
func (s questionSet) text(locale, key string) string { return s.texts[locale][key] }

// checkTexts checks an admin's texts of set key: every question in every
// language, none else, {module} where the built-in text has it.
func checkTexts(key string, in texts) (texts, error) {
	out := texts{}
	for l := range in {
		if !slices.Contains(Locales, l) {
			return nil, apperr.Validation("texts."+l, "Unknown language")
		}
	}
	for _, l := range Locales {
		out[l] = map[string]string{}
		for k := range in[l] {
			if !slices.Contains(setKeys[key], k) {
				return nil, apperr.Validation("texts."+l+"."+k, "Unknown question")
			}
		}
		for _, k := range setKeys[key] {
			field, v := "texts."+l+"."+k, strings.TrimSpace(in[l][k])
			switch {
			case v == "":
				return nil, apperr.Validation(field, "Every question needs a text in every language")
			case len([]rune(v)) > maxText:
				return nil, apperr.Validation(field, fmt.Sprintf("At most %d characters", maxText))
			case strings.Contains(builtin[key][l][k], placeholder) && !strings.Contains(v, placeholder):
				return nil, apperr.Validation(field, "Keep {module}: the module's name goes there")
			case !strings.Contains(builtin[key][l][k], placeholder) && strings.Contains(v, placeholder):
				return nil, apperr.Validation(field, "{module} has no name here")
			}
			out[l][k] = v
		}
	}
	return out, nil
}

// questions are what a part of a form asks.
func (s questionSet) questions(locale string, unused bool) []api.FeedbackQuestion {
	out := []api.FeedbackQuestion{}
	for _, k := range partKeys(s.key, unused) {
		q := api.FeedbackQuestion{Key: k, Type: api.FeedbackQuestionTypeText, Text: s.text(locale, k)}
		switch k {
		case "score":
			q.Type = api.FeedbackQuestionTypeScore
		case "struggle":
			q.Below = ptr(StruggleBelow)
		}
		out = append(out, q)
	}
	return out
}

// partKeys are the questions of a part: only why for an unused module.
func partKeys(set string, unused bool) []string {
	if set != setPeriodic {
		return setKeys[set]
	}
	if unused {
		return []string{"unused"}
	}
	return []string{"score", "liked", "complaint"}
}
