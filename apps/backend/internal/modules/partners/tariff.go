package partners

import (
	"context"
	"regexp"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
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
	settings, err := s.q.ListPartnerTemplateSettings(ctx)
	if err != nil {
		return nil, err
	}
	mapped := map[string]string{}
	for _, st := range settings {
		mapped[st.TemplateName] = st.CompanyNameVariable
	}
	out := make([]api.PartnerTemplate, 0, len(tpls))
	for _, row := range tpls {
		t := row.MessageTemplate
		sh := campaigns.ShapeOf(t.Components, t.ParameterFormat, t.Category)
		credits, src := costOf(costs, t.Name, t.Language)
		v := api.PartnerTemplate{Name: t.Name, Language: t.Language, Category: t.Category, AccountId: t.AccountID, AccountName: row.AccountName,
			Credits: credits, CostSource: api.PartnerTemplateCostSource(src)}
		v.Variables.Named = sh.Named
		v.Variables.Header = nonNil(sh.Header)
		v.Variables.Body = nonNil(sh.Body)
		v.CompanyName = companyToAPI(CompanyVariable(sh, mapped[t.Name]))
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

func companyToAPI(variable, source string) api.PartnerTemplateCompanyName {
	out := api.PartnerTemplateCompanyName{Source: api.PartnerTemplateCompanyNameSource(source)}
	if variable != "" {
		out.Variable = &variable
	}
	return out
}

// SetCompanyName chooses the variable of a template that carries the
// sub-customer's display name (nil: back to the convention, company_name).
func (s *Service) SetCompanyName(ctx context.Context, name string, variable *string) (api.PartnerTemplateCompanyNameResult, error) {
	out := api.PartnerTemplateCompanyNameResult{TemplateName: name}
	if !templateName.MatchString(name) {
		return out, apperr.Validation("templateName", "A template name (a-z, 0-9, _)")
	}
	if variable != nil {
		if _, _, ok := splitVariable(*variable); !ok {
			return out, apperr.Validation("variable", "header.<key> or body.<key>, e.g. body.1 or body.company")
		}
	}
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		approved := "APPROVED"
		tpls, err := q.ListTemplates(ctx, db.ListTemplatesParams{Status: &approved})
		if err != nil {
			return err
		}
		var shape *campaigns.Shape
		for _, row := range tpls {
			if t := row.MessageTemplate; t.Name == name {
				sh := campaigns.ShapeOf(t.Components, t.ParameterFormat, t.Category)
				shape = &sh
				break
			}
		}
		if shape == nil {
			return apperr.NotFound("No approved template with this name")
		}
		mapped := ""
		if variable == nil {
			if err := q.DeletePartnerTemplateSetting(ctx, name); err != nil {
				return err
			}
		} else {
			comp, key, _ := splitVariable(*variable)
			if !slices.Contains(varsOf(*shape, comp), key) {
				return apperr.Validation("variable", "The template has no "+comp+" variable "+key)
			}
			var by *uuid.UUID
			if p := principal.From(ctx); p != nil && p.Kind == principal.KindUser {
				by = &p.ID
			}
			if _, err := q.UpsertPartnerTemplateSetting(ctx, db.UpsertPartnerTemplateSettingParams{TemplateName: name,
				CompanyNameVariable: *variable, UpdatedBy: by}); err != nil {
				return err
			}
			mapped = *variable
		}
		out.CompanyName = companyToAPI(CompanyVariable(*shape, mapped))
		return audit.Record(ctx, q, audit.Entry{Action: "partner_template.company_name", EntityType: "partner_template",
			Changes: map[string]any{"template_name": name, "variable": variable}})
	})
	return out, err
}
