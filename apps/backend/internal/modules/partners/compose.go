package partners

import (
	"encoding/json"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// The company name (docs/PARTNERS.md "Company name"): every send fills one
// template variable with the sub-customer's display_name, so the
// provider's single template carries each customer's own name.
//
//  1. A value the request gives for that variable wins.
//  2. The variable is the one the provider chose for the template
//     (PUT /partner/templates/{name}/company-name: "body.1",
//     "header.firma"), for every language of the template.
//  3. Without a choice, a header or body variable named company_name
//     (body first) is filled.
//  4. Otherwise nothing is filled.

// ConventionVariable is the variable name filled without a choice.
const ConventionVariable = "company_name"

// Company name variable sources.
const (
	CompanyMapped     = "mapped"
	CompanyConvention = "convention"
	CompanyNone       = "none"
)

var variableRef = regexp.MustCompile(`^(header|body)\.([A-Za-z0-9_]{1,64})$`)

// splitVariable parses "body.1" into ("body", "1").
func splitVariable(v string) (component, key string, ok bool) {
	m := variableRef.FindStringSubmatch(v)
	if m == nil {
		return "", "", false
	}
	return m[1], m[2], true
}

// CompanyVariable returns the variable the display name fills for a
// template of shape sh: the provider's choice (mapped) when the template
// has it, else the convention, else none.
func CompanyVariable(sh campaigns.Shape, mapped string) (string, string) {
	if mapped != "" {
		if comp, key, ok := splitVariable(mapped); ok && slices.Contains(varsOf(sh, comp), key) {
			return mapped, CompanyMapped
		}
	}
	if slices.Contains(sh.Body, ConventionVariable) {
		return "body." + ConventionVariable, CompanyConvention
	}
	if slices.Contains(sh.Header, ConventionVariable) {
		return "header." + ConventionVariable, CompanyConvention
	}
	return "", CompanyNone
}

func varsOf(sh campaigns.Shape, component string) []string {
	if component == "header" {
		return sh.Header
	}
	return sh.Body
}

// Variables are a send's values: header and body variables by name or
// number, URL button suffixes by button position.
type Variables struct {
	Header  map[string]string
	Body    map[string]string
	Buttons map[string]string
}

// HeaderMedia is the file of a media header.
type HeaderMedia struct {
	Link, Filename string
}

const (
	maxVariable   = 1024
	maxButtonText = 2000
)

// Compose builds the template to send: the request's values, the
// sub-customer's display name in the company-name variable (unless the
// request gives it), every variable of the template filled. A template
// that needs what the Partner API cannot give (an OTP, a copy code, a
// Flow, a limited-time offer, a carousel, a location header) is refused.
func Compose(t db.MessageTemplate, mapped string, vars Variables, media *HeaderMedia, displayName string) (whatsapp.Template, error) {
	sh := campaigns.ShapeOf(json.RawMessage(t.Components), t.ParameterFormat, t.Category)
	out := whatsapp.Template{Name: t.Name, Language: whatsapp.TemplateLanguage{Code: t.Language}}
	if len(sh.OTP) > 0 || len(sh.CopyCode) > 0 || len(sh.Flow) > 0 || sh.LTO || len(sh.Cards) > 0 || sh.HeaderMedia == "location" {
		return out, apperr.Validation("template.name", "This template needs values the Partner API cannot send (a code, a Flow, an offer, a carousel or a location).")
	}
	header, body := clone(vars.Header), clone(vars.Body)
	if v, _ := CompanyVariable(sh, mapped); v != "" {
		comp, key, _ := splitVariable(v)
		target := body
		if comp == "header" {
			target = header
		}
		if _, given := target[key]; !given {
			target[key] = displayName
		}
	}
	if sh.HeaderMedia != "" {
		if media == nil || !strings.HasPrefix(media.Link, "https://") {
			return out, apperr.Validation("header_media.link", "This template has a "+sh.HeaderMedia+" header: give its https link.")
		}
		m := &whatsapp.Media{Link: media.Link}
		p := whatsapp.TemplateParameter{Type: sh.HeaderMedia}
		switch sh.HeaderMedia {
		case "image":
			p.Image = m
		case "video":
			p.Video = m
		default:
			m.Filename = media.Filename
			p.Type, p.Document = "document", m
		}
		out.Components = append(out.Components, whatsapp.TemplateComponent{Type: "header", Parameters: []whatsapp.TemplateParameter{p}})
	} else if media != nil {
		return out, apperr.Validation("header_media", "This template has no media header.")
	}
	hp, err := params("variables.header", sh.Header, header, sh.Named)
	if err != nil {
		return out, err
	}
	if len(hp) > 0 {
		out.Components = append(out.Components, whatsapp.TemplateComponent{Type: "header", Parameters: hp})
	}
	bp, err := params("variables.body", sh.Body, body, sh.Named)
	if err != nil {
		return out, err
	}
	if len(bp) > 0 {
		out.Components = append(out.Components, whatsapp.TemplateComponent{Type: "body", Parameters: bp})
	}
	for k := range vars.Buttons {
		if i, err := strconv.Atoi(k); err != nil || !slices.Contains(sh.URLButtons, i) {
			return out, apperr.Validation("variables.buttons."+k, "The template has no URL button with a variable at this position.")
		}
	}
	for _, i := range sh.URLButtons {
		v := vars.Buttons[strconv.Itoa(i)]
		if strings.TrimSpace(v) == "" || utf8.RuneCountInString(v) > maxButtonText {
			return out, apperr.Validation("variables.buttons."+strconv.Itoa(i), "Give the URL button's value.")
		}
		out.Components = append(out.Components, whatsapp.TemplateComponent{Type: "button", SubType: "url", Index: strconv.Itoa(i),
			Parameters: []whatsapp.TemplateParameter{{Type: "text", Text: v}}})
	}
	return out, nil
}

// params fills want (the template's variables, in order) from given; a
// value for a variable the template does not have is refused.
func params(field string, want []string, given map[string]string, named bool) ([]whatsapp.TemplateParameter, error) {
	for k := range given {
		if !slices.Contains(want, k) {
			return nil, apperr.Validation(field+"."+k, "The template has no variable "+k+".")
		}
	}
	out := make([]whatsapp.TemplateParameter, 0, len(want))
	for _, k := range want {
		v, ok := given[k]
		if !ok || strings.TrimSpace(v) == "" {
			return nil, apperr.Validation(field+"."+k, "Give a value for the variable "+k+".")
		}
		if utf8.RuneCountInString(v) > maxVariable {
			return nil, apperr.Validation(field+"."+k, "At most 1024 characters.")
		}
		p := whatsapp.TemplateParameter{Type: "text", Text: v}
		if named {
			p.ParameterName = k
		}
		out = append(out, p)
	}
	return out, nil
}

func clone(m map[string]string) map[string]string {
	out := make(map[string]string, len(m))
	for k, v := range m {
		out[k] = v
	}
	return out
}
