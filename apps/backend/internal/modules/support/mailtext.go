package support

import (
	"net/mail"
	"net/url"
	"regexp"
	"strings"
	"unicode"

	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
)

// Inbound e-mail text: the sender's text without the quoted
// history, a sanitized copy of the original HTML for the admin panel, and
// the signals that a message was written by a machine.

// maxHTML is the largest sanitized HTML kept for viewing.
const maxHTML = 500_000

// keptTags may appear in the sanitized HTML; everything else is dropped
// (its text kept), and dropContent elements go with their content.
var keptTags = map[atom.Atom]bool{
	atom.P: true, atom.Br: true, atom.Div: true, atom.Span: true, atom.B: true, atom.Strong: true, atom.I: true,
	atom.Em: true, atom.U: true, atom.S: true, atom.Strike: true, atom.Del: true, atom.A: true, atom.Ul: true,
	atom.Ol: true, atom.Li: true, atom.Blockquote: true, atom.Pre: true, atom.Code: true, atom.H1: true, atom.H2: true,
	atom.H3: true, atom.H4: true, atom.H5: true, atom.H6: true, atom.Table: true, atom.Thead: true, atom.Tbody: true,
	atom.Tfoot: true, atom.Tr: true, atom.Td: true, atom.Th: true, atom.Img: true, atom.Hr: true, atom.Small: true,
	atom.Sub: true, atom.Sup: true, atom.Center: true,
}

var dropContent = map[atom.Atom]bool{
	atom.Script: true, atom.Style: true, atom.Head: true, atom.Title: true, atom.Iframe: true, atom.Object: true,
	atom.Embed: true, atom.Svg: true, atom.Math: true, atom.Template: true, atom.Noscript: true, atom.Form: true,
	atom.Select: true, atom.Textarea: true, atom.Button: true, atom.Frameset: true, atom.Frame: true, atom.Applet: true,
}

// sanitizeHTML keeps a safe subset of an e-mail's HTML: structure and text,
// http(s)/mailto links (opening a new tab, no referrer), images only as
// data: or cid: (no remote image can track the reader) and no styles,
// scripts, forms, frames or event handlers. The result is a whole
// document for a sandboxed frame.
func sanitizeHTML(src string) string {
	doc, err := html.Parse(strings.NewReader(src))
	if err != nil {
		return ""
	}
	var b strings.Builder
	b.WriteString(`<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><base target="_blank"></head><body>`)
	var walk func(n *html.Node)
	walk = func(n *html.Node) {
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			switch c.Type {
			case html.TextNode:
				b.WriteString(html.EscapeString(c.Data))
			case html.ElementNode:
				if dropContent[c.DataAtom] {
					continue
				}
				if !keptTags[c.DataAtom] {
					walk(c)
					continue
				}
				attrs := keptAttrs(c)
				if c.DataAtom == atom.Img && attrs == "" {
					continue // no allowed source
				}
				b.WriteString("<" + c.DataAtom.String() + attrs + ">")
				if c.DataAtom == atom.Br || c.DataAtom == atom.Hr || c.DataAtom == atom.Img {
					continue
				}
				walk(c)
				b.WriteString("</" + c.DataAtom.String() + ">")
			case html.DocumentNode:
				walk(c)
			}
		}
	}
	walk(doc)
	b.WriteString("</body></html>")
	out := b.String()
	if len(out) > maxHTML {
		return ""
	}
	return out
}

// keptAttrs are an element's allowed attributes, escaped.
func keptAttrs(n *html.Node) string {
	var b strings.Builder
	add := func(k, v string) { b.WriteString(" " + k + `="` + html.EscapeString(v) + `"`) }
	switch n.DataAtom {
	case atom.A:
		for _, a := range n.Attr {
			if strings.EqualFold(a.Key, "href") && safeLink(a.Val) {
				add("href", strings.TrimSpace(a.Val))
				add("rel", "noopener noreferrer nofollow")
			}
		}
	case atom.Img:
		src := ""
		for _, a := range n.Attr {
			v := strings.TrimSpace(a.Val)
			switch strings.ToLower(a.Key) {
			case "src":
				l := strings.ToLower(v)
				if strings.HasPrefix(l, "data:image/") && !strings.HasPrefix(l, "data:image/svg") || strings.HasPrefix(l, "cid:") {
					src = v
				}
			}
		}
		if src == "" {
			return ""
		}
		add("src", src)
		for _, a := range n.Attr {
			switch strings.ToLower(a.Key) {
			case "alt":
				add("alt", a.Val)
			case "width", "height":
				if isDigits(a.Val) {
					add(strings.ToLower(a.Key), a.Val)
				}
			}
		}
	case atom.Td, atom.Th:
		for _, a := range n.Attr {
			if k := strings.ToLower(a.Key); (k == "colspan" || k == "rowspan") && isDigits(a.Val) {
				add(k, a.Val)
			}
		}
	}
	return b.String()
}

func isDigits(s string) bool {
	if s == "" || len(s) > 4 {
		return false
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

func safeLink(v string) bool {
	u, err := url.Parse(strings.TrimSpace(v))
	if err != nil {
		return false
	}
	switch strings.ToLower(u.Scheme) {
	case "http", "https":
		return u.Host != ""
	case "mailto":
		return true
	}
	return false
}

// htmlText is the readable text of an HTML part (for mail without a text
// part): block elements become lines, scripts and styles are skipped.
func htmlText(src string) string {
	doc, err := html.Parse(strings.NewReader(src))
	if err != nil {
		return ""
	}
	var b strings.Builder
	block := map[atom.Atom]bool{atom.P: true, atom.Div: true, atom.Br: true, atom.Li: true, atom.Tr: true, atom.H1: true,
		atom.H2: true, atom.H3: true, atom.H4: true, atom.H5: true, atom.H6: true, atom.Blockquote: true, atom.Pre: true,
		atom.Table: true, atom.Hr: true}
	var walk func(n *html.Node, quote bool)
	walk = func(n *html.Node, quote bool) {
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			switch c.Type {
			case html.TextNode:
				b.WriteString(strings.Join(strings.Fields(c.Data), " "))
				if strings.HasSuffix(c.Data, " ") || strings.HasSuffix(c.Data, "\n") {
					b.WriteString(" ")
				}
			case html.ElementNode:
				if dropContent[c.DataAtom] {
					continue
				}
				q := quote || c.DataAtom == atom.Blockquote
				if block[c.DataAtom] {
					b.WriteString("\n")
					if q {
						b.WriteString("> ")
					}
				}
				if c.DataAtom == atom.Li {
					b.WriteString("- ")
				}
				walk(c, q)
				if c.DataAtom == atom.A {
					for _, a := range c.Attr {
						if a.Key == "href" && strings.HasPrefix(a.Val, "http") {
							b.WriteString(" (" + a.Val + ")")
						}
					}
				}
				if block[c.DataAtom] && c.DataAtom != atom.Li {
					b.WriteString("\n")
				}
			default:
				walk(c, quote)
			}
		}
	}
	walk(doc, false)
	lines := strings.Split(b.String(), "\n")
	out := make([]string, 0, len(lines))
	blank := 0
	for _, l := range lines {
		l = strings.TrimSpace(l)
		if l == "" || l == ">" {
			blank++
			if blank > 1 {
				continue
			}
			l = ""
		} else {
			blank = 0
		}
		out = append(out, l)
	}
	return strings.TrimSpace(strings.Join(out, "\n"))
}

// Lines that start the quoted history of a reply (Gmail, Apple Mail,
// Outlook, Thunderbird; English and Turkish).
var quoteStarts = []*regexp.Regexp{
	regexp.MustCompile(`(?i)^on\b.{0,200}\bwrote:\s*$`),
	regexp.MustCompile(`(?i)^.{0,200}\btarihinde\b.{0,200}\b(şunu yazdı|yazdı):\s*$`),
	regexp.MustCompile(`(?i)^-{2,}\s*(original message|orijinal (ileti|mesaj)|özgün ileti|forwarded message|iletilen ileti)\s*-{2,}`),
	regexp.MustCompile(`(?i)^_{10,}\s*$`),
	regexp.MustCompile(`(?i)^(from|kimden|gönderen):\s.+`),
	regexp.MustCompile(`^-- ?$`),
}

// stripQuoted is the new text of a reply: from the first line that starts
// the quoted history (a "wrote:" line, an Outlook header block, a
// signature separator) on, and the block of ">" lines at the end, are cut.
// Inline answers between quotes are kept. Everything quoted (nothing left)
// keeps the whole text.
func stripQuoted(text string) string {
	text = strings.ReplaceAll(strings.ReplaceAll(text, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(text, "\n")
	cut := len(lines)
	for i, l := range lines {
		t := strings.TrimSpace(l)
		if t == "" {
			continue
		}
		matched := false
		for j, re := range quoteStarts {
			if !re.MatchString(t) {
				continue
			}
			// A From: line is only a header block with Sent:/Date: after it.
			if j == 4 && !outlookBlock(lines[i+1:]) {
				continue
			}
			matched = true
			break
		}
		// "On Mon, 1 Dec 2026 at 10:00, Ayşe <a@b.c>" + "wrote:" on the next line.
		if !matched && i+1 < len(lines) && regexp.MustCompile(`(?i)^on\b`).MatchString(t) &&
			regexp.MustCompile(`(?i)^\S*\s*wrote:\s*$`).MatchString(strings.TrimSpace(lines[i+1])) {
			matched = true
		}
		if matched {
			cut = i
			break
		}
	}
	lines = lines[:cut]
	// The trailing block of quoted lines.
	end := len(lines)
	for end > 0 {
		t := strings.TrimSpace(lines[end-1])
		if t == "" || strings.HasPrefix(t, ">") {
			end--
			continue
		}
		break
	}
	out := strings.TrimSpace(strings.Join(lines[:end], "\n"))
	if out == "" {
		return strings.TrimSpace(text)
	}
	return out
}

func outlookBlock(next []string) bool {
	for i, l := range next {
		if i > 4 {
			break
		}
		if regexp.MustCompile(`(?i)^(sent|date|to|subject|gönderildi|tarih|kime|konu):\s`).MatchString(strings.TrimSpace(l)) {
			return true
		}
	}
	return false
}

// autoReply names why a message is not a person's (an auto-reply, a
// bounce, a list or bulk mail), "" when it is. headers are lowercase.
func autoReply(headers map[string]string, from string) string {
	h := func(k string) string { return strings.ToLower(strings.TrimSpace(headers[k])) }
	switch {
	case h("auto-submitted") != "" && h("auto-submitted") != "no":
		return "auto_submitted"
	case headers["x-autoreply"] != "" || headers["x-autorespond"] != "" || headers["x-autoresponse"] != "":
		return "auto_reply"
	case h("x-auto-response-suppress") == "all" && strings.Contains(h("x-ms-exchange-generated-message-source"), "auto"):
		return "auto_reply"
	case h("precedence") == "bulk" || h("precedence") == "junk" || h("precedence") == "list" || h("precedence") == "auto_reply":
		return "bulk"
	case h("list-id") != "" || h("list-unsubscribe") != "":
		return "list"
	case strings.Contains(h("content-type"), "multipart/report") || strings.Contains(h("content-type"), "report-type=delivery-status"):
		return "bounce"
	case h("return-path") == "<>":
		return "bounce"
	}
	addr := strings.ToLower(from)
	if a, err := mail.ParseAddress(from); err == nil {
		addr = strings.ToLower(a.Address)
	}
	local := addr
	if i := strings.Index(addr, "@"); i >= 0 {
		local = addr[:i]
	}
	switch local {
	case "mailer-daemon", "postmaster", "noreply", "no-reply", "do-not-reply", "donotreply", "bounce", "bounces":
		return "bounce"
	}
	return ""
}

// spamVerdict is "spam" when the receiving server flagged the message.
func spamVerdict(headers map[string]string) bool {
	flag := strings.ToLower(strings.TrimSpace(headers["x-spam-flag"]))
	status := strings.ToLower(strings.TrimSpace(headers["x-spam-status"]))
	return flag == "yes" || flag == "true" || strings.HasPrefix(status, "yes")
}

var (
	// Letters no other language here has.
	reTurkish = regexp.MustCompile(`[ğışĞİŞ]`)
	// Common words of each language, whole words only. Words two of the
	// languages share are left out, so a single one says something.
	localeWords = []struct {
		locale string
		words  map[string]bool
	}{
		{"tr", words("merhaba teşekkür teşekkürler rica lütfen selam selamlar saygılar saygılarımla ve bir için bu ile ediyorum istiyorum nasıl değil var yok olarak kadar sayın günler")},
		{"en", words("the please hello hi thanks thank you dear regards request my and is are for with have would could can this your our not how")},
		{"de", words("hallo guten tag danke vielen bitte grüße grüßen freundlichen und ich sie wir der das ist nicht für mit eine einen mein meine ihr ihre können möchte wie sehr geehrte geehrter")},
		{"fr", words("bonjour bonsoir merci cordialement salutations je vous nous et le les des est pas pour avec mon ma votre vos une sur dans comment pouvez voudrais souhaite madame monsieur")},
		{"it", words("buongiorno buonasera salve ciao grazie cordiali saluti sono vorrei gli di che è non per mio mia vostro nostra una sul nel come potete gentile della mi")},
		{"es", words("hola buenos buenas días gracias saludos cordiales estimado estimada quisiera quiero usted ustedes y el los las del que es por para con mi su una cómo pueden puedo tengo")},
	}
	reWord = regexp.MustCompile(`\pL+`)
)

func words(s string) map[string]bool {
	out := map[string]bool{}
	for _, w := range strings.Fields(s) {
		out[w] = true
	}
	return out
}

// detectLocale is the requester's language, one of the panel's six:
// Content-Language, else the language whose letters or common words the text
// has most of (two at least, unless it is Turkish), else Turkish.
func detectLocale(headers map[string]string, text string) string {
	if cl := strings.ToLower(strings.TrimSpace(headers["content-language"])); len(cl) >= 2 {
		for _, l := range localeWords {
			if strings.HasPrefix(cl, l.locale) {
				return l.locale
			}
		}
	}
	if reTurkish.MatchString(text) {
		return "tr"
	}
	found := map[string]int{}
	for _, w := range reWord.FindAllString(clip(text, 4000), -1) {
		w = strings.ToLower(w)
		for _, l := range localeWords {
			if l.words[w] {
				found[l.locale]++
			}
		}
	}
	best, most := "tr", max(found["tr"], 1)
	for _, l := range localeWords {
		if found[l.locale] > most {
			best, most = l.locale, found[l.locale]
		}
	}
	return best
}

// parseAddress splits "Name <a@b>" (RFC 2047 names decoded).
func parseAddress(s string) (name, addr string) {
	a, err := mail.ParseAddress(strings.TrimSpace(s))
	if err != nil {
		s = strings.TrimSpace(strings.Trim(strings.TrimSpace(s), "<>"))
		if strings.Count(s, "@") == 1 && !strings.ContainsFunc(s, unicode.IsSpace) {
			return "", strings.ToLower(s)
		}
		return "", ""
	}
	return strings.TrimSpace(a.Name), strings.ToLower(a.Address)
}

var reMessageID = regexp.MustCompile(`<[^<>\s]{1,900}>`)

// messageIDs are the Message-IDs in a header (References, In-Reply-To).
func messageIDs(v string) []string {
	return reMessageID.FindAllString(v, 50)
}

// normID is a Message-ID in angle brackets.
func normID(id string) string {
	id = strings.TrimSpace(id)
	if id == "" {
		return ""
	}
	return "<" + strings.TrimSuffix(strings.TrimPrefix(id, "<"), ">") + ">"
}
