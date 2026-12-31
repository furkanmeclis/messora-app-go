package knowledge

import (
	"slices"
	"testing"
)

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

// Only the same words make one question without a person: a number, a
// negation, a product or a price keeps two apart.
func TestSameWordsOnly(t *testing.T) {
	for _, pair := range [][2]string{
		{"3 taksit var mı?", "6 taksit var mı?"}, {"Taksitli ödeme olur mu?", "Taksitsiz ödeme olur mu?"},
		{"Kargo çıkıyor mu?", "Kargo çıkmıyor mu?"}, {"Mavi elbise var mı?", "Yeşil elbise var mı?"},
		{"50$ üstü ücretsiz mi?", "50€ üstü ücretsiz mi?"}, {"1,5 litre var mı?", "15 litre var mı?"},
		{"Kapıda ödeme var mı?", "Kapıda ödeme yapılıyor mu?"},
	} {
		_, a := cleanQuestion(pair[0])
		_, b := cleanQuestion(pair[1])
		if a == b {
			t.Errorf("%q and %q became one question", pair[0], pair[1])
		}
	}
	_, a := cleanQuestion("IBAN İLE ÖDEME OLUR MU")
	if _, b := cleanQuestion("Iban ile ödeme olur mu?!"); a != b {
		t.Errorf("%q and %q", a, b)
	}
}

func TestWarnings(t *testing.T) {
	for text, want := range map[string][]string{
		"Evet, ücretsiz hediye paketi yapıyoruz.":          {},
		"Hafta içi 09:00-18:00 arası açığız.":              {},
		"14 gün içinde iade edebilirsiniz.":                {},
		"Ayrıntılar: https://shop.example/iade/2026-01-01": {},
		"Kargo 49,90 TL.":                                            {WarnPrice},
		"Shipping is $5.":                                            {WarnPrice},
		"Le port coûte 5 euros.":                                     {WarnPrice},
		"Kampanya 15 Ocak'ta bitiyor.":                               {WarnDate},
		"The sale ends on March 3.":                                  {WarnDate},
		"Wir liefern bis 24.12.2026.":                                {WarnDate},
		"Yarın gelecek.":                                             {WarnDate},
		"Bizi 0850 111 22 33 numarasından arayın.":                   {WarnPersonal},
		"ayse@example.com adresine yazın.":                           {WarnPersonal},
		"Sayın Ayşe, siparişiniz hazır.":                             {WarnPersonal},
		"Ayşe Hanım, 100 TL iadeniz 3 Mart 2026 tarihinde yapılacak": {WarnPrice, WarnDate, WarnPersonal},
	} {
		if got := Warnings("Soru?", text); !slices.Equal(got, want) {
			t.Errorf("%q = %v, want %v", text, got, want)
		}
	}
}
