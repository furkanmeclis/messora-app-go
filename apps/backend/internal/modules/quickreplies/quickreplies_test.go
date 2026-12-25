package quickreplies

import "testing"

func TestRenderVariables(t *testing.T) {
	cases := []struct{ body, contact, agent, want string }{
		{"Merhaba {{contact.name}}", "Ayşe", "", "Merhaba Ayşe"},
		{"Merhaba {{contact.name}}", "", "", "Merhaba"},
		{"Merhaba {{ contact.name }}, ben {{agent.name}}.", "Ayşe", "Ali", "Merhaba Ayşe, ben Ali."},
		{"{{agent.name}}: {{contact.name}} {{contact.name}}", "Can", "Ali", "Ali: Can Can"},
		{"No variables", "Can", "Ali", "No variables"},
		{"{{unknown.var}} stays", "Can", "Ali", "{{unknown.var}} stays"},
	}
	for _, c := range cases {
		if got := Render(c.body, c.contact, c.agent); got != c.want {
			t.Errorf("Render(%q, %q, %q) = %q, want %q", c.body, c.contact, c.agent, got, c.want)
		}
	}
}

func TestNormalizeShortcut(t *testing.T) {
	for in, want := range map[string]string{"/Hours": "hours", "  Açılış Saati ": "açılış-saati", "a/b!": "ab", "///": ""} {
		if got := NormalizeShortcut(in); got != want {
			t.Errorf("NormalizeShortcut(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestCheckBodyPlaceholders(t *testing.T) {
	for body, ok := range map[string]bool{
		"Merhaba {{contact.name}}, ben {{ agent.name }}.": true,
		"Fiyat {100} TL":          true,
		"Merhaba {{first_name}}":  false,
		"Merhaba {{1}}":           false,
		"{{contact.name}} {{ }}":  false,
		"{{Contact.Name}} Hanım":  false,
		"{{contact.name}} {{x}}!": false,
	} {
		if err := checkBody(body); (err == nil) != ok {
			t.Errorf("checkBody(%q) = %v", body, err)
		}
	}
}
