package fold

import "testing"

func TestText(t *testing.T) {
	for in, want := range map[string]string{
		"İZMİR": "izmir", "Iğdır": "igdir", "Doğan": "dogan", "Şikâyet": "sikayet", "Straße": "strasse",
		"Société Générale": "societe generale", "I\u0307zmir": "izmir", "vip 1": "vip 1", "": "",
	} {
		if got := Text(in); got != want {
			t.Errorf("Text(%q) = %q, want %q", in, got, want)
		}
	}
	if !Equal("Şikâyet", "SIKAYET") || Equal("vip", "vip 2") {
		t.Error("Equal")
	}
}
