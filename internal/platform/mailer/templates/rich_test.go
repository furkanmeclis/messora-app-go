package templates

import (
	"strings"
	"testing"
)

func TestMarkdownHTMLIsSafe(t *testing.T) {
	md := "# Başlık\n\n**kalın** _italik_ ~~eski~~ `kod` <script>alert(1)</script>\n\n" +
		"- [x] yapıldı\n- [ ] bekliyor\n\n1. bir\n2. iki\n\n> alıntı\n\n```\n<b>raw</b>\n```\n\n---\n\n" +
		"| A | B |\n| --- | --- |\n| 1 | 2 |\n\n" +
		"[iyi](https://messora.tech) [kötü](javascript:alert(1)) [veri](data:text/html,x) ![logo](https://messora.tech/l.png) ![x](http://a.example/x.png)"
	out := string(MarkdownHTML(md, true))
	for _, bad := range []string{"<script", "javascript:", "data:text", "http://a.example", "<b>raw"} {
		if strings.Contains(out, bad) {
			t.Errorf("rendered Markdown keeps %q:\n%s", bad, out)
		}
	}
	for _, good := range []string{"<strong>kalın</strong>", "<em>italik</em>", "<s>eski</s>", "&lt;script&gt;", "☑ yapıldı", "☐ bekliyor",
		"<ol ", "&lt;b&gt;raw&lt;/b&gt;", "<hr ", "<table role=\"presentation\"", `href="https://messora.tech"`,
		`<img src="https://messora.tech/l.png" alt="logo"`} {
		if !strings.Contains(out, good) {
			t.Errorf("rendered Markdown lacks %q:\n%s", good, out)
		}
	}
	if strings.Contains(string(MarkdownHTML("![logo](https://messora.tech/l.png)", false)), "<img") {
		t.Error("images only where allowed (signatures)")
	}
	txt := MarkdownText("**Deniz**\n[Yardım](https://messora.tech/help)\n\n- [x] tamam")
	if txt != "Deniz\nYardım (https://messora.tech/help)\n\n- ☑ tamam" {
		t.Errorf("text: %q", txt)
	}
}

// The editor writes hard breaks as a trailing backslash and escapes
// literal punctuation.
func TestMarkdownEditorOutput(t *testing.T) {
	out := string(MarkdownHTML("**Deniz**\\\nUzman \\*değil\\*", false))
	if !strings.Contains(out, "<strong>Deniz</strong><br>Uzman *değil*") {
		t.Errorf("hard break / escapes: %s", out)
	}
	if txt := MarkdownText("a\\\nb \\_c\\_"); txt != "a\nb _c_" {
		t.Errorf("text: %q", txt)
	}
}
