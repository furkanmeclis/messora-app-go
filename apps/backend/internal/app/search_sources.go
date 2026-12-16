package app

import (
	"context"

	"github.com/furkanmeclis/messora-app-go/internal/modules/automation"
	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/modules/search"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// wireSearch connects the kinds the search matches live (no index) to the
// modules that list them.
func wireSearch(s *search.Service, market *extensions.Service, rt *platformcfg.Source) {
	s.SetSource(search.KindPresets, presetEntries)
	s.SetSource(search.KindExtensions, extensionEntries(market))
	s.SetSource(search.KindHelp, search.HelpArticles(func(ctx context.Context) string { return rt.Get(ctx).Branding.HelpURL }))
}

// presetEntries are the ready-made automations, found by their Turkish and
// English texts. The page scrolls to the preset of the fragment.
func presetEntries(_ context.Context, _ *principal.Principal, lang string) ([]search.Entry, error) {
	ps, err := automation.Presets()
	if err != nil {
		return nil, err
	}
	if lang != "tr" {
		lang = "en"
	}
	out := make([]search.Entry, 0, len(ps))
	for _, p := range ps {
		out = append(out, search.Entry{Key: p.Key, URL: "/automations/presets#" + p.Key, Title: p.Title.For(lang), Subtitle: p.Description.For(lang),
			Also: []string{p.Title.TR, p.Title.EN, p.Description.TR, p.Description.EN}})
	}
	return out, nil
}

// extensionEntries is the market as the company sees it: the same list as
// GET /extensions, so the rollout, the plan and a version taken out of the
// market apply to the search as well.
func extensionEntries(market *extensions.Service) search.Source {
	return func(ctx context.Context, _ *principal.Principal, lang string) ([]search.Entry, error) {
		list, err := market.List(ctx, lang)
		if err != nil {
			return nil, err
		}
		english := list
		if lang != "en" {
			if english, err = market.List(ctx, "en"); err != nil {
				return nil, err
			}
		}
		also := map[string][]string{}
		for _, e := range english {
			also[e.Key] = []string{e.Key, e.Name, e.Summary}
		}
		out := make([]search.Entry, 0, len(list))
		for _, e := range list {
			en := search.Entry{Key: e.Key, URL: "/market/" + e.Key, Title: e.Name, Subtitle: e.Summary, Also: also[e.Key]}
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
}
