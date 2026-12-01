package partners

import (
	"context"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The template credit tariff (docs/PARTNERS.md "Template tariff"): what
// one send of a template costs a sub-customer. A language's own cost wins
// over the template's cost for every language; without either a send
// costs DefaultCost.

// DefaultCost is the credits of a template without a tariff.
const DefaultCost = 1

// MaxCost bounds the cost of one send.
const MaxCost = 1_000_000

// Cost sources.
const (
	SourceLanguage = "language"
	SourceTemplate = "template"
	SourceDefault  = "default"
)

var (
	templateName = regexp.MustCompile(`^[a-z0-9_]{1,512}$`)
	languageCode = regexp.MustCompile(`^[A-Za-z]{2,3}(_[A-Za-z0-9]{2,8})?$`)
)

// costOf picks the cost of (name, language) from the tariff rows.
func costOf(rows []db.PartnerTemplateCost, name, language string) (int64, string) {
	general, found := int64(DefaultCost), false
	for _, r := range rows {
		if r.TemplateName != name {
			continue
		}
		switch r.Language {
		case language:
			return r.Credits, SourceLanguage
		case "":
			general, found = r.Credits, true
		}
	}
	if found {
		return general, SourceTemplate
	}
	return DefaultCost, SourceDefault
}

// TemplateCost returns what one send of the template costs a
// sub-customer, in q's transaction (the sending path; ctx: the provider's
// tenant).
func (s *Service) TemplateCost(ctx context.Context, q *db.Queries, name, language string) (int64, error) {
	rows, err := q.GetPartnerTemplateCosts(ctx, db.GetPartnerTemplateCostsParams{TemplateName: name, Language: language})
	if err != nil {
		return 0, err
	}
	c, _ := costOf(rows, name, language)
	return c, nil
}

// Templates lists the approved templates of the provider's numbers with
// their variables and cost.
func (s *Service) Templates(ctx context.Context) ([]api.PartnerTemplate, error) {
	approved := "APPROVED"
	tpls, err := s.q.ListTemplates(ctx, db.ListTemplatesParams{Status: &approved})
	if err != nil {
		return nil, err
	}
	costs, err := s.q.ListPartnerTemplateCosts(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.PartnerTemplate, 0, len(tpls))
	for _, t := range tpls {
		sh := campaigns.ShapeOf(t.Components, t.ParameterFormat, t.Category)
		credits, src := costOf(costs, t.Name, t.Language)
		v := api.PartnerTemplate{Name: t.Name, Language: t.Language, Category: t.Category, AccountId: t.AccountID, AccountName: t.AccountName,
			Credits: credits, CostSource: api.PartnerTemplateCostSource(src)}
		v.Variables.Named = sh.Named
		v.Variables.Header = nonNil(sh.Header)
		v.Variables.Body = nonNil(sh.Body)
		out = append(out, v)
	}
	return out, nil
}

func nonNil(v []string) []string {
	if v == nil {
		return []string{}
	}
	return v
}

// SetTemplateCost stores the cost of a template (for every language, or
// for one).
func (s *Service) SetTemplateCost(ctx context.Context, name string, in api.PartnerTemplateCostRequest) (api.PartnerTemplateCost, error) {
	if !templateName.MatchString(name) {
		return api.PartnerTemplateCost{}, apperr.Validation("templateName", "A template name: lowercase letters, digits and _")
	}
	lang := strings.TrimSpace(deref(in.Language))
	if lang != "" && !languageCode.MatchString(lang) {
		return api.PartnerTemplateCost{}, apperr.Validation("language", "A language code such as tr or en_US")
	}
	if in.Credits < 0 || in.Credits > MaxCost {
		return api.PartnerTemplateCost{}, apperr.Validation("credits", "A whole number of credits from 0 to 1,000,000")
	}
	who := actorOf(ctx)
	var row db.PartnerTemplateCost
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		var err error
		row, err = q.UpsertPartnerTemplateCost(ctx, db.UpsertPartnerTemplateCostParams{TemplateName: name, Language: lang, Credits: in.Credits,
			UpdatedBy: who.id})
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "partner_template_cost.set", EntityType: "partner_template_cost", EntityID: &row.ID,
			Changes: map[string]any{"template": name, "language": lang, "credits": in.Credits}})
	})
	if err != nil {
		return api.PartnerTemplateCost{}, err
	}
	out := api.PartnerTemplateCost{TemplateName: row.TemplateName, Credits: row.Credits, UpdatedAt: row.UpdatedAt}
	if row.Language != "" {
		out.Language = &row.Language
	}
	return out, nil
}
