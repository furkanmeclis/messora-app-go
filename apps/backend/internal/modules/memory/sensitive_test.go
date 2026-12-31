package memory

import "testing"

func TestSensitive(t *testing.T) {
	for text, want := range map[string]bool{
		"Kısa cevap ver": false,
		"Raporları saat 10:00 gibi tablo olarak ver":   false,
		"Bana Derya diye hitap et":                     false,
		"I prefer Excel files with 2 sheets":           false,
		"Répondez en français, avec des listes":        false,
		"Parolam ornek":                                true,
		"ŞİFREM ornek":                                 true,
		"My password is example":                       true,
		"Mi contraseña es ejemplo":                     true,
		"Mon mot de passe est secret2":                 true,
		"+90 532 000 00 00 numarasını ara":             true,
		"ornek@example.com adresine yaz":               true,
		"Sie ist schwanger":                            true,
		"Diyabet hastası":                              true,
		"Soffre di una malattia":                       true,
		"Sendika üyesi":                                true,
		"IBAN: TR33 0006 1005 1978 6457 8413 26":       true,
		"Kartım 4111 1111 1111 1111, bunu aklında tut": true,
	} {
		if got := Sensitive(text); got != want {
			t.Errorf("%q: %v", text, got)
		}
	}
}
