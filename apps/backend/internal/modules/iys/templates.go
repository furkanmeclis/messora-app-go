package iys

import (
	"context"
	"encoding/json"
	"regexp"
	"strings"
	"unicode"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
)

// Template findings: hints of what a marketing template seems to lack,
// never a block (docs/IYS.md §7).
const (
	FindingTradeName = "missing_trade_name"
	FindingMersis    = "missing_mersis"
	FindingOptOut    = "missing_opt_out"
	FindingContact   = "missing_contact"
)

// optOutWords count as a way to opt out besides the company's stop
// keywords.
var optOutWords = []string{"ret", "iptal", "stop"}

var (
	urlRe   = regexp.MustCompile(`(?i)(https?://|www\.)\S+`)
	emailRe = regexp.MustCompile(`\S+@\S+\.\w+`)
	phoneRe = regexp.MustCompile(`\+?\d[\d\s().-]{8,}\d`)
)

// fold lower-cases Turkish text so that İ/I/ı/i compare equal.
func fold(s string) string {
	return strings.ToLower(strings.NewReplacer("İ", "i", "I", "i", "ı", "i").Replace(s))
}

func words(s string) []string {
	return strings.FieldsFunc(fold(s), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}

func digitsOf(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	return b.String()
}

type component struct {
	Type    string `json:"type"`
	Text    string `json:"text"`
	Buttons []struct {
		Type        string `json:"type"`
		Text        string `json:"text"`
		URL         string `json:"url"`
		PhoneNumber string `json:"phone_number"`
	} `json:"buttons"`
}

// CheckTemplate lists what a marketing template seems to lack for İYS:
// the sender's name, the MERSİS number (companies), a way to opt out (the
// company's stop keywords, RET or iptal, in the text or a quick reply) and
// a way to reach the sender (a phone, address or link).
func CheckTemplate(t db.MessageTemplate, s db.IysSetting, stopKeywords []string) []string {
	if consent.MessageCategory(t.Category) != consent.Marketing {
		return nil
	}
	var cs []component
	_ = json.Unmarshal(t.Components, &cs)
	var text []string
	optOut, contact := false, false
	stops := append(append([]string{}, optOutWords...), stopKeywords...)
	for _, c := range cs {
		if c.Text != "" {
			text = append(text, c.Text)
		}
		for _, b := range c.Buttons {
			switch strings.ToUpper(b.Type) {
			case "URL":
				contact = contact || b.URL != ""
			case "PHONE_NUMBER":
				contact = contact || b.PhoneNumber != ""
			case "QUICK_REPLY":
				optOut = optOut || matchesAny(b.Text, stops)
			}
		}
	}
	all := strings.Join(text, "\n")
	optOut = optOut || matchesAny(all, stops)
	contact = contact || urlRe.MatchString(all) || emailRe.MatchString(all) || phoneRe.MatchString(all)

	var out []string
	name := strOr(s.TradeName)
	if s.SenderKind == "sole_trader" {
		name = strOr(s.SoleTraderName)
	}
	if name == "" || !strings.Contains(fold(all), fold(name)) {
		out = append(out, FindingTradeName)
	}
	if s.SenderKind != "sole_trader" {
		m := strOr(s.Mersis)
		if m == "" || !strings.Contains(digitsOf(all), m) {
			out = append(out, FindingMersis)
		}
	}
	if !optOut {
		out = append(out, FindingOptOut)
	}
	if !contact {
		out = append(out, FindingContact)
	}
	return out
}

// matchesAny: one of the keywords is a whole word (or phrase) of text.
func matchesAny(text string, keywords []string) bool {
	ws := " " + strings.Join(words(text), " ") + " "
	for _, k := range keywords {
		kw := strings.Join(words(k), " ")
		if kw != "" && strings.Contains(ws, " "+kw+" ") {
			return true
		}
	}
	return false
}

// TemplateChecks lists the workspace's marketing templates with their
// findings.
func (s *Service) TemplateChecks(ctx context.Context) ([]api.IysTemplateCheck, error) {
	if err := s.ensureActive(ctx); err != nil {
		return nil, err
	}
	row, _, err := load(ctx, s.q)
	if err != nil {
		return nil, err
	}
	stops, err := stopKeywords(ctx, s.q)
	if err != nil {
		return nil, err
	}
	ts, err := s.q.ListMarketingTemplates(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.IysTemplateCheck, 0, len(ts))
	for _, t := range ts {
		c := api.IysTemplateCheck{Findings: []api.IysTemplateFinding{}}
		c.Template.Id, c.Template.Name, c.Template.Language, c.Template.Status = t.ID, t.Name, t.Language, t.Status
		for _, f := range CheckTemplate(t, row, stops) {
			c.Findings = append(c.Findings, api.IysTemplateFinding(f))
		}
		out = append(out, c)
	}
	return out, nil
}

// TemplateFindings are the findings of one template when the extension is
// set up (the campaign preflight); nil otherwise.
func (s *Service) TemplateFindings(ctx context.Context, q *db.Queries, t db.MessageTemplate) ([]string, error) {
	row, exists, err := load(ctx, q)
	if err != nil || !exists || !configuredOf(row) {
		return nil, err
	}
	stops, err := stopKeywords(ctx, q)
	if err != nil {
		return nil, err
	}
	return CheckTemplate(t, row, stops), nil
}

func stopKeywords(ctx context.Context, q *db.Queries) ([]string, error) {
	set, err := consent.CachedSettings(ctx, q)
	if err != nil {
		return nil, err
	}
	return set.Keywords.Stop, nil
}
