// Package pricewatch checks the prices Messora calculates with against the
// pages their owners publish: Meta's rate cards and the AI providers' price
// lists (docs/AI.md "Price check").
//
// None of them offers prices through an API, and none promises the shape of
// its page. The pages are therefore only read and compared: a check never
// changes a price. It records what it read, warns when it fails or finds a
// difference, and a platform admin applies a new price (or imports Meta's
// card). A page that no longer reads as expected is an error, never a guess.
package pricewatch

import (
	"context"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

// Source is a page that is checked.
type Source string

// The sources. DeepSeek is none: Messora never pays for it (the platform
// refuses its keys).
const (
	Meta      Source = "meta"
	OpenAI    Source = "openai"
	Anthropic Source = "anthropic"
	Gemini    Source = "gemini"
)

// Sources lists them in display order.
var Sources = []Source{Meta, OpenAI, Anthropic, Gemini}

// urls are the official pages in the text form their owners serve.
var urls = map[Source]string{
	Meta:      "https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md",
	OpenAI:    "https://developers.openai.com/api/docs/pricing.md",
	Anthropic: "https://platform.claude.com/docs/en/about-claude/pricing.md",
	Gemini:    "https://aistudio.google.com/docs/pricing.md",
}

// ModelPrice is what a provider's page says about a model, in US dollars
// per 1M tokens.
type ModelPrice struct {
	Model string `json:"model"`
	ai.Rates
	Thresholds []ai.Threshold `json:"thresholds,omitempty"`
}

// ErrPage is a page that does not read as expected.
var ErrPage = errors.New("the page does not read as expected")

func pageErr(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrPage, fmt.Sprintf(format, args...))
}

const maxPage = 8 << 20

// fetch downloads a page. A redirect to another host is refused: only the
// official one may answer.
func fetch(ctx context.Context, c *http.Client, url string) (string, error) {
	hc := *c
	hc.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) > 5 || req.URL.Host != via[0].URL.Host {
			return errors.New("redirected to " + req.URL.Host)
		}
		return nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Accept", "text/markdown, text/plain, */*;q=0.1")
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; price-check/1.0)")
	res, err := hc.Do(req)
	if err != nil {
		return "", err
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return "", fmt.Errorf("HTTP %d", res.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(res.Body, maxPage+1))
	if err != nil {
		return "", err
	}
	if len(b) > maxPage {
		return "", pageErr("larger than %d MB", maxPage>>20)
	}
	return string(b), nil
}

// ── Meta ───────────────────────────────────────────────────────────────────

const longDate = "January 2, 2006"

var (
	metaCurrentRe  = regexp.MustCompile(`our current rates and volume tiers, effective ([A-Z][a-z]+ \d{1,2}, \d{4})`)
	metaUpcomingRe = regexp.MustCompile(`(?m)^#+ Rate cards effective ([A-Z][a-z]+ \d{1,2}, \d{4})`)
)

// parseMeta reads the dates of the rate cards the page offers, oldest
// first: the current card and the announced ones. Meta changes prices on
// the first day of a quarter only; any other date is a misread page.
func parseMeta(page string) ([]time.Time, error) {
	cur := metaCurrentRe.FindStringSubmatch(page)
	if cur == nil {
		return nil, pageErr("no date of the current rate cards")
	}
	var out []time.Time
	for _, m := range append([][]string{cur}, metaUpcomingRe.FindAllStringSubmatch(page, -1)...) {
		d, err := time.Parse(longDate, m[1])
		if err != nil || d.Day() != 1 || d.Month()%3 != 1 {
			return nil, pageErr("%q is not the start of a quarter", m[1])
		}
		if !slices.ContainsFunc(out, d.Equal) {
			out = append(out, d)
		}
	}
	slices.SortFunc(out, time.Time.Compare)
	return out, nil
}

// ── AI providers ───────────────────────────────────────────────────────────

var (
	tagRe    = regexp.MustCompile(`(?s)<sup>.*?</sup>|</?[a-zA-Z][^>]*>`)
	spaceRe  = regexp.MustCompile(`\s+`)
	dollarRe = regexp.MustCompile(`^\$(\d+(?:\.\d+)?)$`)
	parenRe  = regexp.MustCompile(`\s*\(.*$`)
	idRe     = regexp.MustCompile(`^[a-z0-9][a-z0-9.-]*$`)
)

// table is a Markdown table: the header cells and the rows.
type table struct {
	head []string
	rows [][]string
}

// tables reads the Markdown tables of text.
func tables(text string) []table {
	var out []table
	var cur *table
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if len(line) < 2 || line[0] != '|' || line[len(line)-1] != '|' {
			cur = nil
			continue
		}
		cells := strings.Split(line[1:len(line)-1], "|")
		for i := range cells {
			cells[i] = strings.TrimSpace(tagRe.ReplaceAllString(cells[i], ""))
		}
		switch {
		case cur == nil:
			out = append(out, table{head: cells})
			cur = &out[len(out)-1]
		case strings.Trim(strings.Join(cells, ""), "-: ") == "":
		default:
			cur.rows = append(cur.rows, cells)
		}
	}
	return out
}

// cell returns the row's value under the header name.
func (t table) cell(row []string, name string) (string, bool) {
	i := slices.IndexFunc(t.head, func(h string) bool { return strings.EqualFold(h, name) })
	if i < 0 || i >= len(row) {
		return "", false
	}
	return row[i], true
}

// rates reads the named columns of a row. Input and output are required;
// "-" in another column is no price.
func (t table) rates(row []string, strip, in, out, cached, cw5, cw1 string) (ai.Rates, error) {
	var r ai.Rates
	for _, c := range []struct {
		dst  **string
		name string
		must bool
	}{{&r.Input, in, true}, {&r.Output, out, true}, {&r.CachedInput, cached, false}, {&r.CacheWrite5m, cw5, false}, {&r.CacheWrite1h, cw1, false}} {
		if c.name == "" {
			continue
		}
		v, ok := t.cell(row, c.name)
		if !ok {
			return r, pageErr("no column %q", c.name)
		}
		v = strings.TrimSpace(strings.TrimSuffix(v, strip))
		m := dollarRe.FindStringSubmatch(v)
		switch {
		case m != nil:
			*c.dst = &m[1]
		case v == "-" && !c.must:
		default:
			return r, pageErr("%q in column %q is not a price", v, c.name)
		}
	}
	return r, nil
}

var anthropicOverRe = regexp.MustCompile(`\(for prompts (up to|over) ([\d,]+) tokens\)`)

// parseAnthropic reads the first table of the page: one row per model, two
// where long prompts cost more.
func parseAnthropic(page string) ([]ModelPrice, []string, error) {
	const in = "Base input tokens"
	for _, t := range tables(page) {
		if !slices.Contains(t.head, in) {
			continue
		}
		var out []ModelPrice
		for _, row := range t.rows {
			name := parenRe.ReplaceAllString(row[0], "")
			id := strings.ToLower(strings.NewReplacer(" ", "-", ".", "-").Replace(name))
			if !strings.HasPrefix(id, "claude-") || !idRe.MatchString(id) {
				return nil, nil, pageErr("%q is not a model", row[0])
			}
			r, err := t.rates(row, "/ MTok", in, "Output tokens", "Cache hits and refreshes", "5m cache writes", "1h cache writes")
			if err != nil {
				return nil, nil, err
			}
			i := slices.IndexFunc(out, func(m ModelPrice) bool { return m.Model == id })
			over := anthropicOverRe.FindStringSubmatch(row[0])
			switch {
			case over != nil && over[1] == "over":
				n, err := strconv.ParseInt(strings.ReplaceAll(over[2], ",", ""), 10, 64)
				if err != nil || i < 0 {
					return nil, nil, pageErr("%q has no base price", row[0])
				}
				out[i].Thresholds = append(out[i].Thresholds, ai.Threshold{InputTokensOver: n, Rates: r})
			case i >= 0:
				return nil, nil, pageErr("%q is listed twice", row[0])
			default:
				out = append(out, ModelPrice{Model: id, Rates: r})
			}
		}
		return out, nil, nil
	}
	return nil, nil, pageErr("no price table")
}

var openaiLongRe = regexp.MustCompile(`Above ([\d,]+) input tokens`)

// parseOpenAI reads the two tables under "Standard pricing data": models
// with a price for long requests, and models with one price.
func parseOpenAI(page string) ([]ModelPrice, []string, error) {
	const head = "### Standard pricing data"
	_, rest, ok := strings.Cut(page, head)
	if !ok {
		return nil, nil, pageErr("no section %q", head)
	}
	if i := strings.Index(rest, "\n#"); i >= 0 {
		rest = rest[:i]
	}
	var out []ModelPrice
	for _, t := range tables(rest) {
		long := slices.Contains(t.head, "Short context input")
		if !long && !slices.Contains(t.head, "Input") {
			continue
		}
		var over int64
		if long {
			m := openaiLongRe.FindStringSubmatch(page)
			if m == nil {
				return nil, nil, pageErr("no limit of the short context")
			}
			over, _ = strconv.ParseInt(strings.ReplaceAll(m[1], ",", ""), 10, 64)
		}
		for _, row := range t.rows {
			m := ModelPrice{Model: parenRe.ReplaceAllString(row[0], "")}
			if !idRe.MatchString(m.Model) || slices.ContainsFunc(out, func(x ModelPrice) bool { return x.Model == m.Model }) {
				return nil, nil, pageErr("%q is not a model, or listed twice", row[0])
			}
			var err error
			if !long {
				m.Rates, err = t.rates(row, "", "Input", "Output", "Cached input", "", "")
			} else if m.Rates, err = t.rates(row, "", "Short context input", "Short context output", "Short context cached input", "Short context 30m write", ""); err == nil {
				if v, _ := t.cell(row, "Long context input"); v != "-" {
					var r ai.Rates
					r, err = t.rates(row, "", "Long context input", "Long context output", "Long context cached input", "Long context 30m write", "")
					m.Thresholds = []ai.Threshold{{InputTokensOver: over, Rates: r}}
				}
			}
			if err != nil {
				return nil, nil, err
			}
			out = append(out, m)
		}
	}
	return out, nil, nil
}

var (
	geminiIDRe    = regexp.MustCompile("\\[`([a-z0-9.-]+)`\\]\\(")
	geminiTableRe = regexp.MustCompile(`(?s)\nStandard\s*\n(.*?)</table>`)
	geminiRowRe   = regexp.MustCompile(`(?s)<tr>(.*?)</tr>`)
	geminiCellRe  = regexp.MustCompile(`(?s)<t[hd][^>]*>(.*?)</t[hd]>`)
	itemRe        = regexp.MustCompile(`\$(\d+(?:\.\d+)?)([^$]*)`)
	promptsRe     = regexp.MustCompile(`^, prompts (<=|>) (\d+)k(?: tokens)?`)
	untilRe       = regexp.MustCompile(`\s*(through|starting) ([A-Z][a-z]+ \d{1,2}, \d{4})\.?`)
	forRe         = regexp.MustCompile(`^\s*\(([a-z /,]+)\)\*?`)
)

const implicitOnly = "Implicit caching only (explicit caching is not supported)."

// geminiCell reads a price cell as of day: the price, and the one above a
// prompt length. Prices of other media, of storage and of other days are
// passed over; anything else in the cell makes it unreadable (false).
func geminiCell(cell string, day time.Time) (base, long *string, over int64, ok bool) {
	for _, m := range itemRe.FindAllStringSubmatch(cell, -1) {
		v, tail := m[1], m[2]
		if strings.Contains(tail, "per hour (storage price)") {
			continue
		}
		if f := forRe.FindStringSubmatch(tail); f != nil {
			if !strings.Contains(f[1], "text") {
				continue
			}
			tail = tail[len(f[0]):]
		}
		isLong := false
		if p := promptsRe.FindStringSubmatch(tail); p != nil {
			n, _ := strconv.ParseInt(p[2], 10, 64)
			over, isLong, tail = n*1000, p[1] == ">", tail[len(p[0]):]
		}
		if u := untilRe.FindStringSubmatch(tail); u != nil {
			d, err := time.Parse(longDate, u[2])
			if err != nil {
				return nil, nil, 0, false
			}
			if u[1] == "through" && day.After(d) || u[1] == "starting" && day.Before(d) {
				continue
			}
			tail = strings.Replace(tail, u[0], "", 1)
		}
		if strings.Trim(strings.Replace(tail, implicitOnly, "", 1), ` .\`) != "" {
			return nil, nil, 0, false
		}
		dst := &base
		if isLong {
			dst = &long
		}
		if *dst != nil {
			return nil, nil, 0, false
		}
		*dst = &v
	}
	return base, long, over, base != nil && (long != nil) == (over > 0)
}

// parseGemini reads the first ("Standard") table of each model. Models with
// another kind of price (per minute, per image) are returned as unread.
func parseGemini(page string, day time.Time) ([]ModelPrice, []string, error) {
	var out []ModelPrice
	var unread []string
	for _, sec := range strings.Split(page, "\n## ")[1:] {
		t := geminiTableRe.FindStringSubmatchIndex(sec)
		if t == nil {
			continue
		}
		var ids []string
		for _, m := range geminiIDRe.FindAllStringSubmatch(sec[:t[0]], -1) {
			ids = append(ids, m[1])
		}
		cells := map[string]string{}
		for _, row := range geminiRowRe.FindAllStringSubmatch(sec[t[2]:t[3]], -1) {
			c := geminiCellRe.FindAllStringSubmatch(row[1], -1)
			if len(c) < 2 {
				continue
			}
			text := func(s string) string {
				return strings.TrimSpace(spaceRe.ReplaceAllString(html.UnescapeString(tagRe.ReplaceAllString(s, " ")), " "))
			}
			cells[text(c[0][1])] = text(c[len(c)-1][1])
		}
		if !strings.Contains(cells["Feature"], "per 1M tokens in USD") {
			unread = append(unread, ids...)
			continue
		}
		var in, cached string
		for k, v := range cells {
			switch {
			case k == "Input price" || strings.HasPrefix(k, "Input price (text"):
				in = v
			case k == "Context caching price":
				cached = v
			}
		}
		m := ModelPrice{}
		var t1, t2, t3 *string
		var o1, o2, o3 int64
		var ok1, ok2 bool
		m.Input, t1, o1, ok1 = geminiCell(in, day)
		m.Output, t2, o2, ok2 = geminiCell(cells["Output price (including thinking tokens)"], day)
		if !ok1 || !ok2 || o1 != o2 {
			unread = append(unread, ids...)
			continue
		}
		var ok3 bool
		if m.CachedInput, t3, o3, ok3 = geminiCell(cached, day); !ok3 || o3 != o1 {
			m.CachedInput, t3 = nil, nil
		}
		if o1 > 0 {
			m.Thresholds = []ai.Threshold{{InputTokensOver: o1, Rates: ai.Rates{Input: t1, Output: t2, CachedInput: t3}}}
		}
		for _, id := range ids {
			m.Model = id
			out = append(out, m)
		}
	}
	return out, unread, nil
}

// parseModels reads a provider's page.
func parseModels(src Source, page string, day time.Time) (models []ModelPrice, unread []string, err error) {
	switch src {
	case Anthropic:
		models, unread, err = parseAnthropic(page)
	case OpenAI:
		models, unread, err = parseOpenAI(page)
	case Gemini:
		models, unread, err = parseGemini(page, day)
	default:
		return nil, nil, fmt.Errorf("pricewatch: %q lists no models", src)
	}
	if err == nil && len(models) == 0 {
		err = pageErr("no model prices")
	}
	return models, unread, err
}
