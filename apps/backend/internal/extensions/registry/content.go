package registry

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"
)

// Text is a text per language ({tr, en} at least).
type Text map[string]string

// In returns the text in lang, else in English.
func (t Text) In(lang string) string {
	if v := t[lang]; v != "" {
		return v
	}
	return t[Fallback]
}

// Content is a content pack's content.yaml (schema/content.schema.json).
type Content struct {
	Tags        []ContentTag        `json:"tags"`
	Groups      []ContentGroup      `json:"groups"`
	Segments    []ContentSegment    `json:"segments"`
	Templates   []ContentTemplate   `json:"templates"`
	Automations []ContentAutomation `json:"automations"`
}

// ContentTag is a tag a pack adds.
type ContentTag struct {
	ID    string `json:"id"`
	Name  Text   `json:"name"`
	Color string `json:"color"`
}

// ContentGroup is a contact group a pack adds (empty).
type ContentGroup struct {
	ID          string `json:"id"`
	Name        Text   `json:"name"`
	Description Text   `json:"description"`
}

// ContentSegment is a segment a pack adds. Definition may hold texts per
// language and "$tag:<id>" references (Localize).
type ContentSegment struct {
	ID          string          `json:"id"`
	Name        Text            `json:"name"`
	Description Text            `json:"description"`
	Definition  json.RawMessage `json:"definition"`
}

// ContentTemplate is a WhatsApp template a pack adds as a draft.
type ContentTemplate struct {
	ID       string              `json:"id"`
	Category string              `json:"category"`
	Name     Text                `json:"name"`
	Header   Text                `json:"header"`
	Body     Text                `json:"body"`
	Footer   Text                `json:"footer"`
	Examples map[string][]string `json:"examples"`
	Buttons  []Text              `json:"buttons"`
}

// ContentAutomation is an automation a pack adds (disabled). Trigger and
// Steps may hold texts per language and "$tag:<id>" references.
type ContentAutomation struct {
	ID          string          `json:"id"`
	Name        Text            `json:"name"`
	Description Text            `json:"description"`
	TriggerType string          `json:"trigger_type"`
	Trigger     json.RawMessage `json:"trigger"`
	Steps       json.RawMessage `json:"steps"`
	// Setup are the values the member chooses after installing; their
	// step fields stay empty until then.
	Setup []ContentSetup `json:"setup"`
}

// ContentSetup is a value of an automation the member chooses after
// installing: the step's field, with its label per language.
type ContentSetup struct {
	StepID string `json:"step_id"`
	Field  string `json:"field"`
	Label  Text   `json:"label"`
}

// ParseContent decodes a version's content.
func ParseContent(raw json.RawMessage) (Content, error) {
	var c Content
	if len(raw) == 0 {
		return c, nil
	}
	if err := json.Unmarshal(raw, &c); err != nil {
		return c, fmt.Errorf("registry: content: %w", err)
	}
	return c, nil
}

// Empty reports whether the pack adds nothing.
func (c Content) Empty() bool {
	return len(c.Tags)+len(c.Groups)+len(c.Segments)+len(c.Templates)+len(c.Automations) == 0
}

// TagNames are the pack's tag names in lang, by tag id.
func (c Content) TagNames(lang string) map[string]string {
	out := make(map[string]string, len(c.Tags))
	for _, t := range c.Tags {
		out[t.ID] = t.Name.In(lang)
	}
	return out
}

// Template is the pack's template of id.
func (c Content) Template(id string) (ContentTemplate, bool) {
	for _, t := range c.Templates {
		if t.ID == id {
			return t, true
		}
	}
	return ContentTemplate{}, false
}

// Automation is the pack's automation of id.
func (c Content) Automation(id string) (ContentAutomation, bool) {
	for _, a := range c.Automations {
		if a.ID == id {
			return a, true
		}
	}
	return ContentAutomation{}, false
}

// TagRef starts a reference to one of the pack's tags.
const TagRef = "$tag:"

// Localize rewrites a JSON value for lang: an object whose keys are only
// languages and include English is a text per language and becomes its
// value in lang (else English); a string "$tag:<id>" becomes the name of
// the pack's tag <id> (tags by id).
func Localize(raw json.RawMessage, lang string, tags map[string]string) (json.RawMessage, error) {
	if len(raw) == 0 {
		return raw, nil
	}
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		return nil, err
	}
	out, err := localize(v, lang, tags)
	if err != nil {
		return nil, err
	}
	return json.Marshal(out)
}

func isText(m map[string]any) bool {
	if _, ok := m[Fallback]; !ok {
		return false
	}
	for k := range m {
		if !slices.Contains(Languages, k) {
			return false
		}
	}
	return true
}

func localize(v any, lang string, tags map[string]string) (any, error) {
	switch x := v.(type) {
	case map[string]any:
		if isText(x) {
			if t, ok := x[lang]; ok {
				return localize(t, lang, tags)
			}
			return localize(x[Fallback], lang, tags)
		}
		out := make(map[string]any, len(x))
		for k, e := range x {
			l, err := localize(e, lang, tags)
			if err != nil {
				return nil, err
			}
			out[k] = l
		}
		return out, nil
	case []any:
		out := make([]any, len(x))
		for i, e := range x {
			l, err := localize(e, lang, tags)
			if err != nil {
				return nil, err
			}
			out[i] = l
		}
		return out, nil
	case string:
		if id, ok := strings.CutPrefix(x, TagRef); ok {
			name, found := tags[id]
			if !found {
				return nil, fmt.Errorf("unknown tag %q", id)
			}
			return name, nil
		}
		return x, nil
	default:
		return v, nil
	}
}

// Meta's limits for template parts (characters).
const (
	maxHeader = 60
	maxBody   = 1024
	maxFooter = 60
	maxButton = 25
)

var variableRe = regexp.MustCompile(`\{\{(\d+)\}\}`)

// Variables returns the highest {{n}} of a template text and whether the
// variables are numbered 1…n without a gap.
func Variables(text string) (int, bool) {
	seen := map[int]bool{}
	highest := 0
	for _, m := range variableRe.FindAllStringSubmatch(text, -1) {
		n, _ := strconv.Atoi(m[1])
		seen[n] = true
		highest = max(highest, n)
	}
	return highest, len(seen) == highest
}

// checkContent checks what the schema cannot: unique ids, tag references
// in every language, and Meta's rules for templates.
func checkContent(raw json.RawMessage) error {
	c, err := ParseContent(raw)
	if err != nil {
		return err
	}
	var errs []error
	fail := func(format string, a ...any) { errs = append(errs, fmt.Errorf(format, a...)) }
	unique := func(kind string, ids []string) {
		seen := map[string]bool{}
		for _, id := range ids {
			if seen[id] {
				fail("%s %q appears twice", kind, id)
			}
			seen[id] = true
		}
	}
	ids := func(n int, id func(int) string) []string {
		out := make([]string, n)
		for i := range out {
			out[i] = id(i)
		}
		return out
	}
	unique("tag", ids(len(c.Tags), func(i int) string { return c.Tags[i].ID }))
	unique("group", ids(len(c.Groups), func(i int) string { return c.Groups[i].ID }))
	unique("segment", ids(len(c.Segments), func(i int) string { return c.Segments[i].ID }))
	unique("template", ids(len(c.Templates), func(i int) string { return c.Templates[i].ID }))
	unique("automation", ids(len(c.Automations), func(i int) string { return c.Automations[i].ID }))

	for _, lang := range Languages {
		tags := c.TagNames(lang)
		names := map[string]string{}
		for id, n := range tags {
			if other, dup := names[strings.ToLower(n)]; dup {
				fail("tags %q and %q have the same name in %s", other, id, lang)
			}
			names[strings.ToLower(n)] = id
		}
		for _, s := range c.Segments {
			if _, err := Localize(s.Definition, lang, tags); err != nil {
				fail("segment %q: %v", s.ID, err)
			}
		}
		for _, a := range c.Automations {
			if _, err := Localize(a.Trigger, lang, tags); err != nil {
				fail("automation %q: trigger: %v", a.ID, err)
			}
			if _, err := Localize(a.Steps, lang, tags); err != nil {
				fail("automation %q: steps: %v", a.ID, err)
			}
		}
	}

	for _, t := range c.Templates {
		for _, lang := range Languages {
			body := t.Body.In(lang)
			n, ok := Variables(body)
			if !ok {
				fail("template %q (%s): variables must be {{1}} … {{%d}} without a gap", t.ID, lang, n)
			}
			trimmed := strings.TrimSpace(body)
			if variableRe.MatchString(trimmed) && (strings.HasPrefix(trimmed, "{{") || strings.HasSuffix(trimmed, "}}")) {
				fail("template %q (%s): the body may not start or end with a variable", t.ID, lang)
			}
			examples := t.Examples[lang]
			if examples == nil {
				examples = t.Examples[Fallback]
			}
			if len(examples) != n {
				fail("template %q (%s): %d examples for %d variables", t.ID, lang, len(examples), n)
			}
			if utf8.RuneCountInString(body) > maxBody {
				fail("template %q (%s): the body is longer than %d characters", t.ID, lang, maxBody)
			}
			if h := t.Header.In(lang); utf8.RuneCountInString(h) > maxHeader || strings.Contains(h, "{{") {
				fail("template %q (%s): the header is longer than %d characters or has a variable", t.ID, lang, maxHeader)
			}
			if f := t.Footer.In(lang); utf8.RuneCountInString(f) > maxFooter || strings.Contains(f, "{{") {
				fail("template %q (%s): the footer is longer than %d characters or has a variable", t.ID, lang, maxFooter)
			}
			for _, b := range t.Buttons {
				if utf8.RuneCountInString(b.In(lang)) > maxButton {
					fail("template %q (%s): button %q is longer than %d characters", t.ID, lang, b.In(lang), maxButton)
				}
			}
		}
	}
	return errors.Join(errs...)
}
