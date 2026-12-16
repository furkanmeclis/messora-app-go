package search

import (
	"context"
	_ "embed" // help_articles.json
	"encoding/json"
	"slices"
	"strings"
	"sync"

	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// helpArticles is the title and the description of every help article,
// generated from apps/website/src/content/help (make help-articles). The
// slug is the same in both languages.
//
//go:embed help_articles.json
var helpArticles []byte

type articleText struct {
	Title       string `json:"title" yaml:"title"`
	Description string `json:"description" yaml:"description"`
}

type article struct {
	Slug string      `json:"slug"`
	TR   articleText `json:"tr"`
	EN   articleText `json:"en"`
}

// articles decodes helpArticles once.
var articles = sync.OnceValues(func() (list []article, err error) {
	err = json.Unmarshal(helpArticles, &list)
	return list, err
})

// notInApp are articles about plans, payments, codes and rewards. The
// mobile app has nothing of billing, and a search must not bring it in.
var notInApp = []string{"billing-and-plans", "discount-and-bonus-codes", "referral-programme"}

// The help center's address per language of its pages.
const (
	helpTR = "https://messora.tech/help"
	helpEN = "https://messora.tech/en/help"
)

// HelpArticles is the source of the help articles. base returns the help
// center address of the platform's branding: the articles exist in
// Messora's own help center only, so a platform with another one, or none,
// has no hits. Turkish shows the Turkish article, every other language the
// English one; the words of both find it.
func HelpArticles(base func(ctx context.Context) string) Source {
	return func(ctx context.Context, p *principal.Principal, lang string) ([]Entry, error) {
		if b := strings.TrimRight(base(ctx), "/"); b != helpTR && b != helpEN {
			return nil, nil
		}
		list, err := articles()
		if err != nil {
			return nil, err
		}
		out := make([]Entry, 0, len(list))
		for _, a := range list {
			if p.Mobile() && slices.Contains(notInApp, a.Slug) {
				continue
			}
			shown, other, at := a.EN, a.TR, helpEN
			if lang == "tr" {
				shown, other, at = a.TR, a.EN, helpTR
			}
			out = append(out, Entry{Key: a.Slug, URL: at + "/" + a.Slug, Title: shown.Title, Subtitle: shown.Description,
				Also: []string{other.Title, other.Description}})
		}
		return out, nil
	}
}
