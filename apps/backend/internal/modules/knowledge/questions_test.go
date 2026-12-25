package knowledge

import "testing"

func TestCleanQuestion(t *testing.T) {
	for in, want := range map[string]string{
		"Mağazanız   pazar günü açık mı?":            "Mağazanız pazar günü açık mı?",
		"0532 111 22 33 numaralı siparişim nerede?":  "… numaralı siparişim nerede?",
		"ayse@example.com adresime fatura gelir mi?": "… adresime fatura gelir mi?",
		"100 cm mi 120 cm mi?":                       "100 cm mi 120 cm mi?",
		"+90 (532) 111-22-33 beni arar mısınız":      "… beni arar mısınız",
	} {
		if got, _ := cleanQuestion(in); got != want {
			t.Errorf("%q = %q", in, got)
		}
	}
	_, a := cleanQuestion("Hediye paketi yapıyor musunuz?")
	_, b := cleanQuestion("hediye paketi yapıyor musunuz")
	if a != b || a == "" {
		t.Errorf("%q and %q are not one question", a, b)
	}
	if _, n := cleanQuestion("05321112233"); n != "" {
		t.Errorf("a phone number alone is kept: %q", n)
	}
}
