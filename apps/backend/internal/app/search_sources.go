package app

import (
	"context"

	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// wireSearch connects the kinds the search matches live (no index) to the
// modules that list them.
func wireSearch(s *search.Service, market *extensions.Service, rt *platformcfg.Source) {
	// The ready automations are Market content packs now, found as
	// extensions; the kind stays (store app 1.0.1 names it) and finds
	// nothing.
	s.SetSource(search.KindPresets, func(context.Context, *principal.Principal, string) ([]search.Entry, error) { return nil, nil })
	s.SetSource(search.KindExtensions, extensionEntries(market))
	s.SetSource(search.KindHelp, search.HelpArticles(func(ctx context.Context) string { return rt.Get(ctx).Branding.HelpURL }))
}

// extensionEntries is the market as the company sees it, found by the
// texts of the person's language and English and by category. The rollout,
// the platform switches and a version taken out of the market apply as in
// GET /extensions (an extension the plan does not offer is listed there
// locked, so it is found).
func extensionEntries(market *extensions.Service) search.Source {
	return func(ctx context.Context, _ *principal.Principal, lang string) ([]search.Entry, error) {
		list, err := market.ForSearch(ctx, lang)
		if err != nil {
			return nil, err
		}
		out := make([]search.Entry, 0, len(list))
		for _, e := range list {
			en := search.Entry{Key: e.Key, URL: "/market/" + e.Key, Title: e.Name, Subtitle: e.Summary, Also: []string{e.Key, e.EnglishName, e.EnglishSummary}}
			for _, c := range e.Categories {
				en.Also = append(en.Also, c, categoryWords[c])
			}
			if e.Installed {
				en.Status = "installed"
			}
			out = append(out, en)
		}
		return out, nil
	}
}

// categoryWords are the names of the market's categories in the panel's
// languages (apps/web/src/i18n/messages/*/market.ts), also as people type
// them without the hyphen.
var categoryWords = map[string]string{
	"crm":        "CRM müşteri ilişkileri customer relationship",
	"ecommerce":  "E-ticaret eticaret E-commerce ecommerce Comercio electrónico",
	"erp":        "ERP",
	"support":    "Destek Support Assistenza Soporte",
	"automation": "Otomasyon Automation Automatisierung Automatisation Automazione Automatización",
	"calendar":   "Takvim Calendar Kalender Agenda Calendario",
	"payments":   "Ödemeler Payments Zahlungen Paiements Pagamenti Pagos",
	"shipping":   "Kargo Shipping Versand Livraison Spedizioni Envíos",
	"marketing":  "Pazarlama Marketing",
	"forms":      "Formlar Forms Formulare Formulaires Moduli Formularios",
	"analytics":  "Analiz Analytics Analyse Analisi Analítica",
	"education":  "Eğitim Education Bildung Éducation Formazione Educación",
	"content":    "İçerik Content Inhalte Contenu Contenuti Contenido",
	"addon":      "Eklenti Add-on addon Module Componente aggiuntivo Complemento",
	"service":    "Hizmet Service Dienst Servizio Servicio",
	"automation-recipes": "Hazır otomasyonlar hazir otomasyon Ready automations ready-made automation presets Fertige Automationen " +
		"Automatisations prêtes Automazioni pronte Automatizaciones listas",
}
