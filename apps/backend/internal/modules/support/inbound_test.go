package support

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

func sign(secret, id string, ts time.Time, body []byte) (string, string) {
	key, _ := base64.StdEncoding.DecodeString(strings.TrimPrefix(secret, "whsec_"))
	t := strconv.FormatInt(ts.Unix(), 10)
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(id + "." + t + "."))
	mac.Write(body)
	return t, "v1," + base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

func TestVerifySvix(t *testing.T) {
	secret := "whsec_" + base64.StdEncoding.EncodeToString([]byte("0123456789abcdef0123456789abcdef"))
	body := []byte(`{"type":"email.received"}`)
	now := time.Unix(1_800_000_000, 0)
	ts, sig := sign(secret, "msg_1", now, body)
	if err := verifySvix(secret, "msg_1", ts, "v1,bm90 "+sig, body, now.Add(time.Minute)); err != nil {
		t.Fatalf("valid signature refused: %v", err)
	}
	if err := verifySvix(secret, "msg_1", ts, sig, []byte(`{"type":"x"}`), now); !errors.Is(err, errBadSignature) {
		t.Errorf("changed body: %v", err)
	}
	if err := verifySvix(secret, "msg_2", ts, sig, body, now); !errors.Is(err, errBadSignature) {
		t.Errorf("other id: %v", err)
	}
	if err := verifySvix(secret, "msg_1", ts, sig, body, now.Add(6*time.Minute)); !errors.Is(err, errStale) {
		t.Errorf("stale: %v", err)
	}
	if err := verifySvix(secret, "msg_1", ts, "", body, now); !errors.Is(err, errBadSignature) {
		t.Errorf("unsigned: %v", err)
	}
	other := "whsec_" + base64.StdEncoding.EncodeToString([]byte("another secret of thirty-two b.."))
	if err := verifySvix(other, "msg_1", ts, sig, body, now); !errors.Is(err, errBadSignature) {
		t.Errorf("other secret: %v", err)
	}
}

func TestStripQuoted(t *testing.T) {
	cases := map[string]string{
		"Thanks, that works.\n\nOn Mon, 1 Dec 2026 at 10:00, Messora Destek <merhaba@messora.tech> wrote:\n> Hello\n> Try again": "Thanks, that works.",
		"Teşekkürler.\n\n1 Ara 2026 Pzt, 10:00 tarihinde Messora Destek <merhaba@messora.tech> şunu yazdı:\n> Merhaba":           "Teşekkürler.",
		"New answer\n\nOn Mon, 1 Dec 2026 at 10:00, Ayşe Yılmaz <ayse@example.com>\nwrote:\n> old":                               "New answer",
		"Yes.\n\n-----Original Message-----\nFrom: x\nSent: y":                                                                   "Yes.",
		"Reply\n\nFrom: Messora <merhaba@messora.tech>\nSent: Monday\nTo: me\nSubject: Re: x\n\nold text":                        "Reply",
		"From: my notes, the bug is back.":                       "From: my notes, the bug is back.",
		"> quoted question\nmy inline answer\n> another\n> more": "> quoted question\nmy inline answer",
		"Hi\n-- \nAyşe Yılmaz\nAcme":                             "Hi",
		"> only quoted":                                          "> only quoted",
	}
	for in, want := range cases {
		if got := stripQuoted(in); got != want {
			t.Errorf("stripQuoted(%q)\n got %q\nwant %q", in, got, want)
		}
	}
}

func TestSanitizeHTML(t *testing.T) {
	in := `<html><head><style>body{}</style><script>alert(1)</script></head><body onload="x()">
<p style="color:red" onclick="evil()">Hello <b>there</b></p>
<a href="javascript:alert(1)">bad</a> <a href="https://example.com/x?a=1&b=2">good</a>
<img src="https://tracker.example/p.gif"> <img src="data:image/png;base64,AAAA" alt="ok" width="10">
<img src="data:image/svg+xml;base64,AAAA"><iframe src="https://x"></iframe><svg><script>1</script></svg>
<form action="https://x"><input name="p"></form><table><tr><td colspan="2" bgcolor="red">c</td></tr></table></body></html>`
	out := sanitizeHTML(in)
	for _, bad := range []string{"<script", "alert(1)", "onload", "onclick", "style=", "javascript:", "tracker.example", "svg", "<iframe", "<form", "<input", "bgcolor"} {
		if strings.Contains(strings.ToLower(out), bad) {
			t.Errorf("sanitized HTML keeps %q:\n%s", bad, out)
		}
	}
	for _, good := range []string{"<p>Hello <b>there</b></p>", `href="https://example.com/x?a=1&amp;b=2"`, `rel="noopener noreferrer nofollow"`,
		`<img src="data:image/png;base64,AAAA" alt="ok" width="10">`, `<td colspan="2">c</td>`, `<base target="_blank">`} {
		if !strings.Contains(out, good) {
			t.Errorf("sanitized HTML lacks %q:\n%s", good, out)
		}
	}
	if got := htmlText(`<p>Merhaba</p><p>Fatura <a href="https://x.example/f">burada</a></p><ul><li>bir</li><li>iki</li></ul><script>x</script>`); got != "Merhaba\n\nFatura burada (https://x.example/f)\n\n- bir\n- iki" {
		t.Errorf("htmlText: %q", got)
	}
}

func TestAutoReplyAndSpam(t *testing.T) {
	for _, c := range []struct {
		h    map[string]string
		from string
		want string
	}{
		{map[string]string{"auto-submitted": "auto-replied"}, "a@b.c", "auto_submitted"},
		{map[string]string{"auto-submitted": "no"}, "a@b.c", ""},
		{map[string]string{"x-autoreply": "yes"}, "a@b.c", "auto_reply"},
		{map[string]string{"precedence": "bulk"}, "a@b.c", "bulk"},
		{map[string]string{"list-id": "<l.example>"}, "a@b.c", "list"},
		{map[string]string{"content-type": "multipart/report; report-type=delivery-status"}, "a@b.c", "bounce"},
		{map[string]string{}, "MAILER-DAEMON@mx.example", "bounce"},
		{map[string]string{}, "Ayşe <ayse@example.com>", ""},
	} {
		if got := autoReply(c.h, c.from); got != c.want {
			t.Errorf("autoReply(%v, %q) = %q, want %q", c.h, c.from, got, c.want)
		}
	}
	if !spamVerdict(map[string]string{"x-spam-flag": "YES"}) || spamVerdict(map[string]string{"x-spam-status": "No, score=1"}) {
		t.Error("spam verdict")
	}
}

func TestDetectLocaleAndAddresses(t *testing.T) {
	if detectLocale(nil, "Merhaba, kişisel verilerim hakkında") != "tr" || detectLocale(nil, "Hello, please delete my data") != "en" ||
		detectLocale(map[string]string{"content-language": "en-GB"}, "x") != "en" || detectLocale(nil, "123") != "tr" {
		t.Error("detectLocale")
	}
	for text, want := range map[string]string{
		"Guten Tag,\n\nich kann mich nicht anmelden. Können Sie mir helfen?\n\nFreundliche Grüße": "de",
		"Bonjour,\n\nJe souhaite annuler mon abonnement.\n\nCordialement":                         "fr",
		"Buongiorno, non riesco ad accedere al mio account. Grazie":                               "it",
		"Hola, no puedo acceder a mi cuenta. ¿Pueden ayudarme? Gracias":                           "es",
		"Merhaba, hesabima giremiyorum, bu konuda yardim rica ederim":                             "tr",
		"Hi, can you send the invoice for May? Thanks":                                            "en",
		"Invoice 2026-05": "tr",
	} {
		if got := detectLocale(nil, text); got != want {
			t.Errorf("detectLocale(%q) = %q, want %q", text, got, want)
		}
	}
	if detectLocale(map[string]string{"content-language": "fr-CH"}, "x") != "fr" {
		t.Error("content-language")
	}
	if n, a := parseAddress(`"Ayşe Yılmaz" <AYSE@Example.com>`); n != "Ayşe Yılmaz" || a != "ayse@example.com" {
		t.Errorf("parseAddress: %q %q", n, a)
	}
	if ids := messageIDs("<a@b> <c@d>\r\n <e@f>"); len(ids) != 3 || ids[2] != "<e@f>" {
		t.Errorf("messageIDs %v", ids)
	}
	s := &Service{o: Options{BaseDomain: "messora.tech"}}
	st := DefaultSettings()
	addr, m := s.recipient(st, []string{"Someone <someone@example.com>", "KVKK+ref@Messora.tech"})
	if addr != "kvkk@messora.tech" || m.Category != CategoryKVKK || m.Priority != api.SupportPriorityHigh {
		t.Errorf("recipient %q %+v", addr, m)
	}
	if addr, m := s.recipient(st, []string{"info@messora.tech"}); addr != "info@messora.tech" || m.Category != CategoryGeneral {
		t.Errorf("unknown address: %q %+v", addr, m)
	}
	if !s.ownAddress(st, "merhaba@messora.tech") || s.ownAddress(st, "ayse@example.com") {
		t.Error("ownAddress")
	}
}

func TestKVKKCategoryTargets(t *testing.T) {
	st := DefaultSettings()
	created := time.Date(2026, 11, 29, 9, 0, 0, 0, time.UTC)
	first, res := dueDates(st, CategoryKVKK, "high", created)
	if !first.Equal(created.Add(72*time.Hour)) || !res.Equal(created.Add(720*time.Hour)) {
		t.Fatalf("kvkk: %v %v", first, res)
	}
	v := DefaultSettings()
	if err := validateSettings(&v); err != nil {
		t.Fatalf("defaults invalid: %v", err)
	}
	v.Inbound.Addresses = append(v.Inbound.Addresses, api.SupportInboundAddress{LocalPart: "KVKK", Category: "kvkk"})
	if err := validateSettings(&v); err == nil {
		t.Error("duplicate address accepted")
	}
	old := DefaultSettings()
	old.Categories = old.Categories[:5]
	old.Inbound = api.SupportInboundSettings{}
	upgrade(&old)
	if _, ok := category(old, CategoryKVKK); !ok || old.Inbound.DefaultCategory != CategoryGeneral || validateSettings(&old) != nil {
		t.Errorf("upgrade of an older document: %+v", old.Inbound)
	}
}

// The signature and the categories follow the reader's language, then
// English, then Turkish.
func TestTextsInTheReadersLanguage(t *testing.T) {
	st := DefaultSettings()
	st.Signature = api.SupportSignature{Tr: "TR", En: "EN", De: ptr("DE"), Fr: ptr("  ")}
	for loc, want := range map[string]string{"tr": "TR", "en": "EN", "de": "DE", "de-AT": "DE", "fr": "EN", "it": "EN", "ja": "EN", "": "EN"} {
		if got := signatureFor(st, loc); got != want {
			t.Errorf("signature for %q = %q, want %q", loc, got, want)
		}
	}
	st.Signature.En = ""
	if signatureFor(st, "it") != "TR" || signatureFor(st, "de") != "DE" {
		t.Error("without an English signature")
	}
	st.Signature = api.SupportSignature{En: "EN"}
	if signatureFor(st, "tr") != "EN" {
		t.Error("without a Turkish signature")
	}

	// Settings saved before: the labels Messora came with are translated, an
	// admin's own are not and fall back.
	old := api.SupportSettings{Categories: []api.SupportCategory{{Key: "bug", LabelTr: "Hata", LabelEn: "Bug"}, {Key: "account", LabelTr: "Üyelik", LabelEn: "Membership"},
		{Key: "billing", LabelTr: "Faturalama", LabelEn: "Billing", LabelDe: ptr("")}}}
	upgraded(&old)
	for key, want := range map[string]string{"bug": "Fehler", "account": "Membership", "billing": "Billing"} {
		if got := categoryLabel(old, key, "de"); got != want {
			t.Errorf("%s in German = %q, want %q", key, got, want)
		}
	}
	if categoryLabel(old, "account", "tr-TR") != "Üyelik" {
		t.Error("the Turkish label")
	}
}
