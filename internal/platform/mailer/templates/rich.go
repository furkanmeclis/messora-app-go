package templates

import (
	"html"
	htmltemplate "html/template"
	"net/url"
	"regexp"
	"strconv"
	"strings"
)

// Rich text in e-mails (Phase 18 P15): a support reply and the support
// team's signature are Markdown written in the panel's editor. They are
// rendered here into the design system's inline-styled HTML (every
// element with a colour carries its theming class) and into plain text.
// Only a safe subset is understood — paragraphs, headings, lists and
// checklists, quotes, code, rules, simple tables, bold, italic,
// strikethrough, inline code, http(s)/mailto links and, for signatures,
// https images; everything else is text and every value is escaped, so no
// markup of the author's own reaches the e-mail.

func init() {
	for k, p := range map[string]preset{
		"mdP":     {"m-text", "margin:0 0 16px 0;font-family:" + fontBody + ";font-size:16px;line-height:24px;color:" + colNight + ";"},
		"mdH":     {"m-text", "margin:24px 0 8px 0;font-family:" + fontHead + ";font-size:16px;line-height:24px;font-weight:700;color:" + colNight + ";"},
		"mdList":  {"m-text", "margin:0 0 16px 0;padding:0 0 0 24px;font-family:" + fontBody + ";font-size:16px;line-height:24px;color:" + colNight + ";"},
		"mdLi":    {"m-text", "margin:0 0 4px 0;color:" + colNight + ";"},
		"mdQuote": {"m-muted", "margin:0 0 16px 0;padding:0 0 0 16px;border-left:3px solid " + colLine + ";font-family:" + fontBody + ";font-size:16px;line-height:24px;color:" + colMuted + ";"},
		"mdPre":   {"m-box m-text", "margin:0 0 16px 0;padding:12px 16px;background-color:" + colFog + ";border:1px solid " + colLine + ";border-radius:12px;font-family:" + fontMono + ";font-size:13px;line-height:20px;color:" + colNight + ";white-space:pre-wrap;word-break:break-word;"},
		"mdCode":  {"m-box m-text", "padding:1px 4px;background-color:" + colFog + ";border-radius:4px;font-family:" + fontMono + ";font-size:14px;color:" + colNight + ";"},
		"mdHr":    {"m-muted", "margin:24px 0;border:0;border-top:1px solid " + colLine + ";height:0;color:" + colLine + ";"},
		"mdTable": {"m-box", "margin:0 0 16px 0;border-collapse:collapse;border:1px solid " + colLine + ";"},
		"mdCell":  {"m-text", "padding:8px 12px;border:1px solid " + colLine + ";font-family:" + fontBody + ";font-size:14px;line-height:20px;color:" + colNight + ";vertical-align:top;"},
		"mdImg":   {"", "display:block;max-width:240px;max-height:96px;width:auto;height:auto;border:0;outline:none;text-decoration:none;margin:0 0 8px 0;"},
		// The signature: a rule, then smaller muted text.
		"sig":    {"m-muted", "margin:24px 0 0 0;padding:16px 0 0 0;border-top:1px solid " + colLine + ";font-family:" + fontBody + ";font-size:14px;line-height:20px;color:" + colMuted + ";"},
		"sigP":   {"m-muted", "margin:0 0 8px 0;font-family:" + fontBody + ";font-size:14px;line-height:20px;color:" + colMuted + ";"},
		"quoted": {"m-muted", "margin:0 0 16px 0;font-family:" + fontBody + ";font-size:13px;line-height:20px;color:" + colMuted + ";"},
	} {
		presets[k] = p
	}
}

func attr(name string) string {
	p := presets[name]
	a := `style="` + p.style + `"`
	if p.class != "" {
		a = `class="` + p.class + `" ` + a
	}
	return a
}

var (
	reHeading = regexp.MustCompile(`^(#{1,6})\s+(.*)$`)
	reBullet  = regexp.MustCompile(`^\s*[-*+]\s+(.*)$`)
	reOrdered = regexp.MustCompile(`^\s*\d{1,9}[.)]\s+(.*)$`)
	reTask    = regexp.MustCompile(`^\[( |x|X)\]\s+(.*)$`)
	reRule    = regexp.MustCompile(`^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$`)
	reTableSp = regexp.MustCompile(`^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$`)
)

type mdBlock struct {
	kind  string // p, h, ul, ol, quote, pre, hr, table
	lines []string
	rows  [][]string
}

// parseBlocks splits Markdown into blocks.
func parseBlocks(src string) []mdBlock {
	lines := strings.Split(strings.ReplaceAll(strings.ReplaceAll(src, "\r\n", "\n"), "\r", "\n"), "\n")
	var out []mdBlock
	var para []string
	flush := func() {
		if len(para) > 0 {
			out = append(out, mdBlock{kind: "p", lines: para})
			para = nil
		}
	}
	for i := 0; i < len(lines); i++ {
		l := lines[i]
		t := strings.TrimSpace(l)
		switch {
		case t == "":
			flush()
		case strings.HasPrefix(t, "```") || strings.HasPrefix(t, "~~~"):
			flush()
			fence := t[:3]
			var code []string
			for i++; i < len(lines) && !strings.HasPrefix(strings.TrimSpace(lines[i]), fence); i++ {
				code = append(code, lines[i])
			}
			out = append(out, mdBlock{kind: "pre", lines: code})
		case reRule.MatchString(t) && len(para) == 0:
			out = append(out, mdBlock{kind: "hr"})
		case reHeading.MatchString(t):
			flush()
			out = append(out, mdBlock{kind: "h", lines: []string{reHeading.FindStringSubmatch(t)[2]}})
		case strings.HasPrefix(t, ">"):
			flush()
			var q []string
			for ; i < len(lines) && strings.HasPrefix(strings.TrimSpace(lines[i]), ">"); i++ {
				q = append(q, strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(lines[i]), ">")))
			}
			i--
			out = append(out, mdBlock{kind: "quote", lines: q})
		case strings.HasPrefix(t, "|") && i+1 < len(lines) && reTableSp.MatchString(lines[i+1]):
			flush()
			b := mdBlock{kind: "table", rows: [][]string{cells(t)}}
			for i += 2; i < len(lines) && strings.HasPrefix(strings.TrimSpace(lines[i]), "|"); i++ {
				b.rows = append(b.rows, cells(strings.TrimSpace(lines[i])))
			}
			i--
			out = append(out, b)
		case reBullet.MatchString(l) || reOrdered.MatchString(l):
			flush()
			kind, re := "ul", reBullet
			if !reBullet.MatchString(l) {
				kind, re = "ol", reOrdered
			}
			var items []string
			for ; i < len(lines) && re.MatchString(lines[i]); i++ {
				items = append(items, re.FindStringSubmatch(lines[i])[1])
			}
			i--
			out = append(out, mdBlock{kind: kind, lines: items})
		default:
			para = append(para, t)
		}
	}
	flush()
	return out
}

func cells(row string) []string {
	row = strings.TrimSuffix(strings.TrimPrefix(row, "|"), "|")
	parts := strings.Split(row, "|")
	for i := range parts {
		parts[i] = strings.TrimSpace(parts[i])
	}
	return parts
}

// safeURL accepts http(s) and mailto links (images: https only).
func safeURL(raw string, image bool) (string, bool) {
	raw = strings.TrimSpace(raw)
	u, err := url.Parse(raw)
	if err != nil || strings.ContainsAny(raw, " \"'<>`") {
		return "", false
	}
	switch strings.ToLower(u.Scheme) {
	case "https":
		return u.String(), u.Host != ""
	case "http":
		return u.String(), !image && u.Host != ""
	case "mailto":
		return u.String(), !image && u.Opaque != ""
	}
	return "", false
}

var (
	reImage  = regexp.MustCompile(`!\[([^\]]*)\]\(([^)\s]+)\)`)
	reLink   = regexp.MustCompile(`\[([^\]]+)\]\(([^)\s]+)\)`)
	reAuto   = regexp.MustCompile(`<((?:https?://|mailto:)[^>\s]+)>`)
	reCode   = regexp.MustCompile("`([^`]+)`")
	reStrong = regexp.MustCompile(`\*\*([^*]+)\*\*|__([^_]+)__`)
	reEm     = regexp.MustCompile(`\*([^*\s][^*]*)\*|(?:^|\W)_([^_\s][^_]*)_`)
	reStrike = regexp.MustCompile(`~~([^~]+)~~`)
)

// inlineHTML renders one line of inline Markdown as escaped HTML.
func inlineHTML(s string, images bool) string {
	// Tokens keep code spans, links and images away from the other rules.
	s = strings.ReplaceAll(s, "\x00", "")
	s = hardBreak(s)
	var tokens []string
	keep := func(h string) string {
		tokens = append(tokens, h)
		return "\x00" + strconv.Itoa(len(tokens)-1) + "\x00"
	}
	// Backslash escapes (the editor writes \* for a literal *) stay text.
	s = reEscape.ReplaceAllStringFunc(s, func(m string) string { return keep(html.EscapeString(m[1:])) })
	s = reCode.ReplaceAllStringFunc(s, func(m string) string {
		return keep(`<code ` + attr("mdCode") + `>` + html.EscapeString(reCode.FindStringSubmatch(m)[1]) + `</code>`)
	})
	s = reImage.ReplaceAllStringFunc(s, func(m string) string {
		g := reImage.FindStringSubmatch(m)
		u, ok := safeURL(g[2], true)
		if !images || !ok {
			return keep(html.EscapeString(g[1]))
		}
		alt := strings.TrimSpace(g[1])
		if alt == "" {
			alt = "logo"
		}
		return keep(`<img src="` + html.EscapeString(u) + `" alt="` + html.EscapeString(alt) + `" ` + attr("mdImg") + `>`)
	})
	link := func(label, raw string) string {
		u, ok := safeURL(raw, false)
		if !ok {
			return html.EscapeString(label)
		}
		return `<a href="` + html.EscapeString(u) + `" target="_blank" rel="noopener" ` + attr("link") + `>` + inlineMarks(html.EscapeString(label)) + `</a>`
	}
	s = reLink.ReplaceAllStringFunc(s, func(m string) string {
		g := reLink.FindStringSubmatch(m)
		return keep(link(g[1], g[2]))
	})
	s = reAuto.ReplaceAllStringFunc(s, func(m string) string {
		g := reAuto.FindStringSubmatch(m)
		return keep(link(strings.TrimPrefix(g[1], "mailto:"), g[1]))
	})
	s = inlineMarks(html.EscapeString(s))
	for i, t := range tokens {
		s = strings.Replace(s, "\x00"+strconv.Itoa(i)+"\x00", t, 1)
	}
	return s
}

// inlineMarks applies bold, italic and strikethrough to escaped text.
func inlineMarks(s string) string {
	s = reStrong.ReplaceAllString(s, "<strong>$1$2</strong>")
	s = reStrike.ReplaceAllString(s, "<s>$1</s>")
	s = reEm.ReplaceAllStringFunc(s, func(m string) string {
		g := reEm.FindStringSubmatch(m)
		if g[1] != "" {
			return "<em>" + g[1] + "</em>"
		}
		return strings.TrimSuffix(m, "_"+g[2]+"_") + "<em>" + g[2] + "</em>"
	})
	return s
}

// inlineText renders one line of inline Markdown as plain text.
func inlineText(s string) string {
	s = hardBreak(s)
	s = reImage.ReplaceAllString(s, "$1")
	s = reLink.ReplaceAllStringFunc(s, func(m string) string {
		g := reLink.FindStringSubmatch(m)
		if strings.TrimPrefix(g[2], "mailto:") == g[1] || g[2] == g[1] {
			return g[1]
		}
		return g[1] + " (" + strings.TrimPrefix(g[2], "mailto:") + ")"
	})
	s = reAuto.ReplaceAllString(s, "$1")
	s = reCode.ReplaceAllString(s, "$1")
	s = reStrong.ReplaceAllString(s, "$1$2")
	s = reStrike.ReplaceAllString(s, "$1")
	return reEscape.ReplaceAllString(s, "$1")
}

// reEscape is a Markdown backslash escape of ASCII punctuation.
var reEscape = regexp.MustCompile("\\\\([!-/:-@\\[-`{-~])")

// hardBreak drops a line's hard-break marker (a trailing backslash or two
// spaces): the lines of a paragraph are joined with breaks anyway.
func hardBreak(s string) string {
	s = strings.TrimRight(s, " ")
	if strings.HasSuffix(s, "\\") && !strings.HasSuffix(s, "\\\\") {
		s = strings.TrimSuffix(s, "\\")
	}
	return s
}

func listItem(it string, images bool, render func(string, bool) string) (string, string) {
	if m := reTask.FindStringSubmatch(it); m != nil {
		box := "☐ "
		if m[1] != " " {
			box = "☑ "
		}
		return box, render(m[2], images)
	}
	return "", render(it, images)
}

// MarkdownHTML renders Markdown for the body of an e-mail; images (https
// only) are kept when images is true (signatures).
func MarkdownHTML(md string, images bool) htmltemplate.HTML {
	return htmltemplate.HTML(markdownHTML(md, images, "mdP")) // #nosec G203 -- every value is escaped above
}

func markdownHTML(md string, images bool, para string) string {
	var b strings.Builder
	for _, blk := range parseBlocks(md) {
		switch blk.kind {
		case "p":
			parts := make([]string, len(blk.lines))
			for i, l := range blk.lines {
				parts[i] = inlineHTML(l, images)
			}
			b.WriteString(`<p ` + attr(para) + `>` + strings.Join(parts, "<br>") + `</p>`)
		case "h":
			b.WriteString(`<p ` + attr("mdH") + `>` + inlineHTML(blk.lines[0], images) + `</p>`)
		case "ul", "ol":
			b.WriteString(`<` + blk.kind + ` ` + attr("mdList") + `>`)
			for _, it := range blk.lines {
				box, text := listItem(it, images, inlineHTML)
				b.WriteString(`<li ` + attr("mdLi") + `>` + box + text + `</li>`)
			}
			b.WriteString(`</` + blk.kind + `>`)
		case "quote":
			parts := make([]string, len(blk.lines))
			for i, l := range blk.lines {
				parts[i] = inlineHTML(l, images)
			}
			b.WriteString(`<p ` + attr("mdQuote") + `>` + strings.Join(parts, "<br>") + `</p>`)
		case "pre":
			b.WriteString(`<pre ` + attr("mdPre") + `>` + html.EscapeString(strings.Join(blk.lines, "\n")) + `</pre>`)
		case "hr":
			b.WriteString(`<hr ` + attr("mdHr") + `>`)
		case "table":
			b.WriteString(`<table role="presentation" cellpadding="0" cellspacing="0" ` + attr("mdTable") + `>`)
			for i, row := range blk.rows {
				b.WriteString("<tr>")
				for _, c := range row {
					cell := inlineHTML(c, images)
					if i == 0 {
						cell = "<strong>" + cell + "</strong>"
					}
					b.WriteString(`<td ` + attr("mdCell") + `>` + cell + `</td>`)
				}
				b.WriteString("</tr>")
			}
			b.WriteString("</table>")
		}
	}
	return b.String()
}

// MarkdownText renders Markdown as the plain-text part of an e-mail.
func MarkdownText(md string) string {
	var b strings.Builder
	for i, blk := range parseBlocks(md) {
		if i > 0 {
			b.WriteString("\n")
		}
		switch blk.kind {
		case "p", "h":
			for _, l := range blk.lines {
				b.WriteString(inlineText(l) + "\n")
			}
		case "ul", "ol":
			for j, it := range blk.lines {
				box, text := listItem(it, false, func(s string, _ bool) string { return inlineText(s) })
				mark := "- "
				if blk.kind == "ol" {
					mark = strconv.Itoa(j+1) + ". "
				}
				b.WriteString(mark + box + text + "\n")
			}
		case "quote":
			for _, l := range blk.lines {
				b.WriteString("> " + inlineText(l) + "\n")
			}
		case "pre":
			b.WriteString(strings.Join(blk.lines, "\n") + "\n")
		case "hr":
			b.WriteString("----\n")
		case "table":
			for _, row := range blk.rows {
				parts := make([]string, len(row))
				for j, c := range row {
					parts[j] = inlineText(c)
				}
				b.WriteString(strings.Join(parts, " | ") + "\n")
			}
		}
	}
	return strings.TrimRight(b.String(), "\n")
}

// signatureHTML is the signature block: a rule and the smaller text.
func signatureHTML(md string) htmltemplate.HTML {
	md = strings.TrimSpace(md)
	if md == "" {
		return ""
	}
	return htmltemplate.HTML(`<div ` + attr("sig") + `>` + markdownHTML(md, true, "sigP") + `</div>`) // #nosec G203 -- escaped by markdownHTML
}
