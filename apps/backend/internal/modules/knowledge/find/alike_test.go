package find

import (
	"slices"
	"testing"
)

func TestAlike(t *testing.T) {
	for _, c := range []struct {
		a, b string
		same bool
	}{
		{"Kapıda ödeme yapabiliyor muyum?", "Kapıda ödeme yapılıyor mu?", true},
		{"Hediye paketi yapıyor musunuz?", "Hediye paketi var mı?", true},
		{"Do you ship to Germany?", "Can you ship to Germany?", true},
		{"Üç taksit yapılıyor mu?", "3 taksit yapılıyor mu?", true},
		{"Kapıda ödeme var mı?", "Mağazanız nerede?", false},
		// Numbers, also as words, sizes and currencies.
		{"3 taksit yapılıyor mu?", "6 taksit yapılıyor mu?", false},
		{"Üç taksit yapılıyor mu?", "Altı taksit yapılıyor mu?", false},
		{"iPhone 15 kılıfı var mı?", "iPhone 16 kılıfı var mı?", false},
		{"M beden kalmış mı?", "L beden kalmış mı?", false},
		{"500 TL üstü kargo ücretsiz mi?", "750 TL üstü kargo ücretsiz mi?", false},
		{"50 $ kupon geçerli mi?", "50 € kupon geçerli mi?", false},
		{"Is the 1,5 l bottle in stock?", "Is the 15 l bottle in stock?", false},
		// Negations.
		{"Taksitli ödeme var mı?", "Taksitsiz ödeme var mı?", false},
		{"Pazar günü kargo çıkıyor mu?", "Pazar günü kargo çıkmıyor mu?", false},
		{"Can I return it with a receipt?", "Can I return it without a receipt?", false},
		{"Does the price include shipping?", "Doesn't the price include shipping?", false},
		{"Ist der Versand kostenlos?", "Ist der Versand kostenpflichtig?", false},
		{"Puis-je payer avec une carte?", "Puis-je payer sans une carte?", false},
	} {
		a, b := ParseQuestion(c.a), ParseQuestion(c.b)
		if got := a.Alike(b); (got > 0) != c.same || got != b.Alike(a) {
			t.Errorf("%q and %q: %v, want alike %v", c.a, c.b, got, c.same)
		}
	}
	// Another product looks alike: the words that differ are shown.
	a, b := ParseQuestion("Mavi elbise stokta kaldı mı?"), ParseQuestion("Kırmızı elbise stokta kaldı mı?")
	if a.Alike(b) == 0 || !slices.Equal(a.Without(b), []string{"mavi"}) || !slices.Equal(b.Without(a), []string{"kırmızı"}) {
		t.Errorf("products: %v %v %v", a.Alike(b), a.Without(b), b.Without(a))
	}
}
